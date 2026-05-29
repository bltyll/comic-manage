import { db } from '@/lib/db';
import { chatCompletion } from '@/lib/llm-client';

function uniqueArray(arr: string[]): string[] {
  const seen = new Set<string>();
  return arr.filter(item => {
    if (seen.has(item)) return false;
    seen.add(item);
    return true;
  });
}

interface RefinedCharacter {
  refined_features: string[];
  refined_personality: string[];
  refined_typical_emotion: string;
  conflict_explanation: string;
}

async function refineCharacter(
  char: {
    id: string;
    name: string | null;
    gender: string | null;
    personality: string;
    features: string;
    typicalEmotion: string | null;
  },
  observations: Array<{
    page: number;
    action?: string;
    dialog?: string;
    emotion?: string;
    newFeatures?: string[];
    newPersonality?: string[];
  }>
): Promise<RefinedCharacter> {
  const observationsText = observations.map((o, i) =>
    `【观察${i + 1}（P${o.page}）】\n行为：${o.action || '暂无'}\n对话：${o.dialog || '暂无'}\n情绪：${o.emotion || '暂无'}\n外貌：${(o.newFeatures || []).join(', ') || '暂无'}\n性格：${(o.newPersonality || []).join(', ') || '暂无'}`
  ).join('\n\n');

  const prompt = `你是角色信息提炼专家。根据角色在多个场景中的表现，提炼出最准确、最典型的性格特征、外貌特征和情绪倾向。

【角色ID】：${char.id}
【角色名称】：${char.name || '未知'}
【性别】：${char.gender || 'unknown'}

【当前已有关键特征】：
外貌特征：${char.features || '暂无'}
性格特征：${char.personality || '暂无'}
典型情绪：${char.typicalEmotion || '暂无'}

【近10页新观察】：
${observationsText}

【提炼要求】：
1. 从所有已有关键特征 + 近10页新观察中，精挑细选出最具代表性、最典型的3-5个外貌特征
2. 提炼出最具代表性的3-5个性格特征（要能体现角色内核，排除偶发情绪）
3. 确定最准确的典型情绪（综合所有观察，如有冲突选择最频繁或最有代表性的）
4. 严格过滤：若已有关键特征已经很好概括了角色，新观察应与已有合并或舍弃，而非简单叠加

【输出Schema】（只输出JSON，禁止任何额外文本）：
{
  "refined_features": ["特征1", "特征2", "特征3", "特征4", "特征5"],
  "refined_personality": ["性格1", "性格2", "性格3", "性格4", "性格5"],
  "refined_typical_emotion": "典型情绪",
  "conflict_explanation": "如新旧观察有冲突，解释原因；如无冲突则填'无'"
}

⚠️ 铁律：
1. 只输出JSON，不输出任何解释或markdown标记
2. refined_features和refined_personality严格控制在3-5个，是真正的提炼精简，不是简单拼接
3. 如观察到的特征互相矛盾，选择更频繁或最具代表性的，忽略偶发特征
4. 性格特征要反映角色内核，区分一时情绪反应和稳定性格
5. 如果已有特征已足够代表性，新特征应舍弃或合并，而非累加`;

  const response = await chatCompletion([
    { role: 'user', content: prompt }
  ]);

  const cleaned = response.replace(/```json\n?/g, '').replace(/\n?```/g, '').trim();
  return JSON.parse(cleaned) as RefinedCharacter;
}

interface NewCharacterRequest {
  trigger: boolean;
  updates: Array<{
    id: string;
    name?: string;
    gender?: string;
    identity?: string;
    personality?: string[];
    features?: string[];
    typical_emotion?: string;
    time_period?: string;
    action?: string;
    dialog?: string;
  }>;
  creates: Array<{
    temp_id: string;
    name?: string;
    gender?: string;
    identity?: string;
    personality?: string[];
    features?: string[];
    typical_emotion?: string;
    time_period?: string;
    context?: string;
  }>;
}

