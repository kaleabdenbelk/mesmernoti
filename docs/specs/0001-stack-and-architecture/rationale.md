# 0001. Rationale: Stack and Architecture

## Context

Mesmernoti V1 is a personal information workspace inspired by Notion where a single authenticated owner creates workspaces, nested pages, and up to three levels of sections, edits rich block documents, uploads images and files, links pages with backlinks, searches titles and text, and restores trashed subtrees. Future versions will introduce AI agents that organize pages and read context through the exact same workspace operations without rebuilding the core system.

Your existing V1 product, backend, and API specifications establish firm boundaries before a single line of code is written: a single modular backend exposing a `/api/v1` REST JSON contract, separate structural node records and Tiptap / ProseMirror JSON documents, PostgreSQL transactions with versioned ordered child collections, and direct object storage uploads via temporary signed URLs. The project uses a Tracer Bullet delivery approach (thin vertical slices end to end) under Beta verification rigor, built by a small team (or solo engineer with AI coding agents) that values fast iteration and minimal operational overhead.

Choosing without a clear stack spec risks mismatched tooling across slices, accidental coupling of editor state to backend internals, or premature distributed infrastructure that slows down V1 shipping.

## Options considered

### Option 1: Modular TypeScript Monorepo (Vite + React, Hono, Drizzle + PostgreSQL, Better Auth)

A pnpm + Turborepo monorepo separating `apps/web` (Vite + React 19 + TanStack Router SPA + Tailwind CSS v4 + shadcn/ui + Tiptap v3 + TanStack Query + Pragmatic Drag and Drop + typed `fetch`), `apps/api` (Hono + `@hono/zod-openapi` + `@hono/node-server` + Drizzle ORM `0.45.x` + `pg` + PostgreSQL 18 + Better Auth at `/api/auth/*` + Pino + S3 SDK), and `packages/contracts` (shared Zod DTOs, V1 error envelope, and headless ProseMirror schema rules), scaffolded via Better Fullstack without tRPC or oRPC and tested with Biome, Vitest, and Playwright (basis: Better Fullstack capabilities, [V1-API-Contracts.md](../../../V1-API-Contracts.md)).

**Pros**:

- Keeps `/api/v1` cleanly decoupled from the browser UI so future AI agents and scripts call the exact same typed contract (basis: [V1-BACKEND-RESPONSIBILITIES.md](../../../V1-BACKEND-RESPONSIBILITIES.md)).
- Shared TypeScript and Zod packages eliminate drift between API validation and frontend forms or editor schemas.
- Drizzle ORM gives direct, type safe access to PostgreSQL JSONB, recursive CTEs, transactions, and `tsvector` full text search without ORM abstraction leaks (basis: Stage c landscape check).

**Cons**:

- Requires coordinating two deployable apps (static web + Node container API) plus CORS and cookie origin config in production.
- Rich editor schema validation must stay synchronized between Tiptap v3 on the client and Zod / ProseMirror validation on the server.

### Option 2: Single Fullstack Next.js App with Prisma and Clerk

One Next.js App Router repository serving React pages, `/api/v1` Route Handlers, Prisma ORM on PostgreSQL, and Clerk for managed authentication (basis: Stage c landscape check).

**Pros**:

- Single deployment target on Vercel with zero cross origin cookie configuration.
- Clerk removes all login UI and session management implementation work.

**Cons**:

- Couples the `/api/v1` backend lifecycle to Next.js serverless route limits, cold starts, and framework upgrades, which conflicts with running a clean long lived modular backend (basis: serverless tradeoffs for stateful APIs).
- Prisma often forces raw SQL escapes for recursive subtree traversal and `tsvector` full text search, while Clerk adds external vendor lock in and per user billing outside your Postgres database.

### Option 3: Polyglot Stack (Vite + React Frontend with Python FastAPI + SQLAlchemy Backend)

A TypeScript Vite + React frontend paired with a Python FastAPI backend using SQLAlchemy and Pydantic over `/api/v1` (basis: Better Fullstack multi ecosystem support).

**Pros**:

- Strong native alignment with Python AI libraries when autonomous organization agents are built later.
- Mature Pydantic request validation and OpenAPI generation out of the box.

**Cons**:

- Splits the team across two languages and toolchains (Python + Node) from day one, preventing shared Zod/TypeScript contracts for complex Tiptap JSON schemas.
- Slower initial Tracer Bullet velocity for a manual V1 workspace where AI organization is explicitly deferred (basis: [scope.md](../../scope/scope.md)).

### Option 4: Self Hosted Single VPS with Fastify, Kysely, and GlitchTip

A Docker Compose stack on one virtual private server running Vite React, Fastify + Kysely, PostgreSQL, MinIO, and GlitchTip managed via Coolify (basis: Stage c landscape check).

**Pros**:

- Predictable flat monthly server bill with full control over data residency and zero external SaaS fees.
- Fastify with Pino and Kysely delivers high Node throughput and raw SQL control.

**Cons**:

- Places OS patching, Postgres backups, disk monitoring, TLS renewal, and MinIO availability on the developer at 2am instead of a managed platform.
- Hand rolling auth or wiring lower level query builders slows down early Tracer Bullet slices.

