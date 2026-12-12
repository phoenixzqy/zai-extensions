import { copyFile, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const frame = fileURLToPath(new URL('../web/hosted-frame.mjs', import.meta.url));
const storage = fileURLToPath(new URL('../web/hosted-storage.mjs', import.meta.url));

async function replaceOnce(file, from, to) {
  const contents = await readFile(file, 'utf8');
  const at = contents.indexOf(from);
  if (at === -1 || contents.indexOf(from, at + from.length) !== -1) {
    throw new Error(`OpenPencil host integration no longer matches ${file}. Review the pinned upstream revision.`);
  }
  await writeFile(file, `${contents.slice(0, at)}${to}${contents.slice(at + from.length)}`);
}

export async function integrateHost(source) {
  await copyFile(frame, join(source, 'src', 'views', 'zai-extension-frame.mjs'));
  await copyFile(storage, join(source, 'src', 'zai-extension-storage.mjs'));
  await replaceOnce(join(source, 'src', 'components', 'brand', 'BrandMark.vue'),
    'return `/brand/${sources[variant]}${suffix}.svg`',
    'return `${import.meta.env.BASE_URL}brand/${sources[variant]}${suffix}.svg`');
  await replaceOnce(join(source, 'src', 'app', 'shell', 'support', 'render.ts'),
    "icon.src = '/brand/app-icon.svg'",
    'icon.src = `${import.meta.env.BASE_URL}brand/app-icon.svg`');
  await replaceOnce(join(source, 'src', 'splash', 'style.css'),
    "url('/brand/app-icon.svg')", "url('./brand/app-icon.svg')");
  const main = join(source, 'src', 'main.ts');
  const startup = "import { reportBootFailure, runSupportGate } from '@/app/shell/support/gate'";
  await replaceOnce(main, startup, `${startup}
import { installHostedStorage } from './zai-extension-storage.mjs'`);
  await replaceOnce(main, '  try {\n    // A Cloud server', `  try {
    if (installHostedStorage(window)) await import('fake-indexeddb/auto')
    // A Cloud server`);

  const documentSource = join(source, 'src', 'app', 'document', 'io', 'source', 'actions.ts');
  await replaceOnce(documentSource, '    saveFigFileToStorage,\n    setKeptDocumentSource,', `    snapshotHostedDocument: () => exportFigFile(editor.graph, figExportOptions()),
    saveFigFileToStorage,
    setKeptDocumentSource,`);
  const documentIO = join(source, 'src', 'app', 'document', 'io', 'create.ts');
  await replaceOnce(documentIO, '    saveFigFileCopy: sourceActions.saveFigFileCopy,', `    saveFigFileCopy: sourceActions.saveFigFileCopy,
    snapshotHostedDocument: sourceActions.snapshotHostedDocument,`);
  const storeModules = join(source, 'src', 'app', 'editor', 'session', 'modules.ts');
  await replaceOnce(storeModules, '    saveFigFileCopy: documentIO.saveFigFileCopy,', `    saveFigFileCopy: documentIO.saveFigFileCopy,
    snapshotHostedDocument: documentIO.snapshotHostedDocument,`);
  const updates = join(source, 'src', 'app', 'shell', 'updater', 'web.ts');
  await replaceOnce(updates, 'export function useWebUpdates(): void {', `export function useWebUpdates(): void {
  if (window.parent !== window && new URLSearchParams(location.search).get('zai-extension') === '1') return`);
  const credentials = join(source, 'src', 'app', 'settings', 'credentials', 'app.ts');
  await replaceOnce(credentials, '  if (IS_TAURI) return\n', `  if (IS_TAURI || (window.parent !== window && new URLSearchParams(location.search).get('zai-extension') === '1')) return
`);
  const workspace = join(source, 'src', 'views', 'WorkspaceView.vue');
  const anchor = "import { startEmbedderBridge } from '@/app/document/io/embedder'";
  await replaceOnce(workspace, anchor, `${anchor}
import { connectAutomation } from '@/app/automation/bridge/server'
import { startHostedFrame } from './zai-extension-frame.mjs'`);

  await replaceOnce(workspace, `  stopWebMCP = startWebMCP(getActiveStore)
  await startMCPRuntime(getActiveStore)`, `  if (new URLSearchParams(location.search).get('zai-extension') !== '1' || window.parent === window) {
    stopWebMCP = startWebMCP(getActiveStore)
    await startMCPRuntime(getActiveStore)
  }`);

  await replaceOnce(workspace, '    const embedder = readEmbedderOrigin(window.location.search)', `    const hosted = startHostedFrame(window, {
      startBridge: startEmbedderBridge,
      openFile: openFileInNewTab,
      isOpen: (store: ReturnType<typeof getActiveStore>) => getTabForStore(store) !== undefined,
      capture: async (store: ReturnType<typeof getActiveStore>) => new File(
        [Uint8Array.from(await store.snapshotHostedDocument())], 'recovery.fig', { type: 'application/octet-stream' }
      ),
      startAutomation: (store: ReturnType<typeof getActiveStore>, live: { endpoint: string; token: string }) => {
        const documentId = getTabForStore(store)?.id
        if (!documentId) throw new Error('The hosted editor document is no longer open')
        return connectAutomation(() => store, live.token, live.endpoint, documentId).disconnect
      }
    })
    if (hosted) {
      stopEmbedderBridge = hosted
      return
    }
    const embedder = readEmbedderOrigin(window.location.search)`);

  const automation = join(source, 'src', 'app', 'automation', 'bridge', 'server.ts');
  await replaceOnce(automation, '  automationURL: string\n) {', '  automationURL: string,\n  hostedDocumentId?: string\n) {');
  await replaceOnce(automation, `          const result = await handleAutomationRequest(
            getStore(),
            msg.command,
            msg.args,
            controller.signal
          )`, `          let args = msg.args
          if (hostedDocumentId) {
            const requested = isRecord(args) ? args.document_id : undefined
            if (requested !== undefined && requested !== hostedDocumentId) {
              throw new Error('The requested document is outside this editor session')
            }
            args = { ...(isRecord(args) ? args : {}), document_id: hostedDocumentId }
          }
          let result = await handleAutomationRequest(getStore(), msg.command, args, controller.signal)
          if (hostedDocumentId && msg.command === 'list_documents' && isRecord(result) &&
              isRecord(result.result) && Array.isArray(result.result.documents)) {
            result = {
              ...result,
              result: { documents: result.result.documents.filter(document => isRecord(document) && document.id === hostedDocumentId) }
            }
          }`);

  await replaceOnce(join(source, 'src', 'router.ts'), '  history: createWebHistory(),', `  history: createWebHistory(
    new URLSearchParams(location.search).get('zai-extension') === '1' ? new URL('.', location.href).pathname : undefined
  ),`);

  const recovery = join(source, 'src', 'app', 'document', 'recovery', 'session', 'index.ts');
  await replaceOnce(recovery, 'function sessionLocks(): SessionLocks | undefined {', `function sessionLocks(): SessionLocks | undefined {
  if (typeof window !== 'undefined' && window.parent !== window && new URLSearchParams(location.search).get('zai-extension') === '1') return undefined`);

  const fonts = join(source, 'src', 'app', 'editor', 'fonts', 'browser-fetch.ts');
  await replaceOnce(fonts, '    if (url.origin === origin) return nativeFetch(request)', `    if (url.origin === origin) return nativeFetch(request)
    if (typeof window !== 'undefined' && window.parent !== window && new URLSearchParams(location.search).get('zai-extension') === '1') {
      throw new Error('Remote font downloads are unavailable in the hosted editor')
    }`);

  const compression = join(source, 'packages', 'core', 'src', 'io', 'formats', 'fig', 'export', 'compress.ts');
  await replaceOnce(compression, "  if (typeof Worker !== 'undefined' && IS_BROWSER) return buildInWorker(parts)",
    "  if (typeof Worker !== 'undefined' && IS_BROWSER && globalThis.origin !== 'null') return buildInWorker(parts)");

  await replaceOnce(join(source, 'vite', 'modes.ts'), `    cloudSite: false,
    plugins: () => [openPencilPwaPlugin()]
  },`, `    cloudSite: false,
    plugins: () => [openPencilPwaPlugin({ disable: true })]
  },`);
}
