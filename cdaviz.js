#!/usr/bin/env node

var fs = require('fs');
var path = require('path');
var os = require('os');
var dns = require('dns');

//express.js related stuff for web/API server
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
app.use(bodyParser.json()); // for parsing application/json

//app.use(bodyParser.urlencoded({ extended: true })); // for parsing application/x-www-form-urlencoded

//serve client side dashboard pages that make AJAX calls to this server
app.use('/dashboard', express.static(__dirname + '/dashboard'));

//homepage & other files
app.use(serveStatic('dashboard', {'index': ['index.html', 'index.htm', 'default.html', 'default.htm'], 'dotfiles': 'ignore'}));
app.get('/', function (req, res) {
    res.redirect('/dashboard');
});

//expose uploaded files for download
app.use('/downloads', express.static(__dirname + '/public/uploads'));

//### start dashboard public APIs & server methods that generate HTML web content dynamically
var multer  = require('multer');
var storage = multer.diskStorage({
    destination: function (req, file, cb) {
      cb(null, 'public/uploads/');
    },
    filename: function (req, file, cb) {
      var ext = path.extname(file.originalname);
      cb(null, file.originalname + '_uploaded-at_' + Date.now() + ext);
    }
});

var ACCEPTED_EXTS = {'.csv': 'csv', '.tsv': 'tsv', '.json': 'json'};

function fileFilterFnc (req, file, cb) {
    var ext = path.extname(file.originalname).toLowerCase();
    if (ACCEPTED_EXTS[ext]) {
        cb(null, true);
    } else {
        req.fileValidationError = 'UNSUPPORTED_EXTENSION: ' + ext + '. Accepted: .csv, .tsv, .json';
        cb(null, false);
    }
}
var upload = multer({ storage: storage, fileFilter: fileFilterFnc });

var DataSourceParser = (function() {

    function detectType(filename) {
        var ext = path.extname(filename).toLowerCase();
        return ACCEPTED_EXTS[ext] || 'unknown';
    }

    function isAccepted(filename) {
        return detectType(filename) !== 'unknown';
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

    return {
        detectType: detectType,
        isAccepted: isAccepted,
        parse: parse
    };
})();

app.get('/api/csv', function (req, res) {
    var fs = require('fs');
    var dataFiles = [];
    fs.readdir('public/uploads/', function(err, items) {
        for(var i = 0; i < items.length; i++) {
          var fileType = DataSourceParser.detectType(items[i]);
          dataFiles.push({'filename': items[i], 'type': fileType});
        }
      res.send(JSON.stringify(dataFiles));
    });
});

app.post('/api/csv', upload.single('csvfile'), function (req, res) {
    if (req.fileValidationError) {
        res.status(400).send(req.fileValidationError);
        return;
    }
    if (!req.file) {
        res.status(400).send('No file uploaded or file rejected by server. Accepted: .csv, .tsv, .json');
        return;
    }
    res.redirect('/dashboard/index.htm');
});

app.get('/api/csv/:filename', function (req, res) {
    var fs = require('fs');
    try{
      var rawContent = fs.readFileSync("public/uploads/"+req.params.filename, 'utf8');
      var parsed = DataSourceParser.parse(req.params.filename, rawContent);
      res.send(JSON.stringify(parsed));
    }catch(err){
      console.log("Problem reading/sending data file, might be too large filesize?, %s\n",err.message);
      res.send(JSON.stringify({type: 'unknown', fields: [], rows: [], data: [], meta: {}}));
    }
});

app.delete('/api/csv/:filename', function (req, res) {
    var fs = require('fs');
    try {
        fs.unlinkSync("public/uploads/"+req.params.filename);
        res.send("[]");
    } catch(err) {
        res.status(500).send('Failed to delete file: ' + err.message);
    }
});
//### end APIs

//finally server startup & shutdown procedures
process.on('SIGINT', function() {
    console.log("Attempting graceful shutdown...");
    process.exit();
});

//get app & versioning info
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
        //no need to log anything here?
        //console.log(err);
    }
}
