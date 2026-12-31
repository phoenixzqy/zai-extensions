# zai extension catalog

This repository is the reviewed catalog for opt-in extensions to [zai](https://github.com/phoenixzqy/zai-cli). Catalog entries describe releases; browsing the catalog does not download or run extension code. An extension is installed on the zai server that owns the workspace, not in the browser.

`catalog.json` is the versioned catalog. The first release is the [OpenPencil integration](extensions/openpencil/README.md) preview for Linux x64 and a zai build with extension-host schema 1.

## Building extensions

**Build Extensions** checks the full range of each push to `main`. Only changed extension directories that differ from their latest catalog release need packaging. Extension READMEs, catalog edits and workflow-only changes do not trigger packaging. Unchanged extensions keep their published URLs and checksums; no release is republished.

Manual runs default to comparing both directories with their catalog tags. Select `openpencil`, `grill-me`, or `all` to force builds. Tag releases still build the exact tagged source independently. Register new package jobs in the workflow and selector when adding extensions.

## Submitting an extension

Open a pull request with the publisher identity, source repository, requested permissions, compatible zai versions, and the release artifacts. Include verification instructions and describe whether the extension adds GUI file handlers, agent skills, MCP tools, or a server-side process. Changes to a release must use a new version, rather than replacing the artifact for an existing version.

Use the [catalog format](docs/catalog-v1.md) for machine-readable entries and the [package contract](docs/package-v1.md) to implement the extension. Release files must be available over HTTPS and have a published SHA-256 digest. A digest verifies the downloaded bytes against the reviewed catalog; it is not an endorsement of the extension or a substitute for reviewing its source and permissions.

Extensions that distribute third-party software must include its required notices in the shipped artifact and identify the upstream projects in the extension's documentation. Extensions are maintained by their listed publishers unless otherwise stated.
