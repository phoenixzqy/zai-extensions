import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtemp, readdir, realpath, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { test } from 'node:test';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js';

const cli = fileURLToPath(new URL('./bin/openpencil.js', import.meta.resolve('@open-pencil/cli/package.json')));
const server = fileURLToPath(new URL('./server.mjs', import.meta.url));

function findText(tree, value) {
  if (!tree || typeof tree !== 'object') return undefined;
  if (tree.type === 'TEXT' && tree.text === value) return tree;
  for (const child of Object.values(tree)) {
    const found = findText(child, value);
    if (found) return found;
  }
}

test('MCP edits a real .fig without any editor server', { timeout: 90000 }, async () => {
  const root = await mkdtemp(join(await realpath(tmpdir()), 'zai-extension-mcp-'));
  const client = new Client({ name: 'integration-test', version: '1.0.0' });
  try {
    const html = join(root, 'test.html');
    await writeFile(html, '<p>Original title</p>');
    execFileSync(process.execPath, [cli, 'import', html, '--output', join(root, 'test.fig')], { cwd: root, timeout: 60000 });
    await client.connect(new StdioClientTransport({ command: process.execPath, args: [server], cwd: root, stderr: 'inherit' }));
    const callTree = () => client.callTool({ name: 'get_page_tree', arguments: { file: 'test.fig', depth: 8 } });
    const before = await callTree();
    assert.ok(!before.isError, JSON.stringify(before.content));
    const node = findText(JSON.parse(before.content[0].text), 'Original title');
    assert.ok(node?.id, JSON.stringify(before.content));
    const outside = await client.callTool({ name: 'set_text', arguments: { file: '../test.fig', id: node.id, text: 'Wrong target' } });
    assert.equal(outside.isError, true);
    const edit = await client.callTool({ name: 'set_text', arguments: { file: 'test.fig', id: node.id, text: 'Saved title' } });
    assert.ok(!edit.isError, JSON.stringify(edit.content));
    const after = await callTree();
    assert.ok(!after.isError, JSON.stringify(after.content));
    assert.equal(findText(JSON.parse(after.content[0].text), 'Saved title')?.id, node.id);
    assert.deepEqual((await readdir(root)).sort(), ['test.fig', 'test.html']);
  } finally {
    await client.close().finally(() => rm(root, { recursive: true, force: true }));
  }
});
