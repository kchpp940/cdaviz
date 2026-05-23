var CSV_EXT_RE = /\.csv$/i;
var UPLOAD_NAME_RE = /_uploaded-at_\d+\.csv$/i;
var METADATA_FILE_RE = /^\.(uploads-index|samples-manifest)\.json$/i;

function classify(filename) {
    if (METADATA_FILE_RE.test(filename)) return 'metadata';
    if (CSV_EXT_RE.test(filename)) {
        return UPLOAD_NAME_RE.test(filename) ? 'upload' : 'sample';
    }
    return 'orphan';
}

function canDelete(kind) {
    return kind === 'upload' || kind === 'orphan';
}

function isCsv(kind) {
    return kind === 'upload' || kind === 'sample';
}

module.exports = {
    classify: classify,
    canDelete: canDelete,
    isCsv: isCsv,
    CSV_EXT_RE: CSV_EXT_RE,
    UPLOAD_NAME_RE: UPLOAD_NAME_RE,
    METADATA_FILE_RE: METADATA_FILE_RE
};
