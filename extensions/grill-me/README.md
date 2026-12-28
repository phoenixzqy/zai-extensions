# Grill Me

Select **Grill Me** in Codex or type `$grill-me` followed by a plan. For example: `$grill-me We want to change the default without disrupting existing users.` Expect numbered questions with recommendations, then a pause for your answers. In a fresh conversation, asking “Review my plan” should not activate the skill.

Inspired by Matt Pocock's [grill-me](https://github.com/mattpocock/skills/blob/main/skills/productivity/grill-me/SKILL.md) and [grilling](https://github.com/mattpocock/skills/blob/main/skills/productivity/grilling/SKILL.md). This independent implementation provides the interview in one skill without installing an implicitly invoked helper. It requires a schema 1 host with Codex skill provisioning and support for `allow_implicit_invocation: false`.

## Package and verify

From the repository root at the release commit, build the platform-independent archive and check the packaged policy with Python 3 and PyYAML:

```sh
git archive --format=zip -o grill-me-0.1.0-any.zip HEAD:extensions/grill-me extension.json skills
python3 extensions/grill-me/check_package.py grill-me-0.1.0-any.zip
```

Publish the verified ZIP under `grill-me-v0.1.0` before listing its HTTPS URL and verified SHA-256 in the catalog. Repeat the two invocation checks above in separate sessions after enabling the release in an isolated profile.
