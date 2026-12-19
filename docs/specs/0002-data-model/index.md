# 0002. Data Model

**Date**: 2026-12-18
**Status**: In Progress

## Summary

Mesmernoti stores workspace structure separately from rich editor content inside one PostgreSQL 18 database managed by Drizzle ORM (`0.45.4`). Six core domain tables sit alongside the existing Better Auth identity tables so workspaces, pages, nested sections, rich documents, file attachments, internal references, Trash recovery, and full text search all share strict ownership, database triggers, and transactional guarantees.

## Requirements

**User stories**:
- As a workspace owner, I want my personal workspace, pages, nested sections, and rich documents stored with strict ownership and atomic saves so my notes never end up half created or corrupted.
- As a workspace owner, I want drag and drop reordering, internal page links, file attachments, full text search, and Trash recovery backed by reliable database rules so structure, backlinks, and assets stay consistent across all V1 slices.

**Acceptance criteria**:
- **AC-1**: Core V1 tables (`workspaces`, `workspace_nodes`, `node_documents`, `assets`, `asset_references`, `node_relations`), enums (`node_type`, `asset_status`, `node_relation_type`), and a reusable PostgreSQL `BEFORE UPDATE` `statement_timestamp()` trigger for `updated_at` are defined in `packages/db` alongside the existing Better Auth tables (`user`, `session`, `account`, `verification`); `packages/db/src/schema/task.ts`, `packages/db/src/tasks.ts`, and the task export are removed, and the generated Drizzle SQL migration applies cleanly to PostgreSQL 18 while supporting full `user` and `workspaces` cascade deletion.
- **AC-2**: Provisioning a default personal workspace enforces at most one default workspace per `owner_id` in PostgreSQL via a partial unique index (`is_default = true`), defaulting the workspace name to `"Personal Workspace"` when omitted and rejecting duplicate defaults deterministically.
- **AC-3**: Creating any Page or Section atomically creates both its `workspace_nodes` row (trimmed title up to 255 characters, defaulting to `"Untitled"` if omitted, nullable `metadata` capped at 4 KB) and its 1:1 `node_documents` row (`content: { type: "doc", content: [] }`, `schema_version: 1`, `document_version: 1`) inside one workspace locked transaction, rejecting root level Sections via database check constraints and supporting optional sibling placement (`beforeNodeId` or `afterNodeId`).
- **AC-4**: Moving or reordering nodes locks the `workspaces` row (`FOR UPDATE`) first, validates an active destination in the same workspace, enforces the 3 level Section depth limit across the entire moved subtree (resetting Section depth to `0` at any nested `page` node and inspecting both active and trashed descendants), prevents multi hop structural cycles via recursive CTE checks (plus `parent_id IS DISTINCT FROM id`), and preserves active sibling uniqueness via `COLLATE "C"` fractional indexing (`fractional-indexing`), automatically running a two phase sibling rebalance inside the transaction when any generated key exceeds 64 characters.
- **AC-5**: Structural mutations (create, reorder, move, trash, and restore) serialize under the workspace lock; create, reorder, move, and trash require expected `children_version` values matching `workspaces.root_children_version` (when `parent_id` is null) or parent `workspace_nodes.children_version` (one version for same parent reorders, both source and destination for cross parent moves), while restore checks optional `expectedDestChildrenVersion` when provided, skipping updates and version bumps on exact no op moves and throwing `StructuralConflictError` on stale versions.
- **AC-6**: Saving a document locks the structural node (verifying it is active) and `node_documents` row (`FOR UPDATE`), checks `document_version` (failing with `DocumentConflictError` on mismatch), validates `schema_version === 1` and content via one shared pure extractor in `packages/contracts`, locks referenced `assets` (`FOR SHARE` in ascending ID order), requires newly attached assets to be `ready`, preserves existing references to trashed targets (keyed by `target_node_id`) while rejecting newly added trashed targets, and atomically updates `content`, `plain_text`, `document_version`, `asset_references`, and `node_relations`.
- **AC-7**: Trashing a node atomically stamps `trashed_at` and a shared `trash_operation_id` on the node and its active descendants while preserving `parent_id` and `position` (keeping Sections parented even while trashed and leaving earlier trashed descendants under their own `trash_operation_id`, returning `trashedCount` including the root); restoring rejects active nodes or children whose parent shares the same `trash_operation_id` with `ConflictError`, recovers only that operation's subtree, appends colliding or relocated nodes to the end of active destination siblings, and lists Trash entries with `descendant_count` (excluding self), `original_parent`, and `original_breadcrumb`.
- **AC-8**: Asset rows track the 6 state upload and cleanup lifecycle (`pending_upload`, `ready`, `failed`, `expired`, `deletion_pending`, `deleted`) with configurable upload expiry (default 15 minutes), verified object `size_bytes > 0` recorded on upload completion, `deletion_requested_at` required for `deletion_pending`, and `deletion_attempts` plus `last_deletion_error` for retryable cleanup; deleting locks the `assets` row (`FOR UPDATE`), blocks with `AssetReferencedError` whenever any `asset_references` row exists, rejects `pending_upload` with `ConflictError`, and permits `ready`, `failed`, or `expired` (idempotent on `deletion_pending` and `deleted`).
- **AC-9**: Search queries match `workspace_nodes.title_tsv` and `node_documents.content_tsv` using the PostgreSQL `simple` text search configuration (tokenized into sanitized prefix `to_tsquery` plus parameterized `ILIKE` title fallback when `scope` includes titles, with `pg_trgm` deferred from V1), excluding trashed nodes, ranking `title` (weight A) ahead of `content` (weight B) with deterministic `(updated_at DESC, id ASC)` tie breaking, scoping inclusively by optional `parent_id`, returning `null` excerpts for title only hits and `ts_headline` excerpts on content hits for the final page only without loading `content` JSONB.
- **AC-10**: Cross workspace references (parents, documents, asset links, and internal node links) are blocked by composite `(workspace_id, id)` foreign keys in PostgreSQL and by `owner_id` ownership checks at the start of every `packages/db` repository operation, throwing `NotFoundError` (`404`) for any missing or cross owner access without revealing resource existence.

