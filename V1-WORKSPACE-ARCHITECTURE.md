# V1 — Workspace Product & Architecture Specification

**Status:** V1 baseline corrected; implementation planning pending.

**Purpose:** Establish the product scope, information model, user experience and initial technical architecture before implementation.

---

# 1. Product Overview

## 1.1 What are we building?

We are building a personal information workspace inspired primarily by Notion.

The initial product provides a place where users can create, organize, store, connect and retrieve information.

The workspace should support projects, research, ideas, learning materials, documents and other types of information.

The initial version will be manually operated: users create pages, organize sections and manage their content themselves.

The longer-term product direction is an autonomous workspace where AI agents organize and maintain information on behalf of users. However, autonomous organization is not part of the current V1 implementation.

## 1.2 V1 Objective

Build a functional, Notion-inspired workspace with:

- Workspaces.
- Pages and nested pages.
- Sections and nested sections.
- A unified hierarchical sidebar.
- A rich-content editor.
- Page and section navigation.
- Content management.
- File and image attachments.
- Page references and backlinks.
- Persistent storage.

The objective is to establish a reliable information workspace that can later support autonomous organization without requiring a fundamental redesign.

## 1.3 Design Inspiration

Primary reference: Notion.

We intend to take inspiration from:

- Notion's page hierarchy.
- Its block-based content editor.
- Its sidebar and navigation.
- Its slash-command interaction.
- Its page references and backlinks.
- Its asset and file handling.
- Its general document organization model.

We should adapt these concepts to our product rather than reproduce Notion's complete implementation.

---

# 2. Core Information Model

The initial organizational structure is:

**Workspace → Pages → Sections → Content**

These are logical concepts with distinct responsibilities.

## 2.1 Workspace

A workspace represents the overall information environment.

Responsibilities:

- Own pages and their associated information.
- Provide a boundary for content and resources.
- Allow navigation across the workspace.
- Support multiple workspaces if needed.

V1 should support a default personal workspace and basic workspace management.

The backend automatically provisions the default personal workspace when a user's account is initialized. Listing workspaces then returns it like any other workspace. The frontend does not implement special first-run creation logic, and the backend must prevent duplicate default workspaces for the same user.

## 2.2 Pages

A page represents an independently identifiable subject or area of information.

Examples:

- Fitness Application.
- Open-source Project.
- Construction Software.
- Mathematics.

A page:

- Has a unique identity.
- Has a title.
- Can contain sections.
- Can contain child pages.
- Has exactly one current content document, created atomically with the page.
- Can reference other pages.
- Can be moved without losing its identity or content.

A page can exist inside another page or inside a section.

A child page is still an independent page, not a special type of section.

## 2.3 Sections

Sections organize information within pages.

Examples:

- UI/UX.
- Design System.
- Research.
- Typography.
- Colors.
- Components.

Sections:

- Have unique identities.
- Have titles.
- Have exactly one current content document, created atomically with the section.
- Can contain nested sections.
- Can contain child pages.
- Can be independently moved and referenced.

The initial maximum section nesting depth is three levels:

1. Section.
2. Subsection.
3. Sub-subsection.

This limit applies within a page context. A child page starts its own section hierarchy.

## 2.4 Content

Every page and section owns exactly one current content document. A page's own content is never merged into the documents of its sections or child pages.

The same content capabilities should be available in both.

Supported content types include:

- Paragraphs and rich text.
- Headings.
- Bulleted lists.
- Numbered lists.
- Checklists.
- Quotes.
- Callouts.
- Dividers.
- Toggle blocks.
- Images.
- File attachments.
- Tables.
- Links and bookmarks.
- Code blocks.

Additional content types can be introduced later.

---

# 3. Structural Hierarchy

Pages and sections form one navigable workspace hierarchy.

The same structural model should support both types of nodes.

## 3.1 Example

