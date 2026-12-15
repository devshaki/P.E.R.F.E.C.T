# P.E.R.F.E.C.T: maintainer notes

This repo is the owner's Claude Code setup: a marketplace with two plugins, an installer and a generated tutorial. It is installed on this machine from this folder (`~/claude-setup`), so edits here go live after `./install.sh` and an app restart.

## Map
- `plugins/perfect/`: the main plugin.
  - `commands/perfect.md`: the `/perfect` front door, the only plugin entry in the `/` menu (skills are `user-invocable: false`).
  - `skills/`: project-conventions, ui-harness, angular, nestjs, ui-design, clean-code, workflow, ship.
  - `hooks/hooks.json` wires the `scripts/` hooks:
    - `events.mjs`: zero-token event bus. It writes `~/.claude/perfect/state.json` and `events.jsonl`, tracking mood, helpers and job progress from TaskCreate/TaskUpdate/TodoWrite and the desktop app's `mcp__ccd_turn__update_plan` (shared `applyPlan` in `world/scene.js`). Every write goes through the locked `updateState` in `lib.mjs`.
    - `guard.mjs`: asks before a new file breaks `perfect-locations` in a project's `.claude/conventions.md`.
    - `prompt.mjs`: budget-level notes, the "I don't have more" switch, the taste-feedback nudge. It also reads `limits.json` and ticks dynamic mode.
    - `post-edit.mjs`: Prettier/ESLint on the touched file plus the slop scan.
    - `session.mjs`: a 1–3 line orientation at session start.
  - `scripts/modes.mjs`: the 6-level model+effort ladder (critical…plenty). `budgetLevel()` uses burn rate against what's allowed (keeping a 15% reserve, since a heavier level burns faster than the rate measured so far), for both the 5h and the weekly window. `tickDynamic()` adds 60 s of hysteresis. `applyLevel()` writes `~/.claude/settings.json` (model, effortLevel, CLAUDE_CODE_SUBAGENT_MODEL/EFFORT) and renders `~/.claude/agents/p-*.md` from `templates/agents/`. It also saves `mainModel`/`mainEffort` in `config.json` for the desk mod.
  - `scripts/statusline.mjs`: terminal status line (the terminal only: the desktop app never runs it).
  - `templates/`: the managed `CLAUDE.md` block (between `perfect:begin/end` markers), agent templates, `taste.md`.
  - `themes/*.json`: six native terminal themes. `world/`: the browser World view (`server.mjs` + `index.html` + `scene.js`). `bin/perfect`: the CLI.
- `plugins/perfect-desk/`: desktop-app mod (`hooks/register.tsx`, a hooks module with JSX against `h`, so never name a variable `h`).
  - `/world` opens the World pane; `/look <name>` applies an app look.
  - The `AbovePrompt` status row is the desktop replacement for the status line.
  - The `session.measure` hook forwards rate limits to `~/.claude/perfect/limits.json`, which is how dynamic mode works in the desktop app.
  - The `turn.step` hook (an async generator, as streaming events require) rewrites each main-chat request to `config.json`'s `mainModel`/`mainEffort` in dynamic mode (`opusplan` → `sonnet`), so the open chat follows the level; settings.json only reaches new chats. It also records the model it sent for the status row's "X answering" (the model asked for, not read back from the reply). Subagents are left alone.
  - `hooks/scene.js` must stay identical to `plugins/perfect/world/scene.js` (`npm run sync-scene`).
- `docs/build.mjs` generates `docs/index.html` from the real code. The published guide: https://claude.ai/artifact/V2BLuyaQkXkcPRECkEXmPq
- `test/run.mjs`: end-to-end tests. `plugins/perfect-desk/tests/`: mod tests (`claude plugin test`).

## Rules
- Zero dependencies in `plugins/perfect` (Node ≥ 18 built-ins only). Hooks print nothing when there's nothing to say: every printed line costs tokens.
- After any change: `npm test` (unit + `claude plugin validate` ×3 + `claude plugin test`), then `npm run docs` if docs-visible, then `./install.sh` to apply locally.
- State lives in `~/.claude/perfect/`: `config.json` (mode, level, mainModel, mainEffort, palette, world), `state.json`, `buddy.json`, `taste.md`, `limits.json`, `events.jsonl`.
- Commit style: conventional commits (`feat(desk): …`, `fix(doctor): …`). Push to `main` of github.com/devshaki/P.E.R.F.E.C.T only when the owner asks.

## Status (first install on this Mac)
Built and tested in a cloud session. Verified in the real desktop app (2026-12-15): the status row, `/look`, `/world` full-window, `limits.json` matching the usage card, dynamic mode ticking, p-* agents, SubagentStart/Stop payloads, and the open chat switching model (the transcript records `claude-sonnet-5-5` after a level drop). Not yet seen: the terminal status line on this Mac, `opusplan` levels inside plan mode. Treat the first real runs as the test; fix what's off at the source and add a test for it.
