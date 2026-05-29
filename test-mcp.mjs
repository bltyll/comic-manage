import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js';

const MINIMAX_API_KEY = 'sk-cp-8ykwgdq14IhD2zr0X-WZyMBCVKhjj3X_vmKDRMF6Mk71rWz2qLPZZKtib7_G7rLPBZHP6WhRYbRM3YdEnInV7PRgGZ3fOG9LTiJ9rh344DEEYPd55l9BsBU';

const command = process.env.MCP_UVX_PATH || 'uvx';
console.log(`🚀 启动 MiniMax MCP 进程: ${command} minimax-coding-plan-mcp`);

const transport = new StdioClientTransport({
  command,
  args: ['minimax-coding-plan-mcp'],
  env: {
    ...process.env,
    MINIMAX_API_KEY,
    MINIMAX_API_HOST: 'https://api.minimaxi.com',
    MINIMAX_API_RESOURCE_MODE: 'url',
  },
});

console.log('🔌 创建 MCP 客户端...');
const client = new Client({
  name: 'test-client',
  version: '1.0.0',
});

console.log('🔗 连接中...');
try {
  await client.connect(transport);
  console.log('✅ MiniMax MCP 连接成功!');

  // Test a simple tool call
  console.log('📤 调用 understand_image...');
  const result = await client.callTool({
    name: 'understand_image',
    arguments: {
      image_source: 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==',
      prompt: 'Test prompt',
    },
  });
  console.log('📥 响应:', result.content[0].text.substring(0, 200));
} catch(e) {
  console.error('❌ 错误:', e.message);
}

await client.close();
console.log('🛑 测试完成');