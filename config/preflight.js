var fs = require('fs');
var net = require('net');
var fmt = require('./errorFormat');

function runSyncChecks(config) {
    var errors = [];

    if (isNaN(config.port) || config.port <= 0 || config.port > 65535) {
        errors.push('Invalid port: "' + config.port
            + '". Port must be an integer between 1 and 65535.');
    }

    if (isNaN(config.maxFileSize) || config.maxFileSize <= 0) {
        errors.push('Invalid max-file-size: "' + config.maxFileSize
            + '". Must be a positive integer (bytes).');
    }

    if (config.allowedExtensions.length === 0) {
        errors.push('Invalid allowed-ext: at least one file extension must be configured.');
    }
    config.allowedExtensions.forEach(function (ext) {
        if (!/^[a-z0-9]+$/.test(ext)) {
            errors.push('Invalid allowed extension "' + ext
                + '": only letters and digits are allowed.');
        }
    });

    if (!fs.existsSync(config.staticDir)) {
        errors.push('Static directory does not exist: ' + config.staticDir);
    } else {
        try {
            fs.accessSync(config.staticDir, fs.constants.R_OK);
        } catch (e) {
            errors.push('Static directory is not readable: ' + config.staticDir);
        }
    }

    if (!fs.existsSync(config.uploadDir)) {
        errors.push('Upload directory does not exist: ' + config.uploadDir
            + '. Create it before starting the server, e.g. "mkdir -p '
            + config.uploadDir + '".');
    } else {
        try {
            fs.accessSync(config.uploadDir, fs.constants.R_OK | fs.constants.W_OK);
        } catch (e) {
            errors.push('Upload directory is not readable/writable by current user: '
                + config.uploadDir);
        }
    }

    return errors;
}

function checkPortAvailable(config, callback) {
    var server = net.createServer();
    server.once('error', function (err) {
        if (err.code === 'EADDRINUSE') {
            callback(new Error('Port ' + config.port
                + ' is already in use. Please choose a different port (-p <port>).'));
        } else {
            callback(new Error('Cannot bind to port ' + config.port
                + ': ' + err.message));
        }
    });
    server.once('listening', function () {
        server.close(function () {
            callback(null);
        });
    });
    server.listen(config.port, config.address);
}

function runPreflight(config, onReady) {
    var syncErrors = runSyncChecks(config);
    if (syncErrors.length > 0) {
        fmt.printFatalList(syncErrors);
        fmt.printFatal('Aborting. Fix the above issue(s) and restart.');
        process.exit(1);
    }

    checkPortAvailable(config, function (err) {
        if (err) {
            fmt.printFatal(err.message);
            process.exit(1);
        }
        onReady();
    });
}

module.exports = runPreflight;
module.exports.runSyncChecks = runSyncChecks;
module.exports.checkPortAvailable = checkPortAvailable;
