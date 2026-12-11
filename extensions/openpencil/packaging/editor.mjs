import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { createWriteStream } from 'node:fs';
import { cp, mkdir, mkdtemp, rename, rm, stat, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { Readable, Transform } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import { integrateHost } from './integrate-host.mjs';

const revision = '921437e1ed63266cf2f09513ab9e39b39fb74ef8';
const sha256 = '6c184cc90c50e5f4c6b3bd5c282fe9fe3dba92ed19dc564405735a77948206cf';
const bunVersion = '1.4.4';

async function sourceArchive(destination) {
  const url = `https://codeload.github.com/open-pencil/open-pencil/tar.gz/${revision}`;
  const response = await fetch(url, { signal: AbortSignal.timeout(120000), redirect: 'error' });
  if (!response.ok || !response.body) throw new Error(`Could not download OpenPencil source (HTTP ${response.status}).`);
  const digest = createHash('sha256');
  let bytes = 0;
  await pipeline(Readable.fromWeb(response.body), new Transform({
    transform(chunk, _encoding, done) {
      bytes += chunk.length;
      if (bytes > 128 * 1024 * 1024) return done(new Error('OpenPencil source archive exceeded 128 MiB.'));
      digest.update(chunk);
      return done(null, chunk);
    }
  }), createWriteStream(destination, { flags: 'wx' }));
  if (digest.digest('hex') !== sha256) throw new Error('OpenPencil source archive failed its SHA-256 check.');
}

async function exists(file) {
  try {
    await stat(file);
    return true;
  } catch (error) {
    if (error.code === 'ENOENT') return false;
    throw error;
  }
}

async function build(output) {
  if (await exists(output)) throw new Error(`Output already exists: ${output}`);
  const bun = execFileSync('bun', ['--version'], { encoding: 'utf8' }).trim();
  if (bun !== bunVersion) throw new Error(`OpenPencil requires Bun ${bunVersion}, found ${bun}.`);
  const scratch = await mkdtemp(join(tmpdir(), 'zop-build-'));
  try {
    const archive = join(scratch, 'source.tar.gz');
    await sourceArchive(archive);
    const source = join(scratch, 'source');
    await mkdir(source);
    execFileSync('tar', ['-xf', archive, '--strip-components', '1', '-C', source], { stdio: 'inherit' });
    await integrateHost(source);
    const env = Object.fromEntries(Object.entries(process.env).filter(([key]) =>
      /^(PATH|HOME|USERPROFILE|APPDATA|LOCALAPPDATA|SYSTEMROOT|WINDIR|COMSPEC|PATHEXT|TMPDIR|TEMP|TMP|RUSTUP_HOME|CARGO_HOME)$/i.test(key)));
    Object.assign(env, { CI: '1', VITE_OPENPENCIL_CLOUD: 'off', VITE_OPENPENCIL_FEEDBACK: 'off' });
    const options = { cwd: source, env, stdio: 'inherit' };
    execFileSync('bun', ['install', '--frozen-lockfile'], options);
    execFileSync('bun', ['run', 'build:packages'], options);
    execFileSync(process.execPath, ['node_modules/vite/bin/vite.js', 'build', '--base', './'], options);

    const web = join(source, 'dist');
    for (const required of ['index.html', 'THIRD-PARTY-NOTICES.md']) {
      if (!(await stat(join(web, required))).size) throw new Error(`Build did not supply ${required}.`);
    }
    const staging = await mkdtemp(join(dirname(output), '.zop-output-'));
    try {
      await cp(web, join(staging, 'web'), { recursive: true });
      await cp(join(source, 'skills', 'open-pencil'), join(staging, 'skills', 'open-pencil'), { recursive: true });
      await mkdir(join(staging, 'licenses'));
      await cp(join(source, 'LICENSE'), join(staging, 'licenses', 'OpenPencil-MIT.txt'));
      await writeFile(join(staging, 'OPENPENCIL_SOURCE.txt'), `https://github.com/open-pencil/open-pencil/tree/${revision}\n`);
      await rename(staging, output);
    } finally {
      await rm(staging, { recursive: true, force: true });
    }
  } finally {
    await rm(scratch, { recursive: true, force: true });
  }
}

if (process.argv.length !== 3) throw new Error('Usage: npm run build:editor -- <new-output-directory>');
await build(resolve(process.argv[2]));
