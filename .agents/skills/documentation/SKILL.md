---
name: documentation
description: Write and maintain documentation for this project. Trigger with "write docs for", "document this", "update the docs", "create a doc page", or when the user needs help with any form of technical writing.
user-invocable: true
---

# Documentation — tunnelpp

## Project doc rules (from root AGENTS.md)

- **`docs/` pages are reference documentation (the why), not instructions.** They explain cross-cutting mechanisms and invariants.
- **A change of behaviour described in `docs/` updates the page in the same change.** Never leave docs stale.
- **`docs/` is built with MkDocs (Material theme)**: every new page must be added to the `nav:` section of `mkdocs.yml`, and the site must build cleanly with `mkdocs build --strict` (run from the repo root).
- **AGENTS.md files are instructions, not docs** — they tell the agent how to work; `docs/` explains why things are the way they are.

## Existing docs pages

| Topic                                              | Page                    |
| -------------------------------------------------- | ----------------------- |
| What tunnelpp is, quick start                      | `docs/index.md`         |
| Concepts (server, client, tunnel lifecycle)        | `docs/overview.md`      |
| Components and request flow (mermaid diagrams)     | `docs/architecture.md`  |
| WebSocket message format, correlation, errors      | `docs/protocol.md`      |
| Server deployment, env vars, reverse proxy, Docker    | `docs/server.md`       |
| Dynamic IP / wildcard DNS setup                    | `docs/dynamic-ip.md`   |
| Client CLI, npm package, prebuilt binaries        | `docs/client.md`       |
| Threat model, token auth, TLS, headers             | `docs/security.md`     |
| Build prerequisites, commands, local dev          | `docs/development.md`  |
| Public listener HTTP errors, message schemas        | `docs/api-reference.md` |
| Versioned plans and upcoming work                  | `docs/roadmap.md`       |

`AGENTS.md` files (root, `common/`, `server/`, `client/`, `client/npm/`, `.github/`) are **instructions**, not docs.

## Document types for this project

### docs/ page (reference, MkDocs)

- What mechanism this covers and why it exists
- Key files involved (with paths)
- Invariants and contracts between components (e.g. protocol message format ↔ `common/protocol.*` ↔ tests)
- Pitfalls when changing
- Verify with `mkdocs build --strict` before finishing

### AGENTS.md (instructions)

- Commands table (goal → command)
- Layout of the directory
- "Read before changing" pointers to docs pages
- Code style rules
- Tests how-to
- "Do not" list

### README

- What this is, quick start, links to the full docs site

## Principles

1. **Write for the reader** — `docs/` is for someone who needs to understand or operate the system; `AGENTS.md` is for an agent working in the repo.
2. **Start with the most useful information** — don't bury the lede.
3. **Show, don't tell** — commands, config examples, file paths, mermaid diagrams (supported via pymdownx superfences).
4. **Keep it current** — update the docs page in the same commit as the behaviour change; register new pages in `mkdocs.yml` nav.
5. **Link, don't duplicate** — reference other docs pages and AGENTS.md files instead of copying. The published site is at `https://theo-dep.github.io/tunnelpp/`.
6. **Never edit generated files** — `site/` (MkDocs output) is build output.
