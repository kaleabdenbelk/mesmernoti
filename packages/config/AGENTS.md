# Config (`packages/config`)

## Overview

Shared workspace TypeScript configuration inherited across all apps and packages. Inherits monorepo rules from [root AGENTS.md](../../AGENTS.md).

## Stack

- **Tooling**: TypeScript base config (`tsconfig.base.json`)

## Key files

| File | Owns |
|---|---|
| `tsconfig.base.json` | Strict ESM TypeScript compiler options (`strict`, `noUncheckedIndexedAccess`, `noUnusedLocals`) |

## Conventions

- Keep strict compiler flags (`strict`, `noUncheckedIndexedAccess`, `verbatimModuleSyntax`) enabled for every workspace package.

_Drafted by /audit from the repo, worth a quick human pass. Edit freely: once a line stops matching this draft, later runs treat it as curated and will flag rather than overwrite it._
