const MINIMAX_API_KEY = process.env.MINIMAX_API_KEY || '';
const MINIMAX_API_HOST = process.env.MINIMAX_API_HOST || 'https://api.minimaxi.com';

interface LlmMessage {
  role: 'user' | 'assistant' | 'system';
  content: string;
}

export async function chatCompletion(
  messages: LlmMessage[],
  model = 'MiniMax-M2.7'
): Promise<string> {
  const startTime = Date.now();
  console.log(`[LLM] Starting request`);

  const res = await fetch(`${MINIMAX_API_HOST}/anthropic/v1/messages`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'x-api-key': MINIMAX_API_KEY,
      'anthropic-version': '2023-06-01',
      'anthropic-dangerous-direct-browser-access': 'true',
    },
    body: JSON.stringify({
      model,
      max_tokens: 4096,
      messages: messages.map(m => ({
        role: m.role === 'assistant' ? 'assistant' : 'user',
        content: m.content,
      })),
    }),
  });
  console.log(`[LLM] Request completed in ${Date.now() - startTime}ms, status=${res.status}`);

  if (!res.ok) {
    const text = await res.text();
    console.log(`[LLM] API error: ${res.status} ${text}`);
    throw new Error(`MiniMax API error: ${res.status} ${text}`);
  }

  const data = await res.json() as { content: Array<{ type: string; text?: string }> };
  console.log(`[LLM] Full response:`, JSON.stringify(data));
  const result = data.content?.find(c => c.type === 'text')?.text || '';
  console.log(`[LLM] Got response, length=${result.length}`);
  return result;
}

export async function* streamChatCompletion(
  messages: LlmMessage[],
  model = 'MiniMax-M2.7'
): AsyncGenerator<string> {
  const res = await fetch(`${MINIMAX_API_HOST}/anthropic/v1/messages`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'x-api-key': MINIMAX_API_KEY,
      'anthropic-version': '2023-06-01',
      'anthropic-dangerous-direct-browser-access': 'true',
    },
    body: JSON.stringify({
      model,
      max_tokens: 4096,
      stream: true,
      messages: messages.map(m => ({
        role: m.role === 'assistant' ? 'assistant' : 'user',
        content: m.content,
      })),
    }),
  });

  if (!res.ok) {
    const text = await res.text();
    throw new Error(`MiniMax API error: ${res.status} ${text}`);
  }

  if (!res.body) {
    throw new Error('Response body is null');
  }

  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';

  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;

      buffer += decoder.decode(value, { stream: true });
      const lines = buffer.split('\n');
      buffer = lines.pop() || '';

      for (const line of lines) {
        if (line.startsWith('data: ')) {
          const data = line.slice(6);
          if (data === '[DONE]') {
            return;
          }
          try {
            const parsed = JSON.parse(data);
            if (parsed.content?.text) {
              yield parsed.content.text;
            }
          } catch {
            // ignore parse errors
          }
        }
      }
    }
  } finally {
    reader.releaseLock();
  }
}