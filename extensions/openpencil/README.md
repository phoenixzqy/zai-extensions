# OpenPencil integration for zai

Powered by [OpenPencil](https://github.com/open-pencil/open-pencil), created by Danila Poyarkov and the OpenPencil contributors. This integration is independently maintained and is not endorsed by OpenPencil. It retains the upstream editor's name and branding.

The headless MCP adapter reads and edits workspace `.fig` files using the published OpenPencil CLI. It does not start a GUI server. It exposes a smaller set of tools than the live editor. Run it from the workspace the agent is allowed to edit.

The private live bridge uses the published OpenPencil MCP package. It runs one instance per editor session, listens on an ephemeral loopback port, and gives the browser a different credential from the agent. Closing its standard input shuts it down.

To assemble the upstream editor and skill payload, use Node.js 24 and Bun 1.4.4, then run `npm run build:editor -- <new-output-directory>`. The build verifies the pinned upstream source archive, adds the hosted frame adapter, and includes the upstream license and generated third-party notices. It does not require an OpenPencil checkout or a Cloud backend.

Run `npm ci`, then `npm run build:bundle -- <editor-payload> <verified-node-distribution> <new-archive.zip>` on the target platform. Use the official Node.js v24.21.0 distribution for that platform and verify it against the upstream release checksums before unpacking it. The ZIP includes the Node license, locked runtime dependencies, and a versioned zai extension manifest. Record the emitted SHA-256 for the release catalog.

The **Build Extensions** workflow calls **Package OpenPencil** for OpenPencil changes. Select `openpencil` when dispatching a manual rebuild. It builds the shared editor once, then packages and smoke-tests the Linux x64, macOS Apple Silicon, and Windows x64 ZIPs on native runners. Download each ZIP and its SHA-256 file from the run's **Artifacts** section within seven days. These CI artifacts are not published releases.

To release, land the matching version in `package.json` and `package-lock.json` on `main`, then push an `openpencil-vX.Y.Z` tag for that commit. **Release OpenPencil** builds and tests the tagged source on all three platforms, publishes a GitHub prerelease, and verifies the public downloads before pushing a catalog-only commit to `catalog/openpencil-vX.Y.Z`. Open the pull request from the link in the workflow summary. The packages become installable after the catalog PR merges. If publishing succeeded but the catalog step failed, rerun only failed jobs so the original verified build artifacts are reused.

## Install the preview

OpenPencil is a preview for zai with extension-host schema 1. Check the catalog for platforms supported by each published release. In zai, use **Settings → Extensions → Browse catalog**, or run `zai extension install openpencil` on the workspace server to review the release before approving its checksum. For an existing installation, use **Update** in the catalog or run `zai extension update openpencil`. Open a design in the GUI before launching a managed Codex session that should edit it live. A new TUI Codex session uses the headless tools without a GUI. Save and close design tabs before disabling or updating the extension.

The [release artifacts](https://github.com/phoenixzqy/zai-extensions/releases) include the complete bundles and upstream notices. The [catalog](../../catalog.json) records the published versions, verified artifacts, and compatibility. Use locally bundled fonts if your design must be editable without network font access. With a zai build that supports editor checkpoints, unsaved designs survive a GUI reconnect in the same browser tab and retain the original revision for conflict checks. Recovery data, hosted preferences, and browser storage are not persistent across a full page reload.
