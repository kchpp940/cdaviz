var fs = require('fs');
var path = require('path');

var DASHBOARD_DIR = path.join(__dirname, '..', 'dashboard');
var UPLOAD_DIR = path.join(__dirname, '..', 'public', 'uploads');

function getDashboardDir() {
    return DASHBOARD_DIR;
}

function getUploadDir() {
    return UPLOAD_DIR;
}

function getDownloadRouteTarget() {
    return UPLOAD_DIR;
}

function getFilePath(filename) {
    return path.join(UPLOAD_DIR, filename);
}

function buildStoredFilename(originalName) {
    var ext = path.extname(originalName);
    return originalName + '_uploaded-at_' + Date.now() + ext;
}

function ensureUploadDir() {
    if (!fs.existsSync(UPLOAD_DIR)) {
        fs.mkdirSync(UPLOAD_DIR, { recursive: true });
    }
}

function listFiles(callback) {
    fs.readdir(UPLOAD_DIR, callback);
}

function readFile(filename, encoding) {
    return fs.readFileSync(getFilePath(filename), encoding || 'utf8');
}

function deleteFile(filename) {
    fs.unlinkSync(getFilePath(filename));
}

function fileExists(filename) {
    return fs.existsSync(getFilePath(filename));
}

module.exports = {
    getDashboardDir: getDashboardDir,
    getUploadDir: getUploadDir,
    getDownloadRouteTarget: getDownloadRouteTarget,
    getFilePath: getFilePath,
    buildStoredFilename: buildStoredFilename,
    ensureUploadDir: ensureUploadDir,
    listFiles: listFiles,
    readFile: readFile,
    deleteFile: deleteFile,
    fileExists: fileExists
};
