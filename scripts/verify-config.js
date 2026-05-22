#!/usr/bin/env node

var assert = require('assert');
var path = require('path');
var fs = require('fs');

var loadConfig = require('../config/runtimeConfig');
var runSyncChecks = require('../config/preflight').runSyncChecks;
var parseAllowedExtensions = require('../config/runtimeConfig').parseAllowedExtensions;

var ENV_KEYS = [
    'CDAVIZ_ADDRESS', 'CDAVIZ_PORT', 'CDAVIZ_UPLOAD_DIR',
    'CDAVIZ_STATIC_DIR', 'CDAVIZ_MAX_FILE_SIZE', 'CDAVIZ_ALLOWED_EXT'
];

function saveEnv() {
    var snapshot = {};
    ENV_KEYS.forEach(function (k) { snapshot[k] = process.env[k]; });
    return snapshot;
}

function restoreEnv(snapshot) {
    ENV_KEYS.forEach(function (k) {
        if (snapshot[k] === undefined) {
            delete process.env[k];
        } else {
            process.env[k] = snapshot[k];
        }
    });
}

function clearEnv() {
    ENV_KEYS.forEach(function (k) { delete process.env[k]; });
}

var passed = 0;
var failed = 0;
var failures = [];

function test(name, fn) {
    try {
        fn();
        passed++;
        console.log('  PASS  ' + name);
    } catch (e) {
        failed++;
        failures.push({ name: name, error: e });
        console.log('  FAIL  ' + name + '\n        ' + e.message);
    }
}

function section(title) {
    console.log('\n--- ' + title + ' ---');
}

section('parseAllowedExtensions helper');

test('single extension', function () {
    var r = parseAllowedExtensions('csv');
    assert.deepStrictEqual(r, ['csv']);
});

test('multiple comma-separated', function () {
    var r = parseAllowedExtensions('csv,txt,tsv');
    assert.deepStrictEqual(r, ['csv', 'txt', 'tsv']);
});

test('trims whitespace', function () {
    var r = parseAllowedExtensions('  csv , txt , tsv  ');
    assert.deepStrictEqual(r, ['csv', 'txt', 'tsv']);
});

test('lowercases', function () {
    var r = parseAllowedExtensions('CSV,TXT');
    assert.deepStrictEqual(r, ['csv', 'txt']);
});

test('strips leading dots', function () {
    var r = parseAllowedExtensions('.csv,.txt');
    assert.deepStrictEqual(r, ['csv', 'txt']);
});

test('filters empty entries', function () {
    var r = parseAllowedExtensions('csv,,txt,');
    assert.deepStrictEqual(r, ['csv', 'txt']);
});

section('Default config (no CLI, no env)');

(function () {
    var envSnapshot = saveEnv();
    clearEnv();

    var result = loadConfig(['--no-verbose']);
    var cfg = result.config;

    test('default address is localhost', function () {
        assert.strictEqual(cfg.address, 'localhost');
    });

    test('default port is 8080', function () {
        assert.strictEqual(cfg.port, 8080);
    });

    test('default uploadDir is resolved public/uploads', function () {
        assert.strictEqual(cfg.uploadDir, path.resolve('public/uploads'));
    });

    test('default staticDir is resolved dashboard', function () {
        assert.strictEqual(cfg.staticDir, path.resolve('dashboard'));
    });

    test('default maxFileSize is 100 MB', function () {
        assert.strictEqual(cfg.maxFileSize, 100 * 1024 * 1024);
    });

    test('default allowedExtensions is [csv]', function () {
        assert.deepStrictEqual(cfg.allowedExtensions, ['csv']);
    });

    test('default verbose is false', function () {
        assert.strictEqual(cfg.verbose, false);
    });

    restoreEnv(envSnapshot);
})();

section('CLI parameter overrides');

(function () {
    var envSnapshot = saveEnv();
    clearEnv();

    var result = loadConfig([
        '-p', '9090',
        '-a', '0.0.0.0',
        '-u', '/tmp/cdaviz-uploads',
        '-s', '/tmp/cdaviz-static',
        '-m', '209715200',
        '-e', 'csv,tsv,txt',
        '-v'
    ]);
    var cfg = result.config;

    test('CLI port overrides default', function () {
        assert.strictEqual(cfg.port, 9090);
    });

    test('CLI address overrides default', function () {
        assert.strictEqual(cfg.address, '0.0.0.0');
    });

    test('CLI upload-dir overrides default', function () {
        assert.strictEqual(cfg.uploadDir, '/tmp/cdaviz-uploads');
    });

    test('CLI static-dir overrides default', function () {
        assert.strictEqual(cfg.staticDir, '/tmp/cdaviz-static');
    });

    test('CLI max-file-size overrides default', function () {
        assert.strictEqual(cfg.maxFileSize, 209715200);
    });

    test('CLI allowed-ext parsed correctly', function () {
        assert.deepStrictEqual(cfg.allowedExtensions, ['csv', 'tsv', 'txt']);
    });

    test('CLI verbose flag works', function () {
        assert.strictEqual(cfg.verbose, true);
    });

    restoreEnv(envSnapshot);
})();

section('Environment variable overrides (above CLI)');

