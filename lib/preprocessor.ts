import type { Panel, Character } from '@prisma/client';

interface LlmOutput {
  text_elements?: Array<{
    type: string;
    content: string;
    speaker_id: string;
  }>;
  emotional_tone?: string;
  timeline?: {
    type: string;
  };
  event_summary?: string;
  characters?: Array<{ id: string; name?: string; emotion?: string; action?: string }>;
  relationships?: Array<{ from: string; type: string; to: string }>;
}

export function extractNarrativeData(
  panels: { llmOutput: string; pageNum: number }[],
  characters?: { registryId: string; name?: string | null }[]
): string {
  // 构建 bareId -> 完整ID 的映射
  const idMap = new Map<string, string>();
  if (characters) {
    for (const c of characters) {
      const bareId = c.registryId.replace(/_(childhood|teen|adult|elderly|flashback|unknown)$/, '');
      idMap.set(bareId, c.registryId);
      idMap.set(c.registryId, c.registryId);
    }
  }

  const resolveId = (id: string) => {
    const entry = idMap.get(id);
    if (entry) return entry;
    const bare = id.replace(/_(childhood|teen|adult|elderly|flashback|unknown)$/, '');
    return idMap.get(bare) || id;
  };

  return panels
    .map((p) => {
      let j: LlmOutput = {};
      try {
        const parsed = JSON.parse(p.llmOutput);
        j = parsed.parsed || parsed;
      } catch {
        // 如果解析失败，返回空数据
      }

      // 角色出现情况
      const chars = (j.characters || [])
        .map((c) => `  ${resolveId(c.id)} - ${c.emotion} | ${c.action}`)
        .join('\n') || '  （无角色）';

      // 台词/心理活动
      const quotes = (j.text_elements || [])
        .filter((t) => ['dialog', 'thought'].includes(t.type))
        .map((t) => `  ${resolveId(t.speaker_id)}: "${t.content}"`)
        .join('\n') || '  （无台词/心理活动）';

      return `P${p.pageNum} [${j.emotional_tone || '?'}·${j.timeline?.type || 'normal'}]
  动作: ${j.event_summary || '无'}
  角色:
${chars}
  台词:
${quotes}`;
    })
    .join('\n\n');
}

export function buildCharacterMap(
  allChars: { registryId: string; name?: string | null; identity?: string | null; features: string; personality: string }[],
  chapterPanels: { llmOutput: string }[]
): string {
  const appearedIds = new Set<string>();
  chapterPanels.forEach((p) => {
    try {
      const parsed = JSON.parse(p.llmOutput);
      const j = parsed.parsed || parsed;
      j.characters?.forEach((c: { id: string }) => appearedIds.add(c.id));
    } catch {}
  });

  return allChars
    .map((c) => {
      const isActive = appearedIds.has(c.registryId);
      const features = c.features ? JSON.parse(c.features) : [];
      const personality = c.personality ? JSON.parse(c.personality) : [];

      return `${c.registryId}(${c.name || '未命名'}) | 身份:${c.identity || '未知'} | 特征:${features
        .slice(0, 2)
        .join(',')} | 性格:${personality.join('/')} | 本章状态:${isActive ? '活跃' : '背景/伏笔'}`;
    })
    .join('\n');
}

/**
 * 构建喂给大模型的总结数据
 */
export function buildSummaryForLLM(
  manga: { title: string; author?: string | null; genre?: string | null; summary?: string | null; relations?: string },
  characters: { registryId: string; name?: string | null; identity?: string | null; features: string; personality: string }[],
  panels: { llmOutput: string; pageNum: number }[],
  chapterRollingSummary: string,
  chapterRecentEvents: { page: number; event: string }[]
): string {
  const panelNarratives = extractNarrativeData(panels, characters);
  const characterMap = buildCharacterMap(characters, panels);

  // 解析 genre（可能是 JSON 数组字符串）
  let genreText = '其他';
  if (manga.genre) {
    try {
      const genres = JSON.parse(manga.genre);
      genreText = Array.isArray(genres) ? genres.join('、') : manga.genre;
    } catch {
      genreText = manga.genre;
    }
  }
  const relations = manga.relations ? JSON.parse(manga.relations) : [];

  let relationsText = '暂无';
  if (relations && relations.length > 0) {
    relationsText = relations.map((r: string) => {
      const parts = r.split(':');
      if (parts.length >= 3) {
        return `${parts[0]} 是 ${parts[2]} 的${parts[1]}`;
      }
      return r;
    }).join('\n');
  }

  return `【漫画标题】${manga.title}
【漫画作者】${manga.author || '未知'}
【漫画类别】${genreText}
【漫画简介】${manga.summary || '暂无'}
【角色图谱】
${characterMap || '暂无'}

【本章人物关系】
${relationsText}

【分镜详细数据】
${panelNarratives || '暂无'}`;
}
