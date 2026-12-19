# 0003. Authentication and Accounts

**Date**: 2026-12-19
**Status**: Proposed

## Summary

Mesmernoti will complete and harden its existing Better Auth email and password setup so users can register, sign in, keep sessions across browser reloads, and sign out safely. All protected backend API routes will deny unauthenticated requests by default, forward sliding session refreshes, and pass the verified user ID down to database ownership checks. Adding database backed rate limiting, strict input normalization, case insensitive email uniqueness, and accessible login forms makes the authentication slice ready for full production rigor without blocking workspace onboarding on email delivery.

## Context

Feature 1 scaffolded an initial Better Auth baseline across `packages/db/src/schema/auth.ts`, `packages/auth/src/index.ts`, `apps/api/src/index.ts`, and starter login routes in `apps/web`. That skeleton boots locally, yet several load bearing production rules remain undecided: password and email normalization limits, session expiry and caching, database uniqueness guards, brute force rate limiting, proxy IP trust, uniform API error envelopes, and client handling for expired sessions.

Spec `0002` relies on an authenticated `owner_id` referencing `user.id` for every workspace, page, document, asset, and search query. At the same time, Feature 5 carries the **GA** rigor tier in `docs/scope/scope.md` and handles sensitive personal information (email addresses, password hashes, session tokens, and client IP addresses). Any weak boundary on `/api/v1/*`, silent sign out failure, stale session cache, spoofable rate limit bucket, or leaked credential in logs creates a direct security exposure.

Finally, Feature 5 must respect clean boundaries inside Slice 1 and the production hosting model from Spec `0001`. Default personal workspace creation belongs to Feature 6 (`Core workspace and page loop`), while browser to API requests travel through a same origin `/api/*` proxy in both Vite development and Cloudflare production.

## Requirements

**User stories**:
- As a new user, I want to register with my name, email, and password so I can access my account immediately.
- As a returning user, I want my session to stay active across browser reloads and expire or revoke cleanly when I sign out.
- As a workspace owner, I want every API endpoint to verify my session and isolate my identity so unauthenticated or non owner requests are always rejected.

