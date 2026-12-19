# V1 API Contracts Specification

**Status:** Proposed V1 contract — corrected baseline; implementation planning pending.
**API base path:** `/api/v1`  
**Style:** REST, JSON  
**Primary reference:** Notion-style workspace and content operations, adapted for this product.

---

## 1. Purpose

This document defines the V1 contract between the frontend and backend.

It specifies:

- What operations the backend supports.
- What requests the frontend can make.
- What responses the backend returns.
- Which validations and integrity rules the backend owns.
- How the frontend and backend coordinate document saving, assets, references, search, and recovery.

It does **not** define:

- Exact SQL tables, columns, migrations, or indexes.
- Framework-specific implementation.
- Detailed frontend component behavior.
- AI organization or autonomous agent operations.

The coding agent should derive the concrete implementation and database schema from these contracts, and identify any implementation-level improvements.

## 2. Core architectural model

The API is built around one central distinction: **structural nodes are not editor content.**

### 2.1 Structural nodes

A workspace contains structural nodes of two types:

- `page`
- `section`

Both use the same node resource and API operations, but they have different structural rules.

A node has:

- A stable ID.
- A workspace.
- A type.
- A title.
- An optional parent node.
- A position among its siblings.
- Metadata and timestamps.

### 2.2 Node documents

Every Page and Section has exactly one current associated content document, created atomically with the node.

The document contains editor content represented as Tiptap/ProseMirror-compatible JSON.

The document is stored and updated independently of the structural node.

Consequently:

- Renaming a Page does not modify its document.
- Moving a Section does not replace its document.
- Moving a Page does not break references to it.
- Creating a node automatically creates its empty document.

### 2.3 Other backend resources

The API also manages:

- Workspaces.
- Uploaded assets.
- Internal node references and backlinks.
- Search.
- Trash and restoration.

The backend is one application with logically separated responsibilities. These API areas do not imply separate microservices.

---

## 3. General API conventions

### 3.1 Request and response format

- Use JSON for request and response bodies.
- Use UUIDs for resource identifiers.
- Use ISO 8601 timestamps.
- Use `/api/v1` as the API version prefix.
- Use standard HTTP methods and status codes.
- Do not expose database-specific structures as public API contracts.

Example resource identifier:

`"id": "550e8400-e29b-41d4-a716-446655440000"`

Example timestamp:

`"created_at": "2026-12-18T10:30:00Z"`

### 3.2 Authentication and authorization

Every operation requires an authenticated user.

For V1:

- Workspaces belong to the authenticated user.
- A user can access only their own workspaces and resources.
- The backend derives the current user from the authenticated session.
- The client must not choose or submit an arbitrary owner ID.
- All node, document, asset, and reference operations must verify workspace ownership.

Multi-user collaboration, sharing, roles, and permissions are outside V1.

### 3.3 Pagination

Collection endpoints should use cursor-based pagination where appropriate.

Common response shape:

```json
{
  "items": [],
  "has_more": false,
  "next_cursor": null
}
```

The cursor is opaque to the client. The client should not calculate or manipulate it.

The API may accept:

- `limit`
- `cursor`

The same pagination contract applies consistently to hierarchy child collections, assets, references, backlinks, search results and Trash listings where necessary.

### 3.4 Error format

Errors should use a consistent machine-readable structure.

Example:

```json
{
  "error": {
    "code": "DOCUMENT_VERSION_CONFLICT",
    "message": "The document has changed since it was loaded.",
    "details": {}
  },
  "request_id": "..."
}
```

Expected status-code meanings:

| Status | Meaning                                                       |
| ------ | ------------------------------------------------------------- |
| `400`  | Malformed request or invalid parameter format                 |
| `401`  | Authentication required                                       |
| `403`  | Authenticated, but operation is not permitted                 |
| `404`  | Resource not found or not accessible in the requested context |
| `409`  | Conflict with current resource state or structural rules      |
| `412`  | Document version precondition failed                          |
| `413`  | Request or document exceeds size limits                       |
| `422`  | Request is well-formed but fails semantic validation          |
| `429`  | Rate limit exceeded                                           |
| `500`  | Unexpected server error                                       |

The API should not reveal whether an inaccessible resource belongs to another user.

---

## 4. Workspace operations

Workspaces are the top-level organizational containers.

### 4.1 Create workspace

`POST /api/v1/workspaces`

Request:

```json
{
  "name": "Personal Workspace"
}
```

