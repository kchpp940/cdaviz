var DataSource = (function() {

    function detectFileType(filename) {
        if (!filename) return 'unknown';
        var m = /\.([^.\\/]+)$/.exec(String(filename).toLowerCase());
        if (!m) return 'unknown';
        var ext = m[1];
        if (ext === 'csv') return 'csv';
        if (ext === 'tsv') return 'tsv';
        if (ext === 'json') return 'json';
        return 'unknown';
    }

    function isAcceptedExtension(filename) {
        return detectFileType(filename) !== 'unknown';
    }

    function parseFromServerResponse(response) {
        if (!response || typeof response !== 'object') {
            return {filename: 'unknown', type: 'unknown', data: [], fields: [], meta: {}, profile: null, error: 'BAD_RESPONSE'};
        }
        var filename = response.filename || 'unknown';
        var fileType = response.type || detectFileType(filename);
        var rows = response.rows || response.data || [];
        if (!Array.isArray(rows)) rows = [];
        var fields = response.fields && response.fields.length > 0
            ? response.fields
            : (rows.length > 0 ? Object.keys(rows[0]) : []);
        var meta = response.meta && typeof response.meta === 'object'
            ? response.meta
            : {rowCount: rows.length, fieldCount: fields.length};
        return {
            filename: filename,
            type: fileType,
            data: rows,
            rows: rows,
            fields: fields,
            meta: meta,
            profile: response.profile || null,
            error: response.error || null
        };
    }

    function parseFromUrl(dataUrl, callback) {
        d3.json(dataUrl, function(error, response) {
            if (error) {
                return callback(null, 'NETWORK');
            }
            var ds = parseFromServerResponse(response);
            callback(ds, null);
        });
    }

    return {
        detectFileType: detectFileType,
        isAcceptedExtension: isAcceptedExtension,
        parseFromServerResponse: parseFromServerResponse,
        parseFromUrl: parseFromUrl
    };
})();
