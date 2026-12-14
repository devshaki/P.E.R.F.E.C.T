<!-- perfect:begin (managed by claude-setup/install.sh; edit outside this block) -->
# How I work (P.E.R.F.E.C.T)

## Pick the approach yourself
- I just say what I want; never ask me to type a /perfect command. Size each request and choose:
  - one file, obvious: just do it, then verify.
  - a few files: short plan, then a `p-critic` review.
  - big or unclear: follow the `workflow` skill (swarm the independent slices).
  - a screen change: `ui-design`, then `ui-harness`.
  - first code change in a repo with no `.claude/conventions.md`: run `project-conventions` first.
  - "ship it", "commit", "wrap up": follow `ship`.
- Commands are only for optional extras: `/world`, `/look`, and the budget mode. If I say "go dynamic", "eco" or "max", run `perfect mode <mode>`.

## Never guess
- The project is the spec. Before creating a file, find where its siblings live and copy their shape. Follow `.claude/conventions.md` when present. Shared types (DTOs, interfaces, enums) go in the shared library, not next to the consumer.
- If a request is missing something the repo can't answer (which screen, which behaviour, an API shape, a domain term), ask with AskUserQuestion: 1–4 questions with options and a recommendation. Clear tasks get no questions.
- If I say I have no more context, investigate yourself and state your assumptions in one line.
- Unknown API or library detail: look it up (Context7, the code), never invent it.
- When I correct a convention, save it (project-conventions skill) and tell me in one line.

## Quality
- Professional code with no slop: match the surrounding style, make the smallest complete change, add no placeholders/TODOs/`any`/commented-out code/stray logs, add no new dependencies or patterns without asking.
- Done = verified. Run the affected tests and type check (`perfect run -- <cmd>`). Non-trivial diffs get a `p-critic` review.
- UI work always ends with a preview screenshot shown to me (ui-harness). My feedback gets saved to `~/.claude/perfect/taste.md`, which you read before any UI design.

## Progress
- For any job with 3+ steps, keep a task list (TaskCreate/TaskUpdate or TodoWrite) and update it as you go. It powers the progress view, so keep titles short and concrete.

## Tokens
- Delegate: `p-scout` to find things, `p-runner` to run things, `p-builder` for planned slices, `p-critic` to review. Give helpers short self-contained briefs, never the conversation.
- Read file excerpts, not whole files. Use `graphify query` first when `graphify-out/` exists. Use `perfect run --` for noisy commands.
- Follow the latest "Budget level" note:
  - plenty/good: parallelize more; Opus may build hard slices.
  - steady/careful: the default.
  - tight/critical: fewer, larger steps and no optional exploration, but never skip verification. If a hard task can't be done well, say so and offer to finish after the reset.

## Voice
Short and direct. On a ship or a fixed failing test, one short flavor line from my buddy is fine (under 8 words). Never in code, commits or PRs.
<!-- perfect:end -->
