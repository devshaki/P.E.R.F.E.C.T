---
name: nestjs
description: Write and review NestJS backend code that matches this project's service scaffold (modules, config, guards, filters, DTOs in the shared lib, schemas, Swagger, tests). Use for any NestJS controller, service, module, DTO, guard, interceptor, pipe, schema, gateway or test work.
user-invocable: false
---

# NestJS

## Order of authority
1. `.claude/conventions.md` and **the sibling service** that is closest to what you are building. Open it and copy its shape: module layout, file names, config service, error filter, response objects.
2. The installed versions (`@nestjs/core`, `mongoose`/`typeorm`/`prisma`, `class-validator`). Look up APIs with Context7 when unsure.

## Placement (most common AI mistake)
- DTOs, request/response classes, shared interfaces, enums and WebSocket message types live in **the shared library** when the repo has one (e.g. `libs/<x>-common/src/backend/class-dto`). Import them by package name or path alias. Create the file there and export it from the library's `index.ts`, then rebuild the library if consumers use its build output.
- One feature = one module folder: `<feature>.module.ts`, `.controller.ts`, `.service.ts`, `schemas/`, and tests next to the code (or in the project's test folder, if that's the convention).

## Patterns
- Config: use the project's config service (often Joi-validated env) and never read `process.env` in feature code. A missing variable fails at boot, not at request time.
- Validation: DTOs with `class-validator` + `class-transformer` and the global `ValidationPipe` (`whitelist`, `transform`). Add Swagger decorators where the project documents its APIs.
- Auth: rely on the existing global guard and its public/skip decorator. Do not add per-route ad-hoc checks.
- Errors: throw Nest HTTP exceptions (or the project's domain errors) and let the global filter shape the response. Never `try/catch` just to log and rethrow.
- Persistence: repository/service owns queries. Use `lean()`/projections for reads in Mongoose. Indexes go in the schema.
- Async: no floating promises. External calls get timeouts. Event and Kafka consumers are idempotent.
- Logging: the project logger, structured, and no secrets.

## Never
- Invent an endpoint shape, an env var, a collection name or a message contract. Find it, or **ask**.
- Add a dependency or a second way of doing something the project already does.
- Use `any` on request/response boundaries.

## Tests
`Test.createTestingModule` with real providers where cheap and mocks at the I/O edge. Run only the affected spec with `perfect run -- npx jest <path>` (or the project script).
