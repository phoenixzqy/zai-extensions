# zai extensions contributor guide

## Code and contracts

- `catalog.json` lists published extension releases. Read [the catalog schema](docs/catalog-v1.md) and [the package and editor protocols](docs/package-v1.md) before changing catalog entries, manifests, or host integration.
- Keep each extension's implementation, tests, and packaging under `extensions/<id>/`. Use that extension's README for its pinned toolchain and build commands. Keep extension-specific behavior here rather than putting it in the generic zai host.
- Keep patches to pinned upstream sources narrow, and make them fail if the expected source changes. Keep upstream revisions, checksums, lockfiles, licenses, and third-party notices in sync when changing dependencies.
- Test hosted assets under a nested URL in the opaque-origin iframe. Use relative URLs instead of weakening the host's sandbox or CSP. Preserve explicit save acknowledgement and the separation between workspace-scoped live tools and headless tools.
- Run the changed extension's tests and build its actual artifacts for the affected platforms. Smoke-test changed behavior in the packaged extension, not only in the standalone upstream app. For OpenPencil, run `npm ci`, `npm test`, `npm run build:editor`, and `npm run build:bundle` with the inputs described in its README.

## Releases

A source change does not update installed extensions. Whenever an extension's shipped contents change, bump that extension's semantic version as part of the same change, even if an earlier version bump has not yet been released. Update the manifest and any package metadata, lockfiles, checks, and release instructions that pin the version together. Documentation-only changes outside the package do not require a bump. Plan the release as part of the task; if you only deliver source, explicitly report that clients cannot update yet.

1. Pick a new semantic version and update the package version and lockfile together. Build from the exact source commit that the release tag will reference.
2. Build and verify a new versioned ZIP for each platform you intend to list. Check the manifest, permissions, host compatibility, platform, and SHA-256. Never replace an already published version's bytes.
3. Publish and verify the downloadable release artifacts first. Only then add the new version, artifact URLs, and digests to `catalog.json`. Leave previous releases intact.
4. On a compatible platform, verify that `zai extension catalog` lists the extension and `zai extension update <id>` previews the new version and its checksum. Verify the approved upgrade in an isolated profile. Report the version, release URL, validation, and any untested platforms.
