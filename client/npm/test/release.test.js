"use strict";

// Release/platform coverage: the asset map of scripts/install.js must stay in sync
// with the build matrix of .github/workflows/release.yml (see client/AGENTS.md "Do not").

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs");
const path = require("path");

const { assets } = require("../scripts/install.js");
const pkg = require("../package.json");

const repoRoot = path.join(__dirname, "..", "..", "..");

test("asset map covers exactly the client targets of the release build matrix", () => {
  const releaseYml = fs.readFileSync(
    path.join(repoRoot, ".github", "workflows", "release.yml"),
    "utf8",
  );
  const targets = [
    ...releaseYml.matchAll(/-\s*\{[^}]*target:\s*([a-z0-9-]+)\s*\}/g),
  ].map((m) => m[1]);
  assert.ok(targets.length > 0, "no build matrix targets parsed from release.yml");
  // matrix targets look like linux-x64, linux-x64-ubuntu24, win32-x64-win2022, ...:
  // the npm package consumes one asset per canonical <platform>-<arch>
  const keys = [...new Set(targets.map((t) => t.split("-").slice(0, 2).join("-")))].sort();
  assert.deepEqual(Object.keys(assets).sort(), keys);
  for (const [key, asset] of Object.entries(assets)) {
    const ext = key.startsWith("win32-") ? "zip" : "tar.gz";
    assert.equal(asset, `tunnelpp-client-${key}.${ext}`, `wrong asset for ${key}`);
  }
});

test("release workflow still packages assets with the expected naming scheme", () => {
  const releaseYml = fs.readFileSync(
    path.join(repoRoot, ".github", "workflows", "release.yml"),
    "utf8",
  );
  // Windows: dist/<exe-base>-$env:TARGET.zip staging the exe + vcpkg runtime DLLs,
  // for BOTH the client and the server; elsewhere: dist/tunnelpp-client-$TARGET.tar.gz.
  // The clang preset is Ninja Multi-Config: the exes are built under build/clang/<target>/Release/.
  assert.match(releaseYml, /client\/Release\/tunnelpp-client\.exe/);
  assert.match(releaseYml, /server\/Release\/tunnelpp-server\.exe/);
  assert.match(releaseYml, /-\$env:TARGET\.zip/);
  assert.match(releaseYml, /vcpkg_installed\/\*\/bin\/\*\.dll/);
  assert.match(releaseYml, /tunnelpp-client-\$TARGET\.tar\.gz/);
});

test("package.json os/cpu lists cover the asset map (npm blocks install per os/cpu)", () => {
  // os x cpu is a cross product: it may over-approximate (e.g. darwin-x64 once the
  // macOS Intel runners are gone) but must never exclude a supported platform —
  // install.js throws "unsupported platform" at install time for the extras.
  const combos = new Set(pkg.os.flatMap((os) => pkg.cpu.map((cpu) => `${os}-${cpu}`)));
  for (const key of Object.keys(assets)) {
    assert.ok(combos.has(key), `npm os/cpu blocks install on supported platform ${key}`);
  }
});

test("release pipeline generates the integrity manifest and commits it in the release commit", () => {
  const releaseYml = fs.readFileSync(
    path.join(repoRoot, ".github", "workflows", "release.yml"),
    "utf8",
  );
  // option B pipeline: release-check (dry-run, next version) -> build (on the push commit,
  // assets as artifacts + manifest via write-manifest.js) -> semantic-release (commits
  // client/npm/assets.txt) -> publish-assets (uploads the binaries to the release)
  assert.match(releaseYml, /^ {2}release-check:/m, "release-check job missing");
  assert.match(releaseYml, /semanticRelease\(\{ dryRun: true \}\)/, "release-check must dry-run semantic-release via the Node API");
  assert.match(releaseYml, /^ {2}build:/m, "build job missing");
  assert.match(releaseYml, /write-manifest\.js/, "build/semantic-release must generate assets.txt");
  assert.match(releaseYml, /^ {2}publish-assets:/m, "publish-assets job missing");
  assert.match(releaseYml, /action-gh-release@v3/, "publish-assets must upload the binaries");
  // the release commit carries the manifest next to version.txt + CHANGELOG.md
  const releaseConfig = fs.readFileSync(path.join(repoRoot, "release.config.js"), "utf8");
  assert.ok(
    releaseConfig.includes("'client/npm/assets.txt'"),
    "release.config.js must commit client/npm/assets.txt in the release commit",
  );
});

test("every asset of the map is covered by the manifest naming scheme", () => {
  // write-manifest.js hashes every file of dist/; the client assets are named
  // tunnelpp-client-<target>.<ext> by the packaging steps (checked above), so every
  // entry of the assets map lands in assets.txt at release time.
  for (const [key, asset] of Object.entries(assets)) {
    assert.match(asset, /^tunnelpp-client-[a-z0-9-]+\.(tar\.gz|zip)$/, `bad asset name for ${key}`);
  }
});
