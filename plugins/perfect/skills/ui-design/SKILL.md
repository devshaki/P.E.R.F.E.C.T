---
name: ui-design
description: Make UI look great AND consistent with the rest of the product. Routes to the right design skill (Impeccable, Taste, UI UX Pro Max, frontend-design) for the job, enforces the project's design tokens, and verifies with screenshots. Use for any visual change, new screen, restyle, design review or "make it look good" request.
user-invocable: false
---

# UI design

## Before you design: read the user's taste
Read `~/.claude/perfect/taste.md`, the user's personal design taste learned from past feedback. **Hard rules are non-negotiable; Likes and Dislikes steer every choice.** Project-specific taste lives in `.claude/conventions.md` → UI system. When taste and the project's tokens conflict, the project's tokens win for consistency, and you mention the conflict.

## Pick the right tool for the job
| Job | Use | Why |
|---|---|---|
| Change or add to an existing screen (most work) | **impeccable** (critique → polish) + the project's tokens | Fixes what exists; its detectors catch AI-slop patterns without spending tokens |
| Audit a screen or a whole client | **impeccable** audit, or `npx impeccable detect <dir>` | Rule-based, cheap |
| Brand-new product or a client with no design system | **ui-ux-pro-max** for palette, type scale and spacing, then write `DESIGN.md` | Design-system generator |
| Bold landing/marketing page, "make it stunning" | **design-taste-frontend** (Taste) | Most distinctive, but slow and token-heavy: only at budget level good/plenty, or when the user asks |
| Anything else | **frontend-design** principles | Solid baseline |

If one of these skills is not installed, carry on with the rules below and mention `perfect doctor`.

## Consistency rules (always)
1. **Tokens first.** Read `DESIGN.md` / the theme file / existing SCSS variables or Tailwind config before writing a style. Never introduce a new color, radius, shadow or font size when one already exists for that purpose. If a value is really missing, add it to the token source and use it from there.
2. **Reuse components.** Look for an existing button, card, table, dialog or form-field pattern in the project (and its UI library) before building one.
3. **Match siblings.** A new screen should look like it shipped with the others: same page header, spacing rhythm, density and empty-state style. When the user has several clients, compare them and keep shared patterns identical.
4. **States are part of the design.** Every data view has loading, empty, error and long-content/overflow states.
5. **Accessible by default:** semantic elements, labels, focus visible, contrast ≥ 4.5:1, keyboard paths, and `aria-*` only where semantics can't express it.
6. **RTL/Hebrew:** use logical properties (`margin-inline-start`, `padding-inline`, `inset-inline`), with no hard-coded left/right, when the app supports `dir="rtl"`.

## Anti-slop (looks)
Avoid the generic AI look: purple-to-blue gradients, everything in rounded cards, random emoji icons, centered-everything layouts, five accent colors, Inter-by-default, and decorative blur blobs. Hierarchy should come from type scale, weight and spacing, not from boxes and shadows.

## Preview loop: every UI task, no exceptions
1. Build it, then screenshot it with the `ui-harness` skill (before/after when changing an existing screen).
2. Look at it yourself first and fix anything that breaks the taste profile or the tokens.
3. **Show the preview to the user**: send the PNG (SendUserFile, or give its path), with 1–3 lines on what changed. For a new screen at budget level good/plenty, offer two variants side by side.
4. Ask with AskUserQuestion: *Looks good* / *Tweak it* (let them type). Never call UI work done before the user has seen it.
5. Apply the feedback, preview again, and repeat until they're happy.

## Taste memory: learn from every round of feedback
Each time the user reacts to a preview, distill it into `~/.claude/perfect/taste.md`. If it is missing, copy it from `${CLAUDE_PLUGIN_ROOT}/templates/taste.md`.
- One line per preference, phrased as a reusable rule rather than a one-off fix. For example, "too cloudy" becomes `- Avoid hazy/blurred/glass backgrounds; prefer crisp solid surfaces (×1)`.
- Put it under **Dislikes** or **Likes**. If it repeats an existing line, merge it and bump the count `(×N)` instead of adding a duplicate.
- At ×3 or more, move it to **Hard rules**.
- Feedback that is about this project only (brand colors, a client's layout) goes to `.claude/conventions.md`, not taste.md.
- Keep taste.md under ~60 lines by merging similar items.
- Tell the user in one line what you learned (e.g. `🎨 learned: no glassy backgrounds (×2)`).
- `p-critic` checks UI diffs against the Hard rules.