## Rationale

Option 1 directly fits every force in Context. First, [V1-API-Contracts.md](../../../V1-API-Contracts.md) defines a strict REST `/api/v1` boundary between the editor frontend and a single modular backend so future AI agents can reuse the same operations; separating `apps/web`, `apps/api`, and `packages/contracts` inside a Turborepo monorepo enforces that REST contract physically (explicitly excluding tRPC or oRPC) while letting both apps share Zod DTOs, normalized error envelopes, and headless ProseMirror document rules (basis: [V1-API-Contracts.md](../../../V1-API-Contracts.md)).

Second, V1 relies heavily on PostgreSQL features that punish heavy ORMs: recursive parent/subtree queries for breadcrumbs and Trash, atomic multi table updates for document saves and reference indexes, versioned ordered child collections, JSONB validation, and `tsvector` full text search (basis: [V1-WORKSPACE-ARCHITECTURE.md](../../../V1-WORKSPACE-ARCHITECTURE.md)). Pairing PostgreSQL 18 with `drizzle-orm` `0.45.x`, `drizzle-zod`, and `pg` (`node-postgres`) keeps queries close to SQL while matching Better Auth's stable Drizzle adapter, and mounting Better Auth at `/api/auth/*` behind Vite's `/api/*` dev proxy keeps local cookies same origin while a partial unique index protects automatic default workspace creation against duplicates (basis: `better-auth-best-practices` skill, Stage c landscape check).

Third, operational reality and Tracer Bullet pacing favor boring managed services and clean slice boundaries. Feature 1 stands up only the booting skeleton (`apps/web` shell, Hono `/api/v1/health`, `packages/contracts`, local Docker Compose Postgres 18 + MinIO, Drizzle wiring, Biome, and Vitest smoke test), keeping Sentry, Tiptap v3, S3 presigned uploads, and PostHog in their respective slices so early setup never stalls on later secrets. In production, Cloudflare Pages, a managed Node container on Fly.io or Railway, managed Postgres (with `pg.Pool` tuned for idle disconnects), and Cloudflare R2 with browser reachable presigned URLs avoid serverless limits and object egress fees (basis: operational simplicity for small teams).

## Landscape notes

Verified during Stage (c) on 2026-12-18:

- Local machine check confirmed `node v24.22.0`, `pnpm 12.25.1`, `bun 1.3.14`, `docker 29.10.1`, and `psql 18.3` are already installed.
- `better-fullstack.dev` provides both a CLI (`create-better-fullstack`) and an MCP server (`npx -y create-better-fullstack@latest mcp`) covering Vite React, Hono, Drizzle, PostgreSQL, Better Auth, Pino, and Biome.
- Current 2026 TypeScript defaults align around Vite + TanStack Router SPA for interactive client workspaces, Hono for modular REST APIs, Drizzle ORM for SQL heavy PostgreSQL schemas, Better Auth as the leading open source self hosted auth library, Tiptap v3 for ProseMirror JSON editing, and Cloudflare R2 for S3 compatible zero egress storage.

## References

**Project sources**:

- [V1-WORKSPACE-ARCHITECTURE.md](../../../V1-WORKSPACE-ARCHITECTURE.md): core information model, PostgreSQL candidate, separate structure/content storage, and V1 validation scenario
- [V1-BACKEND-RESPONSIBILITIES.md](../../../V1-BACKEND-RESPONSIBILITIES.md): modular single backend principle, direct signed URL storage rule, and frontend/backend boundaries
- [V1-API-Contracts.md](../../../V1-API-Contracts.md): `/api/v1` REST JSON contract, ETag concurrency, and transaction boundaries
- [scope.md](../../scope/scope.md): Tracer Bullet approach, Beta workflow, and V1 slice plan
- Installed Agent Skills (`better-fullstack`, `hono`, `drizzle-best-practices`, `tanstack-query`, `vitest`, `sentry-sdk-setup`, `posthog-instrumentation`, `turborepo`, `better-auth-best-practices`, `shadcn`, `vercel-react-best-practices`)

**Practices & standards**:

- Modular monolith before microservices for small teams
- Relational database with ACID transactions, JSONB, and native `tsvector` full text search before adding dedicated search or cache services
- Presigned direct to object storage uploads with asynchronous cleanup state
- Managed container hosting for long lived API workloads over serverless execution limits

**Links**:

- Better Fullstack: https://better-fullstack.dev
- Better Fullstack MCP: https://better-fullstack.dev/mcp
- TanStack (platform docs, using SPA TanStack Router): https://tanstack.com/start
- Hono: https://hono.dev
- Drizzle ORM: https://orm.drizzle.team
- Better Auth: https://better-auth.com
- Cloudflare R2: https://developers.cloudflare.com/r2
- Tiptap: https://tiptap.dev
- Vitest: https://vitest.dev
- Playwright: https://playwright.dev
- Sentry: https://sentry.io
- PostHog: https://posthog.com
- Alternatives evaluated: Fastify (https://fastify.dev), Prisma (https://www.prisma.io), Kysely (https://kysely.dev), Clerk (https://clerk.com)
