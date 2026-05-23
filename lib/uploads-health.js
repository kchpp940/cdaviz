var fs = require('fs');
var path = require('path');
var uploadsManager = require('./uploads-manager');

var MAX_PEEK = 64 * 1024;

function humanSize(bytes) {
    if (bytes === 0) return '0 B';
    var units = ['B', 'KB', 'MB', 'GB', 'TB'];
    var i = Math.floor(Math.log(bytes) / Math.log(1024));
    i = Math.min(i, units.length - 1);
    return (bytes / Math.pow(1024, i)).toFixed(i === 0 ? 0 : 2) + ' ' + units[i];
}

function getExtension(name) {
    var dot = name.lastIndexOf('.');
    if (dot === -1 || dot === name.length - 1) return '';
    return name.slice(dot + 1).toLowerCase();
}

function peekHeaderFields(fullPath) {
    var fd;
    try {
        fd = fs.openSync(fullPath, 'r');
        var buf = Buffer.alloc(MAX_PEEK);
        var n = fs.readSync(fd, buf, 0, MAX_PEEK, 0);
        fs.closeSync(fd);
        var head = buf.slice(0, n).toString('utf8');
        var m = head.match(/^([^\r\n]*)(\r?\n)?([\s\S]*)$/);
        var headerLine = (m ? m[1] : head).replace(/^\uFEFF/, '').replace(/\s+$/, '');
        if (headerLine.length === 0) {
            return { fieldCount: 0, sampleRowCount: 0, parseError: 'empty-header' };
        }
        var fieldCount = headerLine.split(',').length;
        var sampleRowCount = 0;
        if (m && m[2]) {
            var tail = (m[3] || '').replace(/\r?\n$/, '');
            if (tail.length > 0) {
                sampleRowCount = tail.split(/\r?\n/).filter(function (r) { return r.length > 0; }).length;
            }
        }
        return { fieldCount: fieldCount, sampleRowCount: sampleRowCount, parseError: null };
    } catch (e) {
        if (fd !== undefined) { try { fs.closeSync(fd); } catch (_) {} }
        return {
            fieldCount: 0,
            sampleRowCount: 0,
            parseError: 'read-error:' + (e && e.code ? e.code : 'unknown')
        };
    }
}

function buildStatus(file) {
    var issues = file.issues || [];
    if (issues.length === 0) return 'ok';
    var hard = ['unreadable', 'empty', 'stat-failed'];
    for (var i = 0; i < issues.length; i++) {
        var iss = issues[i];
        for (var j = 0; j < hard.length; j++) {
            if (iss === hard[j] || iss.indexOf('read-error:') === 0 || iss.indexOf('stat-failed:') === 0) {
                return 'bad';
            }
        }
    }
    return 'warn';
}

function scanFile(uploadDir, name) {
    var fullPath = path.join(uploadDir, name);
    var kind = uploadsManager.classify(name);
    var base = {
        filename: name,
        kind: kind,
        extension: getExtension(name),
        sizeBytes: 0,
        sizeHuman: '0 B',
        readable: false,
        empty: false,
        fieldCount: null,
        sampleRowCount: null,
        parseError: null,
        issues: []
    };

    if (kind === 'metadata') {
        var stat;
        try {
            stat = fs.statSync(fullPath);
        } catch (e) {
            base.issues.push('stat-failed:' + (e && e.code ? e.code : 'unknown'));
            base.status = 'skip';
            return base;
        }
        base.sizeBytes = stat.size;
        base.sizeHuman = humanSize(stat.size);
        base.readable = true;
        try {
            fs.accessSync(fullPath, fs.R_OK);
        } catch (_) {
            base.readable = false;
        }
        base.status = 'skip';
        return base;
    }

    var stat;
    try {
        stat = fs.statSync(fullPath);
    } catch (e) {
        base.issues.push('stat-failed:' + (e && e.code ? e.code : 'unknown'));
        base.status = buildStatus(base);
        return base;
    }
    if (!stat.isFile()) {
        base._skip = true;
        base.status = 'skip';
        return base;
    }

    base.sizeBytes = stat.size;
    base.sizeHuman = humanSize(stat.size);
    base.empty = stat.size === 0;

    try {
        fs.accessSync(fullPath, fs.R_OK);
        base.readable = true;
    } catch (_) {
        base.readable = false;
    }

    var isCsv = uploadsManager.isCsv(kind);
    if (!isCsv) {
        base.issues.push('extension-not-csv');
    }
    if (!base.readable) base.issues.push('unreadable');
    if (base.empty) base.issues.push('empty');

    if (isCsv && base.readable && !base.empty) {
        var parse = peekHeaderFields(fullPath);
        base.fieldCount = parse.fieldCount;
        base.sampleRowCount = parse.sampleRowCount;
        if (parse.parseError) {
            base.parseError = parse.parseError;
            base.issues.push(parse.parseError);
        } else if (parse.fieldCount === 0) {
            base.parseError = 'no-fields-detected';
            base.issues.push(base.parseError);
        } else if (parse.fieldCount === 1) {
            base.parseError = 'single-column-maybe-not-csv';
            base.issues.push(base.parseError);
        }
    }

    base.status = buildStatus(base);
    return base;
}

