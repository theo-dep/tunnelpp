#!/usr/bin/env node
"use strict";

// Parser for the assets.txt integrity manifest (sha256sum format: "<sha256>  <name>"
// per line, two-space separator). No YAML: Node has no native YAML reader and the
// package must stay dependency-free.

const SHA256_RE = /^[0-9a-f]{64}$/;

function readManifest(text) {
  const manifest = {};
  const lines = text.split(/\r?\n/);
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    if (!line.trim() || line.trimStart().startsWith("#")) {
      continue;
    }
    const sep = line.indexOf(" ");
    if (sep <= 0) {
      throw new Error(`invalid manifest line ${i + 1}: expected "<sha256>  <file>"`);
    }
    const hash = line.slice(0, sep);
    const name = line.slice(sep).trim();
    if (!SHA256_RE.test(hash)) {
      throw new Error(`invalid sha-256 on manifest line ${i + 1}: "${hash}"`);
    }
    if (!name) {
      throw new Error(`invalid manifest line ${i + 1}: missing file name`);
    }
    manifest[name] = hash;
  }
  return manifest;
}

module.exports = { readManifest };
