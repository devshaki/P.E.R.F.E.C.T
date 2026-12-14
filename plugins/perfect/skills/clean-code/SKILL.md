---
name: clean-code
description: Professional, slop-free code standards: match surrounding style, smallest complete change, no invented APIs, no placeholders, no needless comments or abstractions. Use when writing or reviewing any code, and when the user complains about AI slop or code quality.
user-invocable: false
---

# Clean code, no slop

## Write like the best engineer already on this codebase
- **Match the neighbourhood:** naming, file layout, error handling, imports and test style of the files around you beat any general rule.
- **Smallest complete change:** exactly what was asked, fully finished. No drive-by refactors and no "while I'm here" edits. If you notice a separate problem, mention it instead of fixing it.
- **Reuse before writing:** search for an existing util, hook, pipe, service, DTO or component first, and look in the shared libs.
- **Names carry the meaning:** if a comment explains *what* code does, rename things instead. Comments explain *why*: constraints, non-obvious decisions, links to tickets/specs.
- **Types are documentation:** no `any`; narrow unions over loose strings; shared types imported, never copied.
- **Errors:** handle them where you can act on them; otherwise let them propagate to the existing handler. No empty catches and no catch-log-rethrow.
- **Functions:** one job, early returns, no boolean-flag parameters that switch behaviour.

## Never ship
- `TODO`, `FIXME`, "rest of code here", lorem ipsum, or mock data in production paths.
- Commented-out code, stray `console.log`, or unused imports/variables/files.
- Invented APIs, config keys, env vars, endpoints or package names. **If you don't know, look it up (Context7 / the code) or ask the user.**
- New dependencies, patterns or abstractions the project doesn't already use, unless the user agreed.
- Defensive noise: null checks on values the type system guarantees, try/catch around code that can't throw, or options nobody asked for.

## Before saying "done"
1. Re-read your diff as a reviewer would.
2. Run the affected tests and the type check: `perfect run -- <cmd>`.
3. For non-trivial changes, ask `p-critic` for a review.
