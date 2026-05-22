var fs = require('fs');
var path = require('path');
var crypto = require('crypto');

var UPLOADS_DIR = path.join(__dirname, '..', 'public', 'uploads');
var CACHE_DIR = path.join(__dirname, '..', '.cache');
var profileCache = {};
var fileInfoCache = {};
var fileHashCache = {};

function ensureCacheDir() {
    if(!fs.existsSync(CACHE_DIR)) {
        fs.mkdirSync(CACHE_DIR, { recursive: true });
    }
}

function getFileHash(filePath) {
    try {
        var stats = fs.statSync(filePath);
        var content = stats.size + '_' + stats.mtime.getTime();
        return crypto.createHash('md5').update(content).digest('hex');
    } catch(e) {
        return null;
    }
}

function isCacheValid(filename) {
    var filePath = path.join(UPLOADS_DIR, filename);
    var currentHash = getFileHash(filePath);
    if(!currentHash) return false;
    if(fileHashCache[filename] !== currentHash) {
        fileHashCache[filename] = currentHash;
        return false;
    }
    return true;
}

function parseCsvLine(line) {
    var result = [];
    var current = '';
    var inQuotes = false;
    for(var i = 0; i < line.length; i++) {
        var ch = line[i];
        if(ch === '"') {
            if(inQuotes && i + 1 < line.length && line[i + 1] === '"') {
                current += '"';
                i++;
            } else {
                inQuotes = !inQuotes;
            }
        } else if(ch === ',' && !inQuotes) {
            result.push(current.trim());
            current = '';
        } else {
            current += ch;
        }
    }
    result.push(current.trim());
    return result;
}

function detectDataType(values) {
    if(values.length === 0) return 'unknown';
    var numericCount = 0;
    var dateCount = 0;
    var booleanCount = 0;
    var sampleSize = Math.min(values.length, 100);
    for(var i = 0; i < sampleSize; i++) {
        var val = values[i];
        if(!isNaN(parseFloat(val)) && isFinite(val)) {
            numericCount++;
        } else if(!isNaN(new Date(val).getTime())) {
            dateCount++;
        } else if(val === 'true' || val === 'false' || val === '0' || val === '1' || val === 'yes' || val === 'no') {
            booleanCount++;
        }
    }
    if(numericCount / sampleSize > 0.9) return 'numeric';
    if(dateCount / sampleSize > 0.9) return 'date';
    if(booleanCount / sampleSize > 0.9) return 'boolean';
    return 'string';
}

function getFileInfo(filename) {
    var filePath = path.join(UPLOADS_DIR, filename);
    return new Promise(function(resolve) {
        fs.stat(filePath, function(statErr, stats) {
            if(statErr) {
                resolve({
                    filename: filename,
                    size: 0,
                    rowCount: null,
                    columnCount: null,
                    lastModified: null
                });
                return;
            }
            var fileInfo = {
                filename: filename,
                size: stats.size,
                rowCount: null,
                columnCount: null,
                lastModified: stats.mtime
            };
            try {
                var content = fs.readFileSync(filePath, 'utf8');
                var lines = content.split('\n').filter(function(l) { return l.trim() !== ''; });
                fileInfo.rowCount = lines.length > 0 ? lines.length - 1 : 0;
                if(lines.length > 0) {
                    var columns = parseCsvLine(lines[0]);
                    fileInfo.columnCount = columns.length;
                }
            } catch(e) {}
            fileInfoCache[filename] = fileInfo;
            resolve(fileInfo);
        });
    });
}

function getAllFilesInfo() {
    return new Promise(function(resolve, reject) {
        fs.readdir(UPLOADS_DIR, function(err, items) {
            if(err) {
                reject(err);
                return;
            }
            var promises = items.map(function(item) {
                return getFileInfo(item);
            });
            Promise.all(promises).then(resolve).catch(reject);
        });
    });
}

function computeRecommendations(columnProfiles, vizTypes) {
    var recommendations = {};
    vizTypes.forEach(function(vizType) {
        recommendations[vizType] = {};
        columnProfiles.forEach(function(col) {
            recommendations[vizType][col.name] = {
                dataField: getRecommendation(col, vizType, 'dataField'),
                tsField: getRecommendation(col, vizType, 'tsField'),
                xField: getRecommendation(col, vizType, 'xField')
            };
        });
    });
    return recommendations;
}

