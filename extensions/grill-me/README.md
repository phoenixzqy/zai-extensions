# Grill Me

Invoke the skill with a rough idea or decision. No repository is needed. The interview stays in the conversation and does not write files.

Inspired by Matt Pocock's [grill-me](https://github.com/mattpocock/skills/blob/main/skills/productivity/grill-me/SKILL.md) and [grilling](https://github.com/mattpocock/skills/blob/main/skills/productivity/grilling/SKILL.md). One skill contains the entire interview so there is no automatically selected helper.

## Manual invocation

The schema 1 ZIP contains `skills/grill-me/`. Where the host does not provision ZIP skills, copy that directory intact into the agent's skills directory and start a new session. Do not install a second copy if already provisioned.

| Agent | Default user skills directory | Invoke | Manual-only control |
| --- | --- | --- | --- |
| Codex | `~/.codex/skills/` | `$grill-me` | `allow_implicit_invocation: false` in `agents/openai.yaml` |
| Claude Code | `~/.claude/skills/` | `/grill-me` | `disable-model-invocation: true` in `SKILL.md` |
| Pi | `~/.pi/agent/skills/` | `/skill:grill-me` | `disable-model-invocation: true` in `SKILL.md` |

Use the active profile's directory if customized. For agents that ignore both policies, keep the file outside skill discovery and explicitly supply its contents only when starting an interview.

In a fresh conversation, “Review my plan” should not load the skill. In another, invoke it with “We want to host a meeting. We haven't decided whether guests can attend.” Expect numbered questions with separate recommendations. Decline guests and verify that the next round drops guest limits. Ask to stop and check that no files were written.

## Package and verify

From the repository root at the release commit, build the platform-independent archive and check the packaged policy with Python 3 and PyYAML:

```sh
git archive --format=zip -o grill-me-0.1.0-any.zip HEAD:extensions/grill-me extension.json skills
python3 extensions/grill-me/check_package.py grill-me-0.1.0-any.zip
```

Publish the verified ZIP under `grill-me-v0.1.0` before listing its HTTPS URL and verified SHA-256 in the catalog. Repeat the two invocation checks above in separate sessions after enabling the release in an isolated profile.
