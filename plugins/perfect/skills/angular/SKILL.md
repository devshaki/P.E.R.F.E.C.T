---
name: angular
description: Write and review Angular code the way this project does it, using modern APIs that match the installed Angular version. Use for any Angular component, service, route, form, template, styling or test work. Works on top of the official angular-developer skill.
user-invocable: false
---

# Angular

## Order of authority
1. **This project**: `.claude/conventions.md`, then the nearest sibling feature. Copy its structure, naming, state style and UI library.
2. **The installed version**: read `node_modules/@angular/core/package.json` (or `package.json`). Never use an API newer than that version.
3. **The official `angular-developer` skill** (installed from github.com/angular/skills) for API details. When unsure of an API, look it up with Context7 instead of guessing.

## Defaults for new code (when the version allows and the project does not contradict)
- Standalone components with `ChangeDetectionStrategy.OnPush`. Don't set `standalone: true` explicitly on v19+, where it is the default.
- `inject()` over constructor injection. `input()`, `output()`, `model()`, and `viewChild()`/`contentChild()` signal queries.
- Use signals for local state: `computed()` for derived values, `linkedSignal()` for resettable derived state, `effect()` only for side effects that leave Angular.
- Use `resource()`/`httpResource()` for async reads where available; RxJS for streams and events, bridged with `toSignal()`/`toObservable()`. Subscriptions get `takeUntilDestroyed()`.
- Templates use built-in control flow `@if/@for (track …)/@switch` and `@defer` for heavy below-the-fold parts. No logic heavier than a property read or a `computed()`.
- Forms are typed reactive forms; use Signal Forms only if the project already uses them.
- Routes are lazy `loadComponent`/`loadChildren`, with functional guards and resolvers.
- Bind `class`/`style` instead of `ngClass`/`ngStyle`. Use `NgOptimizedImage` for static images.

## Never
- Migrate existing code to a new style unless asked. A NgModule app stays NgModule; match the file you are in.
- Add a UI library, or mix a second one into a screen. Material, PrimeNG, Tailwind and custom SCSS are all valid; use **the one the screen already uses**, plus the project's tokens.
- Write `any`, use `subscribe` without cleanup, call functions in templates for derived state, or access the DOM directly instead of using Angular APIs.
- Put backend DTOs or shared interfaces in the client if a shared library exists. Import them from it.

## UI work
Follow the `ui-design` skill for looks, and verify with the `ui-harness` skill (screenshot) before saying it is done.

## Tests
Use the project's runner (Karma/Jasmine, Jest or Vitest), `TestBed` with standalone imports, and `HttpTestingController` for HTTP. Run only the affected spec, through `perfect run -- npx ng test --include <spec> --watch=false` (or the project's script).
