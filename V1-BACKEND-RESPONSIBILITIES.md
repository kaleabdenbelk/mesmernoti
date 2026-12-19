# V1 — Backend Responsibilities & Operations Specification

**Status:** V1 backend responsibilities corrected; implementation planning pending.

**Purpose:** Define the responsibilities and required operations of the V1 backend before designing API contracts and implementation.

---

# 1. Overview

## 1.1 Backend Objective

The backend provides the services required to operate the workspace.

Its primary responsibilities are:

- Managing workspaces and their hierarchical structure.
- Creating, maintaining and retrieving pages and sections.
- Persisting structured page and section documents.
- Managing uploaded files and assets.
- Managing references and relationships.
- Providing efficient information retrieval and search.
- Enforcing data integrity and access boundaries.
- Supporting recovery from accidental changes and deletion.

The backend should provide reliable operations that can be used by the frontend today and AI agents in the future.

## 1.2 Architectural Principle

The backend should be organized into logical responsibilities rather than unnecessary independent services.

V1 should use a single backend application with clearly separated functional modules.

The frontend is responsible for user interactions and editor behavior. The backend is responsible for persistence, validation, consistency and retrieval.

## 1.3 Design References

Use established products as architectural references:

- **Notion:** Page operations, block-oriented content, asset uploads, references, backlinks and hierarchical retrieval.
- **Tiptap / ProseMirror:** Structured document validation and content persistence.
- **PostgreSQL:** Transactions, relational integrity, hierarchical queries and document storage.
- **Obsidian:** Internal links and backlinks.
- **AppFlowy:** Workspace and document architecture.

The objective is to adapt proven patterns rather than reproduce another application's complete backend.

---

# 2. Workspace and Hierarchy Operations

This module manages the workspace structure and all structural nodes.

Structural nodes are:

- Pages.
- Sections.

Both have independent identities and participate in the same hierarchy.

## 2.1 Workspace Operations

| Operation        | Responsibility                             |
| ---------------- | ------------------------------------------ |
| Create workspace | Create a new workspace.                    |
| List workspaces  | Retrieve workspaces available to the user. |
| Get workspace    | Retrieve workspace information.            |
| Update workspace | Rename or update workspace properties.     |

V1 supports a default personal workspace and the ability to create additional workspaces.

The backend automatically provisions the default personal workspace when a user's account is initialized. Listing workspaces then returns it like any other workspace. The frontend does not implement special first-run creation logic, and the backend must prevent duplicate default workspaces for the same user.

Workspace archiving and deletion are not part of V1.

## 2.2 Hierarchy Retrieval

| Operation          | Responsibility                                                  |
| ------------------ | --------------------------------------------------------------- |
| List root pages    | Retrieve top-level pages in a workspace.                        |
| Retrieve children  | Retrieve ordered children of a page or section.                 |
| Get node           | Retrieve page or section metadata.                              |
| Retrieve ancestors | Retrieve the parent chain for breadcrumbs.                      |
| Retrieve subtree   | Retrieve an entire structural hierarchy when needed internally. |

### Retrieval behavior

The sidebar should use lazy retrieval.

1. Initially retrieve root pages.
2. When a user expands a page, retrieve its children.
3. When a user expands a section, retrieve its children.
4. Return results in their correct sibling order.

Hierarchy retrieval should not automatically retrieve every page's content document.

Structural metadata and document content are separate retrieval operations.

Subtree traversal is an internal backend capability in V1. The public API exposes lazy root and child retrieval; a public subtree endpoint is not required.

## 2.3 Creation Operations

| Operation           | Responsibility                                                      |
| ------------------- | ------------------------------------------------------------------- |
| Create page         | Create a page inside a workspace, page or section.                  |
| Create section      | Create a section inside a page or section.                          |
| Initialize document | Automatically create the empty document associated with a new node. |

Creation should establish:

- A permanent node ID.
- Its workspace.
- Its structural parent.
- Its node type.
- Its title.
- Its sibling position.
- Its initial document.

Structural node creation and document initialization should be atomic. A successfully created page or section must have its associated document.

The frontend decides whether a newly created node should immediately open or whether the user remains in the current location.

## 2.4 Update Operations

