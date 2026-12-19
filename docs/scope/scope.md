# Scope: Mesmernoti

A personal information workspace inspired by Notion where individuals can create, organize, edit, link, and search structured pages and sections. Built manually in V1 with a clean data and API foundation ready for future autonomous agents.

**Build approach:** Tracer Bullet (vertical slices; each feature built end to end through every layer and working).
**Workflow:** Beta (after `/develop`, `/check verify`, then `/test`). The project default level of rigor. `/architect` is the recommended first stop for a feature with a real decision, but skippable when you already know the build. Any feature can carry its own tag (e.g. `· GA`) to do more or less.

_These are recommendations to keep your build orderly, not requirements. Skip anything that does not fit: if you already know how to build a feature, use `/develop` and skip `/architect`. You decide when a feature is `done`._

## At a glance

| #   | Feature                                          | Phase      | Status      |
| --- | ------------------------------------------------ | ---------- | ----------- |
| 1   | Stack & architecture                             | Foundation | in-progress |
| 2   | Coding standards & tooling                       | Foundation | done        |
| 3   | Data model                                       | Foundation | in-progress |
| 4   | Design system & UI foundation                    | Foundation | planned     |
| 5   | Authentication and accounts                      | Slice 1    | in-progress |
| 6   | Core workspace and page loop                     | Slice 1    | planned     |
| 7   | Error monitoring and structured logging          | Slice 2    | planned     |
| 8   | Page and section hierarchy                       | Slice 2    | planned     |
| 9   | Node renaming and drag and drop reordering       | Slice 2    | planned     |
| 10  | Rich block editor and slash menu                 | Slice 3    | planned     |
| 11  | Autosave and concurrency control                 | Slice 3    | planned     |
| 12  | File and image attachments                       | Slice 4    | planned     |
| 13  | Page references, external links, and backlinks   | Slice 4    | planned     |
| 14  | Workspace search and quick switcher              | Slice 5    | planned     |
| 15  | Trash and subtree restoration                    | Slice 5    | planned     |
| 16  | Product usage analytics                          | Slice 6    | planned     |
| 17  | Legal pages, accessibility, and V1 scenario pass | Slice 6    | planned     |

## Foundations

### 1. Stack & architecture · in-progress

spec [0001](../specs/0001-stack-and-architecture/index.md)
code in apps/api, apps/web, packages/contracts
Decide the application stack (backend, frontend, database, storage, rich editor, auth, and observability) and scaffold a runnable skeleton so every slice builds on real structure.
**Done when:** the stack is recorded in a spec and the empty scaffold boots locally and passes build.

- [x] Decide the stack (spec): `/architect stack & architecture`
- [x] Scaffold from the decision: `/develop stack & architecture`
- [ ] Verify it: `/check verify stack & architecture`
- [ ] Test it: `/test stack & architecture`

### 2. Coding standards & tooling · done

code in biome.json, .husky, .lintstagedrc.json, .commitlintrc.json, .github/workflows/ci.yml
Capture conventions, then install lint, format, and `pre-commit` enforcement from the real scaffolded project.
**Done when:** root `AGENTS.md` reflects the real stack, and lint, format, and `pre-commit` run clean.

- [x] Capture conventions + tooling choices: `/audit`
- [x] Install the tooling: `/develop tooling`
- [x] Check it runs clean: `/test`

### 3. Data model · in-progress

spec [0002](../specs/0002-data-model/index.md)
Core entities every feature relies on: users, sessions, workspaces (enforcing a single default personal workspace per user), structural nodes (pages, nested sections, and trash restoration metadata), versioned child collections, single current node documents, assets with deletion states, derived asset and internal reference indexes, and searchable text.
**Done when:** tables, constraints, ownership isolation, atomic node and document creation, and hierarchy rules support all V1 slices without a breaking schema change.

