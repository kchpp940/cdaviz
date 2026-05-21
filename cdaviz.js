#!/usr/bin/env node

var fs = require('fs');
var path = require('path');
var os = require('os');
var dns = require('dns');
var crypto = require('crypto');

var UPLOAD_DIR = path.join(__dirname, 'data', 'uploads');
var DATA_DIR = path.join(__dirname, 'data');
var INDEX_FILE = path.join(DATA_DIR, '.file-index.json');
var INDEX_TMP_PREFIX = path.join(DATA_DIR, '.file-index.tmp');

function ensureDataDir() {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  if (!fs.existsSync(UPLOAD_DIR)) {
    fs.mkdirSync(UPLOAD_DIR, { recursive: true });
  }
  if (!fs.existsSync(INDEX_FILE)) {
    fs.writeFileSync(INDEX_FILE, JSON.stringify({}), 'utf8');
  }
}

function generateFileId() {
  return Date.now().toString(36) + '_' + crypto.randomBytes(6).toString('hex');
}

function generateDeleteKey() {
  return crypto.randomBytes(16).toString('hex');
}

function getStoredPath(storedName) {
  return path.join(UPLOAD_DIR, storedName);
}

function fileExists(storedName) {
  return fs.existsSync(getStoredPath(storedName));
}

function deleteFileSafe(storedName) {
  var filePath = getStoredPath(storedName);
  try {
    if (fs.existsSync(filePath)) {
      fs.unlinkSync(filePath);
      return true;
    }
  } catch (e) {
    console.log('Warning: failed to delete file ' + storedName + ': ' + e.message);
  }
  return false;
}

function loadFileIndex() {
  ensureDataDir();
  try {
    var content = fs.readFileSync(INDEX_FILE, 'utf8');
    return JSON.parse(content);
  } catch (e) {
    console.log('Warning: failed to load index, using empty: ' + e.message);
    return {};
  }
}

function saveFileIndexAtomic(index) {
  ensureDataDir();
  var tmpFile = INDEX_TMP_PREFIX + '.' + process.pid + '.' + Date.now();
  fs.writeFileSync(tmpFile, JSON.stringify(index, null, 2), 'utf8');
  fs.renameSync(tmpFile, INDEX_FILE);
}

function findFileRecord(fileId) {
  var index = loadFileIndex();
  return index[fileId] || null;
}

function buildFileRecord(fileId, originalName, storedName) {
  return {
    fileId: fileId,
    originalName: originalName,
    storedName: storedName || (fileId + '.csv'),
    uploadTime: Date.now(),
    deleteKey: generateDeleteKey()
  };
}

function commitFileTransaction(record) {
  var index = loadFileIndex();
  index[record.fileId] = record;
  saveFileIndexAtomic(index);
  return true;
}

function rollbackFileTransaction(fileId, storedName) {
  deleteFileSafe(storedName);
  var index = loadFileIndex();
  if (index[fileId]) {
    delete index[fileId];
    saveFileIndexAtomic(index);
  }
}

function getFileList() {
  var index = loadFileIndex();
  return Object.keys(index).map(function(fileId) {
    var rec = index[fileId];
    return {
      fileId: rec.fileId,
      originalName: rec.originalName,
      uploadTime: rec.uploadTime,
      downloadUrl: '/api/csv/' + rec.fileId + '/download',
      previewUrl: '/api/csv/' + rec.fileId
    };
  });
}

function repairOrphanFile(filename) {
  var fileId = generateFileId();
  var storedName = fileId + '.csv';
  var oldPath = getStoredPath(filename);
  var newPath = getStoredPath(storedName);

  try {
    fs.renameSync(oldPath, newPath);
    var record = buildFileRecord(fileId, filename, storedName);
    commitFileTransaction(record);
    console.log('Repaired orphan file: ' + filename + ' -> ' + storedName);
    return true;
  } catch (e) {
    console.log('Failed to repair orphan ' + filename + ': ' + e.message);
    if (fs.existsSync(newPath) && !fs.existsSync(oldPath)) {
      try { fs.renameSync(newPath, oldPath); } catch (re) {}
    }
    return false;
  }
}

