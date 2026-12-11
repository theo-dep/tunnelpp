---
name: github-actions
description: Author, debug, or optimize the GitHub Actions workflows of this repo (.github/workflows/, composite actions). Trigger when creating or editing a workflow, debugging a failing CI run (URL or pasted log), adding a job or matrix, changing the release pipeline, or asking about CI conventions, permissions, or local equivalents.
argument-hint: '<workflow file, run URL, or job name>'
user-invocable: true
---

# GitHub Actions — tunnelpp

Use this skill for anything under `.github/`: workflows, composite actions, Dependabot config.

## Usage

```
/github-actions <workflow file, failing run URL, or question>
```

Work on the provided subject: @$1

If the input is a failing run URL, inspect it with the `gh` CLI before diagnosing:

```bash
gh run view <RUN_ID> --log-failed     # failing job logs
gh run list --workflow ci.yml         # recent runs of a workflow
gh api repos/:owner/:repo/actions/runs/<RUN_ID>/jobs   # job list with conclusion
```

## Workflow inventory

| Workflow | File | Trigger | Purpose |
|---|---|---|---|
| CI | `workflows/ci.yml` | push to `main`, PR | Multi-OS build + tests (ASan/UBSan), clang-tidy lint, npm-wrapper tests |
| Coverage | `workflows/coverage.yml` | push to `main`, manual | LLVM coverage report (artifact) |
| Docs | `workflows/docs.yml` | push to `main` (path-filtered `docs/**`, `mkdocs.yml`), manual | MkDocs `--strict` build, deploy GitHub Pages |
| Release | `workflows/release.yml` | push to `main` | semantic-release: binaries, npm package (GH Packages + npmjs), Docker image |
| CodeQL | `workflows/codeql.yml` | push/PR to `main`, weekly | Code scanning (C++, JS/TS) |

Composite actions in `.github/actions/`: `setup-vcpkg`, `setup-build-tools`, `publish-npm`.

## Release pipeline (release.yml) — do not reorder

The order is load-bearing: the build must run **before** the real semantic-release so the release commit can contain the sha-256 manifest of the built assets.

```
release-check (dry-run, outputs shouldRelease/nextVersion)
  → build (11-target matrix, uploads dist/* as per-target artifacts)
  → semantic-release (release commit + tag + GitHub release, as the app bot)
  → publish (npm GitHub Packages, npmjs trusted publishing, Docker GHCR)
```

- The build job checks out the **triggering commit** (the tag doesn't exist yet) and writes `nextVersion` into `version.txt` locally without committing.
- A failed build ⇒ no release at all.

## Conventions (from .github/AGENTS.md)

- **Never change CI without testing locally.** Use the Justfile equivalents (table below) before pushing.
- **Preserve CMake presets.** Workflows use the presets from `CMakePresets.json` (`clang`, `clang-test`, `clang-lint`). Do not replace them with inline CMake commands.
- **The vcpkg binary cache is mandatory.** All build workflows use the `setup-vcpkg` action. Do not remove it.
- **Matrix `fail-fast: false`.** Always set it on matrix jobs so all OSes/targets run even if one fails.
- **Job naming.** `name (${{ matrix.os }})` or `name (${{ matrix.target }})` when a matrix is involved.
- **Permissions — least privilege per workflow:** CI `contents: read`; `release.yml` top-level `contents: write` + `packages: write` (+ `id-token: write` on npmjs), with job-level overrides (`publish-npm` drops `contents: write`; `publish-npmjs` uses `id-token: write`); `docs.yml` `contents: read` + `pages: write` + `id-token: write`.
- **Path filters.** `docs.yml` only runs when `docs/**` or `mkdocs.yml` change. The Docker image is published only on releases, never on plain pushes to `main`.
- **npm-wrapper job.** `ci.yml` runs `node --test "client/npm/test/*.test.js"` on 3 OS. Any change to `release.yml` (build matrix, packaging, binary paths, asset naming) or `client/npm/` must be verified locally with that command first — `client/npm/test/release.test.js` pins `release.yml` statically. The `release-download`/`npm-install` tests need network.
- **Semantic release.** Never create version tags manually; never edit `version.txt` or `assets.txt` by hand. Push conventional commits to `main` (`feat:` → minor, `fix:`/`perf:` → patch) and let semantic-release do the rest. Keep `[skip ci]` in the release commit message.
- **Dependabot.** Do not change the weekly schedule; add an ecosystem only if the project adopts a new dependency manager.

## Debugging a failing run

1. `gh run view <RUN_ID> --log-failed` to get the failing step.
2. Map the job to its local equivalent (below) and reproduce from the repo root.
3. Common traps: full lint build locally is very slow (use `just tidy <files>` for targeted lint); Windows runners need `choco install llvm` (LLVM 23+); the npm network tests need internet; CodeQL needs the default branch setup.

## Local equivalents (run from repo root)

| CI action | Local command |
|---|---|
| CI build-test | `just test` |
| CI npm-wrapper (JS tests) | `node --test "client/npm/test/*.test.js"` (network needed for `release-download`/`npm-install`) |
| CI lint | `just tidy <files>` (targeted) — full CI lint: `cmake --preset clang-lint && cmake --build build/clang-lint --parallel 1` |
| Coverage | `just coverage` |
| Docker build | `docker build --build-arg VERSION=<released version> -f server/Dockerfile .` (release must be published) |
| Docs build | `mkdocs build --strict` |
| Release build | `just build-release`, then package manually. Real releases: push a `feat:`/`fix:` commit to `main` |
| Semantic release dry-run | `npm ci && npx semantic-release --dry-run` |

## YAML sanity checks

- `actionlint` (if installed) or `gh api` workflow lint: validate syntax before pushing.
- Every new workflow file must be referenced by a trigger that makes sense (push/PR/manual) and keep `permissions:` explicit.
- When adding a job: match existing patterns (`uses:` versions pinned by major, `fail-fast: false` on matrices, artifact naming `assets-<target>` for release builds).