## Decision

**Chosen option**: Option 1: Six Table Relational and JSONB Schema with Database Level Constraints, Triggers, and Transactional Repository Primitives (`packages/db`).

Mesmernoti uses six relational and JSONB domain tables in `packages/db` (`workspaces`, `workspace_nodes`, `node_documents`, `assets`, `asset_references`, `node_relations`) paired with Drizzle `0.45.4` (`relations()` and `drizzle-kit@0.31.11` SQL migrations), PostgreSQL `BEFORE UPDATE` `statement_timestamp()` triggers, `fractional-indexing` with two phase rebalancing, native PostgreSQL `simple` `tsvector` search, a shared pure document extractor in `packages/contracts`, and workspace serialized repository operations in `packages/db`.

**Implementation skills**: `drizzle-best-practices` (`honra-io/drizzle-best-practices`, `.agents/skills/drizzle-best-practices/`) · `better-auth-best-practices` (`better-auth/skills`, `~/.agents/skills/better-auth-best-practices/`)

## Rationale

Reasoning and options: see [rationale.md](rationale.md).

## Feature design

**Data model sketch**:

Existing Better Auth tables (`packages/db/src/schema/auth.ts`, unchanged):
- `user` (`id` `text` PK, `name`, `email` unique, `email_verified`, `image`, `created_at`, `updated_at`), `session`, `account`, `verification`.

New domain enums, triggers, and tables (`packages/db/src/schema/`):
- Enum `node_type`: `'page' | 'section'`
- Enum `asset_status`: `'pending_upload' | 'ready' | 'failed' | 'expired' | 'deletion_pending' | 'deleted'`
- Enum `node_relation_type`: `'inline_mention' | 'link_block'`
- Trigger function `set_updated_at()`: returns `NEW.updated_at = statement_timestamp();` in `BEFORE UPDATE FOR EACH ROW` triggers attached to `workspaces`, `workspace_nodes`, `node_documents`, `assets`, and `node_relations`.
- **`workspaces`** (1:N from `user`):
  - `id` `uuid` PK (`defaultRandom()`), `owner_id` `text` NOT NULL FK to `user.id` (`onDelete: 'cascade'`), `name` `text` NOT NULL, `is_default` `boolean` NOT NULL `default false`, `root_children_version` `integer` NOT NULL `default 1`, `created_at` `timestamptz` NOT NULL `defaultNow()`, `updated_at` `timestamptz` NOT NULL `defaultNow()`.
  - Checks: `root_children_version >= 1`.
  - Indexes: partial unique index on `(owner_id) WHERE is_default = true`; index on `(owner_id)`.