(function () {
    var envSnapshot = saveEnv();
    clearEnv();

    process.env.CDAVIZ_PORT = '7070';
    process.env.CDAVIZ_ADDRESS = '127.0.0.1';
    process.env.CDAVIZ_UPLOAD_DIR = '/tmp/env-uploads';
    process.env.CDAVIZ_STATIC_DIR = '/tmp/env-static';
    process.env.CDAVIZ_MAX_FILE_SIZE = '52428800';
    process.env.CDAVIZ_ALLOWED_EXT = 'CSV,TSV';

    var result = loadConfig([
        '-p', '9090',
        '-a', '0.0.0.0',
        '-u', '/tmp/cli-uploads',
        '-s', '/tmp/cli-static',
        '-m', '99999999',
        '-e', 'csv,json'
    ]);
    var cfg = result.config;

    test('env CDAVIZ_PORT overrides CLI', function () {
        assert.strictEqual(cfg.port, 7070);
    });

    test('env CDAVIZ_ADDRESS overrides CLI', function () {
        assert.strictEqual(cfg.address, '127.0.0.1');
    });

    test('env CDAVIZ_UPLOAD_DIR overrides CLI', function () {
        assert.strictEqual(cfg.uploadDir, '/tmp/env-uploads');
    });

    test('env CDAVIZ_STATIC_DIR overrides CLI', function () {
        assert.strictEqual(cfg.staticDir, '/tmp/env-static');
    });

    test('env CDAVIZ_MAX_FILE_SIZE overrides CLI', function () {
        assert.strictEqual(cfg.maxFileSize, 52428800);
    });

    test('env CDAVIZ_ALLOWED_EXT overrides CLI and is normalized', function () {
        assert.deepStrictEqual(cfg.allowedExtensions, ['csv', 'tsv']);
    });

    restoreEnv(envSnapshot);
})();

section('Config object consistency (same object used everywhere)');

test('config object has all expected keys', function () {
    var envSnapshot = saveEnv();
    clearEnv();
    var cfg = loadConfig(['--no-verbose']).config;
    var keys = Object.keys(cfg).sort();
    assert.deepStrictEqual(keys, [
        'address', 'allowedExtensions', 'maxFileSize',
        'port', 'staticDir', 'uploadDir', 'verbose'
    ]);
    restoreEnv(envSnapshot);
});

test('config.uploadDir and config.staticDir are absolute paths', function () {
    var envSnapshot = saveEnv();
    clearEnv();
    var cfg = loadConfig(['--no-verbose']).config;
    assert.ok(path.isAbsolute(cfg.uploadDir), 'uploadDir should be absolute');
    assert.ok(path.isAbsolute(cfg.staticDir), 'staticDir should be absolute');
    restoreEnv(envSnapshot);
});

section('runSyncChecks — valid config passes');

test('default config (with real dirs) passes sync checks', function () {
    var envSnapshot = saveEnv();
    clearEnv();
    var cfg = loadConfig(['--no-verbose']).config;
    var errors = runSyncChecks(cfg);
    assert.deepStrictEqual(errors, [],
        'Expected no errors, got: ' + JSON.stringify(errors));
    restoreEnv(envSnapshot);
});

section('runSyncChecks — invalid configs are caught');

test('invalid port detected', function () {
    var cfg = loadConfig(['-p', '0', '--no-verbose']).config;
    var errors = runSyncChecks(cfg);
    assert.ok(errors.length > 0, 'Should have errors for port 0');
    assert.ok(errors.some(function (e) { return e.indexOf('Invalid port') !== -1; }));
});

test('invalid maxFileSize detected', function () {
    var cfg = loadConfig(['-m', '-1', '--no-verbose']).config;
    var errors = runSyncChecks(cfg);
    assert.ok(errors.length > 0, 'Should have errors for negative size');
    assert.ok(errors.some(function (e) { return e.indexOf('Invalid max-file-size') !== -1; }));
});

test('missing static dir detected', function () {
    var cfg = loadConfig(['-s', '/no/such/dir', '--no-verbose']).config;
    var errors = runSyncChecks(cfg);
    assert.ok(errors.some(function (e) {
        return e.indexOf('Static directory does not exist') !== -1;
    }));
});

test('missing upload dir detected with mkdir hint', function () {
    var cfg = loadConfig(['-u', '/no/such/upload', '--no-verbose']).config;
    var errors = runSyncChecks(cfg);
    assert.ok(errors.some(function (e) {
        return e.indexOf('Upload directory does not exist') !== -1
            && e.indexOf('mkdir') !== -1;
    }));
});

test('invalid extension characters detected', function () {
    var cfg = loadConfig(['-e', 'csv,bad ext!', '--no-verbose']).config;
    var errors = runSyncChecks(cfg);
    assert.ok(errors.some(function (e) {
        return e.indexOf('Invalid allowed extension') !== -1;
    }));
});

section('Summary');

console.log('\nResults: ' + passed + ' passed, ' + failed + ' failed');
if (failed > 0) {
    console.log('\nFailures:');
    failures.forEach(function (f) {
        console.log('  - ' + f.name + ': ' + f.error.message);
    });
    process.exit(1);
} else {
    console.log('All tests passed.');
}
