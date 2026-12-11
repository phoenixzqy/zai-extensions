import assert from 'node:assert/strict';
import { test } from 'node:test';
import { installHostedStorage } from './hosted-storage.mjs';

test('hosted editor preferences are private to the frame', () => {
  const frame = () => ({ parent: {}, location: new URL('https://gui.test/frame/?zai-extension=1') });
  const first = frame();
  const second = frame();
  installHostedStorage(first);
  installHostedStorage(second);
  first.localStorage.setItem('appearance', 'dark');
  assert.equal(first.localStorage.length, 2);
  assert.equal(first.localStorage.key(1), 'appearance');
  assert.equal(first.localStorage.getItem('appearance'), 'dark');
  assert.equal(first.sessionStorage.getItem('appearance'), null);
  assert.equal(second.localStorage.getItem('appearance'), null);
  first.localStorage.removeItem('appearance');
  assert.equal(first.localStorage.length, 1);
  assert.equal(first.localStorage.getItem('open-pencil:credential-persistence'), 'session');
});

test('ordinary editor pages do not get hosted storage', () => {
  const standalone = { location: new URL('https://gui.test/frame/?zai-extension=1') };
  standalone.parent = standalone;
  installHostedStorage(standalone);
  assert.equal(standalone.localStorage, undefined);
});