- **`workspace_nodes`** (1:N from `workspaces`, self referencing 1:N children):
  - `id` `uuid` PK (`defaultRandom()`), `workspace_id` `uuid` NOT NULL FK to `workspaces.id` (`onDelete: 'cascade'`), `parent_id` `uuid` NULL (composite FK `(workspace_id, parent_id)` to `workspace_nodes(workspace_id, id)` `onDelete: 'no action'`), `node_type` `node_type` NOT NULL, `title` `text` NOT NULL, `title_tsv` `tsvector` (`customType`) generated always as `to_tsvector('simple', coalesce("title", ''))` stored, `position` `text COLLATE "C"` (`customType`) NOT NULL, `children_version` `integer` NOT NULL `default 1`, `metadata` `jsonb` NULL, `trashed_at` `timestamptz` NULL, `trash_operation_id` `uuid` NULL, `created_at` `timestamptz` NOT NULL `defaultNow()`, `updated_at` `timestamptz` NOT NULL `defaultNow()`.
  - Unique constraint `unique("workspace_nodes_workspace_id_id_uq").on(workspace_id, id)` for composite foreign key targets.
  - Checks: `parent_id IS DISTINCT FROM id`; `node_type = 'page' OR parent_id IS NOT NULL`; `(trashed_at IS NULL AND trash_operation_id IS NULL) OR (trashed_at IS NOT NULL AND trash_operation_id IS NOT NULL)`; `children_version >= 1`.
  - Indexes: partial unique index on `(workspace_id, position) WHERE parent_id IS NULL AND trashed_at IS NULL`; partial unique index on `(workspace_id, parent_id, position) WHERE parent_id IS NOT NULL AND trashed_at IS NULL`; active children listing `(workspace_id, parent_id, position, id) WHERE trashed_at IS NULL`; Trash listing `(workspace_id, trashed_at DESC, id DESC) WHERE trashed_at IS NOT NULL`; GIN index on `title_tsv`.
- **`node_documents`** (1:1 with `workspace_nodes`):
  - `id` `uuid` PK (`defaultRandom()`), `workspace_id` `uuid` NOT NULL, `node_id` `uuid` NOT NULL UNIQUE, `content` `jsonb` NOT NULL, `plain_text` `text` NOT NULL `default ''`, `content_tsv` `tsvector` (`customType`) generated always as `to_tsvector('simple', coalesce("plain_text", ''))` stored, `schema_version` `integer` NOT NULL `default 1`, `document_version` `integer` NOT NULL `default 1`, `created_at` `timestamptz` NOT NULL `defaultNow()`, `updated_at` `timestamptz` NOT NULL `defaultNow()`.
  - Composite FK `(workspace_id, node_id)` to `workspace_nodes(workspace_id, id)` (`onDelete: 'cascade'`).
  - Checks: `schema_version >= 1`; `document_version >= 1`.
  - Index: GIN index on `content_tsv`.
- **`assets`** (1:N from `workspaces`):
  - `id` `uuid` PK (`defaultRandom()`), `workspace_id` `uuid` NOT NULL FK to `workspaces.id` (`onDelete: 'cascade'`), `storage_key` `text` NOT NULL UNIQUE, `filename` `text` NOT NULL, `mime_type` `text` NOT NULL, `size_bytes` `bigint` (`mode: 'number'`) NOT NULL, `status` `asset_status` NOT NULL `default 'pending_upload'`, `upload_expires_at` `timestamptz` NOT NULL, `deletion_requested_at` `timestamptz` NULL, `deletion_attempts` `integer` NOT NULL `default 0`, `last_deletion_error` `text` NULL, `created_at` `timestamptz` NOT NULL `defaultNow()`, `updated_at` `timestamptz` NOT NULL `defaultNow()`.
  - Unique constraint `unique("assets_workspace_id_id_uq").on(workspace_id, id)`.
  - Checks: `size_bytes > 0`; `deletion_attempts >= 0`; `status <> 'deletion_pending' OR deletion_requested_at IS NOT NULL`.
  - Indexes: workspace asset listing `(workspace_id, created_at DESC, id DESC)`; async cleanup retry queue `(status, deletion_requested_at) WHERE status = 'deletion_pending'`; expired pending upload sweep `(upload_expires_at) WHERE status = 'pending_upload'`.
