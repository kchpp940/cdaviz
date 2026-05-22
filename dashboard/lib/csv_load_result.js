/* =========================================================================
 * CsvLoadResult — shared CSV load/error state wrapper
 *
 * Encapsulates the lifecycle of CSV data loading: idle → loading → ready/error.
 * Used by both single-chart mode (page-level) and multi-card analysis panel
 * mode (per-card), ensuring consistent error handling across the dashboard.
 * ========================================================================= */

function CsvLoadResult() {
  this.status = 'idle'; /* idle | loading | ready | error */
  this.errorMessage = null;
  this.data = null;
  this.filename = null;
}

CsvLoadResult.prototype.setLoading = function (filename) {
  this.status = 'loading';
  this.errorMessage = null;
  this.data = null;
  if (filename) this.filename = filename;
};

CsvLoadResult.prototype.setReady = function (data, filename) {
  this.status = 'ready';
  this.data = data;
  this.errorMessage = null;
  if (filename) this.filename = filename;
};

CsvLoadResult.prototype.setError = function (msg) {
  this.status = 'error';
  this.errorMessage = msg;
  this.data = null;
};

CsvLoadResult.prototype.isReady = function () {
  return this.status === 'ready' && this.data != null;
};

CsvLoadResult.prototype.isError = function () {
  return this.status === 'error';
};

CsvLoadResult.prototype.isLoading = function () {
  return this.status === 'loading';
};

CsvLoadResult.prototype.getDataFields = function () {
  if (!this.isReady() || !this.data.length) return [];
  return Object.keys(this.data[0]);
};

CsvLoadResult.prototype.getData = function () {
  return this.isReady() ? this.data : null;
};

CsvLoadResult.prototype.getError = function () {
  return this.isError() ? this.errorMessage : null;
};
