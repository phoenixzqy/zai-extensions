import { execFile } from 'node:child_process';
import { createHash } from 'node:crypto';
import { createReadStream } from 'node:fs';
import { chmod, lstat, mkdtemp, realpath, rename, rm } from 'node:fs/promises';
import { dirname, isAbsolute, join, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const cli = fileURLToPath(new URL('./bin/openpencil.js', import.meta.resolve('@open-pencil/cli/package.json')));
const maxFileBytes = 128 * 1024 * 1024;
const operations = new Map([
  ['get_page_tree', false],
  ['get_jsx', false],
  ['set_text', true],
  ['render', true]
]);

export async function designFile(root, requested) {
  if (!requested || isAbsolute(requested) || /^[a-z]:/i.test(requested) || !/\.fig$/i.test(requested)) {
    throw new Error('Use a workspace-relative .fig path.');
  }
  const file = resolve(root, requested);
  const checked = relative(root, file);
  if (!checked || checked === '..' || checked.startsWith(`..${sep}`) || isAbsolute(checked) || await realpath(file) !== file) {
    throw new Error('Use an existing .fig inside this workspace, without symbolic links.');
  }
  const info = await lstat(file);
  if (!info.isFile() || info.size > maxFileBytes) throw new Error('Not a regular .fig file of at most 128 MiB.');
  return { file, mode: info.mode & 0o777 };
}

async function checksum(file) {
  const hash = createHash('sha256');
  let total = 0;
  for await (const chunk of createReadStream(file)) {
    total += chunk.byteLength;
    if (total > maxFileBytes) throw new Error('Design exceeds 128 MiB.');
    hash.update(chunk);
  }
  return hash.digest('hex');
}

async function openpencil(args, input, cwd, signal) {
  return new Promise((resolveResult, reject) => {
    const child = execFile(process.execPath, [cli, ...args], {
      cwd, timeout: 60000, maxBuffer: 8 * 1024 * 1024, windowsHide: true, signal,
      env: { ...process.env, NO_COLOR: '1' }
    }, (error, stdout) => {
      if (error) {
        reject(new Error('OpenPencil could not complete the design operation. Check the file, layer ID and arguments.'));
        return;
      }
      try {
        resolveResult(JSON.parse(stdout));
      } catch {
        reject(new Error('OpenPencil returned an invalid tool result.'));
      }
    });
    child.stdin.on('error', () => {});
    child.stdin.end(JSON.stringify(input));
  });
}

export async function designOperation(root, requested, operation, input, signal) {
  if (!operations.has(operation)) throw new Error('This operation is not available headlessly.');
  const { file, mode } = await designFile(root, requested);
  const args = ['tool', 'call', operation, file, '--args-file', '-', '--json'];
  if (!operations.get(operation)) {
    return openpencil(args, input, root, signal);
  }
  const before = await checksum(file);
  const scratch = await mkdtemp(join(dirname(file), '.zai-design-'));
  try {
    const output = join(scratch, 'result.fig');
    const result = await openpencil([...args, '--output', output], input, root, signal);
    if (result?.error) throw new Error(String(result.error));
    const current = await designFile(root, requested);
    if (await checksum(current.file) !== before) throw new Error('Design changed on disk while editing. No edit was saved.');
    signal?.throwIfAborted();
    await chmod(output, mode);
    await rename(output, file);
    return result;
  } finally {
    await rm(scratch, { recursive: true, force: true });
  }
}