// 立即处理 creates，updates 由 pipeline 收集后每10页调用 refineCharactersBatch
export async function syncCharacterRequest(
  mangaId: string,
  request: NewCharacterRequest,
  page: number
): Promise<void> {
  if (!request?.trigger) return;

  for (const c of request.creates || []) {
    const timePeriod = c.time_period || 'unknown';
    const normalizedTempId = c.temp_id.replace(/(_(childhood|teen|adult|elderly|flashback|unknown))+$/, '$1');
    const tempIdHasTimeSuffix = /_(childhood|teen|adult|elderly|flashback|unknown)$/.test(normalizedTempId);
    const registryId = (!tempIdHasTimeSuffix && timePeriod !== 'unknown' && timePeriod !== 'flashback')
      ? `${normalizedTempId}_${timePeriod}`
      : normalizedTempId;

    const existingChar = await db.character.findUnique({
      where: { mangaId_registryId: { mangaId, registryId } },
    });

    const baseRegistryId = tempIdHasTimeSuffix
      ? normalizedTempId.replace(/_(childhood|teen|adult|elderly|flashback|unknown)$/, '')
      : normalizedTempId;
    const baseChar = await db.character.findFirst({
      where: {
        mangaId,
        OR: [
          { registryId: baseRegistryId },
          { registryId: { startsWith: baseRegistryId + '_' } },
        ],
      },
      orderBy: { lastSeenPage: 'desc' },
    });

    if (!existingChar) {
      if (baseChar) {
        const currentFeatures = JSON.parse(baseChar.features || '[]');
        const currentPersonality = JSON.parse(baseChar.personality || '[]');
        const mergedPersonality = uniqueArray([...currentPersonality, ...(c.personality || [])]).slice(0, 5);
        const mergedFeatures = uniqueArray([...currentFeatures, ...(c.features || [])]).slice(0, 5);
        await db.character.update({
          where: { id: baseChar.id },
          data: {
            name: c.name || baseChar.name,
            gender: c.gender || baseChar.gender,
            identity: c.identity || baseChar.identity,
            personality: JSON.stringify(mergedPersonality),
            features: JSON.stringify(mergedFeatures),
            typicalEmotion: c.typical_emotion || baseChar.typicalEmotion,
            timePeriod: timePeriod !== 'unknown' ? timePeriod : baseChar.timePeriod,
            lastSeenPage: page,
          },
        });
      } else {
        await db.character.create({
          data: {
            mangaId,
            registryId,
            name: c.name,
            gender: c.gender,
            identity: c.identity || null,
            personality: JSON.stringify(uniqueArray(c.personality || [])),
            features: JSON.stringify(uniqueArray(c.features || [])),
            typicalEmotion: c.typical_emotion,
            timePeriod,
            lastSeenPage: page,
          },
        });
      }
    }
  }
}

// 每10页调用一次角色提炼
export async function refineCharactersBatch(
  mangaId: string,
  updates: Array<{
    id: string;
    name?: string;
    gender?: string;
    identity?: string;
    personality?: string[];
    features?: string[];
    typical_emotion?: string;
    time_period?: string;
    action?: string;
    dialog?: string;
  }>,
  page: number
): Promise<void> {
  if (!updates || updates.length === 0) return;

  const grouped = new Map<string, typeof updates>();
  for (const u of updates) {
    const baseId = u.id.replace(/_(childhood|teen|adult|elderly|flashback|unknown)$/, '');
    if (!grouped.has(baseId)) grouped.set(baseId, []);
    grouped.get(baseId)!.push(u);
  }

  for (const entry of Array.from(grouped.entries())) {
    const baseId = entry[0];
    const group = entry[1];
    let existingChar = await db.character.findUnique({
      where: { mangaId_registryId: { mangaId, registryId: baseId } },
    });

    if (!existingChar) {
      existingChar = await db.character.findFirst({
        where: {
          mangaId,
          OR: [
            { registryId: baseId },
            { registryId: { startsWith: baseId + '_' } },
          ],
        },
        orderBy: { lastSeenPage: 'desc' },
      });
    }

    if (!existingChar) continue;

    const observations = group.map((u: typeof updates[0]) => ({
      page,
      action: u.action,
      dialog: u.dialog,
      emotion: u.typical_emotion,
      newFeatures: u.features,
      newPersonality: u.personality,
    }));

    try {
      const refined = await refineCharacter(
        {
          id: existingChar.registryId,
          name: existingChar.name,
          gender: existingChar.gender,
          personality: existingChar.personality,
          features: existingChar.features,
          typicalEmotion: existingChar.typicalEmotion,
        },
        observations
      );

      await db.character.update({
        where: { mangaId_registryId: { mangaId, registryId: existingChar.registryId } },
        data: {
          name: group[0].name || existingChar.name,
          gender: group[0].gender || existingChar.gender,
          identity: group[0].identity || existingChar.identity,
          typicalEmotion: refined.refined_typical_emotion,
          personality: JSON.stringify(uniqueArray(refined.refined_personality).slice(0, 5)),
          features: JSON.stringify(uniqueArray(refined.refined_features).slice(0, 5)),
          lastSeenPage: page,
        },
      });
    } catch (err) {
      console.error(`角色 ${baseId} 提炼失败，使用合并模式:`, err);
      const currentPersonality = JSON.parse(existingChar.personality || '[]');
      const currentFeatures = JSON.parse(existingChar.features || '[]');
      const allNewPersonality = group.flatMap((u: typeof updates[0]) => u.personality || []);
      const allNewFeatures = group.flatMap((u: typeof updates[0]) => u.features || []);
      const mergedPersonality = uniqueArray([...currentPersonality, ...allNewPersonality]).slice(0, 5);
      const mergedFeatures = uniqueArray([...currentFeatures, ...allNewFeatures]).slice(0, 5);

      await db.character.update({
        where: { mangaId_registryId: { mangaId, registryId: existingChar.registryId } },
        data: {
          name: group[0].name || existingChar.name,
          gender: group[0].gender || existingChar.gender,
          identity: group[0].identity || existingChar.identity,
          typicalEmotion: group[0].typical_emotion || existingChar.typicalEmotion,
          personality: JSON.stringify(mergedPersonality),
          features: JSON.stringify(mergedFeatures),
          lastSeenPage: page,
        },
      });
    }
  }
}