The backend creates the workspace and associates it with the authenticated user.

### 4.2 List workspaces

`GET /api/v1/workspaces`

Returns the workspaces accessible to the authenticated user.

The backend automatically provisions a default personal workspace when a user's account is initialized. It is returned by this endpoint like any other workspace. The frontend does not implement special first-run creation logic, and the backend must prevent duplicate default workspaces for the same user.

### 4.3 Get workspace

`GET /api/v1/workspaces/{workspace_id}`

Returns workspace metadata.

### 4.4 Update workspace

`PATCH /api/v1/workspaces/{workspace_id}`

V1 supports updating workspace metadata such as its name.

### 4.5 Workspace deletion and archiving

Workspace deletion and archiving are not included in the initial API contract.

This avoids introducing a second deletion and recovery policy before the core node-level Trash behavior is established.

---

## 5. Structural node operations

Pages and Sections share the `/nodes` resource.

### 5.1 Create node

`POST /api/v1/workspaces/{workspace_id}/nodes`

Request:

```json
{
  "type": "page",
  "title": "Open Source Project",
  "parent_id": null
}
```

A Section example:

```json
{
  "type": "section",
  "title": "Design",
  "parent_id": "parent-node-uuid"
}
```

The `parent_id` is either:

- `null` for a workspace-level node.
- The ID of an existing Page or Section.

The backend must:

1. Validate the requested node type and parent.
2. Validate workspace ownership and hierarchy constraints.
3. Create the structural node.
4. Create its empty content document.
5. Assign its initial position.
6. Commit the operation atomically.

A node must never be created without its corresponding document.

If the client omits the title, the backend may use a default such as `Untitled`.

The frontend decides whether the newly created node should be opened immediately or left in the background. That is a UI decision, not a backend creation mode.

### 5.2 Get node

`GET /api/v1/nodes/{node_id}`

Returns node metadata, including:

- ID.
- Workspace ID.
- Type.
- Title.
- Parent ID.
- Position or ordering information.
- Creation and update timestamps.
- Whether it has children.

This endpoint does not return the complete child hierarchy or editor document.

### 5.3 Update node metadata

`PATCH /api/v1/nodes/{node_id}`

V1 supports updating:

- Title.
- Supported node metadata.

Parent changes and reordering must use the dedicated move operation.

Node type is immutable in V1. Converting a Page into a Section or vice versa is not supported.

### 5.4 Get workspace root nodes

`GET /api/v1/workspaces/{workspace_id}/nodes`

Returns the workspace's root nodes.

Only Pages can exist at the workspace root.

The result should be ordered and include enough information for the sidebar to render the root level without loading every document.

The response includes the ordered root collection's `children_version` so clients can submit it when moving a node into or out of the workspace root.

### 5.5 Get children

`GET /api/v1/nodes/{node_id}/children`

Returns the direct children of a Page or Section.

The backend should support lazy loading. The sidebar should not need to fetch the entire workspace hierarchy at once.

A child entry should contain enough information to render the hierarchy, including:

- ID.
- Type.
- Title.
- Parent ID.
- Position.
- Whether it has children.

It must not load the child's full editor document as part of this operation.

The response includes a `children_version` for this parent's ordered children collection. Move and reorder requests must submit the expected version so concurrent structural changes are detected instead of silently overwritten.

### 5.6 Get ancestors

`GET /api/v1/nodes/{node_id}/ancestors`

Returns the node's ancestor path in root-to-parent order.

This supports breadcrumbs and navigation.

The backend should return only the ancestor metadata required for navigation, not full documents.

### 5.7 Move and reorder node

`POST /api/v1/nodes/{node_id}/move`

Request:

```json
{
  "destination_parent_id": "destination-node-uuid",
  "before_node_id": "sibling-node-uuid",
  "expected_destination_children_version": "destination-children-version",
  "expected_source_children_version": "source-children-version"
}
```

Alternatively, the client may use:

```json
{
  "destination_parent_id": "destination-node-uuid",
  "after_node_id": "sibling-node-uuid",
  "expected_destination_children_version": "destination-children-version",
  "expected_source_children_version": "source-children-version"
}
```

`expected_source_children_version` is required when the node's current parent differs from `destination_parent_id`. For a reorder within the same parent, only `expected_destination_children_version` is required.

Only one of `before_node_id` and `after_node_id` may be supplied.

To move a node to the workspace root:

