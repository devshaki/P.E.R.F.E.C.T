# P.E.R.F.E.C.T

A Claude Code setup that does a lot of work on few tokens without dropping quality. It follows **your** project's conventions instead of inventing its own, previews every UI change and learns your taste, and shows its crew at work in a Pit Crew or Classroom view.

**Full guide:** open [`docs/index.html`](docs/index.html) in a browser.

## Install

```bash
git clone https://github.com/devshaki/P.E.R.F.E.C.T ~/claude-setup
```

```bash
~/claude-setup/install.sh
```

Restart Claude Code, then run `/perfect doctor`. Run `install.sh` again any time to update. Options: `--core` (no third-party skills), `--with-superpowers`, `--uninstall`.

The installer backs up `~/.claude/settings.json` first and only changes what it manages: the status line, a marked block in `~/.claude/CLAUDE.md`, the `p-*` agents and the model/effort settings.

## What you get

| Piece | What it does |
|---|---|
| `/perfect` | One front door: a menu tailored to the repo, or plain words routed to the right skill |
| Dynamic budget | The status line reads your 5h/weekly usage and burn rate and picks one of 6 levels (model + effort for you and every helper). In the desktop app the open chat switches too, on its next message. Manual: `eco`, `balanced`, `max` |
| Agents | `p-scout` and `p-runner` (Haiku), `p-builder`, `p-critic` (two-stage review), with models set by the budget level |
| `/perfect learn` | Writes `.claude/conventions.md`. A guard asks you before a DTO, interface or enum lands outside its home |
| Clarify first | Asks 1–4 multiple-choice questions when context is missing; "I don't have more" means investigate and state assumptions |
| UI harness | `.claude/ui-harness/` per project: login once, screenshot routes, replay flows, mock APIs. Reused, never rewritten |
| Taste memory | Every UI preview's feedback goes into `~/.claude/perfect/taste.md`; said 3 times, it becomes a hard rule |
| Skills | angular (on top of the official angular/skills), nestjs, ui-design (routes to Impeccable / Taste / UI UX Pro Max / frontend-design), clean-code, workflow, ship |
| Quality hooks | Prettier + ESLint on the edited file, slop scan (`any`, logs, TODOs, placeholders, commented-out code, skipped tests, silenced checks, empty catches, secrets), errors only. A done gate sends Claude back once if changed code was not tested or reviewed, and you are asked before a new dependency is added |
| Desktop app | Fully supported: a status row above the prompt box (buddy, budget, the model in use, context, 5h window, job progress) replaces the terminal status line and feeds dynamic mode; `/world` and `/look` |
| Companion | A buddy in the status line whose mood follows real events (zero tokens), plus a live World view with job progress: `perfect world pitcrew` or `/world` in the desktop app |
| Themes | Launch, Panther, Midnight Neon, Desert, Paper, Mono Pro for the terminal (`/theme`), status line (`perfect palette`) and desktop app (`/look`) |

## Layout

```
.claude-plugin/marketplace.json   marketplace: perfect + perfect-desk
plugins/perfect/                  the main plugin
  commands/perfect.md             the /perfect front door
  skills/                         project-conventions, ui-harness, angular, nestjs, ui-design, clean-code, workflow, ship
  hooks/hooks.json                event bus, guards, done gate, prompt notes, post-edit checks
  scripts/                        hook scripts, status line, mode engine (zero dependencies)
  templates/                      agent templates, global CLAUDE.md block, taste.md
  themes/                         six terminal themes
  world/                          live World view (server + shared SVG scene)
  bin/perfect                     CLI: mode, status, doctor, run, buddy, palette, world, taste, stats
plugins/perfect-desk/             desktop app mod: World pane + app looks
docs/                             tutorial (generated from the code by docs/build.mjs)
test/run.mjs                      end-to-end checks
plugins/perfect/evals/            skill evals: does Claude pick the skill and get the right answer?
install.sh
```

## Develop

```bash
npm test
```

```bash
npm run docs
```

After a new model ships or a skill's text changes, run the skill evals. They make real model calls on your plan and need `claude auth login` once:

```bash
npm run eval
```

To check that the reviewer still catches planted bugs:

```bash
npm run eval:reviewer
```

To compare with an older model, pin it:

```bash
npm run eval -- --model claude-opus-5-5
```

After editing `plugins/perfect/world/scene.js`, run `npm run sync-scene` (the test checks that the desktop copy matches).
