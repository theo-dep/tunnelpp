"use strict";

// Tests for scripts/read-manifest.js and scripts/write-manifest.js: the assets.txt
// integrity manifest (sha256sum format: "<sha256>  <name>" per line).

const test = require("node:test");
const assert = require("node:assert/strict");
const crypto = require("crypto");
const fs = require("fs");
const path = require("path");

const { readManifest } = require("../scripts/read-manifest.js");
const { writeManifest, MANIFEST_HEADER } = require("../scripts/write-manifest.js");
const { tmpdir } = require("./helpers");

function sha256(buf) {
  return crypto.createHash("sha256").update(buf).digest("hex");
}

test("readManifest parses sha256sum-style lines", () => {
  const h1 = sha256(Buffer.from("a"));
  const h2 = sha256(Buffer.from("b"));
  const manifest = readManifest(
    `# comment\n\n${h1}  tunnelpp-client-linux-x64.tar.gz\n${h2}  tunnelpp-client-win32-x64.zip\n`,
  );
  assert.deepEqual(manifest, {
    "tunnelpp-client-linux-x64.tar.gz": h1,
    "tunnelpp-client-win32-x64.zip": h2,
  });
});

test("readManifest ignores blank lines, comments and extra whitespace", () => {
  const h = sha256(Buffer.from("a"));
  const manifest = readManifest(`\n   # indented comment\n${h}   spaced-name.tar.gz  \n`);
  assert.deepEqual(manifest, { "spaced-name.tar.gz": h });
});

test("readManifest rejects an invalid sha-256 hash", () => {
  assert.throws(() => readManifest("notahash  a.tar.gz\n"), /invalid sha-256.*line 1/);
  assert.throws(
    () => readManifest(`${"g".repeat(64)}  a.tar.gz\n`),
    /invalid sha-256.*line 1/,
  );
  assert.throws(
    () => readManifest(`${"ab".repeat(31)}  a.tar.gz\n`), // 62 chars: too short
    /invalid sha-256.*line 1/,
  );
});

test("readManifest rejects a malformed line (no hash/name separator)", () => {
  assert.throws(() => readManifest("justaname\n"), /invalid manifest line 1/);
});

test("writeManifest hashes every file of dist/, sorted, with the header", async () => {
  const dir = tmpdir();
  const dist = path.join(dir, "dist");
  fs.mkdirSync(dist);
  fs.writeFileSync(path.join(dist, "b.tar.gz"), Buffer.from("bbb"));
  fs.writeFileSync(path.join(dist, "a.tar.gz"), Buffer.from("aaa"));
  fs.mkdirSync(path.join(dist, "subdir")); // directories are skipped
  const out = path.join(dir, "assets.txt");
  const names = await writeManifest(dist, out);
  assert.deepEqual(names, ["a.tar.gz", "b.tar.gz"]);
  const text = fs.readFileSync(out, "utf8");
  const lines = text.split("\n");
  assert.equal(lines[0], MANIFEST_HEADER);
  assert.equal(lines[1], `${sha256(Buffer.from("aaa"))}  a.tar.gz`);
  assert.equal(lines[2], `${sha256(Buffer.from("bbb"))}  b.tar.gz`);
  assert.ok(text.endsWith("\n"), "file must end with a newline");
  // round-trip: readManifest(writeManifest(dist)) == the computed hashes
  assert.deepEqual(readManifest(text), {
    "a.tar.gz": sha256(Buffer.from("aaa")),
    "b.tar.gz": sha256(Buffer.from("bbb")),
  });
});

test("writeManifest rejects an empty dist directory", async () => {
  const dir = tmpdir();
  const dist = path.join(dir, "dist");
  fs.mkdirSync(dist);
  await assert.rejects(writeManifest(dist, path.join(dir, "assets.txt")), /no assets/);
});
