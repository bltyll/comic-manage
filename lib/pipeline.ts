import { db } from '@/lib/db';
import { MANGA_ANALYSIS_PROMPT } from '@/lib/prompts/manga-analysis';
import { analyzeMangaPage } from '@/lib/mcp-client';
import { syncCharacterRequest, refineCharactersBatch } from '@/lib/character-sync';
import type { MangaPage } from '@/lib/manga-schema';

export type PipelineEvent =
  | { type: 'page_start'; page: number; prompt?: string }
  | { type: 'page_done'; page: number; summary: string }
  | { type: 'page_failed'; page: number; error: string }
  | { type: 'generating_copy'; msg: string }
  | { type: 'chapter_done'; commentary?: string }
  | { type: 'error'; error: string }
  | { type: 'mcp_raw'; page: number; raw: string }
  | { type: 'mcp_error'; page: number; error: string };

export type ProgressCallback = (event: PipelineEvent) => void;

interface ImageData {
  pageNum: number;
  base64: string;
}

export async function runChapterPipeline(
  chapterId: string,
  images: ImageData[],
  onProgress: ProgressCallback,
  existingProcessed: number = 0
): Promise<void> {
  try {
    // 更新章节状态
    await db.chapter.update({
      where: { id: chapterId },
      data: { status: 'analyzing' },
    });

    const chapter = await db.chapter.findUnique({
      where: { id: chapterId },
      include: { manga: true },
    });

    if (!chapter) {
      onProgress({ type: 'error', error: '章节不存在' });
      return;
    }

    // 获取该漫画的所有角色
    const allChars = await db.character.findMany({
      where: { mangaId: chapter.mangaId },
    });

    let rollingSummary = chapter.rollingSummary;
    let recentEvents: { page: number; event: string }[] = JSON.parse(
      chapter.recentEvents || '[]'
    );
    let hasErrors = false;
    let mangaRelations: string[] = JSON.parse(chapter.manga.relations || '[]');
    const pendingUpdates: Parameters<typeof refineCharactersBatch>[1] = [];

    // 阶段1：逐页解析
    for (let idx = 0; idx < images.length; idx++) {
      const imageData = images[idx];
      const page = imageData.pageNum;
      const currentProcessed = existingProcessed + idx + 1;

      try {
        // 每次处理页面前重新获取角色库（确保看到最新创建的角色）
        const latestChars = await db.character.findMany({
          where: { mangaId: chapter.mangaId },
        });

        // 重新获取最新的 manga 数据（包含更新后的 relations）
        const latestManga = await db.manga.findUnique({
          where: { id: chapter.mangaId },
        });
        mangaRelations = JSON.parse(latestManga?.relations || '[]');

        // 获取活跃角色（最近5页内出现过的），用于判断当前页角色
        // 注意：角色库注入使用全部角色，确保 MCP 能匹配历史角色
        const activeChars = latestChars.filter(
          (c) => page - c.lastSeenPage <= 5
        );

        const registryBlock =
          latestChars.length === 0
            ? '暂无已知角色'
            : latestChars
                .map((c) => {
                  const features = c.features
                    ? JSON.parse(c.features)
                    : [];
                  const personality = c.personality
                    ? JSON.parse(c.personality)
                    : [];
                  return `${c.registryId}: ${
                    c.name || '未知'
                  } | 身份:${c.identity || '未知'} | 特征:${features.slice(0, 3).join(',')} | 性格:${personality.join(
                    ','
                  )} | 典型情绪:${c.typicalEmotion || ''}`;
                })
                .join('\n');

        const contextBlock = `【近期因果】${JSON.stringify(
          recentEvents.slice(-3)
        )}`;

        const relationsBlock = mangaRelations.length === 0
          ? '暂无'
          : mangaRelations.map(r => {
              const parts = r.split(':');
              if (parts.length >= 3) {
                return `${parts[0]} 是 ${parts[2]} 的${parts[1]}`;
              }
              return r;
            }).join('\n');

        // 先创建 Panel 记录（带 prompt 和图片）
        const panel = await db.panel.create({
          data: {
            chapterId,
            pageNum: page,
            image: imageData.base64,
            llmOutput: '',
            prompt: '', // prompt 会在 analyzeMangaPage 中构建
            status: 'pending',
          },
        });

        onProgress({ type: 'page_start', page });

        // 调用 MCP 分析
        const { parsed, raw, prompt: mcpPrompt } = await analyzeMangaPage({
          imageBase64: imageData.base64,
          characterRegistry: registryBlock,
          contextBlock,
          relationsBlock,
          mangaTitle: latestManga?.title,
          mangaAuthor: latestManga?.author || undefined,
          mangaSummary: latestManga?.summary || undefined,
          mangaGenre: latestManga?.genre || '其他',
        });

        // 同步角色库（creates立即处理，updates收集起来）
        const { creates, updates } = parsed.new_character_request;
        await syncCharacterRequest(
          chapter.mangaId,
          { trigger: true, creates, updates: [] },
          page
        );
        // 收集 updates 用于批量提炼
        if (updates && updates.length > 0) {
          pendingUpdates.push(...updates);
        }

        // 每10页调用一次角色提炼
        if (pendingUpdates.length > 0 && currentProcessed % 10 === 0) {
          await refineCharactersBatch(chapter.mangaId, pendingUpdates, page);
          pendingUpdates.length = 0;
        }

        // 更新漫画人际关系
        if (parsed.relationships && parsed.relationships.length > 0) {
          const newRelations = parsed.relationships.map(
            (r: { from: string; type: string; to: string }) => `${r.from}:${r.type}:${r.to}`
          );
          // 追加模式：合并新旧关系
          // 去重：检测对称重复 (A:关系:B 和 B:关系:A 视为重复)
          const merged = [...mangaRelations];
          for (const nr of newRelations) {
            if (merged.includes(nr)) continue;
            const [from, type, to] = nr.split(':');
            const reverse = `${to}:${type}:${from}`;
            if (merged.includes(reverse)) continue; // 跳过对称重复
            merged.push(nr);
          }
          mangaRelations = merged;
          await db.manga.update({
            where: { id: chapter.mangaId },
            data: { relations: JSON.stringify(mangaRelations) },
          });
        }

        // 更新滚动摘要
        rollingSummary = `第${page}页：${parsed.event_summary}。${parsed.emotional_tone}基调。`;
        recentEvents.push({ page, event: parsed.event_summary });
        if (recentEvents.length > 3) recentEvents.shift();

        // 更新 Panel 结果
        await db.panel.update({
          where: { id: panel.id },
          data: {
            llmOutput: JSON.stringify({ parsed, raw }),
            prompt: mcpPrompt,
            status: 'success',
          },
        });

        // 更新章节进度
        await db.chapter.update({
          where: { id: chapterId },
          data: {
            processed: currentProcessed,
            rollingSummary,
            recentEvents: JSON.stringify(recentEvents),
          },
        });

        onProgress({ type: 'page_done', page, summary: parsed.event_summary });
      } catch (err) {
        const errorMsg = err instanceof Error ? err.message : '未知错误';
        onProgress({ type: 'page_failed', page, error: errorMsg });
        hasErrors = true;
        // 即使单页失败，继续处理后续页面
      }
    }

    // 处理剩余不足10页的角色提炼
    if (pendingUpdates.length > 0) {
      const lastPage = images.length > 0 ? images[images.length - 1].pageNum : 0;
      await refineCharactersBatch(chapter.mangaId, pendingUpdates, lastPage);
      pendingUpdates.length = 0;
    }

    // 只有在没有错误时才更新状态为完成
    await db.chapter.update({
      where: { id: chapterId },
      data: { status: hasErrors ? 'failed' : 'done' },
    });

    onProgress({ type: 'chapter_done' });
  } catch (err) {
    const errorMsg = err instanceof Error ? err.message : '未知错误';
    console.error('Pipeline error:', errorMsg);
    onProgress({ type: 'error', error: errorMsg });
    // 确保章节状态被更新为失败
    await db.chapter.update({
      where: { id: chapterId },
      data: { status: 'failed' },
    }).catch(() => {});
  }
}
