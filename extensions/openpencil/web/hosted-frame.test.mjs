import assert from 'node:assert/strict';
import { once } from 'node:events';
import { MessageChannel } from 'node:worker_threads';
import { test } from 'node:test';
import { serveEmbedder } from '@open-pencil/embed';
import { startHostedFrame } from './hosted-frame.mjs';

const protocol = 'zai-extension-editor/v1';
const origin = 'https://gui.example.test';

test('one frame accepts one host document and waits for save confirmation', { timeout: 5000 }, async () => {
  const { port1, port2 } = new MessageChannel();
  const started = [];
  let connect;
  let embed;
  let stopped = false;
  let modified = false;
  const parent = {
    postMessage(data, target) {
      assert.deepEqual(data, { protocol, type: 'ready' });
      assert.equal(target, origin);
    }
  };
  const stop = startHostedFrame({
    parent, location: new URL(`${origin}/test/?zai-extension=1`),
    addEventListener(_type, callback) { connect = callback; },
    removeEventListener() {}
  }, {
    startBridge(host, frame, io) {
      embed = serveEmbedder({ origin: host, page: frame.parent, listener: frame, handlers: {
        async open({ file, save }) {
          assert.equal(save, true);
          await io.open(file);
          return {};
        }
      } });
      return () => embed.close();
    },
    async openFile(file) { return { name: file.name, hasUnsavedChanges: () => modified, markDocumentChanged: () => { modified = true; } }; },
    async capture() { return new File(['unsaved design'], 'recovery.fig'); },
    isOpen: () => true,
    startAutomation(store, live) {
      started.push([store.name, live.endpoint]);
      return () => { stopped = true; };
    }
  });

  const send = async message => {
    const reply = once(port2, 'message');
    port2.postMessage({ protocol, ...message });
    return (await reply)[0];
  };
  try {
    connect({ source: parent, origin: 'https://unrelated.example.test', data: { protocol, type: 'connect' }, ports: [port1] });
    assert.equal(embed, undefined);
    const connected = once(port2, 'message');
    connect({ source: parent, origin, data: { protocol, type: 'connect' }, ports: [port1] });
    assert.equal((await connected)[0].type, 'connected');

    const file = new File(['design'], 'panel.fig');
    const open = { type: 'open', id: 1, file };
    assert.equal((await send({ ...open, live: { endpoint: 'wss://unrelated.example.test/', token: 'e'.repeat(64) } })).type, 'open-error');
    const opened = await send({ ...open, live: { endpoint: '/editor/socket', token: 'e'.repeat(64) } });
    assert.equal(opened.type, 'opened', opened.error);
    assert.deepEqual(started, [['panel.fig', 'wss://gui.example.test/editor/socket']]);
    assert.equal((await send({ ...open, id: 2 })).type, 'open-error');

    const keep = async accepted => {
      const request = once(port2, 'message');
      const save = embed.request('save', { file });
      const [message] = await request;
      assert.equal(message.type, 'save');
      assert.equal(await message.file.text(), 'design');
      port2.postMessage({ protocol, type: 'saved', id: message.id, ok: accepted, error: 'conflict' });
      return save;
    };
    await assert.rejects(keep(false), /conflict/);
    await keep(true);
    assert.equal((await send({ type: 'checkpoint', id: 21 })).clean, true);
    modified = true;
    const checkpoint = await send({ type: 'checkpoint', id: 22, freeze: true });
    assert.equal(checkpoint.type, 'checkpointed');
    assert.equal(await checkpoint.file.text(), 'unsaved design');
    assert.equal(modified, true);
    assert.equal(stopped, true);
  } finally {
    stop();
    port2.close();
  }
  assert.equal(stopped, true);
});
