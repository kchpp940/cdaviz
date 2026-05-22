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
      cb(null, file.originalname + '_uploaded-at_' + Date.now() + '.csv');
    }
});

/*
function fileFilterFnc (req, file, cb) {
    //if file ends in ".csv", & has commas in the content?
    cb(null, true);
    //else
    cb(null, false);
}
var upload = multer({ storage: storage, fileFilter: fileFilterFnc });
*/
var upload = multer({ storage: storage });

app.get('/api/csv', function (req, res) {
    var fs = require('fs');
    var csvFiles = [];
    var MAX_FILE_SIZE = 100 * 1024 * 1024;
    fs.readdir('public/uploads/', function(err, items) {
        for(var i = 0; i < items.length; i++) {
          var filepath = 'public/uploads/' + items[i];
          var fileSize = 0;
          var tooLarge = false;
          var loadStatus = 'ok';
          var loadError = null;
          try{
            var stats = fs.statSync(filepath);
            fileSize = stats.size;
            tooLarge = fileSize > MAX_FILE_SIZE;
            if(tooLarge){
              loadStatus = 'too_large';
              loadError = {
                error: 'file_too_large',
                message: '文件过大，无法读取',
                fileSize: fileSize,
                maxSize: MAX_FILE_SIZE,
                filename: items[i]
              };
            }else if(fileSize === 0){
              loadStatus = 'empty';
              loadError = {
                error: 'empty_file',
                message: 'CSV文件内容为空',
                filename: items[i]
              };
            }
          }catch(e){
            loadStatus = 'error';
            loadError = {
              error: 'file_not_found',
              message: '文件不存在或无法访问',
              filename: items[i]
            };
          }
          csvFiles.push({
            'filename': items[i],
            'size': fileSize,
            'tooLarge': tooLarge,
            'maxSize': MAX_FILE_SIZE,
            'loadStatus': loadStatus,
            'loadError': loadError
          });
          //if(argv.verbose) console.log(items[i]);
        }
      res.send(JSON.stringify(csvFiles));
    });
});

app.post('/api/csv', upload.single('csvfile'), function (req, res) {
    // req.file is the `csvfile` file
    // req.body will hold the text fields, if there were any
    //var result = {'uploadedFile': req.file.filename};
  	//res.send(JSON.stringify(result));

    /* we do a redirect to force browser client to "refresh" the dashboard
     * upon upload completion to see the new CSV file in the list for selection
     * since we're doing a form POST and not an AJAX call here
     */
    res.redirect('/dashboard/index.htm');
});

app.get('/api/csv/:filename', function (req, res) {
    var fs = require('fs');
    var filepath = "public/uploads/"+req.params.filename;
    var MAX_FILE_SIZE = 100 * 1024 * 1024;
    try{
      var stats = fs.statSync(filepath);
      var fileSizeInBytes = stats["size"];
      if(fileSizeInBytes > MAX_FILE_SIZE){
        console.log("CSV file too large: %s bytes, filename: %s", fileSizeInBytes, req.params.filename);
        res.status(413).json({
          error: 'file_too_large',
          message: '文件过大，无法读取',
          fileSize: fileSizeInBytes,
          maxSize: MAX_FILE_SIZE,
          filename: req.params.filename
        });
        return;
      }
      var csvData = fs.readFileSync(filepath, 'utf8');
      if(!csvData || csvData.trim() === ''){
        res.status(422).json({
          error: 'empty_file',
          message: 'CSV文件内容为空',
          filename: req.params.filename
        });
        return;
      }
      res.send(csvData);
    }catch(err){
      console.log("Problem reading/sending CSV: %s, filename: %s\n", err.message, req.params.filename);
      var errorType = 'read_error';
      var errorMessage = '文件读取失败';
      var statusCode = 500;
      if(err.code === 'ENOENT'){
        errorType = 'file_not_found';
        errorMessage = '文件不存在';
        statusCode = 404;
      }else if(err.message.indexOf('memory') !== -1 || err.message.indexOf('heap') !== -1){
        errorType = 'memory_error';
        errorMessage = '内存不足，无法读取大文件';
        statusCode = 507;
      }
      res.status(statusCode).json({
        error: errorType,
        message: errorMessage,
        details: err.message,
        filename: req.params.filename
      });
    }
    //*/
    //for large files ~ 300+ MB, use these methods?
    //see http://stackoverflow.com/questions/40166844/filesize-limit-in-reading-files-with-node-js-and-serving-output-as-http-response
    /*
    //var stats = fs.statSync(filepath);
    //var fileSizeInBytes = stats["size"];
    //res.setHeader('Content-Length', fileSizeInBytes);
    //res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    const readable = fs.createReadStream("public/uploads/" + req.params.filename);
    readable.on('data', function(chunk){
      res.write(chunk);
    });
    readable.on('end', function(){
      res.end();
    });
    */
    /*
    var filepath = "public/uploads/"+req.params.filename;
    var stats = fs.statSync(filepath);
    var fileSizeInBytes = stats["size"];
    res.setHeader('Content-Length', fileSizeInBytes);
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    var stream = fs.createReadStream(filepath);
    stream.pipe(res);
    */
});

app.delete('/api/csv/:filename', function (req, res) {
    var fs = require('fs');
    fs.unlinkSync("public/uploads/"+req.params.filename);
    res.send("[]");
    /* up to the browser client / dashboard to do the refresh to show
     * updated list of CSV files after deletion
     */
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
