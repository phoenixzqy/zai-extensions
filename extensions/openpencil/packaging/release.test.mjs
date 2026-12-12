import assert from 'node:assert/strict';
import { test } from 'node:test';
import { releaseVersion, updateCatalog, validateManifest } from './release.mjs';

const version = '0.1.4';
const host = { min: '0.1.0', maxExclusive: '0.2.0' };
const permissions = ['workspace.read', 'workspace.write', 'gui.embed', 'native.execute', 'agent.skills'];

function manifest(executable) {
  const program = { executable };
  return { schema: 1, id: 'openpencil', version, host, permissions,
    gui: { service: program }, mcp: { headless: program, live: program } };
}

test('release tags must match the package and both lockfile versions', () => {
  const pkg = { version };
  const lock = { version, packages: { '': { version } } };
  assert.equal(releaseVersion('openpencil-v0.1.4', pkg, lock), version);
  assert.throws(() => releaseVersion('openpencil-v00.1.4', pkg, lock), /Expected an openpencil/);
  assert.throws(() => releaseVersion('openpencil-v0.1.5', pkg, lock), /package version/);
  assert.throws(() => releaseVersion('openpencil-v0.1.4', pkg, { ...lock, version: '0.1.3' }), /lockfile version/);
  assert.throws(() => releaseVersion('openpencil-v0.1.4', pkg, { ...lock, packages: { '': { version: '0.1.3' } } }), /root lockfile/);
});

test('manifests must agree with the release version, permissions, and platform executable', () => {
  const windows = manifest('runtime/node.exe');
  const macOS = manifest('runtime/node');
  assert.deepEqual(validateManifest(windows, version, 'windows-amd64'), { host, permissions });
  assert.deepEqual(validateManifest(macOS, version, 'darwin-arm64'), { host, permissions });
  assert.throws(() => validateManifest(windows, version, 'linux-amd64'), /runtime\/node/);
  assert.throws(() => validateManifest(windows, '0.1.5', 'windows-amd64'));
  assert.throws(() => validateManifest({ ...windows, permissions: [...permissions, 'other'] }, version, 'windows-amd64'), /permissions/);
  assert.throws(() => validateManifest({ ...windows, host: { min: '0.2.0', maxExclusive: '0.1.0' } }, version, 'windows-amd64'), /compatibility range/);
});

test('catalog updates preserve existing entries and never overwrite a release', () => {
  const old = { version: '0.1.3', artifacts: { 'linux-amd64': { sha256: 'existing' } } };
  const entry = { id: 'openpencil', releases: [old] };
  const other = { id: 'other', releases: [{ version: '1.0.0' }] };
  const catalog = { schema: 1, extensions: [other, entry] };
  const release = { version, host, permissions, artifacts: { 'darwin-arm64': { sha256: 'new' } } };
  assert.equal(updateCatalog(catalog, release), true);
  assert.deepEqual(catalog.extensions, [other, { id: 'openpencil', releases: [release, old] }]);
  assert.equal(updateCatalog(catalog, structuredClone(release)), false);
  assert.throws(() => updateCatalog(catalog, { ...release, artifacts: {} }), /overwrite/);
});
