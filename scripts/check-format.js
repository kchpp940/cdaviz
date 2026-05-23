#!/usr/bin/env node

const fs = require('fs');
const path = require('path');

const TARGETS = ['cdaviz.js', 'dashboard', 'README.md', 'dashboard/lib/README.md'];

const EXTENSIONS = new Set(['.js', '.htm', '.html', '.md']);

const EXCLUDE_DIRS = new Set(['node_modules', '.git', '.cache', '.lsp']);
const EXCLUDE_FILES = new Set([
  'dashboard/lib/jstat.min.js',
  'dashboard/lib/regression.min.js',
  'dashboard/lib/jstat.js',
]);

let errors = 0;
var visited = {};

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
    var key = relPath.replace(/\\/g, '/');
    if (visited[key]) return;
    visited[key] = true;
    checkFile(relPath, absPath);
  }
}

function checkFile(relPath, absPath) {
  const ext = path.extname(relPath).toLowerCase();
  if (!EXTENSIONS.has(ext)) return;
  if (EXCLUDE_FILES.has(relPath.replace(/\\/g, '/'))) return;

  let content;
  try {
    content = fs.readFileSync(absPath, 'utf8');
  } catch (err) {
    console.log('  READ  ' + relPath + '  (' + err.message + ')');
    errors++;
    return;
  }

  const lines = content.split('\n');
  const isLastLineEmpty = lines[lines.length - 1] === '';

  if (!isLastLineEmpty) {
    console.log('  NEWLINE  ' + relPath + '  (missing trailing newline)');
    errors++;
  }

  const firstNonEmptyLine = lines.findIndex(function (l) { return l.trim().length > 0; });
  for (var i = Math.max(0, firstNonEmptyLine); i < lines.length; i++) {
    var line = lines[i];
    if (line.length === 0) continue;
    var trimmed = line.replace(/^\s+/, '');
    if (trimmed.length === 0) continue;
    var indent = line.slice(0, line.length - trimmed.length);
    if (indent.indexOf('\t') !== -1) {
      console.log('  TAB  ' + relPath + ':' + (i + 1) + '  (tab character in indentation)');
      errors++;
      break;
    }
  }
}

console.log('check-format: scanning ' + TARGETS.join(', '));
for (var t = 0; t < TARGETS.length; t++) {
  walk(TARGETS[t]);
}

if (errors === 0) {
  console.log('check-format: OK');
} else {
  console.log('check-format: ' + errors + ' issue(s) found');
  process.exit(1);
}