function scan(uploadDir) {
    var start = Date.now();
    var files = [];
    var error = null;
    try {
        files = fs.readdirSync(uploadDir);
    } catch (e) {
        error = 'unable-to-read-directory: ' + (e && e.code ? e.code : e.message);
    }

    var csvFiles = [];
    var metadataFiles = [];
    var orphans = [];

    var summary = {
        totalFiles: 0,
        csvFiles: 0,
        uploadFiles: 0,
        sampleFiles: 0,
        nonCsvFiles: 0,
        metadataFiles: 0,
        orphanFiles: 0,
        totalBytes: 0,
        totalBytesHuman: '0 B',
        emptyFiles: 0,
        unreadableFiles: 0,
        badFiles: 0,
        warnFiles: 0,
        okFiles: 0
    };

    if (!error) {
        files.forEach(function (name) {
            var f = scanFile(uploadDir, name);
            if (f._skip) return;

            summary.totalFiles++;

            if (f.kind === 'metadata') {
                summary.metadataFiles++;
                metadataFiles.push(f);
                return;
            }

            if (f.kind === 'orphan') {
                summary.orphanFiles++;
                summary.nonCsvFiles++;
                orphans.push(f);
                return;
            }

            summary.csvFiles++;
            if (f.kind === 'upload') summary.uploadFiles++;
            else summary.sampleFiles++;
            summary.totalBytes += f.sizeBytes || 0;
            if (f.status === 'ok') summary.okFiles++;
            else if (f.status === 'warn') summary.warnFiles++;
            else if (f.status === 'bad') summary.badFiles++;
            if (f.empty) summary.emptyFiles++;
            if (!f.readable) summary.unreadableFiles++;
            csvFiles.push(f);
        });
    }
    summary.totalBytesHuman = humanSize(summary.totalBytes);

    var byName = function (a, b) {
        if (a.filename < b.filename) return -1;
        if (a.filename > b.filename) return 1;
        return 0;
    };
    csvFiles.sort(byName);
    metadataFiles.sort(byName);
    orphans.sort(byName);

    return {
        directory: path.resolve(uploadDir),
        generatedAt: new Date().toISOString(),
        elapsedMs: Date.now() - start,
        error: error,
        summary: summary,
        files: csvFiles,
        metadataFiles: metadataFiles,
        orphans: orphans
    };
}

function log(report, verbose) {
    var s = report.summary;
    console.log('\n[health] CSV uploads check @ %s (%dms)', report.generatedAt, report.elapsedMs);
    if (report.error) {
        console.log('[health]   directory: %s  ERROR: %s', report.directory, report.error);
        return;
    }
    console.log('[health]   directory: %s', report.directory);
    console.log('[health]   total: %d | csv: %d (samples: %d, uploads: %d) | metadata: %d | orphans: %d',
        s.totalFiles, s.csvFiles, s.sampleFiles, s.uploadFiles, s.metadataFiles, s.orphanFiles);
    console.log('[health]   csv status: ok: %d | warn: %d | bad: %d | empty: %d | unreadable: %d',
        s.okFiles, s.warnFiles, s.badFiles, s.emptyFiles, s.unreadableFiles);
    console.log('[health]   total size: %s', s.totalBytesHuman);

    report.files.forEach(function (f) {
        var tag = f.status === 'ok' ? 'OK  ' : f.status === 'warn' ? 'WARN' : 'BAD ';
        if (f.status === 'ok' && !verbose) return;
        var extras = [];
        if (f.fieldCount != null) extras.push('fields=' + f.fieldCount);
        if (f.sampleRowCount != null) extras.push('rows(sample)=' + f.sampleRowCount);
        if (f.parseError) extras.push('parseError=' + f.parseError);
        var issues = (f.issues && f.issues.length) ? 'issues=[' + f.issues.join(',') + ']' : '';
        console.log('[health]   %s  %s size=%s kind=%s readable=%s empty=%s %s %s',
            tag, f.filename, f.sizeHuman, f.kind,
            f.readable, f.empty, extras.join(' '), issues);
    });

    report.metadataFiles.forEach(function (f) {
        console.log('[health]   META %s size=%s', f.filename, f.sizeHuman);
    });

    report.orphans.forEach(function (f) {
        console.log('[health]   ORPH %s size=%s ext=%s', f.filename, f.sizeHuman, f.extension || '-');
    });
}

module.exports = {
    scan: scan,
    scanFile: scanFile,
    log: log
};
