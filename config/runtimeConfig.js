var path = require('path');

var DEFAULT_ALLOWED_EXTENSIONS = ['csv'];

function defineOptions(parser) {
    return parser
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
        .describe('upload-dir', 'directory where uploaded CSV files are stored')
        .nargs('upload-dir', 1)
        .default('upload-dir', 'public/uploads')
        .alias('u', 'upload-dir')
        .describe('static-dir', 'directory containing static dashboard assets (dashboard HTML/JS)')
        .nargs('static-dir', 1)
        .default('static-dir', 'dashboard')
        .alias('s', 'static-dir')
        .describe('max-file-size', 'maximum file size (in bytes) allowed for uploads')
        .nargs('max-file-size', 1)
        .default('max-file-size', 100 * 1024 * 1024)
        .alias('m', 'max-file-size')
        .describe('allowed-ext', 'comma-separated list of allowed file extensions (e.g. csv,txt)')
        .nargs('allowed-ext', 1)
        .default('allowed-ext', DEFAULT_ALLOWED_EXTENSIONS.join(','))
        .alias('e', 'allowed-ext')
        .help('h')
        .describe('h', 'display help/usage info')
        .alias('h', 'help');
}

function parseAllowedExtensions(raw) {
    return raw.split(',').map(function (s) {
        return s.trim().toLowerCase().replace(/^\./, '');
    }).filter(Boolean);
}

function loadConfig(customArgv) {
    var yargs = require('yargs');
    var parser;
    if (customArgv) {
        parser = yargs(customArgv);
    } else {
        parser = yargs;
    }
    var argv = defineOptions(parser).argv;

    var config = {
        address: process.env.CDAVIZ_ADDRESS || argv.address,
        port: parseInt(process.env.CDAVIZ_PORT || argv.port, 10),
        uploadDir: path.resolve(process.env.CDAVIZ_UPLOAD_DIR || argv['upload-dir']),
        staticDir: path.resolve(process.env.CDAVIZ_STATIC_DIR || argv['static-dir']),
        maxFileSize: parseInt(process.env.CDAVIZ_MAX_FILE_SIZE || argv['max-file-size'], 10),
        allowedExtensions: parseAllowedExtensions(
            process.env.CDAVIZ_ALLOWED_EXT || argv['allowed-ext']
        ),
        verbose: argv.verbose
    };

    return { config: config, argv: argv };
}

module.exports = loadConfig;
module.exports.DEFAULT_ALLOWED_EXTENSIONS = DEFAULT_ALLOWED_EXTENSIONS;
module.exports.parseAllowedExtensions = parseAllowedExtensions;