function generateProfile(filename) {
    var filePath = path.join(UPLOADS_DIR, filename);
    return new Promise(function(resolve, reject) {
        fs.readFile(filePath, 'utf8', function(err, csvContent) {
            if(err) {
                reject(err);
                return;
            }
            var lines = csvContent.split('\n').filter(function(l) { return l.trim() !== ''; });
            if(lines.length === 0) {
                resolve({ error: "Empty file" });
                return;
            }
            var headers = parseCsvLine(lines[0]);
            var dataRows = lines.slice(1).map(function(line) {
                return parseCsvLine(line);
            });
            var totalRows = dataRows.length;
            var columnProfiles = headers.map(function(header, colIndex) {
                var values = dataRows.map(function(row) {
                    return row[colIndex] !== undefined ? row[colIndex] : null;
                });
                var nonEmptyValues = values.filter(function(v) {
                    return v !== null && v !== '';
                });
                var missingCount = totalRows - nonEmptyValues.length;
                var uniqueValues = [];
                var seen = {};
                nonEmptyValues.forEach(function(v) {
                    if(!seen[v]) {
                        seen[v] = true;
                        uniqueValues.push(v);
                    }
                });
                var dataType = detectDataType(nonEmptyValues);
                var profile = {
                    name: header,
                    dataType: dataType,
                    missingCount: missingCount,
                    missingPercentage: totalRows > 0 ? (missingCount / totalRows * 100).toFixed(2) : 0,
                    uniqueCount: uniqueValues.length,
                    uniquePercentage: totalRows > 0 ? (uniqueValues.length / totalRows * 100).toFixed(2) : 0,
                    totalRows: totalRows,
                    sampleValues: nonEmptyValues.slice(0, 5)
                };
                if(dataType === 'numeric') {
                    var numericValues = nonEmptyValues.map(parseFloat).filter(function(v) { return !isNaN(v); });
                    if(numericValues.length > 0) {
                        profile.min = Math.min.apply(null, numericValues);
                        profile.max = Math.max.apply(null, numericValues);
                        var sum = numericValues.reduce(function(a, b) { return a + b; }, 0);
                        profile.mean = (sum / numericValues.length).toFixed(4);
                    }
                }
                if(dataType === 'date') {
                    var dateValues = nonEmptyValues.map(function(v) { return new Date(v).getTime(); }).filter(function(v) { return !isNaN(v); });
                    if(dateValues.length > 0) {
                        profile.minDate = new Date(Math.min.apply(null, dateValues)).toISOString();
                        profile.maxDate = new Date(Math.max.apply(null, dateValues)).toISOString();
                    }
                }
                if(uniqueValues.length <= 20) {
                    profile.uniqueValues = uniqueValues;
                }
                return profile;
            });
            var recommendations = computeRecommendations(columnProfiles, ['timeseries', 'histogram', 'trendplot', 'table']);
            fs.stat(filePath, function(statErr, stats) {
                var result = {
                    filename: filename,
                    fileSize: statErr ? 0 : stats.size,
                    fileHash: getFileHash(filePath),
                    totalRows: totalRows,
                    totalColumns: headers.length,
                    columns: columnProfiles,
                    recommendations: recommendations
                };
                fileHashCache[filename] = result.fileHash;
                profileCache[filename] = result;
                ensureCacheDir();
                var cacheFile = path.join(CACHE_DIR, filename + '.profile.json');
                fs.writeFile(cacheFile, JSON.stringify(result), function() {});
                resolve(result);
            });
        });
    });
}

function getProfile(filename) {
    var cacheFile = path.join(CACHE_DIR, filename + '.profile.json');
    return new Promise(function(resolve) {
        if(profileCache[filename] && isCacheValid(filename)) {
            resolve(profileCache[filename]);
            return;
        }
        if(!isCacheValid(filename)) {
            invalidateCache(filename);
        }
        fs.readFile(cacheFile, 'utf8', function(err, data) {
            if(!err && data) {
                try {
                    var cached = JSON.parse(data);
                    if(cached.fileHash === getFileHash(path.join(UPLOADS_DIR, filename))) {
                        profileCache[filename] = cached;
                        resolve(cached);
                        return;
                    }
                } catch(e) {}
            }
            generateProfile(filename).then(resolve).catch(function(err) {
                resolve({ error: err.message });
            });
        });
    });
}