- [x] Design it (spec): `/architect data model`
- [ ] Build it: `/develop data model`
  - [ ] Schema, triggers, and migration: define all 6 tables, composite FKs, constraints, and `statement_timestamp()` triggers in `packages/db` (AC-1, AC-2, AC-10)
  - [ ] Workspace and hierarchy invariants: typed errors, workspace provisioning, atomic node plus document creation, two phase rebalancing, and locked CTE moves (AC-2, AC-3, AC-4, AC-5, AC-10)
  - [ ] Documents, assets, Trash, and search: shared pure extractor in `packages/contracts`, document save sync, asset lifecycle, Trash/restore, and FTS search (AC-6, AC-7, AC-8, AC-9)
  - [ ] Real PostgreSQL integration tests: verify cascade deletes, triggers, concurrency locks, hierarchy CTEs, Trash, assets, search, and isolation (AC-1 to AC-10)
- [ ] Verify it: `/check verify data model`
- [ ] Test it: `/test data model`

### 4. Design system & UI foundation · needs a decision

Neutral Notion inspired visual language, typography, spacing, WCAG AA focus and keyboard primitives, and the core two pane layout shell (sidebar plus editor canvas).
**Done when:** `design.md` defines type, color, spacing, and accessible base components, and the layout shell renders cleanly with keyboard navigation.

- [ ] Design it (spec): `/architect design system & UI foundation`

## Slice 1: Core workspace loop

### 5. Authentication and accounts · in-progress · GA

spec [0003](../specs/0003-authentication-and-accounts.md)
Email sign up, sign in, sign out, and session handling so every workspace and operation belongs to an authenticated owner.
**Done when:** a user can register, sign in, keep a valid session across reloads, and every API operation rejects unauthenticated or non owner requests.

- [x] Design it (spec): `/architect authentication and accounts`
- [ ] Build it: `/develop authentication and accounts`
  - [ ] Auth schema indexes and migration: add `user_email_lower_uidx`, `account_provider_account_uidx`, and `rateLimit` (`rate_limit`) in `packages/db` (AC-1)
  - [ ] Better Auth and env hardening: add `AUTH_RATE_LIMIT_ENABLED`, `TRUSTED_PROXY_CIDRS`, `createAuth()`, `disabledPaths`, `customRules`, proxy trust, and PII redacting logger (AC-2, AC-3, AC-4, AC-6)
  - [ ] OpenAPI contracts and default deny API guards: update `MeResponseSchema` and `cookieAuth`, regenerate `openapi.json`, add Hono pre handler, sign out guard, PII safe logging, and `requireAuth` with cookie refresh forwarding (AC-2, AC-3, AC-4, AC-5, AC-6)
  - [ ] Web query client, route guards, and WCAG AA forms: wire TanStack Query, `401` cache clear and redirect handling, strict open redirect guard, and accessible login/signup/menu flows (AC-2, AC-3, AC-4, AC-7, AC-8)
  - [ ] CI Postgres and auth test suite: add Postgres 18 CI service, Vitest configs, and integration plus accessibility tests across all auth flows (AC-1 to AC-8)
- [ ] Verify it: `/check verify authentication and accounts`
- [ ] Test it: `/test authentication and accounts`
- [ ] Review it (fresh model): `/check review authentication and accounts`
- [ ] Document it: `/document authentication and accounts`

### 6. Core workspace and page loop · needs a decision

Automatically provision a default personal workspace on account initialization (preventing duplicates), support creating, listing, and renaming workspaces, create a root page with its atomic empty document, and edit and save its title and basic content. This slice is the merged walking skeleton.
**Done when:** a newly registered user lands in their default personal workspace, can create workspaces and root pages, edit and save title and content, and reload without losing changes.

- [ ] Design it (spec): `/architect core workspace and page loop`

## Slice 2: Observability and workspace hierarchy

### 7. Error monitoring and structured logging · needs a decision

Wire structured server logs and error tracking early so hierarchy, save, and upload failures surface immediately during the rest of the build.
**Done when:** unhandled server and client errors report with request context, and structured logs record key API operations without leaking secrets.

- [ ] Design it (spec): `/architect error monitoring and structured logging`

### 8. Page and section hierarchy · needs a decision

Create nested pages and sections (up to three section levels) using create and open or create and stay modes, browse the lazy loaded sidebar tree with cursor pagination, display sections in sibling order with their own separate documents while opening child pages independently, and navigate via breadcrumbs and browser history.
**Done when:** users can build nested sections and child pages obeying V1 hierarchy limits, toggle tree nodes without altering structure, view section documents composed separately from the parent page document, and jump between pages and sections via sidebar and breadcrumbs.