```json
{
  "destination_parent_id": null,
  "expected_destination_children_version": "root-children-version",
  "expected_source_children_version": "source-children-version"
}
```

If neither ordering reference is supplied, the node is placed at the end of the destination's children.

The client does not assign final positions. The backend calculates and maintains sibling ordering.

The operation supports both:

- Moving a node to another parent.
- Reordering a node within the same parent.

### Structural concurrency

Each parent's ordered children collection, including the workspace root collection, has a version string.

1. Responses that return children include a `children_version` for that collection.
2. The client submits the expected version of each collection the move changes.
3. The backend verifies those versions transactionally with the move.
4. If any expected version is stale, the backend returns `409 Conflict` with code `STRUCTURAL_VERSION_CONFLICT` and applies no part of the move.
5. The frontend reloads the affected hierarchy before retrying.

A move must never silently overwrite a competing move or reorder. This behavior is required for drag-and-drop and other structural interactions.

The backend must validate:

- The destination belongs to the same workspace.
- The destination is active and not in Trash.
- The destination is allowed to contain the moving node.
- A Section cannot be placed at the workspace root.
- The operation does not create a structural cycle.
- The resulting section hierarchy stays within the depth limit.
- Any `before_node_id` or `after_node_id` refers to a valid sibling in the destination.
- The entire subtree remains structurally valid after the move.
- The expected children-collection versions match the current collections.

The operation must be atomic.

A move must preserve the node's ID, document, assets, and references.

A successful response returns the updated node and the new `children_version` values for the affected collections.

---

## 6. Structural hierarchy rules

These are backend invariants, not frontend-only restrictions.

### 6.1 Allowed hierarchy

- Workspace root: Pages only.
- Pages can contain Pages and Sections.
- Sections can contain Pages and Sections.
- A Page nested inside a Section starts a new section hierarchy.

### 6.2 Section depth

A Page can have Sections nested up to three levels deep within its own section hierarchy.

For example:

```text
Page
└── Section 1
    └── Section 2
        └── Section 3
```

A Page created inside one of those Sections starts its own section-depth context.

The backend must calculate depth based on the resulting hierarchy, especially during moves. Checking only the moving node's immediate parent is not sufficient.

### 6.3 Structural integrity

The backend must prevent:

- Structural cycles.
- Cross-workspace parent relationships.
- Invalid root-level Sections.
- Creating children under trashed nodes.
- Moving nodes into trashed destinations.
- Moves that violate section-depth rules.
- Structural moves based on stale children-collection versions.

The `parent_id` and backend-managed ordering are the source of truth for the hierarchy.

The client must not maintain a competing authoritative child array.

---

## 7. Document operations

Every Page and Section has one associated editor document.

The document uses Tiptap/ProseMirror-compatible JSON.

### 7.1 Get document

`GET /api/v1/nodes/{node_id}/document`

Response:

```json
{
  "node_id": "node-uuid",
  "schema_version": 1,
  "document_version": 12,
  "content": {
    "type": "doc",
    "content": []
  },
  "updated_at": "2026-12-18T10:30:00Z"
}
```

The response includes an HTTP `ETag` header representing the current document version.

The document endpoint returns editor content, not the node's structural children.

### 7.2 Save document

`PUT /api/v1/nodes/{node_id}/document`

The frontend sends the complete current document snapshot.

Request:

```json
{
  "schema_version": 1,
  "content": {
    "type": "doc",
    "content": []
  }
}
```

The request must include the `If-Match` header with the ETag returned by the most recent document read or successful save.

Example:

`If-Match: "document-version-12"`

The backend must:

1. Authenticate and authorize the operation.
2. Verify that the node is active.
3. Verify the supplied document version.
4. Validate the document against the supported editor schema.
5. Validate referenced assets and internal node references.
6. Update the document.
7. Update derived relationship, asset-reference, and searchable-content data.
8. Increment the document version.
9. Return the saved document version and new ETag.

The save and its derived-index updates must be atomic.

A successful response returns the new document version and updated timestamp.

### 7.3 Concurrency behavior

If the document has changed since the client loaded it, the backend returns:

`412 Precondition Failed`

It must not silently overwrite the newer version.

The response should identify the version conflict so the frontend can preserve its local edits and initiate an appropriate conflict-handling flow.

V1 does not require a sophisticated collaborative merge system.

### 7.4 Document validation

The backend validates:

