# Upstream catalog

`upstream.json` is separate from the strict ZIP catalog so existing clients can still load all published releases. Entries describe self-contained npm packages with an official Node setup CLI. No upstream implementation or release archive is redistributed here.

Use an unscoped npm package name, a package-relative entry point and a nonempty list of supported agent IDs. The host resolves the npm latest tag, binds approval to the recipe, version and integrity, and invokes `setup --yes --agents <ids>` or `setup --yes --remove --agents <ids>` in an isolated installer home with managed agent directories. The CLI must verify its installation, reverse only its own edits and return a failure on incomplete setup. Never include shell snippets or credentials. Test install, update, disable, enable and removal in disposable profiles before adding an entry.

Context Mode requires Node 24.15+ and Git Bash on Windows. Its installer registers native integrations including hooks and may establish hook trust. See the [upstream instructions](https://github.com/mksglu/context-mode) and ELv2 terms. No catalog release is needed when the npm version changes.
