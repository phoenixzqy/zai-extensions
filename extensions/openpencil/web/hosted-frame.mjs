import { connectOpenPencil } from '@open-pencil/embed';

const protocol = 'zai-extension-editor/v1';
const timeout = 30000;

function localEmbed(origin) {
  const inbox = [new Set(), new Set()];
  const listeners = inbox.map(items => ({
    addEventListener(_type, listen) { items.add(listen); },
    removeEventListener(_type, listen) { items.delete(listen); }
  }));
  const peers = inbox.map((items, index) => ({
    postMessage(data, target) {
      if (target !== origin) return;
      queueMicrotask(() => {
        for (const listener of items) listener({ data, origin, source: peers[1 - index] });
      });
    }
  }));
  return { frame: { parent: peers[1], ...listeners[0] }, page: { contentWindow: peers[0], src: origin }, listener: listeners[1] };
}

function safeLive(config, location) {
  if (!config) return undefined;
  if (typeof config.endpoint !== 'string' || typeof config.token !== 'string' || !/^[a-f0-9]{64}$/.test(config.token)) {
    throw new Error('Invalid editor bridge configuration.');
  }
  const expectedProtocol = location.protocol === 'https:' ? 'wss:' : 'ws:';
  const base = new URL(location.href);
  base.protocol = expectedProtocol;
  const endpoint = new URL(config.endpoint, base);
  if (endpoint.protocol !== expectedProtocol || endpoint.host !== location.host || endpoint.username || endpoint.password || endpoint.hash) {
    throw new Error('The editor bridge must use the GUI server.');
  }
  return { endpoint: endpoint.href, token: config.token };
}

export function startHostedFrame(view, adapter) {
  if (view.parent === view || new URL(view.location.href).searchParams.get('zai-extension') !== '1') return undefined;
  const origin = view.location.origin;
  let connection;
  let stopped = false;
  function connect(event) {
    if (stopped || connection || event.source !== view.parent || event.origin !== origin ||
      event.data?.protocol !== protocol || event.data.type !== 'connect' || event.ports.length !== 1) return;
    connection = startChannel(event.ports[0], origin, view.location, adapter);
    view.removeEventListener('message', connect);
  }
  view.addEventListener('message', connect);
  view.parent.postMessage({ protocol, type: 'ready' }, origin);
  return () => {
    stopped = true;
    view.removeEventListener('message', connect);
    connection?.();
  };
}

function startChannel(port, origin, location, { startBridge, openFile, isOpen, startAutomation, capture }) {
  const controller = new AbortController();
  const pipe = localEmbed(origin);
  let opened;
  let opening = false;
  let frozen = false;
  let currentSave;
  let stopAutomation;
  let sequence = 0;
  const send = message => port.postMessage({ protocol, ...message });
  const keep = ({ file }) => {
    if (currentSave) throw new Error('A save is already awaiting confirmation.');
    return new Promise((resolve, reject) => {
      const id = ++sequence;
      function settle(error) {
        clearTimeout(timer);
        currentSave = undefined;
        if (error) reject(new Error(error));
        else resolve({});
      }
      const timer = setTimeout(() => settle('zai did not confirm the save. Your changes remain unsaved.'), timeout);
      currentSave = { id, settle };
      send({ type: 'save', id, file });
    });
  };
  const stopBridge = startBridge(origin, pipe.frame, {
    async open(file) {
      const store = await openFile(file);
      opened = store;
      return store;
    },
    isOpen
  });
  const editor = connectOpenPencil(pipe.page, { save: keep, signal: controller.signal, listener: pipe.listener });
  void editor.then(handle => {
    handle.on('edited', ({ edited }) => send({ type: 'dirty', dirty: edited }));
    send({ type: 'connected', recovery: !!capture });
  }).catch(() => {});

  port.onmessage = async ({ data }) => {
    if (!data || data.protocol !== protocol) return;
    if (data.type === 'saved' && currentSave?.id === data.id) {
      currentSave.settle(data.ok === true ? undefined : String(data.error || 'zai did not save the file.').slice(0, 512));
    }
    if (data.type === 'checkpoint' && Number.isSafeInteger(data.id) && capture && opened && isOpen(opened)) {
      try {
        if (data.freeze && !frozen) {
          frozen = true;
          stopAutomation?.();
          stopAutomation = undefined;
        }
        const dirty = opened.hasUnsavedChanges();
        send({ type: 'checkpointed', id: data.id, clean: !dirty, file: dirty ? await capture(opened) : undefined });
      } catch (error) {
        send({ type: 'checkpoint-error', id: data.id, error: String(error.message).slice(0, 512) });
      }
      return;
    }
    if (data.type !== 'open' || !Number.isSafeInteger(data.id)) return;
    if (opening || opened || !(data.file instanceof File)) {
      send({ type: 'open-error', id: data.id, error: 'This editor opens one document per session.' });
      return;
    }
    opening = true;
    try {
      const live = safeLive(data.live, location);
      await (await editor).open(data.file, { save: true });
      if (data.restore === true) opened?.markDocumentChanged();
      if (live && !controller.signal.aborted) stopAutomation = startAutomation(opened, live);
      send({ type: 'opened', id: data.id });
    } catch (error) {
      send({ type: 'open-error', id: data.id, error: String(error.message).slice(0, 512) });
    } finally {
      opening = false;
    }
  };
  port.start();
  return () => {
    controller.abort();
    currentSave?.settle('The zai editor connection closed before saving.');
    stopAutomation?.();
    stopBridge();
    port.close();
  };
}
