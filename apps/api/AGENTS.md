# API (`apps/api`)

## Overview

Standalone Node.js REST API built with Hono, `@hono/zod-openapi`, Better Auth, and Drizzle ORM. Inherits monorepo rules from [root AGENTS.md](../../AGENTS.md).

## Stack

- **Server & routing**: Hono on `@hono/node-server`, `@hono/zod-openapi`, `@scalar/hono-api-reference`
- **Shared workspace deps**: `@mesmernoti/auth`, `@mesmernoti/contracts`, `@mesmernoti/db`, `@mesmernoti/env`
- **Build & testing**: `tsx` (dev), `tsdown` (bundle), Vitest

## Key files

| File | Owns |
|---|---|
| `src/index.ts` | Hono app setup, auth mount, and HTTP server entrypoint |
| `tsdown.config.ts` | Production ESM bundler configuration |
| `tsconfig.json` | Package TypeScript configuration |

## Commands

```bash
pnpm --filter api dev          # Watch API server with tsx
pnpm --filter api build        # Bundle API with tsdown
pnpm --filter api check-types  # Run tsc build check
pnpm --filter api lint         # Run Biome lint and format check
pnpm --filter api test         # Run API Vitest suite
```

## Conventions

- Organize routes and application use cases by feature while keeping domain invariants separate from HTTP transport details.
- Validate request and response payloads against `@mesmernoti/contracts` schemas and return `{ error, request_id }` envelopes on failure.
- Load server environment variables only through `@mesmernoti/env/server`.

## Agent skills

- [hono](../../.agents/skills/hono/): `honojs/skills`, Hono routing, OpenAPI handlers, middleware, and testing

## Related specs

- [0001 Stack and Architecture](../../docs/specs/0001-stack-and-architecture/index.md)

_Drafted by /audit from the repo, worth a quick human pass. Edit freely: once a line stops matching this draft, later runs treat it as curated and will flag rather than overwrite it._
