var path = require('path');

var ACCEPTED_EXTS = {'.csv': 'csv', '.tsv': 'tsv', '.json': 'json'};

function detectType(filename) {
    var ext = path.extname(filename).toLowerCase();
    return ACCEPTED_EXTS[ext] || 'unknown';
}

function isAccepted(filename) {
    return detectType(filename) !== 'unknown';
}

function isAcceptedFile(filename) {
    return isAccepted(filename);
}

function splitLine(line, delimiter) {
    var result = [];
    var current = '';
    var inQuotes = false;
    for (var i = 0; i < line.length; i++) {
        var ch = line[i];
        if (inQuotes) {
            if (ch === '"' && line[i + 1] === '"') { current += '"'; i++; }
            else if (ch === '"') { inQuotes = false; }
            else { current += ch; }
        } else {
            if (ch === '"') { inQuotes = true; }
            else if (ch === delimiter) { result.push(current); current = ''; }
            else { current += ch; }
        }
    }
    result.push(current);
    return result;
}

function parseDelimited(text, delimiter) {
    var lines = text.split(/\r?\n/).filter(function(l) { return l.length > 0; });
    if (lines.length === 0) return {rows: [], fields: []};
    var headers = splitLine(lines[0], delimiter);
    if (headers.length === 0 || (headers.length === 1 && headers[0] === '')) {
        return {rows: [], fields: []};
    }
    var rows = [];
    for (var i = 1; i < lines.length; i++) {
        var values = splitLine(lines[i], delimiter);
        var row = {};
        for (var j = 0; j < headers.length; j++) {
            row[headers[j]] = values[j] !== undefined ? values[j] : '';
        }
        rows.push(row);
    }
    return {rows: rows, fields: headers};
}

function isFlatObject(obj) {
    if (obj === null || typeof obj !== 'object' || Array.isArray(obj)) return false;
    for (var k in obj) {
        if (!Object.prototype.hasOwnProperty.call(obj, k)) continue;
        if (obj[k] !== null && typeof obj[k] === 'object') return false;
    }
    return true;
}

function parseJson(text) {
    var parsed;
    try { parsed = JSON.parse(text); } catch (e) { return {rows: [], fields: []}; }
    var rows = null;
    if (Array.isArray(parsed)) { rows = parsed; }
    else if (parsed && typeof parsed === 'object') {
        for (var k in parsed) {
            if (!Object.prototype.hasOwnProperty.call(parsed, k)) continue;
            if (Array.isArray(parsed[k])) { rows = parsed[k]; break; }
        }
        if (rows == null) rows = [parsed];
    } else { return {rows: [], fields: []}; }
    if (!Array.isArray(rows)) return {rows: [], fields: []};
    for (var i = 0; i < rows.length; i++) {
        if (!isFlatObject(rows[i])) return {rows: [], fields: []};
    }
    var fieldSet = {}, fields = [];
    for (var i = 0; i < rows.length; i++) {
        for (var f in rows[i]) {
            if (!Object.prototype.hasOwnProperty.call(rows[i], f)) continue;
            if (!(f in fieldSet)) { fieldSet[f] = true; fields.push(f); }
        }
    }
    for (var i = 0; i < rows.length; i++) {
        for (var j = 0; j < fields.length; j++) {
            if (!(fields[j] in rows[i])) rows[i][fields[j]] = '';
        }
    }
    return {rows: rows, fields: fields};
}

function parse(filename, rawContent) {
    var type = detectType(filename);
    var parsed;
    if (type === 'csv') parsed = parseDelimited(rawContent, ',');
    else if (type === 'tsv') parsed = parseDelimited(rawContent, '\t');
    else if (type === 'json') parsed = parseJson(rawContent);
    else parsed = {rows: [], fields: []};
    return {
        type: type,
        fields: parsed.fields,
        rows: parsed.rows,
        data: parsed.rows,
        meta: {rowCount: parsed.rows.length, fieldCount: parsed.fields.length}
    };
}

module.exports = {
    detectType: detectType,
    isAccepted: isAccepted,
    isAcceptedFile: isAcceptedFile,
    parse: parse,
    ACCEPTED_EXTS: ACCEPTED_EXTS
};