```text
Workspace
│
├── Fitness Application [Page]
│   │
│   ├── Page content document
│   │
│   ├── Overview [Section]
│   │   └── Section content document
│   │
│   ├── UI/UX [Section]
│   │   │
│   │   ├── Section content document
│   │   │
│   │   ├── Design System [Section]
│   │   │   ├── Section content document
│   │   │   ├── Typography [Nested Section]
│   │   │   │   └── Section content document
│   │   │   ├── Colors [Nested Section]
│   │   │   │   └── Section content document
│   │   │   └── Components [Nested Section]
│   │   │       └── Section content document
│   │   │
│   │   ├── Landing Page [Page]
│   │   │   ├── Page content document
│   │   │   └── Its own sections
│   │   │
│   │   └── Workout Dashboard [Page]
│   │       └── Page content document
│   │
│   ├── Frontend [Section]
│   │   └── Section content document
│   └── Backend [Section]
│       └── Section content document
│
└── Open-source Project [Page]
    └── Page content document
```

## 3.2 Structural Rules

1. A workspace can contain root pages.
2. Pages can contain sections and child pages.
3. Sections can contain subsections and child pages.
4. Sections cannot contain workspace objects.
5. A page placed inside a section remains an independent page.
6. A child page starts its own section nesting context.
7. A page or section has one structural parent, except root pages.
8. Moving an item must preserve its identity and content.
9. Circular parent-child relationships must be prohibited.
10. The three-level section nesting limit must be validated.

Structural containment and cross-page relationships are separate concepts.

---

# 4. Workspace User Experience

The initial interface is inspired by Notion.

## 4.1 Main Layout

The application has two primary areas:

**Sidebar**

Displays the complete workspace hierarchy, including pages and sections.

It should support:

- Expanding and collapsing nodes.
- Selecting pages and sections.
- Creating pages and sections.
- Renaming items.
- Moving and reorganizing items.
- Deleting items.
- Drag-and-drop reordering.

**Main Editor**

Displays the currently selected page and its content.

It should support:

- Editing the page title.
- Editing content.
- Creating sections.
- Creating nested sections.
- Adding content blocks.
- Creating child pages.
- Displaying breadcrumbs.

## 4.2 Navigation Behavior

- Selecting a page opens that page's independent editor.
- Selecting a section opens its parent page and navigates to that section within the parent page.
- Selecting a page inside a section opens that child page as an independent page.
- Breadcrumbs show the current structural location.
- Back and forward navigation should be supported.
- Search and a quick-switcher should make pages easy to find.
- Collapsing sidebar nodes must not change the actual hierarchy.

The sidebar should represent the complete hierarchy rather than only displaying pages.

### Section display rule

A page's editor is composed from separate structural and document resources. It does not merge descendant documents into the page's own JSON document.

- The page's own content document is displayed as the page body.
- A section has its own title and its own editable content document.
- Sections and child pages appear in the parent page in their structural sibling order.
- Selecting a section navigates to that section's location within the parent page and displays the section's own document there.
- Selecting a child page opens that page independently; its content is not rendered inline in the parent page.
- The frontend fetches each node's document separately as needed and composes the experience from those resources.

This rule is consistent with the data model and API: structural nodes and their documents remain separate resources.

## 4.3 Creation Behavior

Users should be able to create pages and sections in the context where they are working.

Support two creation modes:

**Create and open**

Create the new page or section and immediately open it.

**Create and stay**

Create the new item without navigating away. This is useful when creating multiple subpages quickly.

Pages and sections should also be creatable using contextual `+` actions.

## 4.4 Keyboard-first Interaction

The workspace should support extensive keyboard usage.

Initial interaction direction:

- Enter creates the next content block.
- `/` opens the editor command menu.
- Keyboard shortcuts provide page and section creation.
- A future shortcut may allow quick page creation.
- A navigation command such as `/exit` can return to the parent page.
- Tab and Shift+Tab may control supported indentation operations.

Exact shortcuts and command syntax remain subject to UX testing.

Autosave must operate independently of navigation commands.

## 4.5 Design Direction

Use Notion as the primary design reference.

- Neutral, consistent colors.
- Clean typography.
- Restrained borders and separators.
- Minimal decorative elements.
- No unnecessary gradients or colorful cards.
- Clear spacing and visual hierarchy.
- Subtle hover and interaction states.

