# 0001. Stack and Architecture

**Date**: 2026-12-18
**Status**: In Progress

## Summary

Mesmernoti will be built as a TypeScript monorepo (`apps/web`, `apps/api`, and `packages/contracts`) with a Vite React workspace frontend, a standalone Hono REST backend, and PostgreSQL for storage. The backend exposes a clean `/api/v1` JSON contract backed by Drizzle ORM (a SQL first TypeScript database layer), Better Auth for accounts and sessions, and S3 compatible object storage for file attachments. In Feature 1, Better Fullstack scaffolds the booting monorepo skeleton with local Docker Postgres and MinIO, while slice integrations (Sentry, Tiptap v3, S3 uploads, and PostHog) land cleanly in their own vertical slices.

## Decision

**Chosen option**: Option 1: Modular TypeScript Monorepo (Turborepo + pnpm, Vite + React 19 + TanStack Router, Hono + Zod OpenAPI, Drizzle ORM + PostgreSQL 18, Better Auth, MinIO / Cloudflare R2, Pino + Sentry + PostHog, Biome + Vitest + Playwright).

**Implementation skills**: `better-fullstack` (`Marve10s/Better-Fullstack`, `.agents/skills/better-fullstack/`) · `hono` (`honojs/skills`, `.agents/skills/hono/`) · `drizzle-best-practices` (`honra-io/drizzle-best-practices`, `.agents/skills/drizzle-best-practices/`) · `tanstack-query` (`tanstack-skills/tanstack-skills`, `.agents/skills/tanstack-query/`) · `vitest` (`antfu/skills`, `.agents/skills/vitest/`) · `sentry-sdk-setup` (`getsentry/sentry-for-ai`, `.agents/skills/sentry-sdk-setup/`) · `posthog-instrumentation` (`PostHog/posthog-for-claude`, `.agents/skills/posthog-instrumentation/`) · `turborepo` (`vercel/turborepo`, `~/.agents/skills/turborepo/`) · `better-auth-best-practices` (`better-auth/skills`, `~/.agents/skills/better-auth-best-practices/`) · `shadcn` (`shadcn/ui`, `~/.agents/skills/shadcn/`) · `vercel-react-best-practices` (`vercel-labs/agent-skills`, `~/.agents/skills/vercel-react-best-practices/`)

## Rationale

Reasoning and options: see [rationale.md](rationale.md).

## Proposed stack

| Layer                    | Choice                                                                                       | Reason                                                                                                                                                                                                                                                                                                                                          |
| ------------------------ | -------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Repo & runtime           | Turborepo + pnpm workspaces on Node.js 24 (`apps/web`, `apps/api`, `packages/contracts`)     | Separates UI, modular API, and shared Zod DTOs/schemas with ESM (`tsx` dev, `tsc` build) and fast package tasks.                                                                                                                                                                                                                                |
| Frontend & routing       | Vite + React 19 + TanStack Router (SPA) + typed `fetch` (`openapi-fetch`)                    | Fast client side workspace navigation, Vite `/api/*` dev proxy for same origin cookies, and typed REST calls (not TanStack Start SSR).                                                                                                                                                                                                          |
| Styling & UI primitives  | Tailwind CSS v4 + shadcn/ui + Lucide icons                                                   | Provides accessible WCAG AA dialog, menu, and command primitives with clean neutral theming.                                                                                                                                                                                                                                                    |
| Rich block editor        | Tiptap v3 (React) + shared headless ProseMirror schema & Zod limits (Slice 3)                | Matches V1 JSON contracts; `packages/contracts` fails closed without stripping unknown nodes and tracks `schema_version`.                                                                                                                                                                                                                       |
| Client state & tree drag | TanStack Query v5 + Pragmatic Drag and Drop                                                  | Handles serialized per document autosave mutations and accessible pointer or keyboard tree reordering.                                                                                                                                                                                                                                          |
| Backend REST API         | Hono (`@hono/zod-openapi` + `@hono/node-server`, no tRPC or oRPC)                            | Serves `/api/v1` JSON with V1 error envelopes (`{ error, request_id }`), CORS exposing `ETag` and allowing `If-Match`, and zero microservices.                                                                                                                                                                                                  |
| Primary DB & ORM         | PostgreSQL 18 + Drizzle ORM (`0.45.x` + `drizzle-zod`) + `pg` (`node-postgres`)              | Supports ACID, JSONB, recursive CTEs, `tsvector`, partial unique default workspace index, and Neon idle resilient `pg.Pool`.                                                                                                                                                                                                                    |
| Auth & sessions          | Better Auth mounted at `/api/auth/*` (cookie sessions + Drizzle adapter)                     | Self sovereign email and password auth in Postgres; same origin via Vite proxy locally and shared apex subdomains or edge proxy in prod.                                                                                                                                                                                                        |
| Object storage           | AWS S3 SDK with Docker MinIO (dev) and Cloudflare R2 (prod) (Slice 4)                        | Signs URLs with browser reachable endpoints plus bucket CORS, checks magic bytes on complete, and tracks retryable cleanup with zero R2 egress.                                                                                                                                                                                                 |
| Logging & errors         | Pino (redacted JSON logs) + Sentry (Node and React) (Slice 2)                                | Captures request context (`request_id`) without leaking document text or secrets while surfacing server and client crashes early.                                                                                                                                                                                                               |
| Product analytics        | PostHog (explicit events only, autocapture off) (Slice 6)                                    | Tracks signup, workspace, and save activation metrics while keeping private page content out of telemetry.                                                                                                                                                                                                                                      |
| Quality & testing        | Biome (lint/format) + Vitest (unit/API) + Playwright (E2E)                                   | Fast single tool formatting plus in process Hono and Postgres integration tests and browser verification.                                                                                                                                                                                                                                       |
| Local dev infra          | Docker Compose (PostgreSQL 18 + MinIO)                                                       | Reproducible local database and S3 storage with clean resets for integration tests.                                                                                                                                                                                                                                                             |
| Production hosting       | Cloudflare Pages (web) + Fly.io or Railway (Hono) + Neon or managed Postgres + Cloudflare R2 | Low ops managed platform avoiding container orchestration while keeping long lived Node API connections stable.                                                                                                                                                                                                                                 |
| Scaffolding baseline     | Better Fullstack (`create-better-fullstack` CLI or MCP)                                      | Scaffolds Feature 1 booting skeleton (`--frontend tanstack-router --backend hono --runtime node --database postgres --orm drizzle --auth better-auth --api openapi --validation zod --css-framework tailwind --ui-library shadcn-ui --db-setup docker --package-manager pnpm --workspace-shape monorepo`); slice tools wire up in later slices. |

