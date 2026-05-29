import { getMcpClient, resetMcpClient } from './mcp/client';
export { getMcpClient, resetMcpClient };
import { MANGA_ANALYSIS_PROMPT } from './prompts/manga-analysis';
import { MangaPageSchema } from './manga-schema';
import type { MangaPage } from './manga-schema';

export interface AnalyzePageOptions {
  imageBase64: string;
  characterRegistry: string;
  contextBlock: string;
  relationsBlock?: string;
  mangaTitle?: string;
  mangaAuthor?: string;
  mangaSummary?: string;
  mangaGenre?: string;
}

export interface AnalyzeResult {
  parsed: MangaPage;
  raw: string;
  prompt: string;
}

export async function analyzeMangaPage(
  options: AnalyzePageOptions
): Promise<AnalyzeResult> {
  const { imageBase64, characterRegistry, contextBlock, relationsBlock, mangaTitle, mangaAuthor, mangaSummary, mangaGenre } = options;

  const prompt = MANGA_ANALYSIS_PROMPT
    .replace('{{MANGA_TITLE}}', mangaTitle || '未知')
    .replace('{{MANGA_AUTHOR}}', mangaAuthor || '未知')
    .replace('{{MANGA_GENRE}}', mangaGenre || '其他')
    .replace('{{MANGA_SUMMARY}}', mangaSummary || '暂无')
    .replace('{{CHARACTER_REGISTRY}}', characterRegistry || '暂无已知角色')
    .replace('{{CONTEXT_BLOCK}}', contextBlock || '暂无上下文')
    .replace('{{IMAGE_PATH}}', '[Base64 Image]')
    .replace('{{RELATIONS}}', relationsBlock || '暂无');

  const imageSource = imageBase64.startsWith('data:')
    ? imageBase64
    : `data:image/png;base64,${imageBase64}`;

  let lastError: Error | null = null;

  for (let attempt = 1; attempt <= 2; attempt++) {
    try {
      const client = await getMcpClient();

      console.log(`📤 发送请求到 MCP（尝试 ${attempt}），图片长度:`, imageSource.length);

      const result = await client.callTool({
        name: 'understand_image',
        arguments: {
          image_source: imageSource,
          prompt,
        },
      }) as { content: { type: 'text'; text: string }[] };

      const raw = result.content[0].text;

      const cleaned = raw
        .replace(/```json\n?/g, '')
        .replace(/\n?```/g, '')
        .trim();

      let parsed: MangaPage;
      try {
        parsed = MangaPageSchema.parse(JSON.parse(cleaned));
      } catch (e) {
        console.error('❌ JSON 解析失败，原始内容:', cleaned.substring(0, 500));
        throw new Error(`MCP响应格式错误: ${cleaned.substring(0, 200)}`);
      }

      return { parsed, raw, prompt };
    } catch (err) {
      lastError = err instanceof Error ? err : new Error(String(err));
      console.error(`❌ MCP 调用失败（尝试 ${attempt}）:`, lastError.message);

      if (attempt < 2) {
        console.log('🔄 重置 MCP 连接并重试...');
        resetMcpClient();
      }
    }
  }

  throw lastError || new Error('MCP 调用失败');
}

export async function callMcpUnderstand(
  prompt: string,
  imageBase64: string
): Promise<string> {
  const client = await getMcpClient();

  const imageSource = imageBase64.startsWith('data:')
    ? imageBase64
    : `data:image/png;base64,${imageBase64}`;

  const result = await client.callTool({
    name: 'understand_image',
    arguments: {
      image_source: imageSource,
      prompt,
    },
  }) as { content: { type: 'text'; text: string }[] };

  return result.content[0].text;
}