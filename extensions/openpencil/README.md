# OpenPencil integration for zai

Powered by [OpenPencil](https://github.com/open-pencil/open-pencil), created by Danila Poyarkov and the OpenPencil contributors. This integration is independently maintained and is not endorsed by OpenPencil. It retains the upstream editor's name and branding.

The headless MCP adapter reads and edits workspace `.fig` files using the published OpenPencil CLI. It does not start a GUI server. It exposes a smaller set of tools than the live editor. Run it from the workspace the agent is allowed to edit.

This source is not an installable release. A release must package a pinned upstream web editor build, include upstream and dependency notices, and have a verified artifact listed in the [catalog](../../catalog.json).
