# Mesmernoti

## Stack

- **Language & runtime**: TypeScript (strict ESM) on Node.js 24
- **Workspace tooling**: Turborepo and pnpm workspaces (`apps/*`, `packages/*`)
- **Architecture**: Vite + React 19 + TanStack Router (`apps/web`), Hono OpenAPI REST (`apps/api`), PostgreSQL 18 + Drizzle ORM `0.45.x` (`packages/db`), Better Auth (`packages/auth`), Zod (`packages/contracts`)
- **Quality & CI**: Biome, Vitest, GitHub Actions CI

## Build approach

Tracer Bullet (vertical slices; each feature built end to end through every layer and working).

## Git

- integration: on
- branch prefix: feat/
- commit: per-milestone

## Commands

```bash
pnpm install        # Install workspace dependencies
pnpm dev            # Start all workspace dev servers
pnpm build          # Build all apps and packages
pnpm check-types    # Typecheck all workspaces
pnpm lint           # Lint and check formatting across all workspaces
pnpm format         # Format and apply safe Biome fixes across the repo
pnpm test           # Run Vitest across web, api, and contracts
```

## Specs

Stored in `docs/specs/`. Format: `docs/specs/NNNN-title/index.md` (`docs/scope/scope.md` tracks slice progress).

## Rules

- Clean Architecture: keep domain rules and Zod contracts (`packages/contracts`) independent of web UI (`apps/web`) and HTTP or DB adapters (`apps/api`, `packages/db`). Outer layers depend on inner layers, never the reverse.
- Strict TypeScript (`strict: true`, `noUncheckedIndexedAccess: true`): forbid `any`, enforce exhaustive types, and use named exports only outside framework entrypoints.
- Organize modules by feature inside apps and packages, follow consistent naming, and add TSDoc comments on shared contracts and public exports.
- Validate all env vars at startup via `@mesmernoti/env`, return typed error envelopes with `request_id` on API failures, and keep UI accessible to WCAG AA.
- Tooling and CI: Biome (`biome.json`) for lint and format, Husky hooks (`.husky/pre-commit` runs `lint-staged` and `pnpm check-types`; `.husky/commit-msg` enforces conventional commits via `.commitlintrc.json`), and GitHub Actions CI (`.github/workflows/ci.yml`) running lint, typecheck, test, and OpenAPI verification.

## Agent skills

- [better-fullstack](.agents/skills/better-fullstack/): `Marve10s/Better-Fullstack`, monorepo scaffold conventions
- [turborepo](~/.agents/skills/turborepo/): `vercel/turborepo`, workspace task pipelines and caching
- [vitest](.agents/skills/vitest/): `antfu/skills`, unit and integration testing conventions
- [zod](.agents/skills/zod/): `pproenca/dot-skills`, schema validation and type inference
- [cloudflare](.agents/skills/cloudflare/): `cloudflare/skills`, Cloudflare Pages and R2 conventions
- [sentry-sdk-setup](.agents/skills/sentry-sdk-setup/): `getsentry/sentry-for-ai`, Node and React error monitoring
- [posthog-instrumentation](.agents/skills/posthog-instrumentation/): `PostHog/posthog-for-claude`, explicit analytics events

Declined: Playwright
MCP servers: PostgreSQL MCP (@modelcontextprotocol/server-postgres, recommended), Sentry MCP (@sentry/mcp-server, recommended), Better Fullstack MCP (recommended), TanStack Docs MCP (@gihan92/tanstack-mcp, recommended)

## Context files

- [apps/web/AGENTS.md](apps/web/AGENTS.md): React 19, Vite, TanStack Router, Tailwind CSS v4, and shadcn/ui frontend
- [apps/api/AGENTS.md](apps/api/AGENTS.md): Hono OpenAPI REST backend and Better Auth route host
- [packages/contracts/AGENTS.md](packages/contracts/AGENTS.md): Shared Zod contracts, OpenAPI spec, and pure extractors
- [packages/db/AGENTS.md](packages/db/AGENTS.md): PostgreSQL 18, Drizzle ORM schema, migrations, and Docker services
- [packages/auth/AGENTS.md](packages/auth/AGENTS.md): Better Auth setup and Drizzle session adapter
- [packages/env/AGENTS.md](packages/env/AGENTS.md): Runtime environment validation for server and web
- [packages/config/AGENTS.md](packages/config/AGENTS.md): Shared strict TypeScript base configuration

_Drafted by /audit from the repo, worth a quick human pass. Edit freely: once a line stops matching this draft, later runs treat it as curated and will flag rather than overwrite it._
