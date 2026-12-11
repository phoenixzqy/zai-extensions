import { randomBytes } from 'node:crypto';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const appToken = process.env.ZAI_EXTENSION_APP_TOKEN;
if (!appToken || !/^[a-f0-9]{64}$/.test(appToken)) throw new Error('Missing editor session token.');

const runtime = await mkdtemp(join(tmpdir(), 'zop-'));
let handle;
let closing;

function close() {
  closing ??= (async () => {
    try {
      await handle?.close();
    } finally {
      await rm(runtime, { recursive: true, force: true });
    }
  })();
  return closing;
}

async function shutdown() {
  process.stdin.pause();
  try {
    await close();
  } catch {
    process.exitCode = 1;
    process.stderr.write('Could not shut down the editor bridge cleanly.\n');
  }
}

try {
  process.env.OPENPENCIL_MCP_DISCOVERY_PATH = join(runtime, 'mcp.json');
  const { startServer } = await import('@open-pencil/mcp');
  const { readDiscoveryFile } = await import('@open-pencil/mcp/discovery');
  handle = await startServer({
    withTcp: true,
    httpPort: 0,
    socketPath: join(runtime, 'mcp.sock'),
    authToken: randomBytes(32).toString('hex'),
    appToken,
    tokenlessClients: false,
    mcpRoot: null,
    enableEval: false,
    disabledTools: ['create_document', 'open_document', 'close_document', 'activate_document', 'get_settings', 'update_settings', 'import_web_page'],
    appWaitTimeoutMs: 2000
  });
  const discovery = await readDiscoveryFile(0);
  if (!handle.httpPort || !discovery?.clientToken) throw new Error('Bridge failed to publish scoped access.');
  process.stdout.write(`${JSON.stringify({ version: 1, port: handle.httpPort, clientToken: discovery.clientToken })}\n`);
  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
  process.stdin.once('end', shutdown);
  process.stdin.resume();
} catch (error) {
  await close();
  throw error;
}
