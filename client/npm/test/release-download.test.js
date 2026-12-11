"use strict";

// Integration test (network required, runs in the CI `npm-wrapper` job): download the real
// release asset for the current platform from GitHub and extract it with the install script.
// Complements the offline unit tests: proves the asset URL built from version.txt + the asset
// map actually exists, and that the real archives (GNU tar, Compress-Archive zip) extract.
// Falls back to the newest release shipping the asset when v{version.txt} misses it.

const test = require("node:test");
const assert = require("node:assert/strict");
const crypto = require("crypto");
const fs = require("fs");
const path = require("path");

const { assets, download, extract } = require("../scripts/install.js");
const { readManifest } = require("../scripts/read-manifest.js");
const { tmpdir, resolveReleaseVersion, fetchText } = require("./helpers");

const repoRoot = path.join(__dirname, "..", "..", "..");

test(
  "real release asset downloads and extracts for the current platform",
  { timeout: 180_000 },
  async () => {
    const preferred = fs.readFileSync(path.join(repoRoot, "version.txt"), "utf8").trim();
    const key = `${process.platform}-${process.arch}`;
    const asset = assets[key];
    assert.ok(asset, `no asset mapped for ${key}`);
    const repo = process.env.TUNNELPP_REPO || "theo-dep/tunnelpp";
    const version = await resolveReleaseVersion(repo, asset, preferred);
    const url = `https://github.com/${repo}/releases/download/v${version}/${asset}`;

    const dir = tmpdir();
    try {
      const archivePath = path.join(dir, asset);
      const vendorDir = path.join(dir, "vendor");
      fs.mkdirSync(vendorDir);
      await download(url, archivePath, 0);
      assert.ok(fs.statSync(archivePath).size > 0, "downloaded archive is empty");

      // end-to-end integrity check: the sha-256 of the downloaded archive must match the
      // manifest committed in the release tag (assets.txt). Only a missing manifest
      // (releases predating this pipeline) skips the check — a mismatch must fail.
      let manifestText = null;
      try {
        manifestText = await fetchText(
          `https://raw.githubusercontent.com/${repo}/v${version}/client/npm/assets.txt`,
        );
      } catch {
        console.log(`skip manifest check for v${version}: no assets.txt committed at this tag`);
      }
      if (manifestText !== null) {
        const expected = readManifest(manifestText)[asset];
        assert.ok(expected, `${asset} is not listed in assets.txt of v${version}`);
        const actual = crypto
          .createHash("sha256")
          .update(fs.readFileSync(archivePath))
          .digest("hex");
        assert.equal(actual, expected, `sha-256 mismatch with the manifest of v${version}`);
      }

      extract(archivePath, vendorDir);
      const binaryName =
        process.platform === "win32" ? "tunnelpp-client.exe" : "tunnelpp-client";
      const binary = fs.readFileSync(path.join(vendorDir, binaryName));
      // the win32 .exe is ~0.7 MB, the linux one ~9 MB: just rule out an HTML error page
      assert.ok(binary.length > 100_000, `suspiciously small binary: ${binary.length} bytes`);
      const magics =
        process.platform === "win32"
          ? [[0x4d, 0x5a]] // PE "MZ"
          : process.platform === "darwin"
            ? [
                [0xcf, 0xfa, 0xed, 0xfe], // Mach-O 64-bit
                [0xca, 0xfe, 0xba, 0xbe], // Mach-O universal (fat)
              ]
            : [[0x7f, 0x45, 0x4c, 0x46]]; // ELF
      const head = [...binary.subarray(0, 4)];
      assert.ok(
        magics.some((m) => m.every((b, i) => head[i] === b)),
        `unexpected binary format: ${head.map((b) => b.toString(16)).join(" ")}`,
      );
    } finally {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  },
);