- **`asset_references`** (N:M between `assets` and `workspace_nodes`):
  - `id` `uuid` PK (`defaultRandom()`), `workspace_id` `uuid` NOT NULL, `asset_id` `uuid` NOT NULL, `node_id` `uuid` NOT NULL, `created_at` `timestamptz` NOT NULL `defaultNow()`.
  - Composite FKs: `(workspace_id, asset_id)` to `assets(workspace_id, id)` (`onDelete: 'no action'`); `(workspace_id, node_id)` to `workspace_nodes(workspace_id, id)` (`onDelete: 'cascade'`).
  - Indexes: unique `(asset_id, node_id)` (deletion guard and deduped usage); reverse index `(node_id, asset_id)`.
- **`node_relations`** (N:M between `workspace_nodes`):
  - `id` `uuid` PK (`defaultRandom()`), `workspace_id` `uuid` NOT NULL, `source_node_id` `uuid` NOT NULL, `target_node_id` `uuid` NOT NULL, `relation_type` `node_relation_type` NOT NULL, `occurrence_count` `integer` NOT NULL `default 1`, `created_at` `timestamptz` NOT NULL `defaultNow()`, `updated_at` `timestamptz` NOT NULL `defaultNow()`.
  - Composite FKs: `(workspace_id, source_node_id)` to `workspace_nodes(workspace_id, id)` (`onDelete: 'cascade'`); `(workspace_id, target_node_id)` to `workspace_nodes(workspace_id, id)` (`onDelete: 'no action'`).
  - Checks: `source_node_id <> target_node_id`; `occurrence_count >= 1`.
  - Indexes: unique `(source_node_id, target_node_id, relation_type)`; reverse backlinks index `(target_node_id, source_node_id)`.

**State transitions**:
- `workspace_nodes` Trash state: active (`trashed_at IS NULL`, `trash_operation_id IS NULL`) to trashed (`trashed_at` and `trash_operation_id` set, `parent_id` and `position` preserved) and back to active on restore.
- `assets` lifecycle: `pending_upload` to `ready` | `failed` | `expired`; `ready` | `failed` | `expired` to `deletion_pending` to `deleted` (failed storage deletes increment `deletion_attempts`, record `last_deletion_error`, and stay `deletion_pending` until retry succeeds).

**API surface** (`packages/db` repository operations and `packages/contracts` pure document extractor consumed by `apps/api`):

