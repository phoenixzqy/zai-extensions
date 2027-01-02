"""Check the release ZIP, including the nested Codex invocation policy."""

import hashlib
import json
import sys
from pathlib import Path
from zipfile import ZipFile

import yaml


def check_package(path):
    skill = "skills/grill-me/SKILL.md"
    policy = "skills/grill-me/agents/openai.yaml"
    with ZipFile(path) as archive:
        files = [item.filename for item in archive.infolist() if not item.is_dir()]
        if sorted(files) != sorted(["extension.json", skill, policy]):
            raise ValueError(f"Unexpected package contents: {files}")
        manifest = json.loads(archive.read("extension.json"))
        if manifest != {
            "schema": 1,
            "id": "grill-me",
            "version": "0.1.2",
            "host": {"min": "0.1.0", "maxExclusive": "0.2.0"},
            "permissions": ["agent.skills"],
            "skills": [skill],
        }:
            raise ValueError("Unexpected release manifest")
        metadata = yaml.safe_load(archive.read(policy))
        if metadata["policy"]["allow_implicit_invocation"] is not False:
            raise ValueError("Implicit invocation must be disabled")
        prefix, header, body = archive.read(skill).decode().split("---\n", 2)
        frontmatter = yaml.safe_load(header)
        if prefix or frontmatter["name"] != "grill-me" or not body.strip():
            raise ValueError("Expected a nonempty grill-me skill")
        if frontmatter.get("disable-model-invocation") is not True:
            raise ValueError("Automatic skill selection must be disabled")
    print(hashlib.sha256(path.read_bytes()).hexdigest(), path)


if __name__ == "__main__":
    check_package(Path(sys.argv[1]))
