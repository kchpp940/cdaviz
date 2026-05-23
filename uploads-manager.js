var fs = require('fs');
var path = require('path');

var INDEX_FILENAME = '.uploads-index.json';
var MANIFEST_FILENAME = '.samples-manifest.json';
var UPLOAD_MARKER = '_uploaded-at_';

function UploadsManager(baseDir, options) {
    options = options || {};
    this.uploadsDir = path.resolve(baseDir);
    this.indexPath = path.join(this.uploadsDir, INDEX_FILENAME);
    this.manifestPath = path.join(this.uploadsDir, MANIFEST_FILENAME);
    this.verbose = !!options.verbose;
    this._index = null;
    this._manifest = null;
}

UploadsManager.prototype.log = function (msg) {
    if (this.verbose) console.log('[uploads] ' + msg);
};

UploadsManager.prototype.err = function (msg) {
    console.error('[uploads] ' + msg);
};

UploadsManager.prototype.ensureDir = function () {
    try {
        if (!fs.existsSync(this.uploadsDir)) {
            fs.mkdirSync(this.uploadsDir, { recursive: true });
            this.log('created directory: ' + this.uploadsDir);
        }
    } catch (e) {
        this.err('failed to ensure uploads dir: ' + e.message);
        throw e;
    }
};

UploadsManager.prototype._loadIndex = function () {
    if (this._index) return this._index;
    try {
        if (fs.existsSync(this.indexPath)) {
            var raw = fs.readFileSync(this.indexPath, 'utf8');
            this._index = JSON.parse(raw);
        } else {
            this._index = { files: {} };
        }
    } catch (e) {
        this.err('failed to read index, resetting: ' + e.message);
        this._index = { files: {} };
    }
    return this._index;
};

UploadsManager.prototype._saveIndex = function () {
    try {
        var tmp = this.indexPath + '.tmp';
        fs.writeFileSync(tmp, JSON.stringify(this._index, null, 2), { mode: 0o600 });
        fs.renameSync(tmp, this.indexPath);
    } catch (e) {
        this.err('failed to save index: ' + e.message);
        throw e;
    }
};

UploadsManager.prototype._loadManifest = function () {
    if (this._manifest) return this._manifest;
    try {
        if (fs.existsSync(this.manifestPath)) {
            var raw = fs.readFileSync(this.manifestPath, 'utf8');
            var data = JSON.parse(raw);
            this._manifest = data.samples || [];
        } else {
            this._manifest = [];
        }
    } catch (e) {
        this.err('failed to read manifest, treating as empty: ' + e.message);
        this._manifest = [];
    }
    return this._manifest;
};

UploadsManager.prototype._isMetaFile = function (filename) {
    return filename === INDEX_FILENAME || filename === MANIFEST_FILENAME;
};

UploadsManager.prototype._looksLikeHistoricalUpload = function (filename) {
    return typeof filename === 'string' &&
        path.extname(filename).toLowerCase() === '.csv' &&
        filename.indexOf(UPLOAD_MARKER) !== -1;
};

UploadsManager.prototype.safeResolve = function (filename) {
    if (typeof filename !== 'string' || filename.length === 0) return null;
    if (/^\s*$/.test(filename)) return null;
    if (filename.indexOf('\0') !== -1) return null;
    var resolved = path.resolve(this.uploadsDir, filename);
    if (resolved !== this.uploadsDir && resolved.indexOf(this.uploadsDir + path.sep) !== 0) {
        return null;
    }
    var base = path.basename(resolved);
    if (base === '.' || base === '..') return null;
    if (base !== filename.replace(/^.*[\\\/]/, '')) return null;
    return resolved;
};

UploadsManager.prototype.sanitizeName = function (name) {
    if (typeof name !== 'string') return 'upload';
    var clean = name.replace(/[\0\\\/]/g, '_').replace(/^\.+/, '');
    if (!clean || /^\s*$/.test(clean)) clean = 'upload';
    return clean;
};

UploadsManager.prototype.makeStoredName = function (originalName) {
    var safe = this.sanitizeName(originalName);
    return safe + UPLOAD_MARKER + Date.now() + '.csv';
};

