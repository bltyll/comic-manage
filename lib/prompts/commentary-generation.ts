/**
 * 生成 UP主风格的漫画解说文案 Prompt
 */
export const COMMENTARY_GENERATION_PROMPT = `你是资深日本漫画解说文案写手，擅长用生动有趣的语言讲解漫画剧情。

【角色图谱】
{characterMap}

【分镜详细数据】
{panelNarratives}

【解说文案要求】：
1. 用第一人称"我"来讲解，有亲切感和代入感，不需要太多内心吐槽，是短视频的解说文案，把故事讲清楚最重要
2、对话不一定要口述出来，可以用其他表达方式
3、注意穿插氛围感环境描写
4、流畅不拖沓


【输出格式】：
- 开头需要两句全文总结，引出下文，可以最后正片阅读完再添加
- 每页用【P数字】标注，例P1，剧情
- 场景/时间线变化时要做说明
- 对话全部要翻译成中文



⚠️ 铁律：
1. 只输出JSON，不输出任何解释或markdown标记`;

export function buildCommentaryPrompt(
  characterMap: string,
  panelNarratives: string,
  sampleText?: string
): string {
  let prompt = COMMENTARY_GENERATION_PROMPT
    .replace('{characterMap}', characterMap)
    .replace('{panelNarratives}', panelNarratives);

  if (sampleText) {
    const sampleBlock = `\n【示例文案参考】\n${sampleText}\n`;
    prompt = prompt.replace('【解说文案要求】', `${sampleBlock}\n【解说文案要求】`);
  }

  return prompt;
}