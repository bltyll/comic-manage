// Test importing the exact way mcp-client.ts does it
import { Client } from '@modelcontextprotocol/sdk/client';
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js';

console.log('Client:', !!Client);
console.log('StdioClientTransport:', !!StdioClientTransport);