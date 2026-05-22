function fileList(files, typeDetector) {
    return files.map(function (filename) {
        return { filename: filename, type: typeDetector(filename) };
    });
}

function error(message) {
    return { error: message };
}

module.exports = {
    fileList: fileList,
    error: error
};