- [ ] Design it (spec): `/architect page and section hierarchy`

### 9. Node renaming and drag and drop reordering · needs a decision

Rename pages and sections, reorder siblings, and move nodes across allowed parents using drag and drop or accessible keyboard controls protected by versioned child collections.
**Done when:** users can rename, reorder, and move pages and sections across valid parents, invalid moves (cycles, depth violations, trashed targets, or root sections) are rejected, stale structural moves return a conflict without overwriting competing changes, and order persists across reloads.

- [ ] Design it (spec): `/architect node renaming and drag and drop reordering`

## Slice 3: Rich block editor and safe saving

### 10. Rich block editor and slash menu · needs a decision

Full V1 structured block editor supporting headings, lists, task lists, code blocks, quotes, callouts, dividers, toggle blocks, tables, the slash command menu, and keyboard block operations.
**Done when:** users can create and edit all V1 block types with keyboard shortcuts and the slash menu, and the backend validates document structure, size limits, and schema version on save without silently dropping unsupported content.

- [ ] Design it (spec): `/architect rich block editor and slash menu`

### 11. Autosave and concurrency control · needs a decision

Serialized background autosave per document with clear save status feedback, optimistic version checks using ETag preconditions, and local draft preservation on failure or conflict.
**Done when:** edits autosave without blocking navigation, stale version saves fail with a precondition conflict that preserves unsaved local content, and schema version metadata is tracked on every save.

- [ ] Design it (spec): `/architect autosave and concurrency control`

## Slice 4: Assets, internal links, and backlinks

### 12. File and image attachments · needs a decision

Upload images, PDFs, and files through direct object storage with content verification, manage workspace assets and batch temporary access URLs, embed attachments by stable asset ID, and block deletion of assets still referenced by active or trashed documents.
**Done when:** users can upload and reuse supported images and files, view them via temporary access links, and safely delete unreferenced assets with retryable asynchronous storage cleanup.

- [ ] Design it (spec): `/architect file and image attachments`

### 13. Page references, external links, and backlinks · needs a decision

Insert stable internal page or section references (inline mentions and link blocks) and valid HTTP or HTTPS external links inside documents, maintain the derived reference index atomically on save, and display paginated outgoing references and backlinks.
**Done when:** users can link to active pages or sections without self references, references to trashed targets remain stored and report trashed status, and every referenced node lists accurate incoming backlinks from active sources.

- [ ] Design it (spec): `/architect page references, external links, and backlinks`

## Slice 5: Search and recovery

### 14. Workspace search and quick switcher · needs a decision

Keyword search across node titles and derived document text (also powering reference target autocomplete) paired with a keyboard quick switcher and cursor pagination across active workspace nodes.
**Done when:** users can open the quick switcher by keyboard, search titles and document content within the workspace or a subtree while excluding Trash, and jump straight to any matching page or section.

- [ ] Design it (spec): `/architect workspace search and quick switcher`

### 15. Trash and subtree restoration · needs a decision

Soft delete pages and sections with active descendants into grouped Trash operations, browse paginated Trash entries with original location metadata, and restore nodes cleanly to their original parent or a valid chosen parent.
**Done when:** trashing a node hides its subtree from active views and search while preserving asset and internal references, restoring brings back only that trash operation's subtree intact (leaving individually trashed descendants in Trash), and invalid restores return a conflict.

- [ ] Design it (spec): `/architect trash and subtree restoration`

## Slice 6: Analytics, compliance, and V1 validation

### 16. Product usage analytics · needs a decision

Capture core activation and retention events (account sign up, workspace creation, nested node creation, document saves) to measure whether users adopt the workspace.
**Done when:** key activation and retention events fire cleanly from real user flows without recording private document text.

- [ ] Design it (spec): `/architect product usage analytics`

### 17. Legal pages, accessibility, and V1 scenario pass · needs a decision