function invalidateCache(filename) {
    delete profileCache[filename];
    delete fileInfoCache[filename];
    delete fileHashCache[filename];
    var cacheFile = path.join(CACHE_DIR, filename + '.profile.json');
    if(fs.existsSync(cacheFile)) {
        try {
            fs.unlinkSync(cacheFile);
        } catch(e) {}
    }
}

function invalidateAllCache() {
    Object.keys(profileCache).forEach(function(key) {
        invalidateCache(key);
    });
}

var RECOMMENDATION_RULES = {
    timeseries: {
        tsField: [
            { condition: function(col) { return col.dataType === 'date'; }, type: 'good', text: 'Good timestamp field (date type detected)' },
            { condition: function(col) { return col.dataType === 'numeric' && col.uniqueCount > col.totalRows * 0.5; }, type: 'warn', text: 'Numeric field with high cardinality - may work as timestamp' },
            { condition: function(col) { return col.dataType === 'string'; }, type: 'bad', text: 'String field is not suitable for timestamp' }
        ],
        dataField: [
            { condition: function(col) { return col.dataType === 'numeric'; }, type: 'good', text: 'Good for time series (numeric type)' },
            { condition: function(col) { return parseFloat(col.missingPercentage) > 30; }, type: 'warn', text: 'High missing values may affect visualization' }
        ]
    },
    histogram: {
        dataField: [
            { condition: function(col) { return col.dataType === 'numeric' && parseFloat(col.missingPercentage) <= 50; }, type: 'good', text: 'Good for histogram (numeric type)' },
            { condition: function(col) { return col.dataType === 'numeric' && parseFloat(col.missingPercentage) > 50; }, type: 'bad', text: 'Too many missing values' },
            { condition: function(col) { return col.dataType !== 'numeric'; }, type: 'bad', text: 'Not numeric - histogram requires numbers' }
        ]
    },
    trendplot: {
        xField: [
            { condition: function(col) { return col.dataType === 'date'; }, type: 'good', text: 'Good x-axis field (date type)' },
            { condition: function(col) { return col.dataType === 'numeric' && col.uniqueCount > col.totalRows * 0.5; }, type: 'warn', text: 'Numeric field may work as x-axis' },
            { condition: function(col) { return col.dataType === 'string'; }, type: 'bad', text: 'String field not suitable for x-axis' }
        ],
        dataField: [
            { condition: function(col) { return col.dataType === 'numeric' && parseFloat(col.missingPercentage) <= 30; }, type: 'good', text: 'Good for trend plot (numeric type)' },
            { condition: function(col) { return col.dataType === 'numeric' && parseFloat(col.missingPercentage) > 30; }, type: 'warn', text: 'High missing values may affect trend analysis' },
            { condition: function(col) { return col.dataType !== 'numeric'; }, type: 'warn', text: 'Non-numeric field may not work well for trend' }
        ]
    },
    table: {
        dataField: [
            { condition: function(col) { return parseFloat(col.missingPercentage) <= 50; }, type: 'good', text: 'Suitable for table display' },
            { condition: function(col) { return parseFloat(col.missingPercentage) > 50; }, type: 'warn', text: 'High missing values' }
        ]
    }
};

function getRecommendation(col, vizType, fieldRole) {
    var rules = RECOMMENDATION_RULES[vizType];
    if(!rules) return null;
    var fieldRules = rules[fieldRole] || rules.dataField;
    if(!fieldRules) return null;
    for(var i = 0; i < fieldRules.length; i++) {
        if(fieldRules[i].condition(col)) {
            return { type: fieldRules[i].type, text: fieldRules[i].text };
        }
    }
    return null;
}

module.exports = {
    getFileInfo: getFileInfo,
    getAllFilesInfo: getAllFilesInfo,
    getProfile: getProfile,
    generateProfile: generateProfile,
    invalidateCache: invalidateCache,
    invalidateAllCache: invalidateAllCache,
    getRecommendation: getRecommendation,
    RECOMMENDATION_RULES: RECOMMENDATION_RULES,
    parseCsvLine: parseCsvLine,
    detectDataType: detectDataType
};
