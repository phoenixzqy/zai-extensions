import { realpath } from 'node:fs/promises';
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { z } from 'zod';
import { designOperation } from './design.mjs';

const root = await realpath(process.cwd());
const server = new McpServer({ name: 'openpencil-headless', version: '0.1.0' });
const file = z.string().min(1).max(2048).describe('Workspace-relative path to an existing .fig');
const id = z.string().min(1).max(100).describe('Layer ID from the design tree');
let pending = Promise.resolve();

function register(name, description, fields, write) {
  server.registerTool(name, { description, inputSchema: { file, ...fields }, annotations: { readOnlyHint: !write } },
    async ({ file: requested, ...args }, { signal }) => {
      const call = pending.then(() => designOperation(root, requested, name, args, signal));
      pending = call.catch(() => {});
      try {
        return { content: [{ type: 'text', text: JSON.stringify(await call) }] };
      } catch (error) {
        return { isError: true, content: [{ type: 'text', text: String(error.message) }] };
      }
    });
}

register('get_page_tree', 'List the editable layers from a design file on disk.', {
  depth: z.number().int().min(1).max(8).optional()
}, false);

register('get_jsx', 'Read an editable node as OpenPencil design JSX.', { id }, false);

register('set_text', 'Change the text of one layer and save the design file.', {
  id, text: z.string().max(65536)
}, true);

register('render', 'Save new or replacement design layers from OpenPencil JSX.', {
  jsx: z.string().min(1).max(131072), parent_id: id.optional(), replace_id: id.optional()
}, true);

await server.connect(new StdioServerTransport());
