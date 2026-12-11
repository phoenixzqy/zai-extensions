import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { once } from 'node:events';
import { mkdtemp, readdir, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createInterface } from 'node:readline';
import { fileURLToPath } from 'node:url';
import { test } from 'node:test';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js';

const executable = fileURLToPath(new URL('./server.mjs', import.meta.url));
const agentExecutable = fileURLToPath(new URL('./client.mjs', import.meta.url));

function startBridge(scratch, signal) {
  const appToken = randomBytes(32).toString('hex');
  const child = spawn(process.execPath, [executable], {
    env: { ...process.env, TMPDIR: scratch, TMP: scratch, TEMP: scratch, ZAI_EXTENSION_APP_TOKEN: appToken },
    stdio: ['pipe', 'pipe', 'inherit'],
    windowsHide: true
  });
  const lines = createInterface({ input: child.stdout });
  const closed = once(child, 'close');
  const ready = Promise.race([
    once(lines, 'line', { signal }).then(([line]) => ({ ...JSON.parse(line), appToken })),
    closed.then(([code]) => { throw new Error(`Bridge exited before readiness: ${code}`); })
  ]);
  return { ready, close: () => { child.stdin.end(); return closed; } };
}

test('live bridges have separate scoped credentials and clean up on stdin close', { timeout: 30000 }, async ({ signal }) => {
  const scratch = await mkdtemp(join(tmpdir(), 'zai-extension-bridge-test-'));
  const bridges = [startBridge(scratch, signal), startBridge(scratch, signal)];
  try {
    const [first, second] = await Promise.all(bridges.map(bridge => bridge.ready));
    assert.notEqual(first.port, second.port);
    assert.notEqual(first.clientToken, second.clientToken);
    const request = (port, path, token, body) => fetch(`http://127.0.0.1:${port}${path}`, {
      method: 'POST', headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json' },
      body: JSON.stringify(body), signal
    });
    const blockedRPC = await request(first.port, '/rpc', first.clientToken, {});
    assert.equal(blockedRPC.status, 403);
    const editorIsNotClient = await request(first.port, '/mcp', first.appToken, {});
    assert.equal(editorIsNotClient.status, 403);
    const wrongBridge = await request(second.port, '/mcp', first.clientToken, {});
    assert.equal(wrongBridge.status, 401);
    const agent = new Client({ name: 'live-extension-test', version: '1.0.0' });
    try {
      await agent.connect(new StdioClientTransport({
        command: process.execPath, args: [agentExecutable], stderr: 'inherit',
        env: { ZAI_EXTENSION_LIVE_PORT: String(first.port), ZAI_EXTENSION_LIVE_CLIENT_TOKEN: first.clientToken }
      }));
      const { tools } = await agent.listTools(undefined, { signal });
      assert.ok(tools.some(tool => tool.name === 'get_page_tree'));
      for (const blocked of ['eval', 'create_document', 'open_document', 'close_document', 'update_settings']) {
        assert.ok(!tools.some(tool => tool.name === blocked), `${blocked} leaked into the agent connection`);
      }
    } finally {
      await agent.close();
    }
  } finally {
    try {
      for (const [code] of await Promise.all(bridges.map(bridge => bridge.close()))) assert.equal(code, 0);
      assert.deepEqual(await readdir(scratch), []);
    } finally {
      await rm(scratch, { recursive: true, force: true });
    }
  }
});