The current Lovable prototype is an initial UX experiment. Its layout, spacing, typography and interaction details will be refined separately.

---

# 5. Content Representation

## 5.1 Selected Approach

Use one structured JSON document per page or section.

The proposed document format is Tiptap/ProseMirror-compatible JSON.

This means:

- Every page owns exactly one current content document.
- Every section owns exactly one current content document.
- Node creation and document initialization happen atomically; no page or section exists without its document.
- The document contains ordered editor blocks.
- Individual paragraphs, headings and other editor elements are stored inside the document.
- Individual editor elements do not require separate database records in V1.

This is the selected alternative to storing every paragraph and editor block in its own SQL row.

## 5.2 Example

```json
{
  "type": "doc",
  "content": [
    {
      "type": "heading",
      "attrs": {
        "level": 1
      },
      "content": [
        {
          "type": "text",
          "text": "Design System"
        }
      ]
    },
    {
      "type": "paragraph",
      "content": [
        {
          "type": "text",
          "text": "The visual language of the application."
        }
      ]
    }
  ]
}
```

The actual editor schema should define valid node types, formatting marks, attributes and nesting rules.

## 5.3 Content Constraints

Examples:

| Element       | Allowed children         |
| ------------- | ------------------------ |
| Paragraph     | None                     |
| Heading       | None                     |
| Image         | None                     |
| File          | None                     |
| Divider       | None                     |
| Code block    | None                     |
| Bulleted list | List items               |
| Numbered list | List items               |
| List item     | Text and nested lists    |
| Toggle        | Supported content blocks |
| Quote         | Supported content blocks |
| Table         | Rows and cells           |
| Callout       | Supported content blocks |

These are editor-level constraints, separate from workspace hierarchy rules.

---

# 6. Provisional Technical Architecture

## 6.1 Database

**Selected candidate: PostgreSQL.**

Reasons:

- Relational integrity.
- Hierarchical relationships.
- Transactions.
- Flexible JSONB content.
- Full-text search.
- Indexed retrieval.
- Established production use in workspace applications.

Notion is a major architectural reference. It represents its content as identifiable blocks and uses PostgreSQL for its production data model.

We are adapting the concepts rather than copying its complete infrastructure.

## 6.2 Important Refinement

We initially explored a unified `blocks` table for everything.

After deciding that each page and section should own one complete JSON content document, we selected a slightly different model:

**Separate structural records from editor document storage.**

This keeps the hierarchy independent of the rich-content representation.

## 6.3 Proposed Core Tables

### `workspaces`

Stores workspace identity and ownership.

Potential fields:

- `id`
- `name`
- `owner_id`
- `created_at`
- `updated_at`

### `workspace_nodes`

Stores structural pages and sections.

Potential fields:

- `id`
- `workspace_id`
- `parent_id`
- `node_type`
- `title`
- `position`
- `metadata`
- `created_at`
- `updated_at`
- `trashed_at`
- `trash_operation_id`
- `original_parent_id`
- `original_position`

`node_type` distinguishes:

- `page`
- `section`

This is the shared structural hierarchy.

Trash must preserve enough information to restore a node to its original location and to group descendants trashed by the same operation. Permanent deletion and workspace archiving are not part of V1.

### `node_documents`

Stores content belonging to pages and sections.

Potential fields:

- `id`
- `node_id`
- `content`
- `schema_version`
- `document_version`
- `created_at`
- `updated_at`

Each page or section has exactly one current content document, created atomically with the structural node. No successfully created page or section may exist without its document.

`document_version` supports optimistic concurrency for document saves. Historical revisions are not stored in this table.

The `content` field stores structured JSON.

### `assets`

Stores attachment metadata.

Potential fields:

- `id`
- `workspace_id`
- `storage_key`
- `filename`
- `mime_type`
- `size_bytes`
- `upload_status`
- `deletion_state`
- `created_at`

Asset deletion may be asynchronous. The asset record should expose a deletion state so the API can report pending cleanup and retry failed object deletion.

### `asset_references`

Derived index of which documents reference which assets.

Potential fields:

