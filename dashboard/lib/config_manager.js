/* =========================================================================
 * ConfigManager — shared chart configuration manager
 *
 * Encapsulates all chart-level configuration: viz type, field selections,
 * timestamp format, histogram parameters, and chart settings.
 *
 * Used by both single-chart mode (as a page-level singleton) and
 * multi-card analysis panel mode (one instance per card).
 *
 * Automatically applies FieldProfile recommendations when fields change.
 * ========================================================================= */

function ConfigManager(csvFields) {
  this.fields = csvFields || [];
  this.vizType = 'timeseries';
  this.dataFields = [];
  this.tsField = null;
  this.tsFormat = 'seconds';
  this.histogram = { binSize: 10, minX: 0, maxX: 10 };
  this.settings = {
    width: null,
    height: null,
    xAxisLabel: 'Time',
    yAxisLabel: 'Value'
  };
  this._applyRecommendations();
}

ConfigManager.prototype._applyRecommendations = function () {
  if (typeof FieldProfile !== 'undefined') {
    var recTs = FieldProfile.recommendTimestampField(this.fields);
    var recData = FieldProfile.recommendDataFields(this.fields, 1);
    if (recTs) this.tsField = recTs;
    if (recData.length > 0) this.dataFields = [recData[0]];
  }
};

ConfigManager.prototype.setFields = function (fields) {
  this.fields = fields || [];
};

ConfigManager.prototype.setVizType = function (type) {
  this.vizType = type;
};

ConfigManager.prototype.setDataFields = function (fields) {
  this.dataFields = fields || [];
};

ConfigManager.prototype.setTsField = function (field) {
  this.tsField = field;
};

ConfigManager.prototype.setTsFormat = function (fmt) {
  this.tsFormat = fmt;
};

ConfigManager.prototype.setHistogram = function (binSize, minX, maxX) {
  this.histogram.binSize = binSize || 10;
  this.histogram.minX = minX || 0;
  this.histogram.maxX = maxX || 0;
};

ConfigManager.prototype.validate = function () {
  if (!this.dataFields || this.dataFields.length === 0) {
    return { valid: false, message: 'No data parameters selected.' };
  }
  if (this.vizType === 'timeseries' || this.vizType === 'trendplot') {
    if (!this.tsField) {
      return { valid: false, message: 'No timestamp/x field selected.' };
    }
  }
  return { valid: true };
};

ConfigManager.prototype.toJSON = function () {
  return {
    vizType: this.vizType,
    dataFields: this.dataFields.slice(),
    tsField: this.tsField,
    tsFormat: this.tsFormat,
    histogram: {
      binSize: this.histogram.binSize,
      minX: this.histogram.minX,
      maxX: this.histogram.maxX
    },
    settings: {
      width: this.settings.width,
      height: this.settings.height,
      xAxisLabel: this.settings.xAxisLabel,
      yAxisLabel: this.settings.yAxisLabel
    }
  };
};

ConfigManager.prototype.fromJSON = function (obj) {
  if (!obj) return;
  if (obj.vizType) this.vizType = obj.vizType;
  if (obj.dataFields) this.dataFields = obj.dataFields.slice();
  if (obj.tsField !== undefined) this.tsField = obj.tsField;
  if (obj.tsFormat) this.tsFormat = obj.tsFormat;
  if (obj.histogram) {
    this.histogram.binSize = obj.histogram.binSize || 10;
    this.histogram.minX = obj.histogram.minX || 0;
    this.histogram.maxX = obj.histogram.maxX || 0;
  }
  if (obj.settings) {
    this.settings.width = obj.settings.width;
    this.settings.height = obj.settings.height;
    this.settings.xAxisLabel = obj.settings.xAxisLabel || 'Time';
    this.settings.yAxisLabel = obj.settings.yAxisLabel || 'Value';
  }
};
