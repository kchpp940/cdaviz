#!/usr/bin/env node

var fs = require('fs');
var path = require('path');
var os = require('os');
var dns = require('dns');

//express.js related stuff for web/API server
var express = require('express');
var serveStatic = require('serve-static');
var bodyParser = require('body-parser');
var multer  = require('multer');
var storageService = require('./services/storageService');
var dataSourceService = require('./services/dataSourceService');
var apiResponse = require('./services/apiResponse');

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
app.use('/dashboard', express.static(storageService.getDashboardDir()));

//homepage & other files
app.use(serveStatic(storageService.getDashboardDir(), {'index': ['index.html', 'index.htm', 'default.html', 'default.htm'], 'dotfiles': 'ignore'}));
app.get('/', function (req, res) {
    res.redirect('/dashboard');
});

//expose uploaded files for download
app.use('/downloads', express.static(storageService.getDownloadRouteTarget()));

//### start dashboard public APIs & server methods that generate HTML web content dynamically
var storage = multer.diskStorage({
    destination: function (req, file, cb) {
      cb(null, storageService.getUploadDir());
    },
    filename: function (req, file, cb) {
      cb(null, storageService.buildStoredFilename(file.originalname));
    }
});

function fileFilterFnc (req, file, cb) {
    if (dataSourceService.isAcceptedFile(file.originalname)) {
        cb(null, true);
    } else {
        var ext = path.extname(file.originalname).toLowerCase();
        req.fileValidationError = 'UNSUPPORTED_EXTENSION: ' + ext + '. Accepted: .csv, .tsv, .json';
        cb(null, false);
    }
}
var upload = multer({ storage: storage, fileFilter: fileFilterFnc });

app.get('/api/csv', function (req, res) {
    storageService.listFiles(function(err, items) {
        if (err) {
            res.status(500).send(JSON.stringify(apiResponse.error('Failed to list files: ' + err.message)));
            return;
        }
        var dataFiles = apiResponse.fileList(items, dataSourceService.detectType);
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
    try{
      var rawContent = storageService.readFile(req.params.filename);
      var parsed = dataSourceService.parse(req.params.filename, rawContent);
      res.send(JSON.stringify(parsed));
    }catch(err){
      console.log("Problem reading/sending data file, might be too large filesize?, %s\n",err.message);
      res.send(JSON.stringify({type: 'unknown', fields: [], rows: [], data: [], meta: {}}));
    }
});

app.delete('/api/csv/:filename', function (req, res) {
    try {
        storageService.deleteFile(req.params.filename);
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