UploadsManager.prototype.registerUpload = function (storedName, meta) {
    var idx = this._loadIndex();
    idx.files[storedName] = {
        originalName: (meta && meta.originalName) || storedName,
        uploadedAt: (meta && meta.uploadedAt) || Date.now(),
        size: (meta && meta.size) || 0
    };
    this._saveIndex();
    this.log('registered: ' + storedName);
};

// --- Classification: sample / indexed upload / orphan ---

UploadsManager.prototype.isSample = function (filename) {
    if (this._isMetaFile(filename)) return false;
    var manifest = this._loadManifest();
    return manifest.indexOf(filename) !== -1;
};

UploadsManager.prototype.isUserUpload = function (filename) {
    if (this._isMetaFile(filename)) return false;
    var idx = this._loadIndex();
    return idx.files.hasOwnProperty(filename);
};

UploadsManager.prototype.isOrphan = function (filename) {
    if (this._isMetaFile(filename)) return false;
    return !this.isSample(filename) && !this.isUserUpload(filename);
};

UploadsManager.prototype.classify = function (filename) {
    if (this.isSample(filename)) return 'sample';
    if (this.isUserUpload(filename)) return 'upload';
    if (this._isMetaFile(filename)) return 'meta';
    return 'orphan';
};

// --- Listing ---

UploadsManager.prototype.listAll = function () {
    try {
        return fs.readdirSync(this.uploadsDir).filter(function (n) {
            return !this._isMetaFile(n);
        }, this);
    } catch (e) {
        this.err('failed to list uploads: ' + e.message);
        return [];
    }
};

UploadsManager.prototype.listAllWithClassification = function () {
    var self = this;
    return this.listAll().map(function (name) {
        return { filename: name, type: self.classify(name) };
    });
};

UploadsManager.prototype.listUserUploads = function () {
    var idx = this._loadIndex();
    return Object.keys(idx.files);
};

UploadsManager.prototype.listSamples = function () {
    var manifest = this._loadManifest();
    var self = this;
    return manifest.filter(function (name) {
        return fs.existsSync(path.join(self.uploadsDir, name));
    });
};

UploadsManager.prototype.listOrphans = function () {
    var self = this;
    return this.listAll().filter(function (n) { return self.isOrphan(n); });
};

// --- Consistency repair ---

UploadsManager.prototype.repairConsistency = function () {
    var self = this;
    var idx = this._loadIndex();
    var manifest = this._loadManifest();
    var result = {
        indexCleaned: [],
        orphansFound: [],
        historicalOrphans: [],
        samplesMissing: []
    };

    // 1. Check manifest 中声明但磁盘缺失的 sample
    manifest.forEach(function (name) {
        if (!fs.existsSync(path.join(self.uploadsDir, name))) {
            result.samplesMissing.push(name);
            self.err('sample declared in manifest but missing on disk: ' + name);
        }
    });

    // 2. 索引中存在但磁盘上不存在的文件 → 清除索引记录
    Object.keys(idx.files).forEach(function (name) {
        if (!fs.existsSync(path.join(self.uploadsDir, name))) {
            delete idx.files[name];
            result.indexCleaned.push(name);
            self.log('index entry removed (file missing on disk): ' + name);
        }
    });
    if (result.indexCleaned.length > 0) {
        this._saveIndex();
    }

    // 3. 磁盘上存在但不在索引也不在 manifest 的文件 → 归类为 orphan
    var diskFiles = this.listAll();
    diskFiles.forEach(function (name) {
        if (idx.files.hasOwnProperty(name)) return;
        if (manifest.indexOf(name) !== -1) return;
        result.orphansFound.push(name);
        if (self._looksLikeHistoricalUpload(name)) {
            result.historicalOrphans.push(name);
            self.log('historical upload without index (orphan): ' + name);
        }
    });

    if (result.orphansFound.length > 0) {
        self.log('orphans/unknown files detected (' + result.orphansFound.length + '): ' + result.orphansFound.join(', '));
    }
    if (result.historicalOrphans.length > 0) {
        self.log('historical uploads without index (' + result.historicalOrphans.length + '): ' + result.historicalOrphans.join(', '));
        self.log('  these files appear to be user uploads from before index loss/corruption; use pruneOrphans to remove, or manually re-register them');
    }

    return result;
};

