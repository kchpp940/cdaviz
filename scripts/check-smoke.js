#!/usr/bin/env node

var cp = require('child_process');
var http = require('http');
var path = require('path');

var PORT = 18080;
var BASE_URL = 'http://127.0.0.1:' + PORT;
var STARTUP_TIMEOUT_MS = 15000;
var REQUEST_TIMEOUT_MS = 5000;

var serverBin = path.resolve(__dirname, '..', 'cdaviz.js');
var serverProc = null;
var errors = 0;

function cleanup() {
  if (serverProc) {
    try {
      serverProc.kill('SIGTERM');
    } catch (_) {}
    serverProc = null;
  }
}

process.on('exit', cleanup);
process.on('SIGINT', function () { cleanup(); process.exit(1); });
process.on('SIGTERM', function () { cleanup(); process.exit(1); });

console.log('check-smoke: spawning node ' + serverBin + ' -a 127.0.0.1 -p ' + PORT);
serverProc = cp.spawn(
  process.execPath,
  [serverBin, '-a', '127.0.0.1', '-p', String(PORT)],
  { stdio: ['ignore', 'pipe', 'pipe'] }
);

serverProc.on('error', function (err) {
  console.log('SPAWN-ERROR  ' + err.message);
  errors++;
});

serverProc.stderr.on('data', function (chunk) {
  process.stderr.write('[server-stderr] ' + chunk);
});

var started = Date.now();

function tryGet(urlPath, callback) {
  var url = BASE_URL + urlPath;
  var req = http.get(url, { timeout: REQUEST_TIMEOUT_MS }, function (res) {
    var body = '';
    res.on('data', function (c) { body += c.toString(); });
    res.on('end', function () {
      callback(null, { statusCode: res.statusCode, body: body, headers: res.headers });
    });
  });
  req.on('error', function (err) { callback(err); });
  req.on('timeout', function () { req.destroy(); callback(new Error('timeout')); });
}

function waitForReady(callback) {
  var attempt = 0;
  function poll() {
    attempt++;
    tryGet('/api/csv', function (err, result) {
      if (!err && result.statusCode === 200) {
        callback(null);
        return;
      }
      if (Date.now() - started > STARTUP_TIMEOUT_MS) {
        callback(new Error('server did not become ready within ' + STARTUP_TIMEOUT_MS + 'ms'));
        return;
      }
      setTimeout(poll, 300);
    });
  }
  poll();
}

function checkEndpoint(urlPath, opts, callback) {
  tryGet(urlPath, function (err, result) {
    if (err) {
      console.log('  FAIL  ' + urlPath + '  (' + err.message + ')');
      errors++;
      callback();
      return;
    }
    if (opts.expectStatus && result.statusCode !== opts.expectStatus) {
      console.log('  FAIL  ' + urlPath + '  expected status ' + opts.expectStatus + ', got ' + result.statusCode);
      errors++;
      callback();
      return;
    }
    if (opts.contains && result.body.indexOf(opts.contains) === -1) {
      console.log('  FAIL  ' + urlPath + '  response body does not contain "' + opts.contains + '"');
      errors++;
      callback();
      return;
    }
    if (opts.json) {
      try {
        JSON.parse(result.body);
      } catch (e) {
        console.log('  FAIL  ' + urlPath + '  response is not valid JSON');
        errors++;
        callback();
        return;
      }
    }
    console.log('  OK  ' + urlPath + '  (status ' + result.statusCode + ', ' + result.body.length + ' bytes)');
    callback();
  });
}

waitForReady(function (err) {
  if (err) {
    console.log('STARTUP-FAIL  ' + err.message);
    errors++;
    finish();
    return;
  }
  console.log('check-smoke: server is ready, probing endpoints');

  checkEndpoint('/api/csv', { expectStatus: 200, json: true }, function () {
    checkEndpoint('/dashboard/index.htm', { expectStatus: 200, contains: '<html' }, function () {
      checkEndpoint('/dashboard/csv_dashboard.htm', { expectStatus: 200, contains: '<html' }, function () {
        finish();
      });
    });
  });
});

function finish() {
  cleanup();
  if (errors === 0) {
    console.log('check-smoke: OK');
    process.exit(0);
  } else {
    console.log('check-smoke: ' + errors + ' issue(s) found');
    process.exit(1);
  }
}