- Supported node types.
- Supported marks and attributes.
- Document structure and nesting.
- Document size and depth limits.
- Asset references.
- Internal node references.
- Schema version compatibility.

Unsupported content must not be silently discarded.

### 7.5 V1 editor content

The initial editor schema should support the agreed V1 content types:

- Paragraphs.
- Headings.
- Bold, italic, underline, and other supported text marks.
- Bullet and numbered lists.
- Checklists.
- Quotes.
- Callouts.
- Dividers.
- Toggle blocks.
- Images.
- Files.
- Tables.
- External links and bookmarks.
- Code blocks.
- Internal Page or Section mentions and links.

The exact extension configuration belongs in the implementation specification.

### 7.6 Saving behavior

The frontend owns:

- Local editor state.
- Cursor and selection state.
- Undo and redo within the editor.
- Debounced autosave scheduling.
- Keyboard interactions.

The backend owns:

- Document validation.
- Persistence.
- Version checks.
- Integrity of references and assets.

The frontend should serialize saves for each document so multiple autosave requests do not race against one another.

If a save fails, local unsaved content must not be discarded.

### 7.7 Document version versus schema version

These two values have separate purposes:

- `document_version` changes every time a document is successfully saved. It protects against stale writes.
- `schema_version` identifies the document format and supports future migrations.

Document versioning does not mean V1 includes full historical revision browsing or restoration.

Structural child-collection versions are separate from both `document_version` and `schema_version`. They protect moves and reorders, as defined in section 5.7.

---

## 8. Asset operations

File bytes are stored in object storage, not inside the database or editor JSON.

The database stores asset metadata and references.

Uploaded assets are private by default. Access is granted through authorized temporary URLs.

### 8.1 Initiate upload

`POST /api/v1/workspaces/{workspace_id}/assets/uploads`

Request:

```json
{
  "file_name": "design-reference.png",
  "content_type": "image/png",
  "size_bytes": 204800
}
```

The backend:

1. Validates the workspace and user.
2. Validates the declared file information against configured limits.
3. Creates a pending asset record.
4. Generates a unique storage key.
5. Generates a temporary upload URL.

Response:

```json
{
  "asset_id": "asset-uuid",
  "status": "pending_upload",
  "upload": {
    "url": "temporary-upload-url",
    "method": "PUT",
    "required_headers": {},
    "expires_at": "2026-12-18T11:00:00Z"
  }
}
```

The browser uploads directly to object storage. File bytes should not normally pass through the application server.

The storage key is generated by the backend; the client must not choose it.

### 8.2 Complete upload

`POST /api/v1/assets/{asset_id}/complete`

The frontend calls this after the direct upload finishes.

The backend verifies:

- The uploaded object exists.
- The actual size is within allowed limits.
- The file type is consistent with supported file types.
- The object is associated with the expected upload.

The backend must not trust the client-provided MIME type alone. It should verify the actual file content where practical.

On success, the asset becomes `ready` and can be attached to a document.

Repeated completion requests should be safe to retry.

### 8.3 Get asset metadata

`GET /api/v1/assets/{asset_id}`

Returns asset metadata and its current status.

This does not expose a permanent public storage URL.

### 8.4 List workspace assets

`GET /api/v1/workspaces/{workspace_id}/assets`

Returns a paginated list of assets available in the workspace.

This supports a basic asset picker and reuse of previously uploaded files.

### 8.5 Generate temporary access URLs

`POST /api/v1/workspaces/{workspace_id}/assets/access-urls`

Request:

```json
{
  "asset_ids": [
    "asset-uuid-1",
    "asset-uuid-2"
  ]
}
```

The backend verifies authorization and returns temporary signed access URLs for the requested assets.

The client should be able to request URLs in batches rather than making one request for each asset.

### 8.6 Delete asset

`DELETE /api/v1/assets/{asset_id}`

An asset may be deleted only when it has no references from recoverable documents.

References from trashed documents still count. This prevents a user from losing an asset that could become visible again after restoration.

If references remain, return `409 Conflict`.

Object deletion should be handled safely. Where storage deletion is asynchronous:

- The delete request may return `202 Accepted` with the asset in `deletion_pending`.
- `GET /api/v1/assets/{asset_id}` reports the current lifecycle state until deletion finishes as `deleted`.
- Failed storage cleanup must be retryable and must not return the asset to a usable state.
- A `deletion_pending` asset cannot be attached to new document content.

### 8.7 Asset invariants