| Area / Operation | Signature / Input | Key outputs | Auth | Key errors |
| --- | --- | --- | --- | --- |
| Workspace CRUD (`ensureDefaultWorkspace`, `createWorkspace`, `listWorkspaces`, `getWorkspace`, `updateWorkspace`) | `ownerId, workspaceId?, name?` | `Workspace` row(s) | `ownerId` owns workspace | `NotFoundError`, `ValidationError`, `ConstraintError` |
| Node reads & metadata (`getNode`, `updateNodeMetadata`, `listRootNodes`, `listChildren`, `getAncestors`) | `ownerId, workspaceId / nodeId, title?, metadata?, cursor?, limit?` | Node(s), `{ items, hasMore, nextCursor }`, breadcrumbs | `ownerId` owns workspace | `NotFoundError`, `ValidationError` |
| `createNodeWithDocument` | `ownerId, workspaceId, parentId, nodeType, title?, metadata?, beforeNodeId?, afterNodeId?, expectedChildrenVersion` | `{ node, document, parentChildrenVersion }` | `ownerId` owns workspace | `NotFoundError`, `HierarchyError`, `StructuralConflictError`, `ValidationError` |
| `moveOrReorderNode` | `ownerId, nodeId, destParentId, beforeNodeId?, afterNodeId?, expectedSourceVersion, expectedDestVersion?` | `{ node, sourceChildrenVersion, destChildrenVersion }` | `ownerId` owns workspace | `NotFoundError`, `HierarchyError`, `StructuralConflictError`, `ValidationError` |
| Document read & save (`getNodeDocument`, `saveNodeDocument`) | `ownerId, nodeId, expectedVersion?, schemaVersion?, content?` | `{ document, documentVersion }` | `ownerId` owns workspace | `NotFoundError`, `ConflictError` (trashed), `DocumentConflictError`, `ValidationError` |
| Asset lifecycle (`createPendingAsset`, `completeAssetUpload`, `getAsset`, `listWorkspaceAssets`, `getAssetsByIds`, `requestAssetDeletion`, `recordAssetDeletionAttempt`, `markAssetDeleted`) | `ownerId, workspaceId / assetId(s), fileMeta?, verifiedSizeBytes?, cursor?, limit?` | `Asset` row(s), paginated list | `ownerId` owns workspace | `NotFoundError`, `ConflictError`, `AssetReferencedError`, `ValidationError` |
| Reference reads (`listOutgoingReferences`, `listBacklinks`) | `ownerId, nodeId, cursor?, limit?` | `{ items, hasMore, nextCursor }` (summed `occurrenceCount`, `relationTypes`) | `ownerId` owns workspace | `NotFoundError` |
| Trash & restore (`trashNodeSubtree`, `listTrashEntries`, `getTrashEntry`, `restoreNodeSubtree`) | `ownerId, workspaceId / nodeId, expectedChildrenVersion?, destParentId?, expectedDestChildrenVersion?, cursor?, limit?` | Trash counts, `{ items, hasMore, nextCursor }`, restored node | `ownerId` owns workspace | `NotFoundError`, `ConflictError`, `HierarchyError`, `StructuralConflictError` |
| `searchWorkspaceNodes` | `ownerId, workspaceId, query, scope?, types?, parentId?, cursor?, limit?` | `{ items, hasMore, nextCursor }` | `ownerId` owns workspace | `NotFoundError`, `ValidationError` |

**Value sourcing**:

| Action | Value produced / displayed | Source |
| --- | --- | --- |
| Root and child tree reads | `has_children` boolean, `children_version` string, pagination cursor | `has_children` derived via `EXISTS` on active children; `children_version` read from `workspaces.root_children_version` or parent `workspace_nodes.children_version`; opaque base64url keyset `(position COLLATE "C" ASC, id ASC)` |
| Ancestor and search breadcrumbs | Ordered `[ { id, title, type } ]` path | Derived via PostgreSQL recursive CTE walking `workspace_nodes.parent_id` upward |
| Document read and save | `ETag` header, `document_version`, derived text/refs | Read from `node_documents.document_version` (formatted as `"document-version-<N>"` at API layer); `plainText`, `assetIds`, and `relations` derived strictly by `packages/contracts` pure extractor from `content` |
| Outgoing references and backlinks | `target_status`, `occurrence_count`, `relation_types` | `target_status` derived from `target.trashed_at IS NULL`; `occurrence_count` summed per `(source, target)` pair across `node_relations.relation_type`; backlinks filtered where `source.trashed_at IS NULL` |
| Top level Trash listing | Recoverable top level entries, `original_parent`, `original_breadcrumb`, `descendant_count` | Top level entry where `trashed_at IS NOT NULL` and (`parent_id IS NULL` or parent `trash_operation_id IS DISTINCT FROM node.trash_operation_id`); `original_parent` (`id, title, type, status`) from preserved `parent_id`; `original_breadcrumb` from upward CTE; `descendant_count` counted within same `trash_operation_id` excluding self |
| Search results | `match_type`, `excerpt`, ranking | `match_type = 'title'` when `title_tsv` or `title ILIKE` matches, else `'content'`; `excerpt = null` on title only hits or `ts_headline` on `node_documents.plain_text` for final page content hits; ranked via `setweight(title_tsv, 'A') || setweight(content_tsv, 'B')` and `(updated_at DESC, id ASC)` |