**Acceptance criteria**:
- **AC-1**: `packages/db/src/schema/auth.ts` preserves all scaffolded Better Auth columns on `user`, `session`, `account`, and `verification` (retaining existing `timestamp` columns), adds functional unique index `user_email_lower_uidx` on `lower(email)` alongside `user_email_unique`, adds composite unique index `account_provider_account_uidx` on `(provider_id, account_id)`, and exports `rateLimit = pgTable("rate_limit", ...)` (`id`, `key` unique, `count`, `lastRequest` mapped to `last_request` bigint) so Better Auth's Drizzle adapter maps cleanly with zero remapping, applied via a Drizzle PostgreSQL migration ordered after normalizing any pre existing mixed case `user.email` rows and coordinated with Spec `0002`'s initial migration.
- **AC-2**: Users can register via `POST /api/auth/sign-up/email` with a trimmed display name (2 to 100 characters), trimmed lowercased email, and password (8 to 128 characters, hashed with Better Auth default `scrypt`); a Hono pre handler normalizes and validates inputs before `auth.handler` runs, pins `emailAndPassword` (`enabled: true`, `minPasswordLength: 8`, `maxPasswordLength: 128`, `autoSignIn: true`, `requireEmailVerification: false`, `disableSignUp: false`), forces `rememberMe: true`, disables unused V1 Better Auth routes via `disabledPaths`, maps both normal duplicate checks and concurrent PostgreSQL `23505` violations on `user_email_lower_uidx` to `422` (`USER_ALREADY_EXISTS_USE_ANOTHER_EMAIL`) with an explicit `"An account with this email already exists"` UI prompt and switch to sign in action, and never provisions workspaces (deferred to Feature 6).
- **AC-3**: Users can sign in via `POST /api/auth/sign-in/email` using trimmed lowercased email and password (normalized by the Hono pre handler, with `SignInForm` validating only non empty password rather than `min(8)`); failed credentials always return a generic `"Invalid email or password"` error without revealing account existence, while successful sign in forces `rememberMe: true` and sets an `httpOnly`, `SameSite=Lax` (`Secure` and `__Secure-` prefix via `advanced.useSecureCookies: env.NODE_ENV === "production"`) session cookie valid for 7 days with a 1 day sliding refresh (`updateAge`) persisted in PostgreSQL with `cookieCache` disabled so sessions survive reloads and revoke immediately on sign out.
- **AC-4**: Users can sign out via `POST /api/auth/sign-out`; a thin server guard ensures PostgreSQL session deletion errors fail loudly with HTTP `500` instead of silently returning `200`, while normal sign out deletes the active session row immediately and clears the cookie (`200 { success: true }` even if no cookie was present), and the web client disables the control while pending, waits for server confirmation before clearing TanStack Query caches and Better Auth's session signal and navigating to `/login`, and shows an error toast without clearing local state if sign out fails.
- **AC-5**: Every `/api/v1/*` endpoint enforces authentication by default via Hono `requireAuth` middleware over a split public and protected `OpenAPIHono<AppEnv>` router (exact path allowlist: `/api/v1/health`, `/api/v1/openapi.json`, `/api/v1/docs`), resolving the session from PostgreSQL with `auth.api.getSession({ headers, returnHeaders: true })`, forwarding any refreshed `Set-Cookie` headers to the response, surfacing database errors as `500 INTERNAL_ERROR` (never swallowing them as `401`), injecting non null typed `user` and `session` into Hono context (for downstream `ownerId = user.id` checks), replacing `/api/v1/private` with `GET /api/v1/me` returning `snake_case` fields without `session.token`, declaring `cookieAuth` (`in: "cookie"`) in OpenAPI, regenerating `packages/contracts/src/openapi.json` for CI `openapi:verify`, and rejecting missing, expired, or revoked sessions with HTTP `401` matching `ErrorEnvelopeSchema` (`{ error: { code: "UNAUTHORIZED", message: "Authentication required" }, request_id }`).
- **AC-6**: Better Auth enforces PostgreSQL backed rate limiting on `/api/auth/*` (enabled when `env.AUTH_RATE_LIMIT_ENABLED ?? env.NODE_ENV === "production"`, exposed via a `createAuth()` factory for deterministic testing) with `window: 60`, `max: 100`, and explicit `customRules` setting `"/sign-in/email"` and `"/sign-up/email"` to `{ window: 60, max: 10 }` (overriding Better Auth's built in `10s / 3` rule), resolving client IP using `trustedProxies` from optional `TRUSTED_PROXY_CIDRS` alongside `ipAddressHeaders: ["cf-connecting-ip", "x-forwarded-for"]` (with edge origin lockdown documented), keeping `advanced.disableOriginCheck: false` in all environments including tests, enforcing `trustedOrigins` from `env.CORS_ORIGIN`, handling Better Auth `429` responses that omit `Content-Type: application/json`, and replacing `hono/logger` with PII safe request logging (`{ request_id, method, path, status, userId? }`, no query string, body, headers, or email) plus sanitized `x-request-id` and redacted Better Auth logging.
- **AC-7**: Browser route guards redirect unauthenticated visitors from protected routes to `/login?redirect=<safeRelativePath>` (rejecting external URLs, `//`, `\`, `%2f`, `%5c`, whitespace, control characters, and `/login` self loops, falling back to `/dashboard`), avoid redirecting to `/login` on transient `429` or `5xx` errors in `beforeLoad`, default `/login` to Sign In (supporting `?mode=signup` and preserving typed email across toggles), redirect already authenticated visitors away from `/login` to the validated target or `/dashboard`, and route all `/api/v1/*` requests through a typed client wired to TanStack Query that deduplicates concurrent `401` handling by clearing Query caches, refreshing Better Auth's session signal, showing `"Session expired, please sign in again"`, and redirecting to `/login?redirect=<currentPath>` (skipped if already on `/login`).
- **AC-8**: The `/login` sign in and sign up forms (`SignInForm`, `SignUpForm`, and `UserMenu` using named exports) meet WCAG AA accessibility immediately with `noValidate` forms, associated `<Label>` elements, HTML `autocomplete` attributes (`email`, `current-password`, `new-password`, `name`), `aria-invalid` and `aria-describedby` error bindings, submit buttons kept enabled while editing (disabled only during submission), semantic theme tokens (`text-destructive` and accessible foregrounds), focus moved to the first invalid input on client errors or a `role="alert"` `tabIndex={-1}` summary on server errors (with explicit duplicate email and `429` retry after copy), and an accessible `type="button"` inline toggle between sign in and sign up modes.

## Options considered

### Option 1: Hardened Cookie Session Better Auth with PostgreSQL Rate Limiting and Default Deny API Middleware

Configure the existing Better Auth instance (`packages/auth`) via a `createAuth()` factory for strict email and password authentication (7 day session, 1 day `updateAge`, `cookieCache` disabled, `scrypt` password hashing, `disabledPaths` restricting unused V1 routes), add a Hono pre handler for normalization and error mapping, add PostgreSQL unique indexes and the `rate_limit` table in `packages/db`, enforce a default deny `requireAuth` middleware with `Set-Cookie` refresh forwarding across `/api/v1/*`, install `@tanstack/react-query` in `apps/web`, and upgrade `/login` and the API client to WCAG AA and `401` redirect handling.

**Pros**:
- Reuses Better Auth (`1.6.22`), Drizzle, Hono, and TanStack Router already in the repo without adding Redis, external auth SaaS, or email providers.
- Direct PostgreSQL session lookup plus `Set-Cookie` refresh forwarding guarantees instant session revocation on sign out and accurate sliding expiry.
- Database backed rate limiting with explicit `customRules`, `trustedProxies`, and `lower(email)` indexing works cleanly across restarts and multiple API instances.

**Cons**:
- Every authenticated `/api/v1/*` request performs one indexed PostgreSQL session lookup instead of reading an in cookie HMAC cache.
- Deferring email verification and password reset means V1 users cannot self recover forgotten passwords until a later slice wires an email provider.

### Option 2: Cookie Session with 5 Minute Cookie Cache and In Memory Rate Limiting

Keep `packages/db` untouched without a `rate_limit` table, enable Better Auth's 5 minute `cookieCache`, and use in memory rate limiting alongside per route auth checks in Hono.

**Pros**:
- Avoids a session database read on warm requests and skips adding the `rate_limit` table.
- Minimal setup effort inside `packages/auth`.

**Cons**:
- A signed out or revoked session remains accepted up to 5 minutes until `cookieCache` expires, violating strict revocation expectations.
- In memory rate limits reset on every API restart and fail to share counters across multiple API instances, while per route auth opt in risks leaving a future `/api/v1/*` route unprotected.

### Option 3: Cookie Session Plus Bearer Token Plugin and Custom Hono Auth Wrapper

Enable Better Auth's `bearer` plugin immediately alongside cookies, add custom Argon2id hashing and custom CSRF double submit headers, and expose `/api/v1` auth proxy endpoints for sign in and sign up.

**Pros**:
- Prepares programmatic bearer token authentication before external AI agent clients exist.
- Avoids relying solely on `SameSite=Lax` and `trustedOrigins` for CSRF checks.

**Cons**:
- Expands V1 attack surface and OpenAPI contract maintenance for token clients that are still deferred past V1.
- Wrapping Better Auth endpoints or adding native Argon2 bindings adds custom maintenance code without solving a measured V1 requirement.

## Decision

**Chosen option**: Option 1: Hardened Cookie Session Better Auth with PostgreSQL Rate Limiting and Default Deny API Middleware.

Feature 5 will harden the existing Better Auth setup into a cookie only session architecture backed by PostgreSQL indexes, database rate limiting, a Hono normalization pre handler, default deny `/api/v1/*` middleware, and WCAG AA auth UI flows.

**Implementation skills**: `better-auth-best-practices` (`better-auth/skills`, `~/.agents/skills/better-auth-best-practices/`) · `hono` (`honojs/skills`, `.agents/skills/hono/`) · `tanstack-router` (`tanstack-skills/tanstack-skills`, `.agents/skills/tanstack-router/`) · `tanstack-query` (`tanstack-skills/tanstack-skills`, `.agents/skills/tanstack-query/`) · `shadcn` (`shadcn/ui`, `~/.agents/skills/shadcn/`) · `zod` (`pproenca/dot-skills`, `.agents/skills/zod/`) · `vitest` (`antfu/skills`, `.agents/skills/vitest/`)

## Rationale

Mesmernoti already has Better Auth `1.6.22` and PostgreSQL 18 running in the scaffold, and Spec `0001` supports routing browser traffic through a same origin `/api/*` edge proxy in production. Committing to that same origin `/api/*` proxy with `httpOnly`, `SameSite=Lax` host only cookies (`useSecureCookies: env.NODE_ENV === "production"`) and `trustedOrigins` avoids cross subdomain cookie complexity and keeps auth tokens out of `localStorage` and session cookies unreadable from browser JavaScript (even though Better Auth's JSON response for sign in and sign up still includes the raw `token` string, the bearer plugin remains disabled).

Because Feature 5 is a **GA** slice where ownership, strict input normalization, and revocation correctness matter far more than saving a single indexed database read, disabling `cookieCache` ensures sign out invalidates sessions immediately on the next request. Forwarding `Set-Cookie` headers on `getSession` ensures sliding refreshes actually persist in the browser, while the Hono pre handler closes real Better Auth `1.6.22` gaps around whitespace trimming, `rememberMe: false`, concurrent `23505` duplicate errors, and silent sign out delete failures without wrapping or replacing Better Auth itself.

## Feature design

**Data model sketch**:
Preserves all existing columns and `timestamp` types in [auth.ts](file:///home/fugitora/Projects/experiment/zendro/mesmernoti/packages/db/src/schema/auth.ts), adds two unique indexes (`user_email_lower_uidx` and `account_provider_account_uidx`), and exports `rateLimit` mapped to table `rate_limit` for Better Auth database rate limit storage (note: updates Spec `0002` assumption that `auth.ts` stays unchanged):

| Entity (Drizzle export) | Table name | Primary key | Foreign keys | Indexes & uniqueness | Key columns |
| --- | --- | --- | --- | --- | --- |
| `user` | `user` | `id` (`text`) | None | Unique `email` (`user_email_unique`), new unique index `user_email_lower_uidx` on `lower(email)` | `id`, `name` (`text`, not null), `email` (`text`, not null), `email_verified` (`boolean`, default `false`, not null), `image` (`text`, nullable), `created_at`, `updated_at` |
| `session` | `session` | `id` (`text`) | `user_id` -> `user.id` (`ON DELETE CASCADE`) | Unique `token`, index `session_userId_idx` on `user_id` | `id`, `expires_at`, `token`, `ip_address` (nullable), `user_agent` (nullable), `user_id`, `created_at`, `updated_at` |
| `account` | `account` | `id` (`text`) | `user_id` -> `user.id` (`ON DELETE CASCADE`) | Index `account_userId_idx` on `user_id`, new unique index `account_provider_account_uidx` on `(provider_id, account_id)` | `id`, `account_id`, `provider_id`, `user_id`, `access_token`, `refresh_token`, `id_token`, `access_token_expires_at`, `refresh_token_expires_at`, `scope`, `password`, `created_at`, `updated_at` |
| `verification` | `verification` | `id` (`text`) | None | Index `verification_identifier_idx` on `identifier` | `id`, `identifier`, `value`, `expires_at`, `created_at`, `updated_at` |
| `rateLimit` | `rate_limit` | `id` (`text`) | None | Unique `key` | `id`, `key` (`text`, not null), `count` (`integer`, not null), `lastRequest` (`last_request`, `bigint` mode `"number"`, not null) |

**State transitions**:
- `Unauthenticated` -> `POST /api/auth/sign-up/email` or `POST /api/auth/sign-in/email` (`rememberMe: true` forced) -> `Authenticated` (row created in `session`, `httpOnly` cookie issued).
- `Authenticated` -> active `/api/v1/*` or `/api/auth/get-session` request after 24 hours (`updateAge: 86400`) -> `Authenticated` (`session.expires_at` extended by 7 days and refreshed `Set-Cookie` forwarded to client).
- `Authenticated` -> `POST /api/auth/sign-out` or `expires_at <= now` -> `Unauthenticated` (`session` row deleted or expired; subsequent `/api/v1/*` calls return `401`).

**API surface**:
Better Auth owns `/api/auth/*` (mounted behind Hono normalization and sign out guards), with unused V1 routes disabled via `disabledPaths`: `/update-user`, `/change-email`, `/change-password`, `/delete-user`, `/sign-in/social`, `/link-social`, `/unlink-account`, `/list-accounts`, `/request-password-reset`, `/reset-password`. Hono owns `/api/v1/*` with split public and protected `OpenAPIHono<AppEnv>` routers (exact allowlist: `/api/v1/health`, `/api/v1/openapi.json`, `/api/v1/docs`).

| Endpoint | Method | Key inputs | Key outputs | Auth | Key errors |
| --- | --- | --- | --- | --- | --- |
| `/api/auth/sign-up/email` | `POST` | `name:string` (trimmed, 2..100), `email:string` (trimmed lowercased), `password:string` (8..128); `rememberMe` forced `true` | `user`, `token` (cookie set) | Public (CORS `trustedOrigins`) | `400`/`422` validation, `422` `USER_ALREADY_EXISTS_USE_ANOTHER_EMAIL` (including PG `23505` race), `429` rate limit (may omit JSON `Content-Type`) |
| `/api/auth/sign-in/email` | `POST` | `email:string` (trimmed lowercased), `password:string` (non empty); `rememberMe` forced `true` | `user`, `token` (cookie set) | Public (CORS `trustedOrigins`) | `401` invalid credentials (generic `"Invalid email or password"`), `429` rate limit |
| `/api/auth/sign-out` | `POST` | Session cookie | `{ success: true }` (cookie cleared) | Session cookie (optional; returns `200` if absent) | `500` if PostgreSQL session delete fails |
| `/api/auth/get-session` | `GET` | Session cookie | `{ user, session }` or `null` | Session cookie | `429` rate limit |
| `/api/v1/me` | `GET` | Session cookie | `{ user: { id, email, name, email_verified, created_at }, session: { id, expires_at } }` (ISO datetimes, no `token`) | `cookieAuth` (required) | `401` `ErrorEnvelopeSchema` (`UNAUTHORIZED`), `500` `INTERNAL_ERROR` |
| `/api/v1/health` | `GET` | None | `{ status: "ok" }` | Public allowlist (exact path) | None |

**Value sourcing**:
| Action | Value produced / displayed | Source |
| --- | --- | --- |
| `POST /api/auth/sign-up/email` | Normalized `email`, trimmed `name`, validated `password`, forced `rememberMe: true` | Hono pre handler normalizing raw JSON request body before passing to `auth.handler` (plus client Zod schema) |
| `POST /api/auth/sign-up/email` | Duplicate email error (`422` `USER_ALREADY_EXISTS_USE_ANOTHER_EMAIL`) and UI prompt | Better Auth duplicate check or Hono catch mapping PostgreSQL `23505` on `user_email_lower_uidx`, rendered in `SignUpForm` as `"An account with this email already exists"` with inline switch to sign in button |
| `POST /api/auth/*` rate limiter | Client IP bucket key and `X-Retry-After` seconds | Trusted proxy headers (`cf-connecting-ip`, `x-forwarded-for`) validated by `advanced.ipAddress.trustedProxies` (`TRUSTED_PROXY_CIDRS`), plus `rate_limit.last_request` and rule window (`60`s) |
| `POST /api/auth/sign-out` | Deletion confirmation or `500` failure | Hono guard verifying PostgreSQL session deletion succeeds rather than trusting Better Auth's swallowed `try/catch` |
| `GET /api/v1/me` & protected routes | `user` (`id`, `email`, `name`, `email_verified`, `created_at`), `session` (`id`, `expires_at`), and refreshed `Set-Cookie` | PostgreSQL `user` and `session` tables read via `auth.api.getSession({ headers, returnHeaders: true })` in `requireAuth`; `Set-Cookie` headers appended to Hono response |
| `/api/v1/*` `401` and `500` responses | `error.code`, `error.message`, `request_id` | Static error code/message (`UNAUTHORIZED` / `"Authentication required"`; `INTERNAL_ERROR` / `"Internal server error"`) plus sanitized `c.get("requestId")` (UUID or bounded safe regex) |
| API request log entry | `{ request_id, method, path, status, userId? }` | Custom Hono logging middleware reading `c.get("requestId")`, URL pathname (no query string), status, and optional `c.get("user")?.id` |
| Web route guard & `/login` redirect | Validated post login destination path | `?redirect=` search param validated by TanStack Router `validateSearch` + `getSafeRedirectPath` (rejects `//`, `\`, `%2f`, `%5c`, whitespace, control chars, and `/login`), defaulting to `"/dashboard"` |
| Session cookie name & attributes | `Secure` flag, `__Secure-` prefix, and allowed origins | `advanced.useSecureCookies: env.NODE_ENV === "production"`, `secret: env.BETTER_AUTH_SECRET`, `baseURL: env.BETTER_AUTH_URL`, and `trustedOrigins: [env.CORS_ORIGIN]` from `@mesmernoti/env/server` |

**Key invariants**:
- Every email stored in `user.email` and queried on sign in or sign up is trimmed and lowercased; `user_email_lower_uidx` blocks mixed case duplicates at the PostgreSQL layer.
- `account` rows enforce unique `(provider_id, account_id)` so one provider credential cannot be linked twice.
- Session lifetime is 7 days (`expiresIn: 60 * 60 * 24 * 7`) with a 1 day sliding refresh (`updateAge: 60 * 60 * 24`), `rememberMe: true` forced on sign in and sign up, `cookieCache` disabled, `httpOnly` + `SameSite=Lax` cookies, and `useSecureCookies: env.NODE_ENV === "production"` (driving both `Secure` and the `__Secure-` cookie name prefix consistently).
- Every `/api/v1/*` route outside the exact public allowlist runs `requireAuth`, forwards refreshed `Set-Cookie` headers, surfaces database errors as `500`, and passes `c.get("user").id` explicitly as `ownerId` to `packages/db`.
- `advanced.disableOriginCheck` is explicitly `false` across all environments (including `NODE_ENV=test`) so CSRF origin protection cannot silently turn off in tests.
- Passwords, `Cookie` headers, `Authorization` headers, session tokens, request bodies, query strings, and plaintext emails are never written to API server logs or Better Auth logger output.

**Security model**:
- **Transport and CSRF**: Same origin `/api/*` proxy in Vite dev and production edge proxy, `trustedOrigins: [env.CORS_ORIGIN]`, `advanced.disableOriginCheck: false`, `httpOnly` cookies, `SameSite=Lax`, and `useSecureCookies` in production.
- **Brute force protection**: Better Auth `rateLimit` with `storage: "database"` (enabled when `env.AUTH_RATE_LIMIT_ENABLED ?? env.NODE_ENV === "production"`), `window: 60`, `max: 100`, and `customRules` setting `"/sign-in/email"` and `"/sign-up/email"` to `{ window: 60, max: 10 }`. Client IP uses `trustedProxies` (`TRUSTED_PROXY_CIDRS`) and `ipAddressHeaders: ["cf-connecting-ip", "x-forwarded-for"]`; production origin ingress must restrict direct public access so `cf-connecting-ip` cannot be spoofed.
- **Enumeration and isolation**: Failed sign in always returns generic `"Invalid email or password"` (Better Auth hashes a dummy password for missing users to mitigate timing leaks); sign up reports existing email cleanly since email verification is off in V1; `/api/v1/*` returns `ErrorEnvelopeSchema` `401` when unauthenticated and `404` on non owner resource queries per Spec `0002`.
- **Compliance and PII**: Handles PII (`email`, `password` hash, `session` token, `ip_address`, `user_agent`). Production API logs emit only `{ request_id, method, path, status, userId? }`, and Better Auth's custom `logger` redacts raw error details (including PostgreSQL `23505` email details) and skips `info` logs for existing emails.

**Configuration required**:
- `BETTER_AUTH_SECRET`: existing required server secret (minimum 32 characters), passed explicitly to `betterAuth({ secret })`.
- `BETTER_AUTH_URL`: existing server URL, passed explicitly to `betterAuth({ baseURL })`.
- `CORS_ORIGIN`: existing allowed browser origin passed to Hono CORS (exposing `ETag`, `X-Request-Id`, `X-Retry-After` and allowing `Content-Type`, `Authorization`, `If-Match`, `X-Request-Id`) and Better Auth `trustedOrigins`.
- `AUTH_RATE_LIMIT_ENABLED`: new optional env var in `@mesmernoti/env/server` parsed via `z.enum(["true", "false"]).transform((v) => v === "true").optional()` (defaults to `NODE_ENV === "production"`).
- `TRUSTED_PROXY_CIDRS`: new optional comma separated CIDR/IP list in `@mesmernoti/env/server` passed to `advanced.ipAddress.trustedProxies` when deployed behind Cloudflare Pages and Fly.io or Railway.
- `VITE_SERVER_URL`: existing optional web env var (omitted in same origin `/api/*` proxy mode).

**Critical test scenarios**:
- Happy path: User registers with mixed case email and surrounding whitespace, receives active `httpOnly` session cookie, reloads `/dashboard` while remaining signed in, fetches `GET /api/v1/me` (verifying `snake_case` DTO without `token` and forwarded `Set-Cookie` refresh after `updateAge`), and signs out deleting the session row, verifying **AC-1**, **AC-2**, **AC-3**, **AC-4**, **AC-5**, **AC-7**.
- Failure case: Duplicate registration (normal and concurrent race hitting `user_email_lower_uidx`) returns `422 USER_ALREADY_EXISTS_USE_ANOTHER_EMAIL`; 11th sign in attempt inside 60s returns `429` persisted in PostgreSQL `rate_limit` (even without `Content-Type: application/json`); simulated DB failure on sign out returns `500` and keeps client state intact with error toast; `401` from `/api/v1/me` clears Query cache and redirects once to `/login?redirect=...`, while `429`/`5xx` in `beforeLoad` does not redirect to `/login`; DB failure in `requireAuth` returns `500 INTERNAL_ERROR`, verifying **AC-1**, **AC-2**, **AC-4**, **AC-5**, **AC-6**, **AC-7**.
- Auth and accessibility: Unauthenticated `/api/v1/me` returns `401` `ErrorEnvelopeSchema` with sanitized `request_id`; disabled Better Auth routes return `404`; cross origin POST fails CSRF origin check under `NODE_ENV=test`; open redirects (`//evil.com`, `/\evil.com`, `/%2fevil.com`, `/login`) fall back to `/dashboard`; `/login` forms pass `noValidate`, `autocomplete`, `aria-invalid`, `aria-describedby`, focus management, theme contrast, and `type="button"` toggle checks; server and Better Auth logs emit zero passwords, cookies, query strings, or emails, verifying **AC-5**, **AC-6**, **AC-7**, **AC-8**.

## Build plan

1. Update `packages/db/src/schema/auth.ts` (add `user_email_lower_uidx`, `account_provider_account_uidx`, and export `rateLimit` mapped to `rate_limit`), keep existing `timestamp` columns, and generate and apply the Drizzle PostgreSQL migration (safe ordering with Spec `0002` and existing email lowercasing), satisfies **AC-1**.
2. Add `AUTH_RATE_LIMIT_ENABLED` (`z.enum(["true", "false"]).transform(...)`) and `TRUSTED_PROXY_CIDRS` to `packages/env/src/server.ts`, refactor `packages/auth/src/index.ts` to export `createAuth()` plus `auth` with explicit `secret`/`baseURL`/`useSecureCookies`/`disableOriginCheck: false`, `emailAndPassword` bounds, `disabledPaths`, 7 day/1 day session rules with `cookieCache` disabled, PostgreSQL `rateLimit` with `customRules` (`60s / 10`), `trustedProxies`, and a PII redacting Better Auth `logger`, satisfies **AC-2**, **AC-3**, **AC-4**, **AC-6**.
3. Update `packages/contracts/src/index.ts` (replace `PrivateDataResponseSchema` and `UnauthorizedResponseSchema` with `snake_case` `MeResponseSchema`, `ErrorEnvelopeSchema` `401`, and `cookieAuth` security scheme) and regenerate committed `packages/contracts/src/openapi.json` so CI `openapi:verify` passes; update `apps/api/src/index.ts` with sanitized `x-request-id`, PII safe request log middleware replacing `hono/logger`, CORS `X-Retry-After` / `X-Request-Id` headers, Hono auth pre handler (normalization, `rememberMe: true`, PG `23505` mapping), sign out DB error guard, split public/protected `OpenAPIHono<AppEnv>` routers with default deny `requireAuth` (`returnHeaders: true` + `Set-Cookie` forwarding + `500` DB error passthrough), and `GET /api/v1/me`, satisfies **AC-2**, **AC-3**, **AC-4**, **AC-5**, **AC-6**.
4. Install `@tanstack/react-query` in `apps/web`, wire `QueryClient` in `main.tsx`/`__root.tsx`, add `apps/web/src/lib/api-client.ts` (typed `/api/v1/*` client with deduplicated `401` cache clear, Better Auth session signal refresh, `"Session expired, please sign in again"` notice, and `/login` redirect skip) and strict `getSafeRedirectPath` helper; update `routes/login.tsx` (default Sign In, `?mode=signup`, `validateSearch`, authenticated redirect, preserved email across toggles), `routes/dashboard.tsx` (`beforeLoad` avoiding redirect on `429`/`5xx`), `SignInForm` (non empty password rule), `SignUpForm` (explicit duplicate email prompt + switch action), and `UserMenu` (named export, `/login` sign out target, pending disable, error toast), all meeting WCAG AA (`noValidate`, `autocomplete`, `aria-invalid`, `aria-describedby`, submit enabled while editing, focus policy, `text-destructive`, `type="button"` toggle, `429` retry after handling without assuming JSON `Content-Type`), satisfies **AC-2**, **AC-3**, **AC-4**, **AC-7**, **AC-8**.
5. Configure PostgreSQL 18 service container and test env vars in `.github/workflows/ci.yml`, add Vitest configs for `apps/api` and `apps/web` (with Testing Library and `jest-dom`), and write integration and UI tests covering email normalization, `user_email_lower_uidx` concurrent races, `rate_limit` `429` persistence, `Set-Cookie` sliding refresh, sign out DB error `500`, default deny `401` envelopes, disabled routes, CSRF origin enforcement under `NODE_ENV=test`, PII log redaction, open redirect guards, and WCAG AA form states, satisfies **AC-1**, **AC-2**, **AC-3**, **AC-4**, **AC-5**, **AC-6**, **AC-7**, **AC-8**.

## Consequences

**Positive**:
- Every future Slice 1 to Slice 6 `/api/v1/*` endpoint is protected by default through one typed `requireAuth` middleware with sliding cookie refresh forwarding.
- Immediate PostgreSQL session checks and the sign out DB error guard eliminate silent false sign outs and stale access windows without running Redis.
- Explicit Better Auth `customRules`, `trustedProxies`, `disabledPaths`, and the Hono pre handler close concrete `1.6.22` runtime pitfalls before implementation starts.

**Negative / tradeoffs**:
- Every authenticated `/api/v1/*` call incurs one primary key or unique index query to PostgreSQL for `session` and `user`.
- Password reset and email verification are deferred out of V1, so a user who forgets their password cannot self reset until an email provider slice ships.
- Removing `/api/v1/private` and `UnauthorizedResponseSchema` breaks any caller expecting the starter demo endpoint.

**Neutral**:
- Feature 6 (`Core workspace and page loop`) will wire automatic default personal workspace provisioning on top of this authenticated `user.id` boundary without changing the Feature 5 auth schema.
- Production deployments on Cloudflare Pages plus Fly.io or Railway must proxy `/api/*` on the same origin, lock down direct origin ingress, and configure `TRUSTED_PROXY_CIDRS` matching the upstream proxy hops.
- Spec `0002` should be noted as updated where it previously treated `packages/db/src/schema/auth.ts` as unchanged.

## Follow-up

- [ ] When adding forgot password or email verification in a post V1 slice, select an email delivery provider and populate Better Auth's `sendResetPassword` and `sendVerificationEmail` handlers (using the existing `verification` table).
- [ ] When Feature 7 (`Error monitoring and structured logging`) replaces the request log middleware with Pino, verify redaction rules cover `req.headers.cookie`, `req.headers.authorization`, request bodies, query strings, and `email` fields.
- [ ] Remove the unused `@mesmernoti/auth` dependency from `apps/web/package.json` and review the pre existing `@mesmernoti/auth`, `@mesmernoti/db`, and `@mesmernoti/env` dependencies in `packages/contracts/package.json` to keep Clean Architecture boundaries tight.
- [ ] Reconcile Spec `0002` line 44 noting that Feature 5 adds `user_email_lower_uidx`, `account_provider_account_uidx`, and `rate_limit` to `packages/db/src/schema/auth.ts`.
