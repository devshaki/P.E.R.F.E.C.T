# Conventions: claude-setup (P.E.R.F.E.C.T)
_Learned 2026-12-27 by /perfect learn. Edit freely; Claude follows this file._

`CLAUDE.md` has the map and the release rules; this file covers where new files go and how code is written.

## Where things live
```perfect-locations
SKILL.md   => plugins/perfect/skills/*/SKILL.md, plugins/perfect/templates/*/SKILL.md, ../**
p-*.md     => plugins/perfect/templates/agents/**, ../**
*.test.tsx => plugins/perfect-desk/tests/**, ../**
```
(`../**` leaves files outside this repo alone.)

- Hook scripts: `plugins/perfect/scripts/<name>.mjs`, wired in `plugins/perfect/hooks/hooks.json` with a `timeout`.
- Shared helpers and every state path: `plugins/perfect/scripts/lib.mjs`. Palettes: `scripts/palettes.mjs`. Level ladder: `scripts/modes.mjs`.
- CLI subcommands: methods on the `commands` object in `plugins/perfect/bin/perfect`, listed in its `help()`.
- Slash commands: only `plugins/perfect/commands/perfect.md`. New abilities become skills with `user-invocable: false` (enforced by `test/run.mjs`).
- Agent templates use `{{MODEL}}` / `{{EFFORT}}`; never edit the rendered copies in `~/.claude/agents/`.
- Desk mod: everything is in `plugins/perfect-desk/hooks/register.tsx`; shared types in `plugins/perfect-desk/types/index.d.ts`.

## Never edit by hand
- `plugins/perfect-desk/hooks/scene.js`: edit `plugins/perfect/world/scene.js`, then `npm run sync-scene`. Update `hooks/scene.d.ts` if exports change.
- `plugins/perfect-desk/hooks/make-colors.js`: generated, says so in its header.
- `docs/index.html`: edit `docs/build.mjs`, then `npm run docs`.

## Script pattern (`plugins/perfect`)
- ES modules (`.mjs`), Node built-ins only, imported with the `node:` prefix; then `./lib.mjs` (`scripts/guard.mjs`).
- 2 spaces, single quotes, semicolons, trailing commas; `const` arrow helpers, `function` for exports.
- Executables start with `#!/usr/bin/env node` and a 1–3 line comment saying what they do and why.
- Hook flow: `await readStdinJSON()`, `process.exit(0)` early when there is nothing to do, output through `emitContext()` or one JSON `hookSpecificOutput`. Silent otherwise.
- `state.json` only through `updateState()`, `config.json` through `saveConfig()`, events through `appendEvent()`. Never a bare read-then-write.
- Paths come from `CLAUDE_DIR` / `STATE_DIR` (they honour `CLAUDE_CONFIG_DIR`), never a hardcoded `~/.claude`.
- A blocking or asking hook needs an opt-out key in `.claude/perfect.json`.
- Per-project opt-outs: `projectSwitches()` reads `.claude/perfect.json`.

## Desk mod pattern (`plugins/perfect-desk`)
- TypeScript + JSX, 2 spaces, single quotes, **no semicolons** (unlike the scripts).
- Never name a variable `h` (it is the JSX factory).
- State is an `atom({ plugin: 'perfect-desk', key })` with a `shape` tag, declared in `PluginState` in `types/index.d.ts`.

## UI system
- No UI library. A theme spans three places: `plugins/perfect/themes/<slug>.json` (terminal), `scripts/palettes.mjs` (status line, World, docs), `LOOKS` in `register.tsx` (desktop). Keep all three in step.
- Slugs: launch, panther, neon, desert, paper, mono. Launch is the default (accent `#ff5a00`).

## Installer (`install.sh`)
- Safe to re-run. Optional steps go through `try`, messages through `say`; third-party installs sit inside the `CORE = 0` block.

## Testing & tooling
- `npm test`: `node --test test/run.mjs`, then `claude plugin validate` ×3 and `claude plugin test plugins/perfect-desk`.
- `test/run.mjs`: `node:test` + `node:assert/strict`; run hooks as real processes with `hook(script, input, env)` and a `tmp()` `CLAUDE_CONFIG_DIR`. Test names are plain sentences.
- Skill evals: `plugins/perfect/evals/<skill>/<case>/` with `prompt.md` and `graders/*.md`; prefer `regex` graders (free, stable). Pair every "must refuse" case with a "must accept" one.
- Mod tests: `claude-code/testing`, stubbing engine events with `on(...)` (`plugins/perfect-desk/tests/world.test.tsx`).
- No ESLint, Prettier or tsconfig in the repo: match the neighbouring file.
- Commits: `type(scope): lowercase summary`; scopes used so far: `desk`, `doctor`, `modes`, `install`.

## Learned
_Napkin runbook: re-prioritize on every read, max 10 per category, each item has a date and "Do instead"._

### User Directives
1. **[2026-12-27] Versions are bumped on each push to `main`, not per commit**
   Do instead: when the owner asks to push, make one version bump in `plugin.json` covering everything in that push.

## Open questions
None.
