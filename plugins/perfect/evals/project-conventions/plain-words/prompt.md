---
description: Same notes, asked the way a teammate would. Shows whether the description triggers the skill.
tags: [open]
max_turns: 10
allowed_tools: [Read, Glob, Grep, Skill]
disallowed_tools: [Agent]
---

First day in this repo. Write up how it's laid out, so new files end up in the right place from now on.
Use only these notes; the repo itself isn't here. Don't write any files, reply with the full `conventions.md`.

A. 14 `*.dto.ts` files, all under `libs/orders-common/src/dto/`. None anywhere else.
B. 5 `*.enum.ts` files, all under `libs/orders-common/src/enums/`.
C. Last commit renamed a private helper inside `apps/api/src/orders/orders.service.ts`.
D. `CLAUDE.md` says `*.interface.ts` files live in `libs/orders-common/src/interfaces/`.
   `README.md` says they live in `apps/api/src/orders/models/`.
   The code has 6 files in each place, and nobody has decided which one is right.
E. `libs/orders-common/src/class-dto/` was renamed to `libs/orders-common/src/dto/` last week. The old folder is gone.