- Asset IDs are stable.
- Assets belong to one workspace.
- Only ready assets can be attached to new document content.
- A document stores asset IDs, not permanent storage URLs or binary data.
- Multiple documents may reuse the same asset.
- Removing an image or file block does not automatically delete its asset.
- Replacing an uploaded file should create a new asset rather than silently overwriting the original object.
- Asset references are derived from saved document content and updated atomically with document saves.

Suggested lifecycle states:

- `pending_upload`
- `ready`
- `failed`
- `expired`
- `deletion_pending`
- `deleted`

The implementation may refine the internal lifecycle while preserving the externally observable behavior.

---

## 9. Internal references and backlinks

Structural containment and content references are separate concepts.

A Page can be structurally inside another Page or Section, while also referencing unrelated Pages or Sections through editor content.

V1 supports:

1. Inline Page or Section mentions.
2. Standalone Page or Section link blocks.
3. Backlinks.
4. External links.

### 9.1 References inside documents

Internal references are represented in the editor JSON using stable target node IDs.

Conceptual inline mention:

```json
{
  "type": "pageMention",
  "attrs": {
    "target_id": "target-node-uuid"
  }
}
```

Conceptual standalone link block:

```json
{
  "type": "pageLink",
  "attrs": {
    "target_id": "target-node-uuid"
  }
}
```

These are illustrative representations. The coding agent should align the exact attributes with the selected editor extensions.

Both representations are forms of one conceptual relationship: an internal reference to a stable node ID. The derived index may preserve whether a reference came from an inline mention or a standalone link block.

The document JSON is the source of truth. The backend maintains a derived relationship index for efficient backlinks and outgoing-reference queries.

### 9.2 Reference validation

The backend must verify:

- The target belongs to the same workspace.
- The target is a valid Page or Section.
- The client is authorized to reference it.
- The target is not newly selected from Trash.

Existing references to a node that is later trashed should remain stored. Saving an otherwise valid document must not break merely because it retains an existing reference to a trashed target.

The normal reference-selection UI should exclude trashed nodes.

Direct self-references are not supported in V1. References between different nodes may form cycles; they do not alter the structural hierarchy.

### 9.3 Get outgoing references

`GET /api/v1/nodes/{node_id}/references`

Returns the internal Pages and Sections referenced by the node's document.

The response should include target identity, type, title, and occurrence information. Each target must indicate whether it is active or trashed (`target_status`), so the frontend can display an unavailable reference without breaking it. The index must preserve repeated-reference counts and occurrences from the same source.

### 9.4 Get backlinks

`GET /api/v1/nodes/{node_id}/backlinks`

Returns active source nodes that reference the target node.

A backlink result should include:

- Source node ID.
- Source title and type.
- Source location or breadcrumb where useful.
- Number of references from that source.

Normal backlink results exclude trashed source nodes.

### 9.5 External links

External links are stored in document content.

V1 accepts only valid HTTP and HTTPS URLs.

The backend must not fetch arbitrary external URLs as part of document saving. URL importing and server-side previews are outside this scope.

### 9.6 Relationship integrity

The backend synchronizes the derived relationship index when a document is saved.

That synchronization must be atomic with the document update.

Moving or renaming a referenced node does not require rewriting references because they use stable node IDs.

No independent create-reference or delete-reference endpoint is required. The document content determines which references exist.

---

## 10. Search operations

V1 search supports:

- Page and Section title search.
- Full-text search in saved document content.
- Search results with navigation context.
- Page and Section suggestions when creating internal references.

### 10.1 Search endpoint

`GET /api/v1/workspaces/{workspace_id}/search`

Supported query parameters:

| Parameter   | Purpose                                               |
| ----------- | ----------------------------------------------------- |
| `q`         | Search query                                          |
| `scope`     | `all`, `titles`, or `content`                         |
| `types`     | Optional `page`, `section`, or both                   |
| `parent_id` | Limit search to a node and its structural descendants |
| `cursor`    | Pagination cursor                                     |
| `limit`     | Maximum results                                       |

Example:

`GET /api/v1/workspaces/{id}/search?q=design&scope=all&types=page,section`

Reference autocomplete can use the same endpoint with `scope=titles` and the desired node types.

A separate reference-search API is unnecessary for V1.

### 10.2 Search response

A result should contain:

