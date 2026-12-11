# Extension package schema 1

Each artifact is a ZIP containing `extension.json` at its root. The manifest's `schema`, `id`, `version`, `host`, and `permissions` must match the approved catalog release. Use package-relative POSIX filenames. Packages cannot contain links, special files, traversal, or case-colliding paths. The current host caps the archive at 256 MiB, expanded contents at 768 MiB, and file entries at 32,768.

## Capabilities

- `files` lists rules with a lowercase `suffix` (including the dot) and `mode`: `in-place` edits use the server's file revision, while `save-as` imports must name a new file handled by the same extension in `in-place` mode. Both modes require `workspace.read` and `workspace.write`.
- `gui` needs `gui.embed` and names an `assets` directory and an `entry` relative to that directory. Use relative asset URLs and do not depend on a service worker, same-origin cookies, or persistent browser storage.
- `skills` is a list of paths to `SKILL.md` files, each in its own directory, requiring `agent.skills`. References within a skill's directory are included when the host provisions the skill.
- `mcp` can declare `headless` and `live` programs. `gui.service` is an optional live bridge; `mcp.live` requires that bridge. Each program declares a package-relative `executable`, optional `packageArgs` for paths resolved inside the package, and optional literal `args`. Programs run without shell expansion in the selected workspace. They require `native.execute`, which is not an operating-system sandbox.

## Hosted editor

The host makes the asset tree available under a short-lived URL on the active GUI origin and gives the frame an opaque origin (`sandbox="allow-scripts"`). The frame should use the `zai-extension=1` query flag to activate its embedding code. Restrict its initial connection to its parent window and the GUI origin. Each protocol message has `protocol: "zai-extension-editor/v1"`.

1. The frame sends `ready` to its parent. The parent replies with `connect` and transfers one `MessagePort`. Continue only on that port; the frame acknowledges with `connected`.
2. The parent sends `open` with an `id`, a browser `File` and optional `live` object containing `endpoint` and `token`. The frame opens one document, binds live requests to it, and replies with `opened` or `open-error` and the matching `id`. The live endpoint must use the current GUI host, never a hard-coded local port.
3. The frame sends `dirty` with a boolean `dirty` when unsaved state changes. To save, it sends `save` with an `id` and `File`. The host persists the file (or asks for Save As) and replies with `saved`, the matching `id`, and `ok` or an `error`. Keep the buffer dirty on conflict, cancellation, or disconnect. Do not retry a save automatically when its result is unknown.

For reconnect recovery, the frame can advertise `recovery: true` in `connected`. The host sends `checkpoint` with an `id` and `freeze: true` before retiring the workspace. Stop accepting live agent edits, then reply with `checkpointed` and the matching `id`, either with the unsaved design as a `File` or with `clean: true` if there is nothing to recover. This must not save the document or clear its dirty flag. Return `checkpoint-error` with the matching `id` and an `error` if a copy cannot be produced. When the host reopens a checkpoint, it sends `restore: true` in `open`; keep that document dirty and use the host's acknowledged save path as normal. Checkpoints stay in browser memory and keep the original file revision for conflict checks.

## Bridge lifecycle

The host starts one private `gui.service` for an editor session and passes `ZAI_EXTENSION_APP_TOKEN`. The service binds to loopback and writes a single readiness line with `version: 1`, `port`, and a separate `clientToken` (64 hexadecimal digits). The sandbox only receives the app token; owner-only MCP credentials stay on the workspace server. Shut down when stdin closes, including on editor close or GUI shutdown.

The GUI's agent launch binds `mcp.live` to a specific editor session and passes `ZAI_EXTENSION_LIVE_PORT` and `ZAI_EXTENSION_LIVE_CLIENT_TOKEN`. A disconnected session must fail closed instead of redirecting to a different design or writing to disk. A headless launch receives neither credential and cannot require a GUI server.