| Operation        | Responsibility                        |
| ---------------- | ------------------------------------- |
| Update node      | Update title and supported metadata.  |
| Move node        | Change its structural parent.         |
| Reorder children | Change the position of sibling nodes. |

### Moving behavior

Moving a page or section must:

1. Validate the destination.
2. Confirm workspace compatibility.
3. Validate the parent-child relationship.
4. Prevent circular hierarchy.
5. Recalculate section nesting constraints.
6. Update the structural position.
7. Preserve the moved item's identity, content and descendants.

The operation must be atomic.

A failed move must leave the original hierarchy unchanged.

### Ordering behavior

Pages and sections share one ordering system among siblings.

The backend is responsible for maintaining valid ordering when nodes are created, moved or reordered.

The frontend provides the interaction; the backend ensures persistence and consistency.

Each parent's ordered children collection carries a version. Move and reorder operations must submit the expected version of every affected collection. The backend verifies these versions transactionally and rejects stale structural changes with a conflict response rather than overwriting a competing move or reorder.

A rejected structural change must leave the hierarchy unchanged. The frontend reloads the affected hierarchy before retrying.

## 2.5 Deletion and Restoration

| Operation    | Responsibility                                            |
| ------------ | --------------------------------------------------------- |
| Trash node   | Remove a node and its descendants from active navigation. |
| List Trash   | Retrieve trashed workspace items.                         |
| Restore node | Restore an item to its original hierarchy.                |

### Rules

- Moving an item to Trash must preserve its identity and contents.
- Trashing a parent removes its structural descendants from active navigation.
- Trash records each node's original location and the Trash operation that moved it, so restoration can rebuild the hierarchy.
- Restoration should preserve the original hierarchy.
- Individually trashed descendants must not automatically become active merely because their parent is restored.
- Existing references should not silently disappear.
- References to trashed targets remain stored and are reported with a trashed status.
- Restoring the target makes existing references usable again.

Permanent deletion is deferred from V1. Asset preservation and recoverable documents remain the required behavior.

---

# 3. Document Operations

The backend manages persistence and validation of page and section documents.

Each page or section owns one structured JSON document.

The selected document representation is Tiptap/ProseMirror-compatible JSON.

## 3.1 Required Operations

| Operation                  | Responsibility                                                         |
| -------------------------- | ---------------------------------------------------------------------- |
| Initialize document        | Create an empty document for a new structural node.                    |
| Retrieve document          | Return the complete document content.                                  |
| Save document              | Persist the updated JSON document.                                     |
| Validate document          | Verify the document against the permitted content schema.              |
| Retrieve document metadata | Return document version and modification information.                  |
| Restore revision           | Restore previously saved content when revision history is implemented. |

## 3.2 Document Initialization

A new page or section must automatically receive an empty document.

The frontend should not need to separately create the document.

Document initialization is part of structural node creation.

## 3.3 Document Retrieval

When opening a page or section, the backend returns:

- Node ID.
- Document content.
- Document schema version.
- Current save version.
- Last modification time.

The frontend should not have to retrieve the entire workspace to open one document.

## 3.4 Document Saving

The frontend manages editing and maintains its current editor state.

The backend receives the updated JSON document and:

1. Checks authorization.
2. Validates its structure.
3. Validates referenced asset IDs.
4. Validates internal page references.
5. Checks the submitted document version.
6. Persists the updated content.
7. Updates modification information.
8. Returns the new document version.

V1 uses complete JSON document persistence rather than individual database operations for every paragraph or heading.

## 3.5 Document Validation

The backend must validate content against the supported editor schema.

Validation includes:

- Allowed node types.
- Allowed formatting marks.
- Valid node attributes.
- Valid nesting.
- Valid asset references.
- Valid internal references.

The backend must not rely exclusively on frontend validation.

Unsupported or malformed content should be rejected with a useful validation response.

## 3.6 Autosave and Concurrency

The frontend is responsible for debounced autosave scheduling.

The backend is responsible for accepting, validating and persisting document updates.

Use optimistic concurrency through document version numbers.

Example:

- The client retrieves document version 5.
- The user modifies it.
- The backend saves version 6.
- Another client attempts to save using version 5.
- The backend detects the stale version and rejects the update.