```json
{
  "node_id": "node-uuid",
  "type": "page",
  "title": "Design System",
  "breadcrumb": [
    {
      "id": "parent-uuid",
      "title": "Project",
      "type": "page"
    }
  ],
  "match_type": "content",
  "excerpt": "Typography and color decisions..."
}
```

The response also supports the standard pagination fields.

### 10.3 Search behavior

- Search is scoped to the requested workspace.
- Trashed nodes are excluded by default.
- Title matches should generally rank ahead of weaker content matches.
- Content matches should provide useful excerpts.
- `parent_id` limits search to the selected node and its descendants.
- Results should provide enough hierarchy information for navigation.
- Search must not load complete editor documents for every result.

### 10.4 Search indexing

The backend should derive searchable text from supported document content.

The searchable representation is not the raw editor JSON.

V1 should use PostgreSQL full-text search rather than introducing a separate search service or vector database.

The derived search data must be maintained reliably when a document or title changes. Prefer updating it in the same transaction as the source change where practical.

Binary asset contents and OCR are not included in V1 search.

---

## 11. Trash and restoration

V1 supports recoverable deletion through Trash.

Deleting a node is not permanent deletion.

### 11.1 Move node to Trash

`DELETE /api/v1/nodes/{node_id}`

The backend:

1. Identifies the selected node.
2. Identifies its active structural descendants.
3. Marks the selected node and those active descendants as trashed.
4. Records their original structural locations.
5. Associates them with the same trash operation.
6. Preserves their documents, assets, and internal references.

The operation must be atomic.

Already-trashed descendants that were deleted by a separate operation must remain associated with their original trash operation.

### 11.2 List Trash

`GET /api/v1/workspaces/{workspace_id}/trash`

Returns recoverable top-level Trash entries, rather than listing every descendant as an unrelated item.

An entry should include:

- Trashed node ID.
- Title and node type.
- Original parent information.
- Original breadcrumb where available.
- Trash timestamp.
- Descendant count.

Trash listing should support pagination and basic filtering where useful.

A separately trashed descendant remains a separate Trash entry, even if its former parent is later trashed.

### 11.3 Get Trash entry

`GET /api/v1/workspaces/{workspace_id}/trash/{node_id}`

Returns the selected Trash entry's metadata and recovery information.

Full read-only preview of trashed editor content is not required for V1. Restoration is the supported path for opening trashed content.

### 11.4 Restore node

`POST /api/v1/nodes/{node_id}/restore`

Optional request:

```json
{
  "destination_parent_id": "parent-node-uuid"
}
```

By default, the backend attempts to restore the node to its original parent and position.

The optional destination allows the user to select another valid location when the original parent is no longer available.

Restoration must:

1. Verify the node is in Trash.
2. Determine the nodes associated with the same trash operation.
3. Validate the proposed destination.
4. Validate the resulting hierarchy and section depth.
5. Restore the selected node and only the descendants belonging to that same trash operation.
6. Preserve independently trashed descendants in Trash.
7. Restore original ordering where possible.

The operation is atomic.

If the original parent is no longer available or the original location violates current hierarchy rules, return a clear conflict. Do not silently restore a Section to the workspace root.

For an explicitly supplied destination:

- `null` means workspace root and is valid only for a Page.
- A non-null destination must be an active Page or Section in the same workspace.

### 11.5 Permanent deletion

Permanent deletion is excluded from V1.

No public permanent-delete endpoint is required.

The retention period, permanent deletion policy, and associated object-storage cleanup rules should be decided separately rather than copied from another product without a product requirement.

### 11.6 Trash and references

Trashing a node must not destroy incoming or outgoing references.

A reference to a trashed node remains associated with its stable ID and can be represented as unavailable or trashed in the UI.

Restoring the node makes the existing references usable again.

Trashed documents continue to retain their asset references, so those assets cannot be deleted prematurely.

---

## 12. Important transaction boundaries

Some operations involve multiple backend resources. They must be atomic so partial success cannot corrupt the workspace.

| Operation       | Changes that must succeed together                                                              |
| --------------- | ----------------------------------------------------------------------------------------------- |
| Create node     | Structural node and empty document                                                              |
| Move node       | Parent relationship, sibling ordering, children-collection version check, hierarchy validation  |
| Save document   | Document, document version, internal-reference index, asset-reference index, searchable content |
| Complete upload | Asset status and verified storage-object state                                                  |
| Trash node      | Node subtree state, trash operation data, preserved recovery information                        |
| Restore node    | Restored subtree state, hierarchy, ordering, Trash state                                        |