- `id`
- `asset_id`
- `node_id`
- `created_at`

This index is derived from saved document content and is not a separate source of truth. It must be updated atomically with document saves.

### `node_relations`

Stores relationships between workspace nodes.

Potential fields:

- `id`
- `source_node_id`
- `target_node_id`
- `relation_type`
- `created_at`

All content references are treated as one conceptual relationship: an internal reference. The index may preserve whether a reference came from an inline mention or a standalone link block, but both are internal references to a stable node ID.

Self-references are not permitted in V1. References between different nodes may form cycles, because content references are separate from the structural hierarchy.

The index must preserve enough information to report reference counts and occurrences, including repeated references from the same source.

### `document_revisions`

**Future-only. Not implemented in V1.**

Stores historical snapshots of page and section documents.

Potential fields:

- `id`
- `document_id`
- `revision_number`
- `snapshot`
- `actor_id`
- `created_at`

Revision functionality can be introduced after core persistence is working.

Exact columns, types, indexes and constraints remain subject to detailed schema design.

---

# 7. Asset Management

Actual file bytes should not be stored inside PostgreSQL JSON documents.

Use object storage for binary content and PostgreSQL for asset metadata.

## 7.1 Asset Types

V1 should support:

- Images.
- PDFs.
- General file attachments.

External URLs should be represented separately from uploaded assets.

## 7.2 Asset References

The editor document references an asset ID rather than storing the binary file or a temporary access URL.

The backend maintains a derived asset-reference index from saved document content, so it can identify which documents use a given asset without scanning every document.

Example:

```json
{
  "type": "image",
  "attrs": {
    "asset_id": "asset_123",
    "alt": "Application design"
  }
}
```

## 7.3 Asset Rules

- Uploaded files are stored independently.
- Assets can be reused by multiple content documents.
- Deleting a content block must not automatically delete an asset used elsewhere.
- Access URLs should be generated when necessary.
- Failed uploads should support retrying.
- Asset deletion should account for existing references.
- Asset deletion may be asynchronous; it should report a pending state and support retrying failed cleanup.

The object storage provider has not yet been selected.

---

# 8. Relationships and References

V1 should support connections between pages and sections.

These are separate from structural containment.

## 8.1 Page References

A user should be able to reference another internal page from content.

For example:

"The Landing Page follows the Design System."

The reference should use a stable page ID, not just the page title or URL.

Renaming the referenced page should not break the connection.

References may target pages or sections. A node may not reference itself. References between different nodes may form cycles, because content references are separate from the structural hierarchy.

When a referenced node is moved to Trash, existing references remain stored and are reported as referencing a trashed target. Restoring the node makes the reference usable again.

## 8.2 Backlinks

When opening a page, users should be able to see which other pages reference it.

Backlinks should be retrieved through indexed relationship records rather than searching every document. The derived index must preserve enough information to report reference counts and occurrences, including repeated references from the same source.

## 8.3 Deferred Relationships

The following capabilities belong to the longer-term product:

- Context inheritance.
- Transitive inheritance.
- Selective section inheritance.
- Explicit inclusion and exclusion.
- Context assembly for AI agents.
- Synchronized content across multiple pages.

The initial database design should allow these capabilities to be introduced without redesigning the entire hierarchy.

---

# 9. Persistence and Data Integrity

Initial requirements:

- Stable UUID-based identities.
- Autosave of editor content.
- Ordered child elements.
- Transactional structural moves.
- Workspace isolation.
- Parent-child validation.
- Prevention of circular hierarchy.
- Section nesting validation.
- Soft deletion and restoration where appropriate, including recoverable original location and Trash-operation grouping.
- Preservation of IDs when moving pages and sections.
- Document schema versioning.
- Exactly one current document per page or section, created atomically with the node.
- Optimistic concurrency for document saves.
- Versioned ordered-child collections so concurrent moves and reorders cannot silently overwrite each other.

Use indexed child retrieval rather than loading the entire workspace whenever a user opens a page.

Likely initial index:

`(workspace_id, parent_id, position)`

Further indexing should follow measured query requirements.