function checkIntegrity() {
  ensureDataDir();
  var index = loadFileIndex();
  var repairedCount = 0;

  var diskFiles = [];
  try {
    diskFiles = fs.readdirSync(UPLOAD_DIR).filter(function(f) {
      return f.endsWith('.csv');
    });
  } catch (e) {
    console.log('Warning: cannot read upload dir: ' + e.message);
    return;
  }

  var indexedStoredNames = {};
  Object.keys(index).forEach(function(fileId) {
    indexedStoredNames[index[fileId].storedName] = fileId;
  });

  var orphanFiles = diskFiles.filter(function(f) {
    return !indexedStoredNames[f];
  });

  orphanFiles.forEach(function(f) {
    if (repairOrphanFile(f)) {
      repairedCount++;
    }
  });

  var invalidRecords = [];
  Object.keys(index).forEach(function(fileId) {
    var rec = index[fileId];
    if (!fileExists(rec.storedName)) {
      invalidRecords.push(fileId);
    }
  });

  if (invalidRecords.length > 0) {
    invalidRecords.forEach(function(fileId) {
      delete index[fileId];
      console.log('Removed invalid record (file missing): ' + fileId);
      repairedCount++;
    });
    saveFileIndexAtomic(index);
  }

  if (repairedCount > 0) {
    console.log('Integrity check completed, repaired ' + repairedCount + ' issues');
  } else {
    console.log('Integrity check passed, all files consistent');
  }
}

function migrateSingleFile(dir, filename) {
  var fileId = generateFileId();
  var storedName = fileId + '.csv';
  var oldPath = path.join(dir, filename);
  var newPath = getStoredPath(storedName);

  try {
    fs.renameSync(oldPath, newPath);
  } catch (e) {
    console.log('Failed to move file ' + filename + ': ' + e.message);
    if (fs.existsSync(newPath)) {
      try { fs.unlinkSync(newPath); } catch (ce) {}
    }
    return false;
  }

  try {
    var record = buildFileRecord(fileId, filename, storedName);
    commitFileTransaction(record);
    console.log('Migrated: ' + path.join(dir, filename) + ' -> ' + storedName);
    return true;
  } catch (e) {
    console.log('Failed to commit migration for ' + filename + ': ' + e.message);
    try {
      fs.renameSync(newPath, oldPath);
    } catch (re) {
      console.log('Warning: cannot rollback file ' + storedName);
    }
    return false;
  }
}

function migrateExistingFiles() {
  ensureDataDir();
  var index = loadFileIndex();
  var migratedCount = 0;

  var oldUploadDir = path.join(__dirname, 'public', 'uploads');
  var dirsToScan = [];
  if (fs.existsSync(oldUploadDir) && oldUploadDir !== UPLOAD_DIR) {
    dirsToScan.push(oldUploadDir);
  }

  var indexedStoredNames = {};
  Object.keys(index).forEach(function(id) {
    indexedStoredNames[index[id].storedName] = true;
  });

  dirsToScan.forEach(function(dir) {
    var files = [];
    try {
      files = fs.readdirSync(dir).filter(function(f) {
        return f.endsWith('.csv') && f !== '.file-index.json';
      });
    } catch (e) {
      return;
    }

    files.forEach(function(filename) {
      if (migrateSingleFile(dir, filename)) {
        migratedCount++;
      }
    });
  });

  if (migratedCount > 0) {
    console.log('Migration completed, ' + migratedCount + ' files migrated');
  }
}

ensureDataDir();
migrateExistingFiles();
checkIntegrity();

var express = require('express');
var serveStatic = require('serve-static');
var bodyParser = require('body-parser');

var argv = require('yargs')
    .usage('Usage: $0 [options]')
    .example('$0 -p 8080', 'start server listening on port 8080')
    .describe('v', 'verbose/debugging output')
    .default('v', false)
    .alias('v', 'verbose')
    .describe('a', 'hostname or IP address to listen on')
    .nargs('a', 1)
    .default('a', 'localhost')
    .alias('a', 'address')
    .describe('p', 'specify port for server to listen on')
    .nargs('p', 1)
    .default('p', 8080)
    .alias('p', 'port')
    .help('h')
    .describe('h', 'display help/usage info')
    .alias('h', 'help')
    .argv;

var app = express();
app.use(bodyParser.json());

app.use('/dashboard', express.static(__dirname + '/dashboard'));

app.use(serveStatic('dashboard', {'index': ['index.html', 'index.htm', 'default.html', 'default.htm'], 'dotfiles': 'ignore'}));
app.get('/', function (req, res) {
    res.redirect('/dashboard');
});

