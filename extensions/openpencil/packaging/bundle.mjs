import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { createReadStream, createWriteStream } from 'node:fs';
import { lstat, mkdtemp, readFile, readdir, rm, link, copyFile } from 'node:fs/promises';
import { dirname, join, relative, resolve, sep } from 'node:path';
import { pipeline } from 'node:stream/promises';
import { fileURLToPath } from 'node:url';
import { ZipFile } from 'yazl';

const source = fileURLToPath(new URL('../', import.meta.url));
const { version } = JSON.parse(await readFile(join(source, 'package.json'), 'utf8'));
const host = { min: '0.1.0', maxExclusive: '0.2.0' };
const nodePath = process.platform === 'win32' ? 'runtime/node.exe' : 'runtime/node';
const nativeProgram = file => ({ executable: nodePath, packageArgs: [file] });
const platforms = { win32: 'windows', linux: 'linux', darwin: 'darwin' };
const cpu = { x64: 'amd64', arm64: 'arm64' };

const manifest = {
  schema: 1,
  id: 'openpencil',
  version,
  host,
  permissions: ['workspace.read', 'workspace.write', 'gui.embed', 'native.execute', 'agent.skills'],
  files: [
    { suffix: '.fig', mode: 'in-place' },
    { suffix: '.pen', mode: 'save-as' },
    { suffix: '.sketch', mode: 'save-as' }
  ],
  gui: { assets: 'web', entry: 'index.html', service: nativeProgram('live/server.mjs') },
  skills: ['skills/open-pencil/SKILL.md'],
  mcp: { headless: nativeProgram('headless/server.mjs'), live: nativeProgram('live/client.mjs') }
};

async function addTree(archive, directory, prefix) {
  const entries = await readdir(directory, { withFileTypes: true });
  entries.sort((left, right) => left.name < right.name ? -1 : left.name > right.name ? 1 : 0);
  for (const entry of entries) {
    const file = join(directory, entry.name);
    const target = `${prefix}/${entry.name}`;
    if (entry.name === '.bin') continue;
    if (entry.isDirectory()) await addTree(archive, file, target);
    else if (entry.isFile()) archive.addFile(file, target);
    else throw new Error(`Unsupported package path type: ${target}`);
  }
}

async function fileDigest(file) {
  const digest = createHash('sha256');
  for await (const buffer of createReadStream(file)) digest.update(buffer);
  return digest.digest('hex');
}

async function pack(editor, runtime, output) {
  const platform = platforms[process.platform];
  const architecture = cpu[process.arch];
  if (!platform || !architecture) throw new Error('Unsupported publishing platform.');
  if (relative(editor, output).split(sep)[0] !== '..' || relative(runtime, output).split(sep)[0] !== '..') {
    throw new Error('Set an output path outside the editor payload and Node distribution.');
  }
  const bundledNode = join(runtime, process.platform === 'win32' ? 'node.exe' : join('bin', 'node'));
  for (const file of [bundledNode, join(runtime, 'LICENSE'), join(editor, 'web', 'THIRD-PARTY-NOTICES.md'),
    join(editor, 'web', 'index.html'), join(editor, 'skills', 'open-pencil', 'SKILL.md')]) {
    if (!(await lstat(file)).isFile()) throw new Error(`Missing regular package file: ${file}`);
  }
  const version = execFileSync(bundledNode, ['-p', 'process.version + "/" + process.arch'], { encoding: 'utf8' }).trim();
  if (version !== `v24.21.0/${process.arch}`) throw new Error('Supply the official Node.js v24.21.0 distribution for this platform.');
  const packageManager = process.env.npm_execpath;
  if (!packageManager) throw new Error('Run via npm run build:bundle.');
  const scratch = await mkdtemp(join(dirname(output), '.zop-bundle-'));
  try {
    for (const file of ['package.json', 'package-lock.json']) await copyFile(join(source, file), join(scratch, file));
    execFileSync(process.execPath, [packageManager, 'ci', '--omit=dev', '--ignore-scripts', '--no-audit', '--no-fund'], { cwd: scratch, stdio: 'inherit' });
    const archive = new ZipFile();
    const staging = join(scratch, 'release.zip');
    const written = pipeline(archive.outputStream, createWriteStream(staging, { flags: 'wx' }));
    try {
      await addTree(archive, join(editor, 'web'), 'web');
      await addTree(archive, join(editor, 'skills'), 'skills');
      await addTree(archive, join(editor, 'licenses'), 'licenses');
      await addTree(archive, join(scratch, 'node_modules'), 'node_modules');
      archive.addFile(bundledNode, nodePath, { mode: 0o100755 });
      archive.addFile(join(runtime, 'LICENSE'), 'licenses/Node-LICENSE.txt');
      archive.addFile(join(editor, 'OPENPENCIL_SOURCE.txt'), 'OPENPENCIL_SOURCE.txt');
      for (const file of ['headless/server.mjs', 'headless/design.mjs', 'live/server.mjs', 'live/client.mjs', 'README.md']) {
        archive.addFile(join(source, file), file);
      }
      archive.addBuffer(Buffer.from(`${JSON.stringify(manifest, null, 2)}\n`), 'extension.json');
      archive.end();
      await written;
    } catch (error) {
      archive.outputStream.destroy();
      await written.catch(() => {});
      throw error;
    }
    if ((await lstat(staging)).size > 256 * 1024 * 1024) throw new Error('Extension archive exceeds 256 MiB.');
    const sha256 = await fileDigest(staging);
    await link(staging, output);
    console.log(JSON.stringify({ platform: `${platform}-${architecture}`, version: manifest.version, host, permissions: manifest.permissions, sha256 }));
  } finally {
    await rm(scratch, { recursive: true, force: true });
  }
}

if (process.argv.length !== 5) throw new Error('Usage: npm run build:bundle -- <editor-payload> <verified-node-distribution> <new-archive.zip>');
await pack(...process.argv.slice(2).map(item => resolve(item)));
