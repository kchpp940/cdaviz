#!/usr/bin/env node

var fs = require('fs');
var path = require('path');
var os = require('os');
var dns = require('dns');

var loadConfig = require('./config/runtimeConfig');
var runPreflight = require('./config/preflight');
var fmt = require('./config/errorFormat');

var _a = loadConfig();
var config = _a.config;

runPreflight(config, function () {
    startServer(config);
});

function startServer(config) {
    var express = require('express');
    var serveStatic = require('serve-static');
    var bodyParser = require('body-parser');

    var app = express();
    app.use(bodyParser.json());

    app.use('/dashboard', express.static(config.staticDir));

    app.use(serveStatic(config.staticDir, {
        'index': ['index.html', 'index.htm', 'default.html', 'default.htm'],
        'dotfiles': 'ignore'
    }));
    app.get('/', function (req, res) {
        res.redirect('/dashboard');
    });

    app.use('/downloads', express.static(config.uploadDir));

    var multer = require('multer');
    var storage = multer.diskStorage({
        destination: function (req, file, cb) {
            cb(null, config.uploadDir + path.sep);
        },
        filename: function (req, file, cb) {
            cb(null, file.originalname + '_uploaded-at_' + Date.now() + '.csv');
        }
    });

    function fileFilterFnc(req, file, cb) {
        var ext = path.extname(file.originalname).toLowerCase().replace(/^\./, '');
        if (config.allowedExtensions.indexOf(ext) === -1) {
            return cb(new Error('File type not allowed: "' + ext
                + '". Allowed extensions: '
                + config.allowedExtensions.join(', ')));
        }
        cb(null, true);
    }

    var upload = multer({
        storage: storage,
        limits: { fileSize: config.maxFileSize },
        fileFilter: fileFilterFnc
    });

    app.get('/api/csv', function (req, res) {
        var csvFiles = [];
        fs.readdir(config.uploadDir, function (err, items) {
            if (err) {
                fmt.printError('Failed to list upload dir: ' + err.message);
                return res.status(500).send(JSON.stringify([]));
            }
            for (var i = 0; i < items.length; i++) {
                csvFiles.push({ 'filename': items[i] });
                if (config.verbose) console.log(items[i]);
            }
            res.send(JSON.stringify(csvFiles));
        });
    });

    app.post('/api/csv', function (req, res, next) {
        upload.single('csvfile')(req, res, function (err) {
            if (err) {
                var message = err && err.message ? err.message : 'Upload failed';
                fmt.printError('Upload failed: ' + message);
                return res.status(400).send(
                    '<html><body><p>Upload failed: ' + message
                    + '</p><p><a href="/dashboard/index.htm">Back</a></p></body></html>');
            }
            res.redirect('/dashboard/index.htm');
        });
    });

    app.get('/api/csv/:filename', function (req, res) {
        var filepath = path.join(config.uploadDir, path.basename(req.params.filename));
        try {
            var csvData = fs.readFileSync(filepath, 'utf8');
            res.send(csvData);
        } catch (err) {
            fmt.printError('Problem reading/sending CSV: ' + err.message);
            res.send('');
        }
    });

    app.delete('/api/csv/:filename', function (req, res) {
        var filepath = path.join(config.uploadDir, path.basename(req.params.filename));
        try {
            fs.unlinkSync(filepath);
        } catch (err) {
            fmt.printError('Failed to delete file ' + filepath + ': ' + err.message);
            return res.status(500).send('[]');
        }
        res.send('[]');
    });

    process.on('SIGINT', function () {
        console.log("Attempting graceful shutdown...");
        process.exit();
    });

    var pkgPath = path.resolve(__dirname, 'package.json');
    if (fs.existsSync(pkgPath)) {
        var appInfo = JSON.parse(fs.readFileSync(pkgPath, 'utf8'));
        console.log("\n%s v%s dashboard", appInfo.name, appInfo.version);
    }

    if (config.verbose) {
        console.log("\n[config] address      : %s", config.address);
        console.log("[config] port         : %s", config.port);
        console.log("[config] static dir   : %s", config.staticDir);
        console.log("[config] upload dir   : %s", config.uploadDir);
        console.log("[config] max file size: %d bytes (%d MB)",
            config.maxFileSize, Math.round(config.maxFileSize / 1024 / 1024));
        console.log("[config] allowed exts : %s", config.allowedExtensions.join(', '));
    }

    var server = app.listen(config.port, config.address, function () {
        console.log("\nListening by default/provided IP/hostname at: http://%s:%s\n",
            config.address, config.port);
    });

    server.on('error', function (err) {
        fmt.printFatal('Server startup error after preflight: ' + err.message);
        process.exit(1);
    });

    if (config.address != "0.0.0.0") {
        try {
            if (typeof os.hostname() !== 'undefined' && config.address != os.hostname()) {
                dns.lookup(os.hostname(), function (err, address, family) {
                    if (address != config.address) {
                        var altServer = app.listen(config.port, address, function () {
                            console.log(
                                "\nListening by automatic hostname lookup & it's matching IP at:"
                                + " http://%s:%s & http://%s:%s\n",
                                os.hostname(), config.port, address, config.port);
                        });
                        altServer.on('error', function (err) {
                            fmt.printError('Alt listener failed: ' + err.message);
                        });
                    }
                });
            }
        } catch (err) {
            fmt.printError('DNS lookup failed: ' + err.message);
        }
    }
}
