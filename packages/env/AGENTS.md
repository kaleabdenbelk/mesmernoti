# Env (`packages/env`)

## Overview

Typed environment variable validation for server and web apps using `@t3-oss/env-core` and Zod. Inherits monorepo rules from [root AGENTS.md](../../AGENTS.md).

## Stack

- **Validation**: `@t3-oss/env-core`, Zod, `dotenv`

## Key files

| File | Owns |
|---|---|
| `src/server.ts` | Server environment schema (`@mesmernoti/env/server`) |
| `src/web.ts` | Browser environment schema (`@mesmernoti/env/web`) |
| `src/native.ts` | Scaffolded native environment module |

## Commands

```bash
pnpm --filter @mesmernoti/env check-types  # Run tsc check
pnpm --filter @mesmernoti/env lint         # Run Biome lint and format check
```

## Conventions

- Register every new environment variable here with an explicit Zod schema so missing or malformed keys fail fast at startup.
- Never expose server secrets in `src/web.ts`.

_Drafted by /audit from the repo, worth a quick human pass. Edit freely: once a line stops matching this draft, later runs treat it as curated and will flag rather than overwrite it._
