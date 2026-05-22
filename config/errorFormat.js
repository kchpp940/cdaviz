var BAR = '\n' + '='.repeat(60) + '\n';

function printFatal(message) {
    console.error(BAR + '[FATAL] ' + message + BAR);
}

function printFatalList(messages) {
    console.error(BAR + '[FATAL] Server failed to start due to the following problem(s):');
    messages.forEach(function (msg, i) {
        console.error('  %d. %s', i + 1, msg);
    });
    console.error(BAR);
}

function printError(message) {
    console.error('[ERROR] ' + message);
}

function printInfo(message) {
    if (process.env.CDAVIZ_VERBOSE) console.log('[INFO] ' + message);
}

module.exports = {
    printFatal: printFatal,
    printFatalList: printFatalList,
    printError: printError,
    printInfo: printInfo
};
