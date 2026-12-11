"use strict";

// End-to-end test (network required, runs in the CI `npm-wrapper` job): pack the package from
// this checkout, `npm install` the tarball into a scratch consumer project — which runs the
// real `install` lifecycle script and downloads the real release asset — then run the installed
// CLI and use the installed JS API. The packed version is v{version.txt}, or the newest release
// shipping the asset when that one misses the current platform's (see resolveReleaseVersion).

const test = require("node:test");
const assert = require("node:assert/strict");
const crypto = require("crypto");
const fs = require("fs");
const path = require("path");
const { spawnSync } = require("child_process");

const { assets, download } = require("../scripts/install.js");
const { MANIFEST_HEADER } = require("../scripts/write-manifest.js");
const { tmpdir, resolveReleaseVersion, fetchText } = require("./helpers");

const repoRoot = path.join(__dirname, "..", "..", "..");
const pkgDir = path.join(__dirname, "..");
const npmBin = process.platform === "win32" ? "npm.cmd" : "npm";

// The manifest committed in the release tag; for releases predating the integrity
// manifest, reproduce what the release workflow would have committed (the sha-256 of
// the release asset), so the packed package always ships a valid assets.txt.
async function resolveManifest(repo, version, asset, dir) {
  try {
    return await fetchText(
      `https://raw.githubusercontent.com/${repo}/v${version}/client/npm/assets.txt`,
    );
  } catch {
    console.log(`assets.txt missing at v${version}: computing it from the release asset`);
    const archivePath = path.join(dir, asset);
    await download(
      `https://github.com/${repo}/releases/download/v${version}/${asset}`,
      archivePath,
      0,
    );
    const hash = crypto.createHash("sha256").update(fs.readFileSync(archivePath)).digest("hex");
    return `${MANIFEST_HEADER}\n${hash}  ${asset}\n`;
  }
}

function run(cmd, args, options) {
  const r = spawnSync(cmd, args, {
    encoding: "utf8",
    // on Windows npm is npm.cmd: it must be spawned through a shell
    shell: process.platform === "win32",
    ...options,
  });
  assert.equal(
    r.status,
    0,
    `${cmd} ${args.join(" ")} failed (${r.error ?? r.status}):\n${r.stdout}\n${r.stderr}`,
  );
  return r;
}

test(
  "npm install of the packed package installs the release binary and works",
  { timeout: 300_000 },
  async () => {
    const preferred = fs.readFileSync(path.join(repoRoot, "version.txt"), "utf8").trim();
    const repo = process.env.TUNNELPP_REPO || "theo-dep/tunnelpp";
    const key = `${process.platform}-${process.arch}`;
    const version = await resolveReleaseVersion(repo, assets[key], preferred);
    const dir = tmpdir();
    try {
      // pack a copy of client/npm with the release version set (as publish-npm does)
      const pkgCopy = path.join(dir, "pkg");
      fs.cpSync(pkgDir, pkgCopy, {
        recursive: true,
        // never pack a locally downloaded vendor/ (the install script fetches it)
        filter: (src) => path.relative(pkgDir, src) !== "vendor",
      });
      const pkgJsonPath = path.join(pkgCopy, "package.json");
      const pkgJson = JSON.parse(fs.readFileSync(pkgJsonPath, "utf8"));
      pkgJson.version = version;
      fs.writeFileSync(pkgJsonPath, JSON.stringify(pkgJson, null, 2) + "\n");
      // ship the release's integrity manifest in the packed package (the repo only holds
      // the placeholder until the first release commits the real assets.txt)
      const manifest = await resolveManifest(repo, version, assets[key], dir);
      fs.writeFileSync(path.join(pkgCopy, "assets.txt"), manifest);
      const pack = run(npmBin, ["pack", "--pack-destination", dir], { cwd: pkgCopy });
      const tarball = path.join(dir, pack.stdout.trim().split("\n").pop());
      assert.ok(fs.existsSync(tarball), `tarball not found: ${tarball}`);

      // install the tarball into a scratch consumer project (runs the install script)
      const consumer = path.join(dir, "consumer");
      fs.mkdirSync(consumer);
      fs.writeFileSync(
        path.join(consumer, "package.json"),
        JSON.stringify({ name: "consumer", private: true }),
      );
      run(npmBin, ["install", tarball, "--no-audit", "--no-fund", "--no-ignore-scripts"], {
        cwd: consumer,
      });

      const installed = path.join(consumer, "node_modules", "@theo-dep", "tunnelpp");
      const binaryName =
        process.platform === "win32" ? "tunnelpp-client.exe" : "tunnelpp-client";
      const binaryPath = path.join(installed, "vendor", binaryName);
      assert.ok(fs.existsSync(binaryPath), "vendor binary missing after npm install");
      // the install script verified the download against this manifest (it would have
      // failed otherwise): it must be shipped in the package
      assert.ok(
        fs.existsSync(path.join(installed, "assets.txt")),
        "assets.txt integrity manifest missing from the installed package",
      );
      assert.ok(
        fs.existsSync(path.join(consumer, "node_modules", ".bin", "tunnelpp-client")),
        "bin shim missing in node_modules/.bin",
      );
      if (process.platform !== "win32") {
        assert.notEqual(fs.statSync(binaryPath).mode & 0o111, 0, "binary must be executable");
      }

      // the installed CLI runs the downloaded binary. On win32 the release asset must also
      // ship the vcpkg runtime DLLs (release.yml packaging, issue #27): assets published before
      // that fix crash at startup (0xC0000005), so only execute the exe when the DLLs are there.
      const vendorFiles = fs.readdirSync(path.join(installed, "vendor"));
      const dlls = vendorFiles.filter((f) => f.endsWith(".dll"));
      const head = [...fs.readFileSync(binaryPath).subarray(0, 2)];
      if (process.platform === "win32") {
        assert.deepEqual(head, [0x4d, 0x5a], "win32 binary must be a PE (MZ)");
      }
      if (process.platform !== "win32" || dlls.some((d) => /^(libssl|libcrypto|spdlog|fmt)/i.test(d))) {
        const help = run(process.execPath, [
          path.join(installed, "bin", "tunnelpp-client.js"),
          "--help",
        ]);
        assert.match(help.stdout, /--server/);
      } else {
        console.log(
          `skip --help on win32: release asset v${version} ships no runtime DLLs ` +
            "(published before the release.yml packaging fix)",
        );
      }

      // the installed JS API is usable
      const api = require(installed);
      assert.equal(typeof api.startTunnel, "function");
      assert.throws(() => api.startTunnel({}), /requires options\.server and options\.token/);
    } finally {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  },
);
