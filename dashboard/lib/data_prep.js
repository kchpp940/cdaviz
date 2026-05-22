var DataPrep = (function() {

  function _isValidNumber(v) {
    if (v === null || v === undefined) return false;
    if (typeof v === 'number') return !isNaN(v);
    if (typeof v === 'string') {
      var trimmed = v.trim();
      if (trimmed === '') return false;
      return !isNaN(+trimmed);
    }
    return !isNaN(+v);
  }

  function _isMissing(v) {
    if (v === null || v === undefined) return true;
    if (typeof v === 'string' && v.trim() === '') return true;
    return false;
  }

  function _toNumber(v) {
    if (typeof v === 'number') return v;
    var n = +v;
    return isNaN(n) ? null : n;
  }

  function _parseTime(value, tsFormat) {
    if (value instanceof Date) return { date: value, failed: false };
    if (_isMissing(value)) return { date: null, failed: true };
    try {
      if (!_isValidNumber(value) || (tsFormat !== 'seconds' && tsFormat !== 'ms')) {
        var tsFormatToUse = "%Y-%m-%dT%H:%M:%S.%LZ";
        if (tsFormat && tsFormat !== "") {
          tsFormatToUse = tsFormat;
        }
        var parseDate = d3.time.format.utc(tsFormatToUse).parse;
        var parsed = parseDate(value);
        if (parsed === null || isNaN(parsed.getTime())) {
          return { date: null, failed: true };
        }
        return { date: parsed, failed: false };
      }
      var d;
      switch (tsFormat) {
      case "seconds":
        d = new Date(+value * 1000);
        break;
      case "ms":
        d = new Date(+value);
        break;
      default:
        var tsFormatToUse = "%Y-%m-%dT%H:%M:%S.%LZ";
        if (tsFormat && tsFormat !== "") {
          tsFormatToUse = tsFormat;
        }
        var parseDate = d3.time.format.utc(tsFormatToUse).parse;
        d = parseDate(value);
      }
      if (d === null || isNaN(d.getTime())) {
        return { date: null, failed: true };
      }
      return { date: d, failed: false };
    } catch (e) {
      return { date: null, failed: true };
    }
  }

  function _emptyFieldStats() {
    return { missing: 0, invalid: 0, parseFail: 0, total: 0 };
  }

  function _makeStats(total, valid, fields, warningMessage) {
    return {
      totalCount: total,
      validCount: valid,
      invalidCount: total - valid,
      hasData: valid > 0,
      fields: fields,
      warning: valid === 0 ? (warningMessage || "No valid data rows after cleaning.") : null
    };
  }

  function formatStatsMessage(stats) {
    if (!stats) return '';
    if (stats.hasData) {
      if (stats.invalidCount === 0) {
        return stats.validCount + ' rows loaded, all data valid.';
      }
      var msg = stats.validCount + ' rows loaded; ' + stats.invalidCount + ' rows filtered (';
      var parts = [];
      for (var f in stats.fields) {
        var fs = stats.fields[f];
        var fieldParts = [];
        if (fs.missing > 0) fieldParts.push(fs.missing + ' missing');
        if (fs.invalid > 0) fieldParts.push(fs.invalid + ' invalid');
        if (fs.parseFail > 0) fieldParts.push(fs.parseFail + ' parse-fail');
        if (fieldParts.length > 0) parts.push('"' + f + '": ' + fieldParts.join(', '));
      }
      if (parts.length > 0) msg += parts.join('; ') + ')';
      else msg += 'see per-field counts)';
      return msg;
    }
    var bad = [];
    for (var f in stats.fields) {
      var fs = stats.fields[f];
      if (fs.missing > 0 || fs.invalid > 0 || fs.parseFail > 0) {
        var b = [];
        if (fs.missing > 0) b.push(fs.missing + ' missing');
        if (fs.invalid > 0) b.push(fs.invalid + ' invalid');
        if (fs.parseFail > 0) b.push(fs.parseFail + ' parse-fail');
        bad.push('"' + f + '": ' + b.join(', '));
      }
    }
    return 'ERROR: ' + (stats.warning || 'No valid data.') +
           (bad.length > 0 ? ' Per-column: ' + bad.join('; ') + '.' : '');
  }

  function prepareTimeseries(rows, timestampField, dataFields, tsFormat) {
    var total = rows.length;
    var fieldStats = {};
    fieldStats[timestampField] = _emptyFieldStats();
    for (var i = 0; i < dataFields.length; i++) {
      fieldStats[dataFields[i]] = _emptyFieldStats();
    }

    var clean = [];
    for (var r = 0; r < total; r++) {
      var d = rows[r];
      var rowValid = true;

      if (_isMissing(d[timestampField])) {
        fieldStats[timestampField].missing++;
        rowValid = false;
      } else {
        var pr = _parseTime(d[timestampField], tsFormat);
        if (pr.failed) {
          fieldStats[timestampField].parseFail++;
          rowValid = false;
        } else {
          fieldStats[timestampField].total++;
        }
      }

      for (var f = 0; f < dataFields.length; f++) {
        var fn = dataFields[f];
        if (_isMissing(d[fn])) {
          fieldStats[fn].missing++;
          rowValid = false;
        } else if (!_isValidNumber(d[fn])) {
          fieldStats[fn].invalid++;
          rowValid = false;
        } else {
          fieldStats[fn].total++;
        }
      }

      if (rowValid) {
        d[timestampField] = d[timestampField] instanceof Date ? d[timestampField] : _parseTime(d[timestampField], tsFormat).date;
        for (var f2 = 0; f2 < dataFields.length; f2++) {
          d[dataFields[f2]] = _toNumber(d[dataFields[f2]]);
        }
        clean.push(d);
      }
    }

    clean.sort(function(a, b) {
      return a[timestampField] - b[timestampField];
    });

    return {
      data: clean,
      stats: _makeStats(total, clean.length, fieldStats,
        "All rows were filtered out for timeseries.")
    };
  }

  function prepareHistogram(dataset, field) {
    var total = dataset.length;
    var fieldStats = {};
    var label = field || '(numeric array)';
    fieldStats[label] = _emptyFieldStats();

    var numbers = [];

    if (dataset.length > 0 && (typeof dataset[0] === 'number' || (typeof dataset[0] === 'string' && !isNaN(+dataset[0]) && dataset[0].trim() !== ''))) {
      for (var i = 0; i < dataset.length; i++) {
        var v = dataset[i];
        if (_isMissing(v)) {
          fieldStats[label].missing++;
        } else if (!_isValidNumber(v)) {
          fieldStats[label].invalid++;
        } else {
          fieldStats[label].total++;
          numbers.push(_toNumber(v));
        }
      }
    } else if (field && typeof field === 'string') {
      for (var i = 0; i < dataset.length; i++) {
        var d = dataset[i];
        var v = d[field];
        if (_isMissing(v)) {
          fieldStats[label].missing++;
        } else if (!_isValidNumber(v)) {
          fieldStats[label].invalid++;
        } else {
          fieldStats[label].total++;
          numbers.push(_toNumber(v));
        }
      }
    }

    return {
      data: numbers,
      stats: _makeStats(total, numbers.length, fieldStats,
        "No valid numeric values for histogram.")
    };
  }

  function prepareTrendplot(rows, xField, yFields) {
    if (typeof yFields === 'string') {
      yFields = [yFields];
    }
    var total = rows.length;
    var fieldStats = {};
    fieldStats[xField] = _emptyFieldStats();
    for (var i = 0; i < yFields.length; i++) {
      fieldStats[yFields[i]] = _emptyFieldStats();
    }

    var clean = [];
    var pts = [];
    for (var r = 0; r < total; r++) {
      var d = rows[r];
      var rowValid = true;

      if (_isMissing(d[xField])) {
        fieldStats[xField].missing++;
        rowValid = false;
      } else if (!_isValidNumber(d[xField])) {
        fieldStats[xField].invalid++;
        rowValid = false;
      } else {
        fieldStats[xField].total++;
      }

      for (var f = 0; f < yFields.length; f++) {
        var fn = yFields[f];
        if (_isMissing(d[fn])) {
          fieldStats[fn].missing++;
          rowValid = false;
        } else if (!_isValidNumber(d[fn])) {
          fieldStats[fn].invalid++;
          rowValid = false;
        } else {
          fieldStats[fn].total++;
        }
      }

      if (rowValid) {
        d[xField] = _toNumber(d[xField]);
        for (var f2 = 0; f2 < yFields.length; f2++) {
          d[yFields[f2]] = _toNumber(d[yFields[f2]]);
        }
        pts.push([parseFloat(d[xField]), parseFloat(d[yFields[0]])]);
        clean.push(d);
      }
    }

    clean.sort(function(a, b) {
      return a[xField] - b[xField];
    });

    return {
      data: { rows: clean, pts: pts },
      stats: _makeStats(total, clean.length, fieldStats,
        "All rows were filtered out for trendplot.")
    };
  }

  return {
    isValidNumber: _isValidNumber,
    toNumber: _toNumber,
    parseTime: function(v, f) { return _parseTime(v, f).date; },
    filterEmpty: function(rows, fields) {
      return rows.filter(function(d) {
        for (var i = 0; i < fields.length; i++) {
          if (!_isValidNumber(d[fields[i]])) return false;
        }
        return true;
      });
    },
    formatStatsMessage: formatStatsMessage,
    prepareTimeseries: prepareTimeseries,
    prepareHistogram: prepareHistogram,
    prepareTrendplot: prepareTrendplot
  };

})();