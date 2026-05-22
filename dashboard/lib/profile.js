/* =========================================================================
 * CsvProfile — shared CSV column profiling & field recommendation
 *
 * Analyzes column names to classify field types and recommends suitable
 * fields for timestamp, data, and x-axis roles across all visualization
 * types (timeseries, histogram, trendplot, table).
 *
 * Shared by both single-chart mode and multi-card analysis panel mode
 * to guarantee consistent field recommendations.
 * ========================================================================= */

var CsvProfile = (function () {
  var TIMESTAMP_PATTERNS = [
    /timestamp/i, /_ts$/i, /_at$/i, /^ts$/i,
    /time/i, /date/i, /datetime/i
  ];

  var NUMERIC_PATTERNS = [
    /count/i, /value/i, /amount/i, /price/i, /cost/i,
    /rate/i, /percent/i, /score/i, /total/i, /sum/i,
    /avg/i, /min/i, /max/i, /_num$/i, /_val$/i
  ];

  function isTimestampField(fieldName) {
    for (var i = 0; i < TIMESTAMP_PATTERNS.length; i++) {
      if (TIMESTAMP_PATTERNS[i].test(fieldName)) return true;
    }
    return false;
  }

  function isNumericField(fieldName) {
    for (var i = 0; i < NUMERIC_PATTERNS.length; i++) {
      if (NUMERIC_PATTERNS[i].test(fieldName)) return true;
    }
    return false;
  }

  function classifyField(fieldName) {
    if (isTimestampField(fieldName)) return 'timestamp';
    if (isNumericField(fieldName)) return 'numeric';
    return 'other';
  }

  function recommendTimestampField(fields) {
    for (var i = 0; i < fields.length; i++) {
      if (isTimestampField(fields[i])) return fields[i];
    }
    return null;
  }

  function recommendDataFields(fields, maxCount) {
    maxCount = maxCount || 3;
    var recs = [];
    for (var i = 0; i < fields.length; i++) {
      if (isNumericField(fields[i])) {
        recs.push(fields[i]);
        if (recs.length >= maxCount) break;
      }
    }
    if (recs.length === 0 && fields.length > 0) {
      recs.push(fields[0]);
    }
    return recs;
  }

  function recommendForViz(vizType, fields) {
    var rec = {};
    switch (vizType) {
      case 'timeseries':
        rec.tsField = recommendTimestampField(fields);
        rec.dataFields = recommendDataFields(fields, 1);
        break;
      case 'histogram':
        rec.dataFields = recommendDataFields(fields, 1);
        rec.tsField = null;
        break;
      case 'trendplot':
        rec.tsField = recommendTimestampField(fields) || fields[0] || null;
        rec.dataFields = recommendDataFields(fields, 2);
        break;
      case 'table':
      default:
        rec.dataFields = fields.slice(0, 5);
        rec.tsField = null;
        break;
    }
    return rec;
  }

  return {
    isTimestampField: isTimestampField,
    isNumericField: isNumericField,
    classifyField: classifyField,
    recommendTimestampField: recommendTimestampField,
    recommendDataFields: recommendDataFields,
    recommendForViz: recommendForViz
  };
})();

/* backward-compat alias */
var FieldProfile = CsvProfile;
