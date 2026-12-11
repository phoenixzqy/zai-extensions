# Catalog schema 1

`catalog.json` contains `schema: 1` and an `extensions` array. Use unique extension IDs in lowercase ASCII, with numbers and hyphens permitted. Each entry has `id`, `name`, `publisher`, `source` (an HTTPS URL), and a nonempty `releases` array.

Each release includes:

- `version`: the unique full semantic version, without a leading `v`.
- `host`: `min` (inclusive) and optional `maxExclusive`, both full zai semantic versions.
- `permissions`: an array of the capabilities the release requests. Review the filesystem, process, and agent access before adding an entry.
- `artifacts`: an object keyed by platform (for example `linux-amd64`, `darwin-arm64`, or `windows-amd64`). Use `any` for a platform-independent artifact. Each value has an HTTPS `url` and a lowercase hexadecimal `sha256` digest of the complete artifact.

The catalog contains releases that have been published and verified, not placeholders. Do not list a branch archive as a release: use a versioned artifact that the catalog can verify byte for byte.
