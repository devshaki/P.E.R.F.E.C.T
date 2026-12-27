---
name: workflow
description: Token-lean way to do multi-step work. Clarify, plan, delegate to cheap agents, two-stage review. Includes the swarm (parallel builders for independent slices). Use for features, refactors or bugs that touch more than ~2 files, and for /perfect swarm.
user-invocable: false
---

# Workflow: clarify → plan → delegate → review

## 0. Size it
- **Trivial** (one file, obvious): just do it, then verify.
- **Normal** (a few files): short plan in your head, `p-builder` optional, `p-critic` at the end.
- **Big** (many files or unclear): the full flow below.

## 1. Clarify (only if needed)
If the request is missing something you can't find in the repo (which screen, which behaviour, API shape, domain term), ask with **AskUserQuestion**: 1–4 questions, options built from what you found, and your recommendation first. If the user says they have no more, investigate and state your assumptions in one line.

## 2. Plan
- Use `p-scout` agents (in parallel) to find the code involved. Don't read whole files in the main thread.
- Write a short numbered plan. Each task should be **independent**, name its files, say what "done" means, and say how to verify it.
- Big or risky? Show the plan to the user before building.

## 3. Delegate
- Give each task to a fresh `p-builder` with a **self-contained brief**: goal, files, conventions to follow, done-criteria. Never paste the whole conversation.
- **Swarm:** tasks that touch disjoint files run in parallel (several Agent calls in one message). Tasks that share files run sequentially. Use worktree isolation only for genuinely parallel edits of the same area.
- Runs and checks go to `p-runner`, which returns failures only.

## 4. Two-stage review
`p-critic`, stage 1: did it do what was asked (spec)? Stage 2: quality, conventions, slop. Fix the findings with the builder, then re-review only what changed.

## 5. Finish
Run tests and the type check, plus a UI screenshot if a screen changed. Give the user the recap: what changed, how it was checked, what could break, what was not checked.

## Budget awareness
Read the budget level from the latest "Budget level" note (or `perfect status`).
- **plenty/good:** run more of the swarm in parallel, and Opus may build hard slices (`model: "opus"` on the Agent call).
- **steady/careful:** the default above.
- **tight/critical:** fewer, larger tasks; skip optional exploration; review only stage 2 on small diffs. **Never skip verification.** If a hard task can't be done well at this budget, say so and offer to do the planning now and the build after the reset (give the reset time).
