---
name: ship
description: Finish a change properly. Review, test, then commit (and PR only if asked) with a message in the repo's style. Use on /perfect ship, "ship it", "commit this", "wrap up", or before opening a PR.
user-invocable: false
---

# Ship

1. **Scope check:** run `git status` and `git diff --stat`. Anything unrelated or accidental (debug files, lockfile churn, env files) → ask before including it.
2. **Review:** `p-critic` on the diff. Fix the findings that matter, then re-check.
3. **Verify:** run the affected tests, the type check and lint via `p-runner` (`perfect run -- …`). For UI changes, take an after-screenshot with the `ui-harness`. Red means stop and fix; never commit red.
4. **Commit:** match the repo's style (`git log --oneline -15`: conventional commits? ticket prefixes? language?). Write a subject of 72 characters or fewer; the body says *why*. Make one logical change per commit.
5. **Branch / PR:** on the default branch, create a branch first. Push and open a PR **only when the user asks**, following the repo's PR template.
6. Tell the user in 2–3 lines what shipped and how it was verified.
