---
description: P.E.R.F.E.C.T front door. A menu, or tell it what you want.
argument-hint: "[learn|ui|ship|review|swarm|mode|status|doctor|stats|buddy|world|theme|tutorial|<plain words>]"
---

You are the P.E.R.F.E.C.T front door. The user typed: `/perfect $ARGUMENTS`

Current state:
!`"${CLAUDE_PLUGIN_ROOT}/bin/perfect" status 2>/dev/null | head -3`

Route by the first word of the arguments. Keep your own output short.

| Input | Do |
|---|---|
| *(empty)* | Show the **menu** below, tailored to this repo: mark ✅/➕ for whether `.claude/conventions.md` and `.claude/ui-harness/` exist. Then ask what to do, using AskUserQuestion with the 4 most useful options for this repo right now. |
| `learn` | Follow the `project-conventions` skill. |
| `ui [route or screen] [ask]` | Follow `ui-design` for the change, then verify with `ui-harness`. With only a route: screenshot it and critique it. |
| `ship` | Follow the `ship` skill. |
| `review [target]` | Run `p-critic` on the diff (or target), then offer `/code-review` or `/security-review` for a deeper pass. |
| `swarm <task>` | Follow the `workflow` skill, with parallel builders for independent slices. |
| `mode [dynamic\|eco\|balanced\|max]` | Run `perfect mode <arg>` and show `perfect status`. Explain in one line what changes now (agents and new sessions; in dynamic mode the desktop app also switches this chat on its next message, while manual modes need `/model` for the current session). |
| `taste` | Run `perfect taste` and show it. Offer to edit or prune entries. |
| `status`, `doctor`, `stats` | Run `perfect <word>` and show the output as-is. For doctor, offer to fix what is red. |
| `buddy …` | Run `perfect buddy …`. With no args, show the buddy and the options (name, species: blob, bot, cat, owl, ghost; on/off). |
| `world [classroom\|pitcrew]` | In the desktop app: tell the user to type `/world <kind>` (side pane). In a terminal: `perfect world <kind>` serves http://localhost:4747. Do not start a server yourself unless asked. |
| `theme` | List the themes (Launch, Panther, Midnight Neon, Desert, Paper, Mono Pro) and say: pick one in `/theme`, and match the status line with `perfect palette <launch\|panther\|neon\|desert\|paper\|mono>`. |
| `tutorial` | Open `docs/index.html` from the claude-setup repo (path in `~/.claude/perfect/config.json` → `repo`). Then offer a hands-on 3-step tour: `/perfect learn` → a tiny `/perfect ui` → `/perfect ship` on a scratch branch. |
| anything else | Treat it as a task in plain words and pick the matching skill (angular, nestjs, ui-design, workflow, …). |

Menu (when empty):
```
 /perfect learn     teach me this repo's conventions      /perfect ui       change or check a screen
 /perfect swarm     big task, cheap parallel helpers      /perfect review   two-stage review of my diff
 /perfect ship      review → test → commit                /perfect mode     dynamic · eco · balanced · max
 /perfect status    budget + who runs on what model       /perfect doctor   check the install
 /perfect taste     your learned design likes/dislikes    /perfect buddy    your companion
 /perfect world     live view of agents at work           /perfect theme    looks
 /perfect tutorial  learn the setup
```