The frontend must preserve unsaved content when a save fails or a conflict occurs.

V1 does not require real-time collaborative document editing.

## 3.7 Revisions

Document schema versioning and document content revision history are separate concepts.

Schema versioning supports future changes to the editor's JSON format.

Content revision history preserves previous document states.

V1 should support reliable document saving and version checks. Full revision history and restoration can follow after core persistence is stable.

---

# 4. Asset Operations

The backend manages file metadata, upload processes and references to files stored externally.

The actual binary files should not be stored inside PostgreSQL documents.

## 4.1 Supported Assets

V1 should support:

- Images.
- PDFs.
- General file attachments.
- External file and image URLs as separate resource types.

## 4.2 Required Operations

| Operation           | Responsibility                            |
| ------------------- | ----------------------------------------- |
| Initiate upload     | Prepare a new asset upload.               |
| Complete upload     | Verify and finalize an uploaded asset.    |
| Get asset           | Retrieve asset metadata.                  |
| Generate access URL | Provide temporary authorized file access. |
| List assets         | Retrieve workspace assets when required.  |
| Delete asset        | Delete an unused asset safely.            |

## 4.3 Upload Lifecycle

The recommended lifecycle is:

1. Frontend requests an upload.
2. Backend creates a pending asset record.
3. Backend returns a temporary upload destination.
4. Frontend uploads directly to object storage.
5. Frontend notifies the backend that upload has completed.
6. Backend verifies the uploaded object.
7. Asset becomes available for use in documents.

The backend should also handle failed and abandoned uploads.

## 4.4 Asset Rules

- Assets are associated with a workspace.
- Assets can be referenced by multiple documents.
- Documents store stable asset IDs, not temporary access URLs.
- Uploaded files remain independent from the documents referencing them.
- Removing an image or file block must not immediately delete the original asset.
- Replacing an asset should not unexpectedly change other documents using the original.
- Only completed and verified assets can be attached.
- Unused assets can be cleaned up safely.

## 4.5 Reference Tracking

The document JSON is the source of truth for which assets it references.

The backend maintains an asset-reference index to identify which documents use a particular asset.

The reference index must be updated consistently when a document changes. The index should preserve enough information to report reference counts and occurrences, including repeated references from the same document.

## 4.6 Storage Provider

Object storage is required, but the specific provider remains undecided.

The backend should keep asset operations independent of the chosen storage provider.

Direct uploads using temporary signed URLs are the preferred approach.

---

# 5. Relationship Operations

The backend manages connections between pages and sections.

These relationships are separate from structural containment.

## 5.1 Relationship Types

V1 supports:

**Internal references**

A page or section can reference another page or section from its content.

**Backlinks**

A page or section can retrieve the nodes that reference it.

**External links**

URLs and external references are stored in the relevant editor document.

## 5.2 Internal Reference Operations

| Operation                | Responsibility                                 |
| ------------------------ | ---------------------------------------------- |
| Search reference targets | Find pages and sections by title.              |
| Validate reference       | Verify that a target exists and is accessible. |
| Resolve reference        | Retrieve the current target information.       |
| List outgoing references | Retrieve references originating from a node.   |
| List backlinks           | Retrieve nodes referencing the current node.   |

References are created and removed by editing the content document. The backend updates the derived relationship index as a consequence of saving the document. No independent create-reference or remove-reference operation is required.

## 5.3 Reference Behavior

Internal references must use stable node IDs rather than titles or display names.

This ensures:

- Renaming a node doesn't break references.
- Moving a node doesn't break references.
- The referenced node's current title is displayed.
- Trashed targets can be shown as trashed or unavailable.
- Restored targets become accessible again.

References may point to pages or sections. A node may not reference itself. References between different nodes may form cycles, because content references are separate from the structural hierarchy.

Reference responses must indicate whether the target is active or trashed.

## 5.4 Relationship Consistency

Inline references are stored in the editor JSON.

A separate relationship index is maintained to support efficient backlinks and outgoing-reference queries.

When saving a document:

1. Extract internal references.
2. Validate their targets.
3. Save the document.
4. Synchronize the relationship index.

