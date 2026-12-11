---
name: testing-strategy
description: Design test strategies and test plans for this project. Trigger with "how should we test", "test strategy for", "write tests for", "test plan", "what tests do we need", or when the user needs help with testing approaches, coverage, or test architecture.
user-invocable: true
---

# Testing Strategy — tunnelpp

## Project test stack

| Layer                          | Tool                              | Command                                                            |
| ------------------------------ | --------------------------------- | ------------------------------------------------------------------ |
| common/ (C++23)                | Catch2 v3                         | `just test '[common test spec]*'`                                  |
| server/ (C++23)               | Catch2 v3                         | `just test '[server test spec]*'`                                  |
| client/ (C++23)               | Catch2 v3                         | `just test '[client test spec]*'`                                  |
| All C++ tests                  | Catch2 v3 via ctest               | `just test` / `just check`                                         |
| E2E (server + client + echo)    | Catch2 v3, real binaries          | `just test '[e2e]*'` (binary in `tests/`)                         |
| npm wrapper (client/npm/)     | node:test, zero dependency       | `node --test "client/npm/test/*.test.js"` (from repo root)        |
| Coverage                       | clang source-based, llvm-cov      | `just coverage` (report over common/, server/, client/, tests/)    |

Tests run in Debug with AddressSanitizer and UBSan (`just test`).

## Golden rule

**Test first**: write the test, watch it fail, then fix the code (root `AGENTS.md` rule). Any change of behaviour comes with a test. Work call-site first, then the implementation that fits the best call site.

## C++ tests (Catch2 v3)

- One test binary per library: `common/tests/`, `server/tests/`, `client/tests/`, plus `tests/` for e2e. Build with `just build-tests`.
- Files: `<lib>/tests/test_<module>.cpp`, one `TEST_CASE` per function, named after the tested function: `TEST_CASE("base64_encode")`.
- Add a new test file to the matching `tests/CMakeLists.txt`.
- Assertions are behaviour/state assertions on real objects — no mocking library in C++.

## E2E (tests/e2e_test.cpp)

- Exercises the real `TunnelServer` + real `TunnelClient` over WebSocket against a local `EchoServer` (httplib on 127.0.0.1).
- Covers: request forwarding (method/path/body/headers), error paths (`/missing` → 404 passthrough, `/empty` → no Content-Type), tunnel-not-found, disconnect mid-request.
- Add a case when a request-flow behaviour changes.

## npm wrapper tests (client/npm/test/, node:test)

- `install.test.js`: tar.gz/zip extraction, path-traversal rejection.
- `main.test.js`: download flow (redirects, HTTP errors, per-platform incl. simulated win32), sha-256 verification (match / mismatch / asset missing from manifest).
- `manifest.test.js`: `readManifest`/`writeManifest` round-trip, sorting, header, invalid hash/line, empty `dist/`.
- `release.test.js`: static pin of `release.yml` (asset map ↔ build matrix ↔ os/cpu ↔ assets, manifest generation).
- `release-download.test.js` / `npm-install.test.js`: integration, **need network** — download/verify the real release asset, full `npm install` lifecycle.
- `api.test.js` / `package.test.js`: `startTunnel` spawn/validation, bin exit codes, package.json sanity.
- Any change under `client/npm/` or to `release.yml` packaging must be verified with `node --test "client/npm/test/*.test.js"` before finishing.

## Coverage

- `just coverage` builds with `-fprofile-instr-generate -fcoverage-mapping`, runs ctest, and prints an `llvm-cov` report (vcpkg and system headers excluded). CI publishes it as an artifact (`.github/workflows/coverage.yml`).
- **No blocking threshold**: raising coverage is the work, not a gate.

## Strategy by area

- **`common/` modules** (`base64`, `config`, `headers`, `protocol`, `stringutils`, `subdomain`, `url`, `uuid`): pure unit tests in `common/tests/test_<module>.cpp`, one `TEST_CASE` per function. Protocol changes also require `docs/protocol.md` sync.
- **Server** (`tunnel_server`, `session`, `pending`, `router`): unit tests in `server/tests/`; routing/registry invariants (subdomain ↔ session, pending request lifecycle) plus e2e coverage for the full request path.
- **Client** (`args`, `tunnel_client`, `local_forwarder`): unit tests in `client/tests/`; reconnection/backoff and forwarding covered by e2e.
- **npm wrapper**: `node:test` per file above; `release.test.js` statically pins the release workflow contract.
- **Cross-cutting contracts**: protocol message format (`common/protocol.*` ↔ `docs/protocol.md` ↔ `test_protocol.cpp`), subdomain validation (`common/subdomain.*` ↔ `server/router.*`), platform list (`install.js` asset map ↔ `release.yml` matrix ↔ `docs/client.md` ↔ `npm/README.md`) — a change in one must update all the others, with a test when possible.

## Output

Produce a test plan with: which layer (common/server/client/e2e/npm), which test file and fixtures, example `TEST_CASE` names, and coverage impact.
