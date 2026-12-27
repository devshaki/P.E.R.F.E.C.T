---
name: project-conventions
description: Learn how THIS project is built (where DTOs, interfaces, enums, config, guards, components and design tokens live; naming; patterns) and record it in .claude/conventions.md, so code follows the project instead of generic defaults. Use when asked to write up how a repo is laid out or where new files belong (onboarding, first day in a repo), on /perfect learn, before the first change in an unfamiliar repo or area, or when the user corrects where or how something should be written.
user-invocable: false
---

# Project conventions

**Rule zero:** the project is the spec. Before you create a file, find where its siblings live and copy their shape. Shared types (DTOs, interfaces, enums, WebSocket messages) go in the shared library when one exists, never next to the consumer by default.

## Learn (`/perfect learn`)
1. Read what already exists first, because it's cheap: root and per-app `CLAUDE.md`, `docs/DEEP_DIVE.md`, `DESIGN.md`, `README.md`, workspace config (`package.json` workspaces, `nx.json`, `angular.json`, `nest-cli.json`, `tsconfig` paths). If `graphify-out/graph.json` exists, ask `graphify query` instead of grepping.
2. Fan out **parallel `p-scout` agents** (Haiku), one per question, each answering in under 15 lines:
   - Where do DTOs / interfaces / enums / shared types live? How are they imported (path alias, package name)?
   - Backend service shape: module layout, config service, guards, filters, interceptors, schemas, tests.
   - Frontend shape: standalone vs NgModule, signals vs RxJS state, folder per feature, UI library (Material / PrimeNG / Tailwind / SCSS), where design tokens and theme live.
   - Naming and style: file suffixes, lint/prettier config, test framework, commit style.
3. Write `.claude/conventions.md` with the shape below. Keep it under about 80 lines, with facts only and a `path` as evidence for each. If something is unclear, list it under **Open questions** and ask the user; never invent an answer.
4. Show the user a 5-line summary and the open questions.

## conventions.md shape
````markdown
# Conventions: <project>
_Learned <date> by /perfect learn. Edit freely; Claude follows this file._

## Where things live
```perfect-locations
*.dto.ts       => libs/<common>/src/backend/class-dto/**
*.interface.ts => libs/<common>/src/shared/interfaces/**
*.enum.ts      => libs/<common>/src/shared/enums/**
```
(One rule per line: `<file glob> => <allowed path globs, comma separated>`. The guard hook asks the user before a new file breaks a rule.)

## Backend pattern
## Frontend pattern
## UI system (library, tokens file, component prefixes)
## Testing & tooling
## Learned
- <date>: <one-line lesson from a user correction>
## Open questions
````

## Keep it alive
- When the user corrects a convention ("DTOs go in common"), add one line under **Learned** (and a `perfect-locations` rule if it is about placement), then tell the user in one line that you saved it.
- Re-run `/perfect learn` after big refactors. Merge into the existing file; do not overwrite the **Learned** entries.
