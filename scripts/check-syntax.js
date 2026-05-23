#!/usr/bin/env node

const cp = require('child_process');
const fs = require('fs');
const path = require('path');

const TARGETS = ['cdaviz.js', 'dashboard'];

const EXCLUDE_DIRS = new Set(['node_modules', '.git', '.cache', '.lsp']);
const EXCLUDE_FILES = new Set([]);

var errors = 0;

function walk(relPath) {
  var absPath = path.resolve(__dirname, '..', relPath);
  if (!fs.existsSync(absPath)) return;

  var stat = fs.statSync(absPath);
  if (stat.isDirectory()) {
    for (var entry of fs.readdirSync(absPath)) {
      if (EXCLUDE_DIRS.has(entry)) continue;
      walk(path.join(relPath, entry));
    }
  } else if (stat.isFile()) {
    checkFile(relPath, absPath);
  }
}

function checkFile(relPath, absPath) {
  if (!/\.js$/.test(relPath)) return;
  if (EXCLUDE_FILES.has(relPath.replace(/\\/g, '/'))) return;

  var result = cp.spawnSync(process.execPath, ['--check', absPath], { stdio: 'pipe' });
  if (result.status !== 0) {
    errors++;
    console.log('SYNTAX  ' + relPath);
    if (result.stderr && result.stderr.length > 0) {
      process.stderr.write(result.stderr);
    }
  }
}

console.log('check-syntax: scanning ' + TARGETS.join(', '));
for (var t = 0; t < TARGETS.length; t++) {
  walk(TARGETS[t]);
}

if (errors === 0) {
  console.log('check-syntax: OK');
} else {
  console.log('check-syntax: ' + errors + ' issue(s) found');
  process.exit(1);
}