**Key invariants**:
- At most one `is_default = true` workspace per `owner_id`.
- Every `workspace_nodes` row has exactly one 1:1 `node_documents` row created in the same transaction.
- Workspace root contains only `page` nodes; every `section` always has a non null `parent_id` (both active and trashed); Section depth inside any Page's section subtree never exceeds 3 levels (resetting to `0` at nested `page` nodes and checking both active and preserved trashed descendants under a `workspaces FOR UPDATE` lock).
- Structural writes serialize on `workspaces FOR UPDATE`, validate `children_version` (or `root_children_version`) atomically, keep active sibling `position` values unique per `(workspace_id, parent_id)` using `COLLATE "C"` fractional keys, and rebalance automatically via two phase `'-' || id` updates when any generated key exceeds 64 characters.
- Document saves lock `workspace_nodes` (verifying active) and `node_documents` (`FOR UPDATE`), lock referenced `assets` (`FOR SHARE` in ascending ID order), require `ready` on newly added assets, retain existing references to trashed targets (keyed by `target_node_id`), and reject newly added trashed targets.
- `asset_references` and `node_relations` derive solely from `node_documents.content`; `requestAssetDeletion` locks `assets` (`FOR UPDATE`) and rejects deletion with `AssetReferencedError` whenever any `asset_references` row exists.

**Security model**:
- Single owner model in V1: every workspace belongs to one Better Auth `user.id` via `workspaces.owner_id`.
- All `packages/db` repository entry points require `ownerId`, verify `workspaces.owner_id = ownerId`, and throw `NotFoundError` (`404`) for missing or cross owner targets so cross user resource existence is never leaked.
- PostgreSQL composite `(workspace_id, id)` foreign keys enforce cross workspace isolation at the SQL level across node parents, documents, asset references, and internal links.
- Private object storage keys (`assets.storage_key`) stay internal to backend signing flows.

**Configuration required**:
- `UPLOAD_EXPIRY_SECONDS`: optional integer TTL for `pending_upload` assets (defaults to `900` seconds / 15 minutes).

**Critical test scenarios**:
- Cascade & trigger verification: deleting a `user` or `workspaces` row cascades cleanly across nodes, documents, assets, `asset_references`, and `node_relations` despite `ON DELETE NO ACTION` guards; `updated_at` advances via PostgreSQL `statement_timestamp()` triggers across Drizzle updates, raw SQL, CTE updates, and upserts, verifies **AC-1**, **AC-2**.
- Concurrency & hierarchy: concurrent structural moves/creates serialize under `workspaces FOR UPDATE` without cycles or 4th level Section violations (including nested Pages resetting depth and moved subtrees containing trashed descendants), stale `children_version` and `document_version` fail with conflict errors, exact no op moves skip updates/version bumps, and sibling rebalancing beyond 64 chars completes without unique violations, verifies **AC-3**, **AC-4**, **AC-5**.
- Concurrent saves, Trash & assets: concurrent `saveNodeDocument` vs `trashNodeSubtree` coordinates via row locks without saving to a trashed node; concurrent `saveNodeDocument` vs `requestAssetDeletion` prevents deleting a referenced asset; retained trashed target references stay valid while new trashed targets fail; repeated Trash/Restore fail with conflict; Restore handles position collisions and blocks restoring a child under a same operation trashed parent; asset deletion retries increment `deletion_attempts` and preserve `last_deletion_error`, verifies **AC-6**, **AC-7**, **AC-8**.
- Search & isolation: weighted `simple` FTS + title `ILIKE` quick switcher ranks titles ahead of body text, excludes Trash, scopes inclusive `parent_id` subtrees, paginates deterministically, and returns `null` excerpts on title only hits; cross workspace/cross owner calls return `NotFoundError` and SQL composite FKs block cross workspace inserts, verifies **AC-9**, **AC-10**.

## Build plan

Ordered in vertical Tracer Bullet slices through schema, triggers, migrations, shared extractor, transactional DB operations, and real PostgreSQL integration tests:

