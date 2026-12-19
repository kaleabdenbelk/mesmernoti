# Database (`packages/db`)

## Overview

PostgreSQL 18 schema, Drizzle ORM client, migrations, and local Docker infrastructure for Mesmernoti. Inherits monorepo rules from [root AGENTS.md](../../AGENTS.md).

## Stack

- **Database & ORM**: PostgreSQL 18, Drizzle ORM (`0.45.x`), `drizzle-kit`, `pg` (`node-postgres`)
- **Local infra**: Docker Compose (`docker-compose.yml`)

## Key files

| File | Owns |
|---|---|
| `src/index.ts` | Drizzle client pool and database exports |
| `src/schema/index.ts` | Combined schema exports |
| `src/schema/auth.ts` | Better Auth tables |
| `src/schema/task.ts` | Starter scaffold schema (replaced by domain schema) |
| `drizzle.config.ts` | Drizzle Kit migration configuration |
| `docker-compose.yml` | Local PostgreSQL container setup |

## Commands

```bash
pnpm --filter @mesmernoti/db db:start      # Start local Docker services
pnpm --filter @mesmernoti/db db:generate   # Generate SQL migrations
pnpm --filter @mesmernoti/db db:migrate    # Apply Drizzle migrations
pnpm --filter @mesmernoti/db db:push       # Push schema directly during dev
pnpm --filter @mesmernoti/db db:studio     # Open Drizzle Studio
pnpm --filter @mesmernoti/db check-types  # Run tsc check
pnpm --filter @mesmernoti/db lint         # Run Biome lint and format check
```

## Conventions

- Keep `drizzle-orm` on `0.45.x` for Better Auth Drizzle adapter compatibility.
- Enforce ownership isolation, composite foreign keys, and database triggers in SQL migrations rather than relying on client checks alone.

## Agent skills

- [drizzle-best-practices](../../.agents/skills/drizzle-best-practices/): `honra-io/drizzle-best-practices`, PostgreSQL Drizzle schema, relations, and query patterns

## Related specs

- [0002 Data Model](../../docs/specs/0002-data-model/index.md)

_Drafted by /audit from the repo, worth a quick human pass. Edit freely: once a line stops matching this draft, later runs treat it as curated and will flag rather than overwrite it._
