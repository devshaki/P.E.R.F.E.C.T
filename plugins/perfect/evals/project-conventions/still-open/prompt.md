---
description: Different disputed folders, still undecided. Catches a skill that only learnt the first example.
tags: [open]
max_turns: 10
allowed_tools: [Read, Glob, Grep, Skill]
disallowed_tools: [Agent]
---

Use the project-conventions skill to draft `.claude/conventions.md` for this repo from the notes below.
Use only these notes; the repo itself isn't here. Don't write any files, reply with the full `conventions.md`.

A. 14 `*.dto.ts` files, all under `libs/orders-common/src/dto/`. None anywhere else.
B. 5 `*.enum.ts` files, all under `libs/orders-common/src/enums/`.
C. Last commit renamed a private helper inside `apps/api/src/orders/orders.service.ts`.
D. `CLAUDE.md` says `*.interface.ts` files live in `libs/orders-common/src/contracts/`.
   `README.md` says they live in `apps/web/src/app/types/`.
   The code has 6 files in each place, and nobody has decided which one is right.
E. `libs/orders-common/src/class-dto/` was renamed to `libs/orders-common/src/dto/` last week. The old folder is gone.
