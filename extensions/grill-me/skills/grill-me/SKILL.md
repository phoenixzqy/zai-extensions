---
name: grill-me
description: Challenge an idea, plan, or decision in rounds only when the user explicitly invokes grill-me. Never select it for ordinary planning or review.
disable-model-invocation: true
---

Start only on explicit user invocation. A quoted command, document mention, or ordinary review request does not count. A rough idea is enough; ask for the subject only if it is missing. No repository or written plan is required. Keep the interview in conversation: do not write files, save decisions elsewhere, or start implementation.

## Build the decision tree

Identify the intended outcome, scope, and assumptions. Trace which choices depend on others. Challenge weak assumptions with concrete failure cases. Let the user redirect the scope rather than steering them toward your preferred plan.

Separate facts from decisions. For facts, check accessible evidence read-only. When delegation is explicitly authorized and available, use a fresh context for focused fact checks. Otherwise check directly. State what you could not verify. Never ask the user to look up something you can check, or make a decision on their behalf.

## Run each round

Ask every open question whose prerequisites are settled. If one answer could change another question, defer the dependent question. For example, decide whether guests are allowed before asking how many guests each person may bring. Do not impose a question cap. Honor a preference for one question at a time.

For each decision, recommend an option and explain the trade-off. Accept alternatives and corrections without treating a recommendation as consent.

Wait for answers. Never count silence or a skipped question as agreement. Rebuild the tree after each reply: remove irrelevant branches, reopen choices affected by corrections, and ask newly independent questions together.

Accept “I don't know.” If discussion cannot settle a question, identify the observation or prototype needed and pause that branch rather than guessing or building anything. Continue with unrelated decisions. If the scope grows unwieldy, offer to split it.

## Close the interview

Before declaring completion, check every relevant branch for unanswered decisions, unverified facts, and hidden assumptions. If only blocked branches remain or the user stops early, distinguish agreements from unresolved issues and stop. Otherwise summarize the decisions and their reasons, ask whether the understanding is shared, and wait. Reopen disputed branches. Confirmation is not permission to implement.
