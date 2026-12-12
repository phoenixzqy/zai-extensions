import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { createReadStream } from 'node:fs';
import { copyFile, readFile, stat, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

const platforms = ['linux-amd64', 'darwin-arm64', 'windows-amd64'];
const stableVersion = /^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)$/;
const readJSON = async path => JSON.parse(await readFile(path, 'utf8'));

export function releaseVersion(tag, pkg, lock) {
  const version = tag.replace(/^openpencil-v/, '');
  assert.ok(tag === `openpencil-v${version}` && stableVersion.test(version), 'Expected an openpencil-vX.Y.Z tag.');
  assert.equal(pkg.version, version, 'Tag and package version must match.');
  assert.equal(lock.version, version, 'Tag and lockfile version must match.');
  assert.equal(lock.packages[''].version, version, 'Tag and root lockfile package version must match.');
  return version;
}

export function validateManifest(manifest, version, platform) {
  assert.equal(manifest.schema, 1);
  assert.equal(manifest.id, 'openpencil');
  assert.equal(manifest.version, version);
  assert.match(manifest.host.min, stableVersion);
  assert.match(manifest.host.maxExclusive, stableVersion);
  const min = manifest.host.min.split('.').map(BigInt);
  const max = manifest.host.maxExclusive.split('.').map(BigInt);
  const firstDifference = min.findIndex((part, index) => part !== max[index]);
  assert.ok(firstDifference !== -1 && min[firstDifference] < max[firstDifference], 'Invalid compatibility range.');
  const supported = new Set(['workspace.read', 'workspace.write', 'gui.embed', 'native.execute', 'agent.skills']);
  assert.ok(Array.isArray(manifest.permissions), 'Expected an array of permissions.');
  assert.equal(manifest.permissions.length, supported.size, 'Unexpected number of permissions.');
  assert.deepEqual(new Set(manifest.permissions), supported, 'Unexpected OpenPencil permissions.');
  const executable = platform === 'windows-amd64' ? 'runtime/node.exe' : 'runtime/node';
  for (const program of [manifest.gui.service, manifest.mcp.headless, manifest.mcp.live]) {
    assert.equal(program.executable, executable);
  }
  return { host: { min: manifest.host.min, maxExclusive: manifest.host.maxExclusive }, permissions: [...supported] };
}

export function updateCatalog(catalog, release) {
  assert.equal(catalog.schema, 1);
  const entries = catalog.extensions.filter(entry => entry.id === 'openpencil');
  assert.equal(entries.length, 1, 'Expected one OpenPencil catalog entry.');
  const [entry] = entries;
  const previous = entry.releases.find(item => item.version === release.version);
  if (previous) {
    assert.deepEqual(previous, release, 'Refusing to overwrite an existing catalog release.');
    return false;
  }
  entry.releases.unshift(release);
  return true;
}

async function stage(tag, releaseRoot, bundles, output, catalogPath) {
  const version = releaseVersion(tag, await readJSON(new URL('../package.json', import.meta.url)),
    await readJSON(new URL('../package-lock.json', import.meta.url)));
  const catalogText = await readFile(catalogPath, 'utf8');
  const catalog = JSON.parse(catalogText);
  const artifacts = {};
  let metadata;
  for (const platform of platforms) {
    const artifactName = `openpencil-${platform}`;
    const archive = join(bundles, artifactName, `${artifactName}.zip`);
    assert.ok((await stat(archive)).size <= 256 * 1024 * 1024, 'Bundle exceeds the extension size limit.');
    const digest = createHash('sha256');
    for await (const bytes of createReadStream(archive)) digest.update(bytes);
    const sha256 = digest.digest('hex');
    assert.equal((await readFile(`${archive}.sha256`, 'utf8')).trim(), `${sha256}  ${artifactName}.zip`);
    const manifest = JSON.parse(execFileSync('unzip', ['-p', archive, 'extension.json'], { encoding: 'utf8', maxBuffer: 65536 }));
    const fields = validateManifest(manifest, version, platform);
    metadata ??= fields;
    assert.deepEqual(fields, metadata, 'Bundles disagree on compatibility or permissions.');
    const name = `openpencil-${version}-${platform}.zip`;
    await copyFile(archive, join(output, name));
    artifacts[platform] = { url: `${releaseRoot}/${tag}/${name}`, sha256 };
  }
  const changed = updateCatalog(catalog, { version, ...metadata, artifacts });
  await writeFile(join(output, 'catalog.json'), changed ? `${JSON.stringify(catalog, null, 2)}\n` : catalogText);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  assert.equal(process.argv.length, 7, 'Expected <tag> <release-root-url> <bundles> <output> <catalog>.');
  await stage(...process.argv.slice(2));
}