UploadsManager.prototype.preserveSamples = function () {
    var samples = this.listSamples();
    var users = this.listUserUploads();
    var orphans = this.listOrphans();
    var repair = this.repairConsistency();
    this.log('samples preserved: ' + samples.length +
             ', user uploads: ' + users.length +
             ', orphans/unknown: ' + orphans.length);
    if (orphans.length > 0) {
        this.log('orphans detected (use pruneOrphans to clean): ' + orphans.join(', '));
    }
    return { samples: samples, users: users, orphans: orphans, repair: repair };
};

// --- Read / Delete ---

UploadsManager.prototype.readFile = function (filename) {
    var full = this.safeResolve(filename);
    if (!full) return { status: 400, data: null, reason: 'invalid filename or path traversal' };
    if (!fs.existsSync(full)) return { status: 404, data: null, reason: 'file not found' };
    try {
        return { status: 200, data: fs.readFileSync(full, 'utf8'), reason: 'ok' };
    } catch (e) {
        this.err('failed to read ' + filename + ': ' + e.message);
        return { status: 500, data: '', reason: 'read error: ' + e.message };
    }
};

UploadsManager.prototype.deleteFile = function (filename) {
    var full = this.safeResolve(filename);
    if (!full) return { status: 400, reason: 'invalid filename or path traversal' };
    if (!fs.existsSync(full)) return { status: 404, reason: 'file not found' };
    if (this.isSample(filename)) return { status: 403, reason: 'sample files are protected' };
    if (this.isOrphan(filename)) return { status: 403, reason: 'orphan/unknown file; use pruneOrphans to remove' };
    if (!this.isUserUpload(filename)) return { status: 403, reason: 'not a registered user upload' };
    try {
        fs.unlinkSync(full);
        var idx = this._loadIndex();
        delete idx.files[filename];
        this._saveIndex();
        this.log('deleted: ' + filename);
        return { status: 200, reason: 'deleted' };
    } catch (e) {
        this.err('failed to delete ' + filename + ': ' + e.message);
        return { status: 500, reason: 'delete error: ' + e.message };
    }
};

// --- Cleanup ---

UploadsManager.prototype.pruneUserUploads = function () {
    var self = this;
    var removed = [];
    var skipped = [];
    this.listUserUploads().forEach(function (name) {
        var full = self.safeResolve(name);
        if (!full) { skipped.push({ name: name, reason: 'invalid path' }); return; }
        try {
            if (fs.existsSync(full)) fs.unlinkSync(full);
            var idx = self._loadIndex();
            delete idx.files[name];
            self._saveIndex();
            removed.push(name);
        } catch (e) {
            self.err('failed to prune upload ' + name + ': ' + e.message);
            skipped.push({ name: name, reason: e.message });
        }
    });
    this.log('pruned ' + removed.length + ' user upload(s)');
    return { removed: removed, skipped: skipped };
};

UploadsManager.prototype.pruneOrphans = function () {
    var self = this;
    var removed = [];
    var skipped = [];
    this.listOrphans().forEach(function (name) {
        var full = self.safeResolve(name);
        if (!full) { skipped.push({ name: name, reason: 'invalid path' }); return; }
        try {
            fs.unlinkSync(full);
            removed.push(name);
        } catch (e) {
            self.err('failed to prune orphan ' + name + ': ' + e.message);
            skipped.push({ name: name, reason: e.message });
        }
    });
    this.log('pruned ' + removed.length + ' orphan(s)');
    return { removed: removed, skipped: skipped };
};

UploadsManager.prototype.pruneAll = function () {
    var uploads = this.pruneUserUploads();
    var orphans = this.pruneOrphans();
    return { uploads: uploads, orphans: orphans };
};

// --- Startup ---

UploadsManager.prototype.startup = function () {
    this.ensureDir();
    this._loadIndex();
    this._loadManifest();
    return this.preserveSamples();
};

module.exports = UploadsManager;
module.exports.INDEX_FILENAME = INDEX_FILENAME;
module.exports.MANIFEST_FILENAME = MANIFEST_FILENAME;