These changes should be consistent and transactional.

The document is the source of truth. The relationship index is derived data and must preserve enough information to report reference counts and occurrences, including repeated references from the same source.

## 5.5 Deferred Relationships

The following are future capabilities:

- Named semantic relationships.
- Context inheritance.
- Transitive inheritance.
- Explicit section selection.
- Shared and synchronized content.
- Automatic relationship discovery.

The initial relationship architecture should remain extensible enough to support these capabilities later.

---

# 6. Retrieval and Search Operations

This module provides efficient access to workspace information.

## 6.1 Retrieval Operations

| Operation           | Responsibility                                  |
| ------------------- | ----------------------------------------------- |
| Retrieve root pages | Get top-level workspace pages.                  |
| Retrieve children   | Get ordered children of a node.                 |
| Retrieve ancestors  | Get the parent hierarchy.                       |
| Retrieve subtree    | Get an entire hierarchy when needed internally. |
| Retrieve document   | Get one page or section's content.              |
| Retrieve references | Get outgoing references and backlinks.          |
| Retrieve assets     | Get asset metadata and access information.      |

Hierarchy retrieval and document retrieval should remain separate.

The sidebar should not download all page content documents.

Subtree retrieval is an internal capability in V1; the public API exposes lazy root and child retrieval.

## 6.2 Search Operations

V1 supports:

**Title search**

Find pages and sections using their titles.

**Content search**

Find text inside page and section documents.

Initial implementation should use PostgreSQL full-text search.

A searchable text representation can be derived from saved documents and indexed for efficient retrieval.

Search results should include:

- Matching title.
- Node ID and type.
- Relevant text excerpt.
- Location in the hierarchy.
- Whether the result matches the title or document content.

## 6.3 Deferred Search Capabilities

- Semantic search.
- Vector-based retrieval.
- AI-powered contextual search.
- Advanced ranking.
- Cross-application search.

These are not V1 requirements.

---

# 7. Integrity and Recovery

This module protects the workspace against invalid operations and accidental data loss.

## 7.1 Authorization and Isolation

Every operation must validate that the requesting user has access to the relevant workspace and resources.

V1 should prevent:

- Unauthorized workspace access.
- Cross-workspace parent relationships.
- Unauthorized asset retrieval.
- Cross-workspace references.
- Unauthorized document changes.

The actual authentication provider and permission framework will be specified separately.

## 7.2 Structural Integrity

The backend must enforce:

- Valid parent types.
- Same-workspace structural relationships.
- No circular hierarchy.
- Maximum three section levels.
- Valid node ownership.
- Consistent sibling ordering.

These rules should be enforced through a combination of database constraints and transactional backend validation.

## 7.3 Document Integrity

The backend must enforce:

- Valid document JSON.
- Supported editor node types.
- Valid references.
- Valid asset IDs.
- Compatible document schema versions.
- Protection against stale updates.

## 7.4 Transactionality

Operations involving multiple related records should be atomic.

Examples:

- Creating a page and initializing its document.
- Moving a page and updating its ordering.
- Saving a document and synchronizing references.
- Finalizing an asset and updating its status.

If an operation fails, partially completed changes must not be left behind.

## 7.5 Concurrency Protection

Document saves must use version checks.

Structural updates must also prevent conflicting modifications from silently overwriting each other. Each parent's ordered children collection carries a version; move and reorder operations submit the expected version of every affected collection, and the backend verifies it transactionally.

The backend should return an understandable conflict response when an operation cannot safely proceed. The frontend reloads affected hierarchy before retrying a rejected structural change.

Structural operations and their version checks must be atomic.

## 7.6 Recovery

V1 should support:

- Trash.
- Viewing trashed items.
- Restoring items.
- Preserving original IDs.
- Preserving structural relationships.
- Preserving original locations and Trash-operation grouping for restoration.
- Safe handling of referenced assets.

Full document revision history and restoration will be added after initial document persistence is stable.

Database backup and disaster recovery are deployment responsibilities and must be planned separately from the application's Trash feature.

---

# 8. Backend Responsibility Boundaries

The backend should not take responsibility for user-interface behavior.

The separation is:

