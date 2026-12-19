# Contracts (`packages/contracts`)

## Overview

Shared Zod schemas, OpenAPI definitions, and pure domain rules shared between `apps/web` and `apps/api`. Inherits monorepo rules from [root AGENTS.md](../../AGENTS.md).

## Stack

- **Validation & OpenAPI**: Zod, `@asteasolutions/zod-to-openapi`, Hono OpenAPI helpers
- **Testing**: Vitest and `tsx` (`openapi:verify`)

## Key files

| File | Owns |
|---|---|
| `src/index.ts` | Public schema, DTO, and pure contract exports |
| `src/openapi.json` | Generated OpenAPI specification snapshot |
| `src/verify-openapi.ts` | Script verifying OpenAPI contract consistency |

## Commands

```bash
pnpm --filter @mesmernoti/contracts check-types     # Run tsc check
pnpm --filter @mesmernoti/contracts lint            # Run Biome lint and format check
pnpm --filter @mesmernoti/contracts openapi:verify  # Verify OpenAPI snapshot
pnpm --filter @mesmernoti/contracts test            # Run contracts Vitest suite
```

## Conventions

- Keep domain schemas, pure extractors, and error types free of UI or database runtime side effects.
- Document every exported schema, DTO, and pure helper with TSDoc comments and use named exports only.

## Related specs

- [0001 Stack and Architecture](../../docs/specs/0001-stack-and-architecture/index.md)
- [0002 Data Model](../../docs/specs/0002-data-model/index.md)

_Drafted by /audit from the repo, worth a quick human pass. Edit freely: once a line stops matching this draft, later runs treat it as curated and will flag rather than overwrite it._