## Consequences

**Positive**:

- End to end TypeScript with shared Zod contracts catches API payload and document schema drift before runtime.
- Clean `/api/v1` REST boundary lets future AI agents use the exact same workspace operations as the React frontend.
- PostgreSQL plus Drizzle handles relational integrity, versioned child collections, JSONB documents, and `tsvector` search in one database without extra search or cache servers.
- Managed frontend, container API, managed Postgres, and R2 keep 2am operations minimal with zero object storage egress fees.

**Negative / tradeoffs**:

- Separate `apps/web` and `apps/api` deployments require shared apex subdomains (`app.` and `api.`) or a `/api/*` edge proxy in production, plus explicit CORS exposing `ETag` and allowing `If-Match`.
- Pinning `drizzle-orm` `0.45.x` with `drizzle-zod` preserves stable Better Auth compatibility today, while delaying adoption of Drizzle v1 (`defineRelations`) until its RC stabilizes.
- Maintaining shared headless ProseMirror schema rules and Zod limits in `packages/contracts` alongside Tiptap v3 extensions adds schema sync work whenever a new block type ships.
- Using Sentry and PostHog adds two external SaaS accounts, DSN keys, and privacy discipline (keeping autocapture off and redacting logs).

**Neutral**:

- Turborepo conventions require package level scripts (`turbo run <task>`) rather than monolithic root scripts.
- Better Auth creates its own core identity and session tables in PostgreSQL alongside Mesmernoti domain tables.

## Follow-up

- [ ] During `/audit` (`Coding standards & tooling`), create root `AGENTS.md` and index project wide skills (`better-fullstack`, `hono`, `drizzle-best-practices`, `tanstack-query`, `shadcn`, `vercel-react-best-practices`, `turborepo`, `vitest`) in `## Rules` / `## Agent skills`.
- [ ] Place area scoped skill conventions in nested `AGENTS.md` files once those directories exist (`better-auth-best-practices` in auth, `sentry-sdk-setup` and `posthog-instrumentation` in observability/analytics), linked as one line pointers from root `AGENTS.md`.
- [ ] Consider installing a Biome skill or capturing Biome formatting and lint rules directly in root `AGENTS.md` (the automated `biome-js` / `biome-developer` skill installs did not complete).
- [ ] Connect chosen optional MCP servers in your local MCP config when ready (`Better Fullstack MCP` via `npx -y create-better-fullstack@latest mcp`, `PostgreSQL MCP`, and `Sentry MCP`) and record active servers plus skipped Playwright tools in `AGENTS.md` so future runs do not re-offer them.
- [ ] Provision required environment variables before each slice lands (`DATABASE_URL`, `BETTER_AUTH_SECRET`, `BETTER_AUTH_URL`, S3 / MinIO / R2 credentials, `SENTRY_DSN`, `POSTHOG_KEY`).
- [ ] Proceed with the next Foundation specs in [scope.md](../../scope/scope.md): `/architect data model` and `/architect design system & UI foundation`.
