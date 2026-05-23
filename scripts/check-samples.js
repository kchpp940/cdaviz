#!/usr/bin/env node

const fs = require('fs');
const path = require('path');

const MANIFEST_PATH = path.resolve(__dirname, '..', '.samples-manifest.json');
const PROJECT_ROOT = path.resolve(__dirname, '..');

let errors = 0;

var manifest;
try {
  manifest = JSON.parse(fs.readFileSync(MANIFEST_PATH, 'utf8'));
} catch (err) {
  console.log('MANIFEST  ' + MANIFEST_PATH + '  (' + err.message + ')');
  process.exit(1);
}

if (!manifest || !Array.isArray(manifest.files)) {
  console.log('MANIFEST  .samples-manifest.json must contain a "files" array');
  process.exit(1);
}

var uploadsDir = manifest.uploadsDir || 'public/uploads';
var uploadsPath = path.resolve(PROJECT_ROOT, uploadsDir);

console.log('check-samples: manifest=' + MANIFEST_PATH);
console.log('check-samples: uploadsDir=' + uploadsDir);

if (!fs.existsSync(uploadsPath)) {
  console.log('MISSING-DIR  ' + uploadsPath);
  process.exit(1);
}

var actualFiles;
try {
  actualFiles = fs.readdirSync(uploadsPath).filter(function (f) {
    return f !== '.uploads-index.json';
  });
} catch (err) {
  console.log('READ-DIR  ' + uploadsPath + '  (' + err.message + ')');
  process.exit(1);
}

var actualSet = {};
for (var i = 0; i < actualFiles.length; i++) {
  actualSet[actualFiles[i]] = true;
}

for (var j = 0; j < manifest.files.length; j++) {
  var name = manifest.files[j];
  var filePath = path.join(uploadsPath, name);

  if (!fs.existsSync(filePath)) {
    console.log('MISSING  ' + filePath);
    errors++;
    continue;
  }

  var stat;
  try {
    stat = fs.statSync(filePath);
  } catch (err) {
    console.log('STAT  ' + filePath + '  (' + err.message + ')');
    errors++;
    continue;
  }

  if (stat.size === 0) {
    console.log('EMPTY  ' + filePath + '  (0 bytes)');
    errors++;
    continue;
  }

  console.log('OK  ' + name + '  ' + stat.size + ' bytes');
}

for (var k = 0; k < manifest.files.length; k++) {
  var expected = manifest.files[k];
  if (!actualSet[expected]) {
    console.log('NOT-LISTED  ' + expected + '  (fs.readdir on ' + uploadsDir + ' does not include this file)');
    errors++;
  }
}

if (errors === 0) {
  console.log('check-samples: OK');
} else {
  console.log('check-samples: ' + errors + ' issue(s) found');
  process.exit(1);
}