var multer  = require('multer');
var pendingUploads = {};

var storage = multer.diskStorage({
    destination: function (req, file, cb) {
      cb(null, UPLOAD_DIR);
    },
    filename: function (req, file, cb) {
      var fileId = generateFileId();
      var storedName = fileId + '.csv';
      pendingUploads[fileId] = {
        originalName: file.originalname,
        storedName: storedName
      };
      cb(null, storedName);
    }
});

var upload = multer({ storage: storage });

app.get('/api/csv', function (req, res) {
    var files = getFileList();
    res.send(JSON.stringify(files));
});

app.post('/api/csv', upload.single('csvfile'), function (req, res) {
    if (req.file) {
      var filename = path.basename(req.file.filename);
      var fileId = filename.replace('.csv', '');
      var pending = pendingUploads[fileId];

      if (pending && fileExists(pending.storedName)) {
        try {
          var record = buildFileRecord(fileId, pending.originalName, pending.storedName);
          commitFileTransaction(record);
          console.log('Uploaded: ' + pending.originalName + ' -> ' + pending.storedName);
        } catch (err) {
          console.log('Failed to commit upload: ' + err.message);
          rollbackFileTransaction(fileId, pending.storedName);
        }
      }
      delete pendingUploads[fileId];
    }
    res.redirect('/dashboard/index.htm');
});

app.get('/api/csv/:fileId', function (req, res) {
    var record = findFileRecord(req.params.fileId);
    if (!record) {
      res.status(404).send('File not found');
      return;
    }
    var filePath = getStoredPath(record.storedName);
    if (!fs.existsSync(filePath)) {
      res.status(404).send('File not found');
      return;
    }
    try{
      var csvData = fs.readFileSync(filePath, 'utf8');
      res.send(csvData);
    }catch(err){
      console.log("Problem reading CSV: " + err.message);
      res.send('');
    }
});

app.get('/api/csv/:fileId/download', function (req, res) {
    var record = findFileRecord(req.params.fileId);
    if (!record) {
      res.status(404).send('File not found');
      return;
    }
    var filePath = getStoredPath(record.storedName);
    if (!fs.existsSync(filePath)) {
      res.status(404).send('File not found');
      return;
    }
    var encodedName = encodeURIComponent(record.originalName);
    res.setHeader('Content-Disposition', 'attachment; filename*=UTF-8\'\'' + encodedName);
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    var stream = fs.createReadStream(filePath);
    stream.pipe(res);
});

app.delete('/api/csv/:fileId', function (req, res) {
    var fileId = req.params.fileId;
    var record = findFileRecord(fileId);
    if (!record) {
      res.status(404).send('File not found');
      return;
    }

    var filePath = getStoredPath(record.storedName);
    var fileExisted = fs.existsSync(filePath);
    var index = loadFileIndex();
    delete index[fileId];

    try {
      saveFileIndexAtomic(index);
      if (fileExisted) {
        fs.unlinkSync(filePath);
      }
      res.send("[]");
    } catch (err) {
      console.log('Delete error for ' + fileId + ': ' + err.message);

      var checkIndex = loadFileIndex();
      if (!checkIndex[fileId] && fileExisted && fs.existsSync(filePath)) {
        checkIndex[fileId] = record;
        saveFileIndexAtomic(checkIndex);
        console.log('Recovered record for: ' + fileId);
      }

      res.status(500).send('Delete failed: ' + err.message);
    }
});

process.on('SIGINT', function() {
    console.log("Attempting graceful shutdown...");
    process.exit();
});

var appInfo = JSON.parse(fs.readFileSync('./package.json', 'utf8'));
console.log("\n%s v%s dashboard", appInfo.name, appInfo.version);

app.listen(argv.port, argv.address, function () {
    console.log("\nListening by default/provided IP/hostname at: http://%s:%s\n", argv.address, argv.port);
});

if(argv.address != "0.0.0.0"){
    try{
	if(typeof os.hostname() !== 'undefined' && argv.address != os.hostname()){
	    dns.lookup(os.hostname(), function(err,address,family){
		if(address != argv.address){
		    app.listen(argv.port, address, function(){
			console.log("\nListening by automatic hostname lookup & it's matching IP at: http://%s:%s & http://%s:%s\n",os.hostname(),argv.port,address,argv.port);
		    });
		}
	    });
	}
    }catch(err){
    }
}