| Responsibility             | Owner    |
| -------------------------- | -------- |
| Typing and cursor handling | Frontend |
| Keyboard shortcuts         | Frontend |
| Slash-command menu         | Frontend |
| Drag-and-drop interaction  | Frontend |
| Editor undo/redo           | Frontend |
| Autosave scheduling        | Frontend |
| Document validation        | Backend  |
| Document persistence       | Backend  |
| Workspace hierarchy        | Backend  |
| Parent-child validation    | Backend  |
| Asset lifecycle            | Backend  |
| Reference consistency      | Backend  |
| Retrieval and search       | Backend  |
| Concurrency protection     | Backend  |

The frontend and backend should communicate through well-defined contracts.

Future AI agents should use the same controlled workspace operations rather than modifying the database directly.

---

# 9. V1 Scope and Deferred Capabilities

## Included in V1

- Workspace management.
- Automatic default personal workspace provisioning.
- Page and section hierarchy.
- Structural operations with versioned child collections.
- Document initialization, retrieval and saving.
- Document validation.
- Optimistic concurrency.
- Asset uploads and management.
- Internal references.
- Backlinks.
- External links.
- Basic search.
- Trash and restoration.
- Data integrity and authorization checks.

## Deferred

- Autonomous organization agents.
- Automatic page and section creation.
- AI-generated Page Briefs.
- Agent-specific instructions and permissions.
- Context inheritance.
- Context assembly.
- Automatic work-session checkpoints.
- Advanced revision history.
- Real-time collaborative editing.
- Semantic search.
- Extensive third-party integrations.
- Advanced analytics.

The V1 architecture should accommodate future features without implementing them prematurely.

---

# 10. Acceptance Criteria

The backend should demonstrate the following operations using a Fitness Application workspace.

## Workspace and Hierarchy

- Provision a default personal workspace automatically.
- Create a workspace.
- Create a root page.
- Create sections inside a page.
- Create nested sections.
- Create pages inside sections.
- Retrieve the complete hierarchy.
- Move sections and pages.
- Reorder siblings.
- Reject invalid hierarchy operations.
- Reject stale structural moves or reorders with a conflict.
- Recalculate section depth for the moved subtree.

## Documents

- Initialize documents automatically.
- Retrieve page and section documents.
- Save structured JSON.
- Validate content.
- Detect stale document versions.
- Preserve unsaved frontend content when a save fails.

## Assets

- Initiate and complete uploads.
- Attach images and files to documents.
- Reuse an asset across documents.
- Generate authorized access URLs.
- Handle failed uploads.
- Prevent accidental deletion of referenced assets.

## Relationships

- Insert internal page references.
- Reference sections.
- Retrieve outgoing references.
- Retrieve backlinks.
- Rename and move referenced pages without breaking links.
- Preserve references to trashed targets.
- Indicate active or trashed status in reference responses.
- Reject direct self-references.

## Retrieval and Recovery

- Retrieve root pages and children independently.
- Search titles and document content.
- Move items to Trash.
- Restore trashed items.
- Preserve content and hierarchy through restoration.
- Preserve original location and Trash-operation grouping.
- Preserve individually trashed descendants through restoration.
- Ensure trashed documents retain asset references so assets are not deleted prematurely.

The implementation should be tested against these behaviors rather than merely checking whether individual database records can be created.

---

# 11. Next Engineering Stage

After reviewing and approving this specification, proceed to API design.

The API design should define:

1. Operation inputs and outputs.
2. Request and response contracts.
3. Validation and error behavior.
4. Authorization requirements.
5. Transactional guarantees.
6. Concurrency handling.
7. Pagination where necessary.
8. File upload workflows.

Only then should the coding agent finalize the database schema, migrations and implementation plan.

The exact endpoint structure, SQL, framework configuration and internal code organization are implementation decisions for the coding agent, provided they satisfy this specification.

---

# 12. Guiding Architectural Principle

The V1 backend should provide a reliable manual workspace.

Its primary responsibility is to store, organize, protect and retrieve information.

The frontend provides the user's editing and navigation experience.

Future AI agents will operate through the same backend capabilities, allowing us to introduce autonomous information organization without rebuilding the underlying workspace.