Add privacy policy and terms of service pages, verify WCAG AA accessibility and full keyboard operation across all screens, and validate the Fitness Application scenario end to end.
**Done when:** privacy and terms pages are accessible from auth and app views, core flows pass WCAG AA and keyboard checks, and the full Fitness Application validation scenario passes without data loss.

- [ ] Design it (spec): `/architect legal pages, accessibility, and V1 scenario pass`

## Deferred

Out of scope for the current V1 build pass, kept so the plan stays honest.

- **AI structuring and autonomous organization**: agents that organize pages, sections, and briefs automatically · needs a decision
- **Context inheritance and agent instructions**: cross page context assembly, work sessions, checkpoints, and agent permissions · needs a decision
- **Semantic search and OCR**: vector retrieval and searching inside uploaded file contents · needs a decision
- **Collaboration and sharing**: multi user workspaces, roles, permissions, public sharing, and realtime coediting · needs a decision
- **Document revision history and databases**: revision snapshots, visual revision comparison, historical restore, and database style tables or views · needs a decision
- **Billing and public marketing site**: paid plans, checkout, and public SEO landing pages · needs a decision
- **Multi language localization**: translated UI strings and locale formatting · needs a decision
- **Permanent deletion and workspace archiving**: scheduled Trash retention cleanup and workspace deletion · needs a decision

## Legend

**The decision box.** Every feature carries at most one, the box whose label ends with `(spec)`. Its wording varies (`Design it (spec)` normally, `Decide the stack (spec)` on Stack & architecture), so skills locate it by that `(spec)` suffix, never by an exact label. Every other box is an execution box and `/architect` never ticks one.

**Feature lifecycle**: the scope updates as a feature moves; each row is what it shows and who sets it:

| State                        | Set by                                                                                 | The feature shows                                                                                                                                                                                                                            |
| ---------------------------- | -------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `planned` · needs a decision | `/scope`                                                                               | one box: `Design it (spec): /architect <feature>`                                                                                                                                                                                            |
| `in-progress` (designed)     | **`/architect` at spec capture**                                                       | `Design it` ticked; spec linked; `Build it: /develop <feature>` + **2 to 5 milestones**; the tier's closing boxes (`Verify it` Alpha+, `Test it` Beta+, `Review it` + `Document it` GA); any surfaced follow up enrolled                     |
| `in-progress` (building)     | `/develop`                                                                             | milestone boxes tick one by one; code pointer filled                                                                                                                                                                                         |
| `in-progress` (verified)     | `/check verify`                                                                        | `Build it` + milestones ticked; `Verify it` ticked                                                                                                                                                                                           |
| `done`                       | **you, when you decide it is** (any skill sets it when you say so); `/sync` reconciles | boxes you ran ticked, skipped ones marked skipped; the tier's last stage (`Prototype` → after `/develop`; `Alpha` → after `/check verify`; `Beta`/`GA` → after `/test`) is the suggested point to call it done; `/sync` captures conventions |

- **Next step** = the first unticked box (always a command or a tracked milestone).
- **needs a decision** = run `/architect` first; otherwise straight to `/develop` (or `/audit` for standards & tooling). The tag drops once the spec is captured.
- **Atomic build tasks live in the spec's `## Build plan`, not here**: the scope carries only the milestone rollup.
- **Status** `planned` → `in-progress` → `done`, plus `existing` (pre workflow) and `dropped` (removed from scope, kept for history).
- **Approach tag** beside a heading (e.g. `· Facade`) overrides the project default for that feature; no tag inherits it.
- **Workflow tier tag** beside a heading (e.g. `· GA`, `· Prototype`) sets that one feature's rigor above or below the project default; no tag inherits the default. It decides the feature's check boxes and each skill's next suggestion.
- **Workflow** (header line) is the project default, what runs after `/develop`: **Prototype** = nothing (trust develop's own build time self check); **Alpha** = `/check verify`; **Beta** = `/check verify` then `/test`; **GA** = adds a fresh model `/check review` then `/document`. A feature built on an unratified decision (an `Assumed` spec) stays flagged, but that never blocks `done`.
- **Pointer line** (`spec <n> · code in <path>`): the spec link added by `/architect`, the code path by `/develop`.
