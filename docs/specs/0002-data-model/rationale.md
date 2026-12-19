# 0002. Data Model Rationale

## Context

Mesmernoti is a personal information workspace where a single owner organizes Pages and up to three levels of nested Sections, edits rich structured block documents, attaches private files, creates internal page references with backlinks, searches titles and document text, and recovers deleted subtrees from Trash. Spec `0001` settled PostgreSQL 18, Drizzle ORM `0.45.4` (`drizzle-kit@0.31.11`), Better Auth (`packages/db/src/schema/auth.ts` already generated with `text` user IDs), and S3 compatible storage.

The schema must satisfy strict invariants across every upcoming V1 slice without requiring breaking schema changes midway through the build:
- Every Page and Section owns exactly one current document created atomically with the node.
- Workspace roots allow Pages only, Sections always belong to a parent (even in Trash), and Section nesting depth inside any Page never exceeds three levels.
- Drag and drop reordering and cross parent moves require optimistic concurrency checks on each affected child collection (`children_version`) and conflict free sibling ordering.
- Document saves must synchronize derived search text, asset usage guards, and internal backlink counts in the same transaction without racing Trash or asset deletion.
- All operations are isolated to the authenticated workspace owner, while multi user collaboration, permanent Trash deletion, fuzzy typo search (`pg_trgm`), and `document_revisions` are deferred beyond V1.

Leaving these constraints purely to route handlers or deferring table structure slice by slice risks ghost documents, broken hierarchy invariants, cross workspace data leaks, and expensive retrofits once Slice 2 through Slice 5 land.

## Options considered

### Option 1: Six Table Relational and JSONB Schema with Database Level Constraints, Triggers, and Transactional Repository Primitives

Model the domain as six focused tables in `packages/db` (`workspaces`, `workspace_nodes`, `node_documents`, `assets`, `asset_references`, `node_relations`) alongside Better Auth's `user`, `session`, `account`, and `verification` tables. Structural hierarchy, ordering, Trash state, and `title_tsv` live on `workspace_nodes`; rich Tiptap JSONB, `plain_text`, `content_tsv`, and `document_version` live 1:1 in `node_documents`. PostgreSQL enforces partial unique indexes, composite `(workspace_id, id)` foreign keys (`ON DELETE NO ACTION` on self/target/asset guards so `user` and `workspaces` `CASCADE` deletes succeed), check constraints, and `statement_timestamp()` `BEFORE UPDATE` triggers, while `packages/db` exports workspace locked repository operations with recursive CTE checks and one shared pure extractor in `packages/contracts`.

**Pros**:
- Cleanly separates structural navigation (sidebar, drag and drop, Trash, breadcrumbs) from large rich document JSONB payloads.
- Composite foreign keys, partial unique indexes, triggers, and workspace locks enforce cross workspace isolation, timestamp accuracy, cycle/depth safety, and race free document saves across both Drizzle and raw SQL updates.
- Shared repository primitives in `packages/db` guarantee every API route and integration test honors the exact same invariants.

**Cons**:
- Serializing structural mutations on `workspaces FOR UPDATE` limits concurrent structural writes within a single workspace (appropriate for V1 single owner workspaces).
- Requires verifying `customType` DDL (`COLLATE "C"`, generated `tsvector`) and trigger SQL in `drizzle-kit` migrations.

### Option 2: Unified Blocks Table (Notion Style Everything Is a Block)

Store workspaces, pages, sections, and every individual paragraph, heading, list item, and attachment block as rows in one recursive `blocks` table with self referencing parent IDs and block ordering.

**Pros**:
- Enables block level permissions, per block backlinks, and granular block diffs out of the box.
- Eliminates JSONB parsing on the server when indexing text or references.

**Cons**:
- Forces complex recursive reassembly on every document open and whole document save for Tiptap JSON editors.
- Adds major write amplification and transaction contention during typing autosaves without a V1 product need for block level sharing or realtime coediting.

### Option 3: Thin Drizzle Tables with All Invariants Enforced Only in API Route Handlers

Define minimal foreign keys and columns in `packages/db`, leaving default workspace checks, node plus document pairing, cross workspace validation, and sibling position uniqueness purely in `apps/api` service code.

**Pros**:
- Fastest initial Drizzle schema definition with zero composite foreign keys, triggers, or partial unique index SQL.
- Simpler migration diffs when iterating casually.

**Cons**:
- Any bug, race condition, or future background worker bypassing a single route handler check can create duplicate default workspaces, orphan nodes without documents, cross workspace links, or colliding sibling positions.
- Violates the V1 integrity goal of supporting all slices reliably without a breaking schema rewrite.

## Rationale

Option 1 fits Mesmernoti's V1 product shape and PostgreSQL 18 stack best. Storing whole Tiptap documents in `node_documents` while keeping tree metadata in `workspace_nodes` avoids block level reassembly overhead on every autosave while preventing heavy JSONB reads during sidebar pagination, search, and backlink queries. Locking `workspaces` (`FOR UPDATE`) during structural writes and locking `workspace_nodes` / `node_documents` / `assets` during saves and deletes closes cross branch cycle races and TOCTOU save/delete races under PostgreSQL `READ COMMITTED`, while `ON DELETE NO ACTION` preserves single row deletion guards without blocking account or workspace cascades. Option 2 solves multi user block collaboration problems deferred from V1, and Option 3 leaves integrity vulnerable to concurrency races.

Key internal modeling decisions follow directly from the V1 API contract and PostgreSQL 18 capabilities:
- **UUID domain keys alongside Better Auth `text` user IDs**: `V1-API-Contracts` specifies UUID identifiers for all domain resources, while Better Auth's scaffolded `user` table uses `text` primary keys. Using native `uuid` (`defaultRandom()`) for all six Mesmernoti tables and `text` on `workspaces.owner_id` satisfies the API contract cleanly without modifying Better Auth internals.
- **Preserving `parent_id` and `position` during Trash**: Removing `original_parent_id` and `original_position` avoids duplicate location columns while preserving subtree structure (`trashed_at` and `trash_operation_id`). Keeping `node_type = 'page' OR parent_id IS NOT NULL` guarantees Sections stay parented even in Trash, and restore appends colliding or relocated nodes cleanly within the locked restore transaction.
- **Monotonic integer versions plus `fractional-indexing` (`COLLATE "C"`)**: Integer `root_children_version`, `children_version`, and `document_version` counters support deterministic concurrency checks, while base 62 `fractional-indexing` keys with `COLLATE "C"` keep single row reorders fast and rebalance via two phase `'-' || id` updates if any key exceeds 64 characters.
- **Native `simple` text search configuration without `pg_trgm`**: Using the `simple` dictionary on stored generated `title_tsv` and `content_tsv` columns avoids distorting technical names or mixed language notes with English stemming, while prefix `to_tsquery` plus parameterized title `ILIKE` satisfies V1 quick switcher lookups without adding `pg_trgm` extension or index complexity.
- **Authoritative `statement_timestamp()` database triggers**: Using reusable `BEFORE UPDATE FOR EACH ROW` triggers ensures `updated_at` stays accurate across Drizzle queries, raw SQL, CTE updates, and upserts while skipping no op `UPDATE`s.