Where an external storage operation cannot share a database transaction, the implementation must use safe intermediate states and retryable cleanup or completion steps.

---

## 13. Frontend and backend responsibility boundary

### Frontend responsibilities

The frontend owns:

- Editor interactions and rendering.
- Cursor, selection, and local editing state.
- Keyboard shortcuts and slash commands.
- Drag-and-drop gestures.
- Local undo and redo.
- Autosave scheduling.
- Create-and-open versus create-and-stay behavior.
- Sidebar expansion and collapse.
- Breadcrumb presentation.
- Navigation history.
- Displaying search results and backlinks.
- Requesting temporary asset URLs.

### Backend responsibilities

The backend owns:

- Authentication and workspace authorization.
- Persistence and resource identity.
- Structural hierarchy, ordering, and children-collection version checks.
- Document schema validation.
- Document version checks.
- Asset upload verification and lifecycle.
- Reference validation and backlinks.
- Search indexing and retrieval.
- Trash and restoration.
- Atomicity and integrity across resources.

The frontend may perform preliminary checks for a responsive experience, but the backend remains authoritative.

---

## 14. V1 endpoint overview

| Area         | Method | Endpoint                              |
| ------------ | ------ | ------------------------------------- |
| Workspace    | POST   | `/workspaces`                         |
| Workspace    | GET    | `/workspaces`                         |
| Workspace    | GET    | `/workspaces/{id}`                    |
| Workspace    | PATCH  | `/workspaces/{id}`                    |
| Node         | POST   | `/workspaces/{id}/nodes`              |
| Node         | GET    | `/workspaces/{id}/nodes`              |
| Node         | GET    | `/nodes/{id}`                         |
| Node         | PATCH  | `/nodes/{id}`                         |
| Node         | GET    | `/nodes/{id}/children`                |
| Node         | GET    | `/nodes/{id}/ancestors`               |
| Node         | POST   | `/nodes/{id}/move`                    |
| Document     | GET    | `/nodes/{id}/document`                |
| Document     | PUT    | `/nodes/{id}/document`                |
| Asset        | POST   | `/workspaces/{id}/assets/uploads`     |
| Asset        | POST   | `/assets/{id}/complete`               |
| Asset        | GET    | `/assets/{id}`                        |
| Asset        | GET    | `/workspaces/{id}/assets`             |
| Asset        | POST   | `/workspaces/{id}/assets/access-urls` |
| Asset        | DELETE | `/assets/{id}`                        |
| Relationship | GET    | `/nodes/{id}/references`              |
| Relationship | GET    | `/nodes/{id}/backlinks`               |
| Search       | GET    | `/workspaces/{id}/search`             |
| Trash        | GET    | `/workspaces/{id}/trash`              |
| Trash        | GET    | `/workspaces/{id}/trash/{node_id}`    |
| Trash        | DELETE | `/nodes/{id}`                         |
| Trash        | POST   | `/nodes/{id}/restore`                 |

All paths are relative to `/api/v1`.

---

## 15. Explicitly deferred from V1

The following are not required by this API specification:

- AI agents and autonomous organization.
- Automatic Page or Section classification.
- Context inheritance.
- Agent instructions and permissions.
- Work sessions and checkpoints.
- Semantic or vector search.
- Database-like tables and views.
- Collaboration and shared workspaces.
- Public sharing and granular permissions.
- Full historical document revision browsing and restoration.
- Permanent deletion and configurable Trash retention.
- Workspace archive and deletion.
- Server-side external URL importing and previews.
- OCR and file-content search.
- Graph visualization and advanced relationship types.
- Real-time collaborative editing.

The architecture should not prevent these capabilities from being added later, but V1 should not implement them prematurely.

---

## 16. Guidance for implementation

The coding agent should treat this document as the proposed API contract, not as an instruction to reproduce every detail literally.

Before implementation, the agent should:

1. Review this contract alongside the V1 Workspace Architecture and Backend Responsibilities specifications.
2. Identify inconsistencies, missing edge cases, or unnecessary complexity.
3. Propose the concrete database model and indexes based on the operations and access patterns.
4. Check whether the selected editor's JSON schema can support the proposed document and reference behavior.
5. Define the implementation and migration plan.
6. Keep the API contract stable unless a concrete technical or product reason justifies changing it.

The goal is a reliable, understandable V1 workspace backend—not a generalized platform or a premature distributed system.
