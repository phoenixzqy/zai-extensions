import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js';
import { Server } from '@modelcontextprotocol/sdk/server/index.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { CallToolRequestSchema, ListToolsRequestSchema } from '@modelcontextprotocol/sdk/types.js';

const portText = process.env.ZAI_EXTENSION_LIVE_PORT;
const port = Number(portText);
const clientToken = process.env.ZAI_EXTENSION_LIVE_CLIENT_TOKEN;
if (!portText || !/^\d{1,5}$/.test(portText) || port < 1 || port > 65535 || !clientToken || !/^[a-f0-9]{64}$/.test(clientToken)) {
  throw new Error('No live editor session is selected. Open the document in the GUI to use its live tools.');
}

const client = new Client({ name: 'openpencil-live', version: '0.1.0' });
const transport = new StreamableHTTPClientTransport(new URL(`http://127.0.0.1:${port}/mcp`), {
  requestInit: { headers: { authorization: `Bearer ${clientToken}` } }
});
await client.connect(transport, { timeout: 5000 });

const server = new Server({ name: 'openpencil-live', version: '0.1.0' }, { capabilities: { tools: {} } });
server.setRequestHandler(ListToolsRequestSchema, (request, { signal }) => client.listTools(request.params, { signal }));
server.setRequestHandler(CallToolRequestSchema, (request, { signal }) => client.callTool(request.params, undefined, { signal }));

let closed = false;
async function close() {
  if (closed) return;
  closed = true;
  await Promise.allSettled([transport.terminateSession(), server.close()]);
  await client.close();
}
server.onclose = () => { void close(); };
process.stdin.once('end', () => { void close(); });
process.once('SIGINT', () => { void close(); });
process.once('SIGTERM', () => { void close(); });
await server.connect(new StdioServerTransport());
