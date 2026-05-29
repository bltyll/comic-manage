import { NextRequest, NextResponse } from 'next/server';
import { db } from '@/lib/db';
import { buildSummaryForLLM } from '@/lib/preprocessor';
import { chatCompletion } from '@/lib/llm-client';
import { buildCommentaryPrompt } from '@/lib/prompts/commentary-generation';

export async function POST(
  request: NextRequest,
  { params }: { params: { id: string } }
) {
  const chapterId = params.id;

  const body = await request.json().catch(() => ({}));
  const minLength = body.minLength || 800;
  const maxLength = body.maxLength || 1500;
  const sampleText = body.sampleText;

  const chapter = await db.chapter.findUnique({
    where: { id: chapterId },
    include: {
      manga: true,
      panels: {
        orderBy: { pageNum: 'asc' },
      },
    },
  });

  if (!chapter) {
    return NextResponse.json({ error: '章节不存在' }, { status: 404 });
  }

  const characters = await db.character.findMany({
    where: { mangaId: chapter.mangaId },
  });

  const summaryData = buildSummaryForLLM(
    {
      title: chapter.manga.title,
      author: chapter.manga.author,
      genre: chapter.manga.genre,
      summary: chapter.manga.summary,
      relations: chapter.manga.relations,
    },
    characters,
    chapter.panels.map(p => ({ llmOutput: p.llmOutput, pageNum: p.pageNum })),
    chapter.rollingSummary || '',
    JSON.parse(chapter.recentEvents || '[]')
  );

  const [characterMap, ...rest] = summaryData.split('【本章人物关系】');
  const [relationsPart, panelNarrativesPart] = rest.join('【本章人物关系】').split('【分镜详细数据】');
  const panelNarratives = panelNarrativesPart?.trim() || '暂无分镜数据';

  // 只提取本章出现过的角色ID
  const appearedCharIds = new Set<string>();
  chapter.panels.forEach((p) => {
    try {
      const parsed = JSON.parse(p.llmOutput);
      const j = parsed.parsed || parsed;
      j.characters?.forEach((c: { id: string }) => {
        const bareId = c.id.replace(/_(childhood|teen|adult|elderly|flashback|unknown)$/, '');
        appearedCharIds.add(bareId);
        appearedCharIds.add(c.id);
      });
    } catch {}
  });

  // 过滤出本章出现过的角色
  const activeCharacters = characters.filter((c) => {
    const bareId = c.registryId.replace(/_(childhood|teen|adult|elderly|flashback|unknown)$/, '');
    return appearedCharIds.has(c.registryId) || appearedCharIds.has(bareId);
  });

  const basePrompt = buildCommentaryPrompt(
    characterMap.trim(),
    panelNarratives,
    sampleText
  );

  // 在 prompt 中添加字数要求
  const lengthPrompt = `${basePrompt}

【字数要求】
解说文案总字数控制在 ${minLength}-${maxLength} 字之间。`;

  try {
    const startTime = Date.now();
    console.log(`[Commentary] 开始生成, 角色数:${characters.length}, Panel数:${chapter.panels.length}`);

    const result = await chatCompletion([
      { role: 'user', content: lengthPrompt }
    ]);

    console.log(`[Commentary] 生成完成, 耗时:${Date.now() - startTime}ms, result长度:${result.length}`);

    let commentary = result;
    try {
      const parsed = JSON.parse(result);
      commentary = parsed.commentary || result;
    } catch {
      // 如果解析失败，直接使用原始结果
    }

    const cleanText = commentary.replace(/^```json\n?/, '').replace(/\n?```$/, '').trim();
    return NextResponse.json({ commentary: cleanText, text: cleanText, raw: result, prompt: lengthPrompt });
  } catch (error) {
    const errMsg = error instanceof Error ? error.message : '生成失败';
    console.error('生成解说文案失败:', errMsg, error);
    return NextResponse.json(
      { error: errMsg, details: error instanceof Error ? error.stack : String(error) },
      { status: 500 }
    );
  }
}