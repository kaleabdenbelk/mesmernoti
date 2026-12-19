# Auth (`packages/auth`)

## Overview

Better Auth configuration, session settings, and Drizzle adapter integration shared with `apps/api` and `apps/web`. Inherits monorepo rules from [root AGENTS.md](../../AGENTS.md).

## Stack

- **Authentication**: `better-auth` (`1.6.22`), `@better-auth/core`, `@better-auth/drizzle-adapter`
- **Shared workspace deps**: `@mesmernoti/db`, `@mesmernoti/env`

## Key files

| File | Owns |
|---|---|
| `src/index.ts` | Better Auth instance configuration and exports |
| `tsconfig.json` | Package TypeScript configuration |

## Commands

```bash
pnpm --filter @mesmernoti/auth check-types  # Run tsc check
pnpm --filter @mesmernoti/auth lint         # Run Biome lint and format check
```

## Conventions

- Keep auth secrets and origin URLs validated through `@mesmernoti/env` at startup.
- Use named exports only and avoid leaking internal adapter types across package boundaries.

## Agent skills

- [better-auth-best-practices](~/.agents/skills/better-auth-best-practices/): `better-auth/skills`, Better Auth server, client, session, and Drizzle adapter conventions

## Related specs

- [0001 Stack and Architecture](../../docs/specs/0001-stack-and-architecture/index.md)

_Drafted by /audit from the repo, worth a quick human pass. Edit freely: once a line stops matching this draft, later runs treat it as curated and will flag rather than overwrite it._
