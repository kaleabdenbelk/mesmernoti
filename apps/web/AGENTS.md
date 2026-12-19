# Web (`apps/web`)

## Overview

Single page workspace application built with Vite, React 19, TanStack Router, Tailwind CSS v4, and shadcn/ui. Inherits monorepo rules from [root AGENTS.md](../../AGENTS.md).

## Stack

- **UI & routing**: React 19, Vite 8, TanStack Router (`src/routes/`), TanStack Form
- **Styling & primitives**: Tailwind CSS v4, shadcn/ui, Base UI, Radix UI, Lucide icons
- **Shared workspace deps**: `@mesmernoti/auth`, `@mesmernoti/contracts`, `@mesmernoti/env`
- **Testing**: Vitest with Testing Library and jsdom

## Key files

| File | Owns |
|---|---|
| `src/main.tsx` | React root mount and router initialization |
| `src/routes/__root.tsx` | Root layout shell and navigation outlet |
| `src/routes/` | File based TanStack Router route definitions |
| `src/lib/auth-client.ts` | Better Auth client setup for browser sessions |
| `src/components/ui/` | Accessible shadcn/ui primitive components |
| `src/index.css` | Tailwind CSS v4 entry and theme tokens |
| `vite.config.ts` | Vite plugins, router codegen, and `/api/*` dev proxy |
| `components.json` | shadcn/ui generator configuration |

## Commands

```bash
pnpm --filter web dev          # Start Vite dev server
pnpm --filter web build        # Build production SPA bundle
pnpm --filter web check-types  # Generate route tree and run tsc
pnpm --filter web lint         # Run Biome lint and format check
pnpm --filter web test         # Run frontend Vitest suite
```

## Conventions

- Organize feature components and hooks by feature slice, keeping presentation components free of direct database or server internals.
- Meet WCAG AA baselines on every interactive component (keyboard navigation, visible focus rings, and accessible labels).
- Use typed contracts from `@mesmernoti/contracts` and client env keys from `@mesmernoti/env/web`.

## Agent skills

- [tanstack-router](../../.agents/skills/tanstack-router/): `tanstack-skills/tanstack-skills`, file based client routing and route loaders
- [tanstack-query](../../.agents/skills/tanstack-query/): `tanstack-skills/tanstack-skills`, server state caching and serialized mutations
- [tailwindcss](../../.agents/skills/tailwindcss/): `hairyf/skills`, Tailwind CSS v4 utility and theme styling
- [tiptap](../../.agents/skills/tiptap/): `ueberdosis/tiptap`, Tiptap rich block editor extensions (Slice 3)
- [shadcn](~/.agents/skills/shadcn/): `shadcn/ui`, component primitives and styling conventions
- [vercel-react-best-practices](~/.agents/skills/vercel-react-best-practices/): `vercel-labs/agent-skills`, React rendering and bundle patterns

## Related specs

- [0001 Stack and Architecture](../../docs/specs/0001-stack-and-architecture/index.md)

_Drafted by /audit from the repo, worth a quick human pass. Edit freely: once a line stops matching this draft, later runs treat it as curated and will flag rather than overwrite it._
