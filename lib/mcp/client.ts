import { Client } from '@modelcontextprotocol/sdk/client';
import { StdioClientTransport } from './stdio-wrapper';

const globalMcp = globalThis as typeof globalThis & {
  mcpClient: Client | null;
  mcpTransport: StdioClientTransport | null;
};

function resetMcpClient() {
  if (globalMcp.mcpClient) {
    globalMcp.mcpClient.close().catch(() => {});
    globalMcp.mcpClient = null;
  }
  if (globalMcp.mcpTransport) {
    globalMcp.mcpTransport = null;
  }
}

export async function getMcpClient(): Promise<Client> {
  if (globalMcp.mcpClient) return globalMcp.mcpClient;

  resetMcpClient();

  const command = process.env.MCP_UVX_PATH || 'uvx';
  console.log(`🚀 启动 MiniMax MCP 进程: ${command} minimax-coding-plan-mcp`);

  const transport = new StdioClientTransport({
    command,
    args: ['minimax-coding-plan-mcp'],
    env: {
      ...process.env,
      MINIMAX_API_KEY: process.env.MINIMAX_API_KEY || '',
      MINIMAX_API_HOST: process.env.MINIMAX_API_HOST || 'https://api.minimaxi.com',
      MINIMAX_API_RESOURCE_MODE: process.env.MINIMAX_API_RESOURCE_MODE || 'url',
    },
  });

  globalMcp.mcpTransport = transport;
  globalMcp.mcpClient = new Client({
    name: 'nextjs-image-understand',
    version: '1.0.0',
  });

  await globalMcp.mcpClient.connect(transport);
  console.log('✅ MiniMax MCP 连接成功，就绪');

  const shutdown = async () => {
    console.log('🛑 正在关闭 MiniMax MCP...');
    resetMcpClient();
  };

  process.once('SIGINT', shutdown);
  process.once('SIGTERM', shutdown);
  process.on('exit', () => { shutdown(); });

  return globalMcp.mcpClient;
}

export function isMcpClientConnected(): boolean {
  return globalMcp.mcpClient !== null;
}

export { resetMcpClient };
