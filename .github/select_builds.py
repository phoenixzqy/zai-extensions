"""Choose extension builds without scheduling unused native runners."""

import json
import os
from pathlib import Path
import subprocess


def changed(base, *paths):
    result = subprocess.run(["git", "diff", "--quiet", base, "HEAD", "--", *paths])
    if result.returncode not in (0, 1):
        result.check_returncode()
    return result.returncode == 1


def select(name, tag, before, target):
    if target != "changed":
        return target in (name, "all")
    folder = f"extensions/{name}"
    inputs = (folder, f":(exclude){folder}/README.md")
    if before and not changed(before, *inputs):
        return False
    return not tag or changed(f"refs/tags/{tag}", *inputs)


def main():
    before = os.environ.get("BEFORE")
    if before and subprocess.run(["git", "cat-file", "-e", f"{before}^{{commit}}"],
                                 stderr=subprocess.DEVNULL).returncode:
        before = None
    catalog = json.loads(Path("catalog.json").read_text(encoding="utf-8"))
    tags = {}
    for entry in catalog["extensions"]:
        latest = max(entry["releases"], key=lambda item: tuple(map(int, item["version"].split("."))))
        tags[entry["id"]] = f"{entry['id']}-v{latest['version']}"
    with open(os.environ["GITHUB_OUTPUT"], "a", encoding="utf-8") as output:
        for name in ("openpencil", "grill-me"):
            tag = tags.get(name)
            build = select(name, tag, before, os.environ["TARGET"])
            print(f"{name.replace('-', '_')}={str(build).lower()}", file=output)
            print(name, "build" if build else f"skip (catalog: {tag or 'not listed'})")


if __name__ == "__main__":
    main()
