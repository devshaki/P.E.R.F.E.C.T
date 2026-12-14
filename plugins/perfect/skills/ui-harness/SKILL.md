---
name: ui-harness
description: See a web UI change in a real browser cheaply, by reusing the project's persistent harness in .claude/ui-harness (login once, screenshot routes, replay flows, mock APIs). Use whenever a task changes a screen, the user asks to check, screenshot or verify UI, or before saying a UI change is done. Never write a one-off Playwright script instead.
user-invocable: false
---

# Reusable UI harness

The project keeps one harness at `.claude/ui-harness/`. **Reuse it. Extend it. Never write a throwaway script.**

## 1. Does it exist?
`ls .claude/ui-harness/shot.mjs`
- **Yes** → go to step 3.
- **No** → bootstrap it (step 2), once per project.

## 2. Bootstrap (first time only)
1. Copy the template: `cp -r "${CLAUDE_PLUGIN_ROOT}/skills/ui-harness/template/." .claude/ui-harness/`. Then rename the copied files `gitignore` → `.gitignore`, `config.example.json` → `config.json`, and `routes.example.json` → `routes.json`.
2. Fill `config.json` from the project, not from guesses:
   - `baseUrl`: the dev server port (angular.json `serve.options.port`, or the project's CLAUDE.md; default 4200).
   - `login`: the login route, field selectors and submit button. Read them from the login component template. Use dev credentials from the project's docs, and prefer `env` names over literals. If none are documented, **ask the user**.
3. Delete the example flow/mock files, or adapt them.
4. `npm install --prefix .claude/ui-harness`. This uses its own package.json; never add Playwright to the project's dependencies. If Chromium is preinstalled (e.g. `/opt/pw-browsers/chromium`), set `executablePath` in config.json instead of downloading browsers.
5. If the repo's `.gitignore` ignores `.claude/*`, add `!.claude/ui-harness/` so the harness is shared with the team.

## 3. Use it, through the `p-runner` agent
Delegate to `p-runner`. The main conversation only looks at the PNGs it returns.
- Screenshot routes: `node .claude/ui-harness/shot.mjs /home/rooms --tag after`
- Before/after: run with `--tag before` before editing and `--tag after` after editing, then compare the two images.
- Interactions: add `flows/<name>.mjs` (see the existing flows for their shape), then run `--flow <name>`.
- Backend down? Add fixtures to `mocks/*.json` and pass `--mock`.
- Each run prints one JSON line: `shots`, `consoleErrors`, `failedRequests`, and `error` if it failed.

## 4. Grow it
- A new screen you will look at again → add it to `routes.json` (with `waitFor` for a stable selector).
- An interaction you repeated → save it as a flow.
- Keep `shot.mjs` generic. Project specifics belong in config, routes, flows and mocks.

## 5. Judge the screenshot
Check against `DESIGN.md` / existing screens: spacing rhythm, alignment, tokens (no new colors), typography scale, and empty/loading/error states. Treat console errors and 4xx/5xx responses as bugs. Report what you saw in 1–3 lines.
