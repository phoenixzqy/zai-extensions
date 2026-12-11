# OpenPencil integration for zai

Powered by [OpenPencil](https://github.com/open-pencil/open-pencil), created by Danila Poyarkov and the OpenPencil contributors. This integration is independently maintained and is not endorsed by OpenPencil. It retains the upstream editor's name and branding.

The headless MCP adapter reads and edits workspace `.fig` files using the published OpenPencil CLI. It does not start a GUI server. It exposes a smaller set of tools than the live editor. Run it from the workspace the agent is allowed to edit.

The private live bridge uses the published OpenPencil MCP package. It runs one instance per editor session, listens on an ephemeral loopback port, and gives the browser a different credential from the agent. Closing its standard input shuts it down.

To assemble the upstream editor and skill payload, use Node.js 24 and Bun 1.4.4, then run `npm run build:editor -- <new-output-directory>`. The build verifies the pinned upstream source archive, adds the hosted frame adapter, and includes the upstream license and generated third-party notices. It does not require an OpenPencil checkout or a Cloud backend.

Run `npm ci`, then `npm run build:bundle -- <editor-payload> <verified-node-distribution> <new-archive.zip>` on the target platform. Use the official Node.js v24.21.0 distribution for that platform and verify it against the upstream release checksums before unpacking it. The ZIP includes the Node license, locked runtime dependencies, and a versioned zai extension manifest. Record the emitted SHA-256 for the release catalog.

This source is not an installable release. A release must package the complete extension, including runtime dependencies and notices, and have a verified artifact listed in the [catalog](../../catalog.json).