Each parent's ordered children collection should carry a version. Move and reorder operations should submit the expected version; the backend checks it transactionally and rejects stale structural changes with a conflict. Stale clients reload the affected hierarchy before retrying.

---

# 10. Explicitly Deferred Features

These are not part of the initial manual workspace implementation.

| Feature                        | Future direction                                   |
| ------------------------------ | -------------------------------------------------- |
| AI structuring agents          | Automatically organize incoming information        |
| Automatic page creation        | Agents create pages when needed                    |
| Automatic section organization | Agents maintain page structures                    |
| Context inheritance            | Retrieve relevant information from connected pages |
| Page Brief generation          | Automatically summarize page context               |
| Agent instructions             | Provide page-specific operational guidance         |
| Original capture provenance    | Trace organized information back to initial inputs |
| Work sessions                  | Maintain working-session records                   |
| Checkpoints                    | Preserve continuation state                        |
| Contextual retrieval           | Assemble relevant information for agents           |
| Advanced semantic search       | Retrieve conceptually related information          |
| External integrations          | Connect AI assistants, repositories and documents  |

These capabilities are important to the long-term product, but they should not complicate the initial manual workspace.

---

# 11. V1 Validation Scenario

Use a Fitness Application as the example workspace.

The system should allow a user to:

1. Create the Fitness Application workspace.
2. Create a main project page.
3. Create UI/UX and Backend sections.
4. Create a Design System subsection.
5. Add Typography, Colors and Components information.
6. Create a Landing Page inside UI/UX.
7. Edit its content independently.
8. Insert images and files.
9. Reference the Design System from the Landing Page.
10. Navigate through the complete sidebar hierarchy.
11. Move and reorganize pages and sections.
12. Close and reopen the workspace without losing information.

This scenario should be used to validate the data model and workspace behavior.

---

# 12. Next Engineering Milestones

The remaining technical design and implementation should follow this order:

**Milestone 1 — Define the architecture and domain behavior**

Settle the information model, hierarchy rules, section display behavior, document ownership and recovery semantics.

**Milestone 2 — Define backend responsibilities**

Specify the required operations, validation and integrity guarantees.

**Milestone 3 — Define API contracts**

Establish how the frontend interacts with backend operations, including concurrency and error behavior.

**Milestone 4 — Derive the database schema**

Have the coding agent derive tables, columns, relationships, foreign keys, indexes and structural constraints from the agreed behavior and contracts.

**Milestone 5 — Review the implementation plan**

Review the proposed schema, migration strategy and implementation plan before coding.

**Milestone 6 — Implement and validate**

Implement the backend foundation, connect the frontend and test the Fitness Application scenario.

---

# 13. Architectural Decision Summary

| Decision                                               | Status                           |
| ------------------------------------------------------ | -------------------------------- |
| Workspace → Pages → Sections                           | Decided                          |
| Pages and sections have separate identities            | Decided                          |
| Sections can contain child pages                       | Decided                          |
| Three section nesting levels                           | Decided                          |
| Complete hierarchy in sidebar                          | Decided                          |
| Notion-inspired rich-content editor                    | Decided                          |
| Exactly one current JSON document per page or section  | Decided                          |
| Tiptap/ProseMirror-compatible JSON                     | Provisional                      |
| PostgreSQL                                             | Selected candidate               |
| Separate structural and content storage                | Decided                          |
| Object storage for binary assets                       | Decided                          |
| Stable-ID internal references                          | Decided                          |
| Backlinks                                              | V1 requirement                   |
| Structural concurrency via versioned child collections | Decided                          |
| Trash and restoration; permanent deletion deferred     | Decided                          |
| Context inheritance                                    | Deferred implementation          |
| AI organization                                        | Deferred implementation          |
| Exact database schema                                  | Derived by coding agent          |
| Backend operations                                     | Defined in backend specification |
| API design                                             | Defined in API contract          |

## Final Principle

Build the manual information workspace first.

The workspace should have a clean, consistent information model and reliable storage. Later, AI agents should be able to operate on the same pages, sections, content and relationships through controlled backend operations.

We should not need to rebuild the workspace when automation is introduced.