1. Remove `packages/db/src/schema/task.ts`, `packages/db/src/tasks.ts`, and the task export in `packages/db/src/schema/index.ts`; add `fractional-indexing` to `packages/db`; define all 6 Drizzle tables, enums, `customType` columns (`text COLLATE "C"`, `tsvector` stored generated columns), `unique()` composite constraints, `ON DELETE NO ACTION` / `CASCADE` composite FKs, check constraints, partial unique indexes, reverse indexes, `relations()` (`0.45.4` API), and the generated SQL migration including `set_updated_at()` `BEFORE UPDATE` triggers, satisfies **AC-1**, **AC-2**, **AC-10**.
2. Implement typed domain errors (`NotFoundError`, `StructuralConflictError`, `DocumentConflictError`, `HierarchyError`, `AssetReferencedError`, `ConflictError`, `ValidationError`, `ConstraintError`), keyset cursor helpers, owner scoped workspace CRUD (`ensureDefaultWorkspace`, `createWorkspace`, `listWorkspaces`, `getWorkspace`, `updateWorkspace`), and workspace locked `createNodeWithDocument` + node read/metadata operations, satisfies **AC-2**, **AC-3**, **AC-5**, **AC-10**.
3. Implement `COLLATE "C"` fractional ordering helpers with two phase `'-' || id` sibling rebalancing (>64 chars), locked recursive CTE cycle and 3 level Section depth validation (resetting at nested `page` nodes and checking trashed descendants), `moveOrReorderNode` (no op skip, single vs dual version check), `trashNodeSubtree`, `listTrashEntries`, `getTrashEntry`, and collision safe `restoreNodeSubtree`, satisfies **AC-4**, **AC-5**, **AC-7**.
4. Implement the pure Tiptap JSON extractor in `packages/contracts` (`plainText`, `assetIds`, `relations`), locked `saveNodeDocument` + `getNodeDocument`, `listOutgoingReferences` / `listBacklinks`, the full `assets` lifecycle (`createPendingAsset`, `completeAssetUpload`, `getAsset`, `listWorkspaceAssets`, `getAssetsByIds`, `requestAssetDeletion`, `recordAssetDeletionAttempt`, `markAssetDeleted`), and `searchWorkspaceNodes` (`simple` `tsvector` + title `ILIKE` + `ts_headline`), satisfies **AC-6**, **AC-8**, **AC-9**.
5. Write and run Vitest integration tests against real PostgreSQL 18 (Docker Compose) verifying cascade deletion, `updated_at` triggers across Drizzle/raw SQL/CTE/upserts, concurrent hierarchy moves, concurrent save vs Trash, concurrent asset attach vs deletion, two phase rebalancing, subtree depth/cycle CTEs, Trash grouping and collision restore, asset retry states, search ranking/pagination, and cross owner/workspace isolation, satisfies **AC-1**, **AC-2**, **AC-3**, **AC-4**, **AC-5**, **AC-6**, **AC-7**, **AC-8**, **AC-9**, **AC-10**.

## Consequences

**Positive**:
- All V1 slices build on one verified PostgreSQL schema and shared transactional repository boundary without breaking schema changes.
- Database level composite `(workspace_id, id)` foreign keys, partial unique indexes, `ON DELETE NO ACTION` / `CASCADE` semantics, and `statement_timestamp()` triggers protect data integrity even across raw SQL and CTE updates.
- Separating `workspace_nodes` from `node_documents` keeps tree navigation, drag and drop, and search fast without loading JSONB payloads.

**Negative / tradeoffs**:
- Serializing structural writes per workspace (`workspaces FOR UPDATE`) trades concurrent multi branch write throughput inside a single workspace for absolute cycle and depth safety (acceptable for single owner V1 workspaces).
- Maintaining `customType` DDL (`COLLATE "C"`, generated `tsvector`) and trigger SQL requires reviewing `drizzle-kit generate` diffs carefully whenever schema files change.
- Deferring `pg_trgm` avoids extension management and extra GIN index bloat in V1, while relying on prefix `tsquery` plus `ILIKE` title fallback for quick switcher queries.

**Neutral**:
- `packages/db` continues using Drizzle `0.45.4` `relations()` syntax to stay aligned with `packages/db/src/schema/auth.ts` and Spec `0001`.
- Database triggers are the single authoritative source of `updated_at` across all mutable domain tables.

## Follow-up

- [ ] `drizzle-best-practices` conventions are not yet referenced in a root `AGENTS.md` `## Rules` / `## Agent skills` section (owned by Feature 2 `/audit`); these apply across the codebase and belong at root level.
- [ ] Verify `drizzle-kit generate` DDL output for `COLLATE "C"`, `GENERATED ALWAYS AS (...) STORED` `tsvector`, and `set_updated_at()` triggers during Build plan step 1 before running `drizzle-kit migrate`.
- [ ] Align `packages/contracts` HTTP OpenAPI DTOs (`"document-version-<N>"` ETag formatting, `snake_case` JSON fields) with the `packages/db` repository types as Slice 1 API routes land.
