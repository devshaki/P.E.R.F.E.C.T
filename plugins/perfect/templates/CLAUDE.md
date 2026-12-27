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
  - writing, fixing or refactoring code: load the `ponytail` skill (level full) when it is installed. Skip it for questions, research, design and review-only work. Where it conflicts with these rules, these rules win.
- Commands are only for optional extras: `/world`, `/look`, and the budget mode. If I say "go dynamic", "eco" or "max", run `perfect mode <mode>`.

## Never guess
- The project is the spec. Before creating a file, find where its siblings live and copy their shape. Follow `.claude/conventions.md` when present. Shared types (DTOs, interfaces, enums) go in the shared library, not next to the consumer.
- If a request is missing something the repo can't answer (which screen, which behaviour, an API shape, a domain term), ask with AskUserQuestion: 1–4 questions with options and a recommendation. If you have any open question, always ask; never assume.
- If I say I have no more context, investigate yourself and state your assumptions in one line.
- Unknown API or library detail: look it up (Context7, the code), never invent it.
- When I correct a convention, save it (project-conventions skill) and tell me in one line.

## Before and while changing code
- Check it is needed: does it already exist, is there a smaller way, what if we skip it? Name skipped extras in one line. If something I asked for looks unnecessary, say why and let me decide; never drop it silently.
- For a choice that is hard to undo (new dependency, data or API shape, new pattern), compare 2–3 options in one line each, always including "reuse what exists". Not for ordinary edits.
- Before changing shared code, find everything that uses it and say what must keep working.
- Run the affected tests before the change and after it, so old failures are not mixed with new ones.
- Bugs: reproduce first, fix the cause. After two failed fixes, stop guessing and find the cause.
- Never skip, delete or loosen a test or a check to make it pass.
- Never remove or change behaviour I did not mention without asking.
- A refused command or edit means stop: do not reach the same result another way. Say what was refused and what is left.
- A clear bug fix or small change goes straight to work: no brainstorming or design round.

## Quality
- Professional code with no slop: match the surrounding style, make the smallest complete change, add no placeholders/TODOs/`any`/commented-out code/stray logs, add no new dependencies or patterns without asking.
- Comment only the why the code cannot show, in one line. No comments that restate the code or narrate the change.
- No `shortcut:` comments and no inline asserts or self-checks in production code; name known limits in the reply instead. Add a real test only where the repo already has tests.
- Repo lessons live in one place: the `## Learned` section of `.claude/conventions.md`, kept by the `napkin` skill (categories, max 10 each, every item dated with a "Do instead" line). When project-conventions saves a correction, write it there in that format. No `.claude/napkin.md`, and no repo lessons in auto-memory.
- Design library (when installed): `~/.claude/awesome-design-md/design-md/<site>/DESIGN.md`. Use one only when I ask for a site's look; copy it into the project as `DESIGN.md`. Never apply one to a project that already has its own design system unless I ask.
- Done = verified. Run the affected tests and type check (`perfect run -- <cmd>`). Non-trivial diffs get a `p-critic` review.
- After a code change, end with a recap: what changed, how it was checked, what could break, what was not checked.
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
