/* =========================================================================
 * ChartPanel — Analysis Panel Mode for CSV Dashboard
 *
 * This module ONLY manages card lifecycle (create/mount/destroy) and
 * rendering orchestration.  All field recommendations, configuration,
 * and CSV load/error state are delegated to shared modules:
 *
 *   CsvProfile   (lib/profile.js)       — field heuristics & recommendations
 *   ConfigManager(lib/config_manager.js) — per-card chart configuration
 *   CsvLoadResult (lib/csv_load_result.js) — CSV load lifecycle & errors
 *
 * Single-chart mode in csv_dashboard.htm now ALSO consumes the SAME shared
 * modules via global `csvLoadResult` and `configMgr` instances.  Both modes
 * share identical profile, config, and load-result classes — no divergence.
 * Each card in panel mode gets its own ConfigManager + CsvLoadResult instance
 * (same class definitions) for independent state, while single-chart uses one
 * global instance.
 * ========================================================================= */

/* ---------- ChartCard: individual chart card ---------- */

function ChartCard(id, csvData) {
  this.id = id;
  this.canvasId = 'card-canvas-' + id;
  this.el = null;

  /* delegate config & load state to shared modules */
  var fields = (csvData && csvData.length > 0) ? Object.keys(csvData[0]) : [];
  this.config = new ConfigManager(fields);
  this.loadResult = new CsvLoadResult();

  if (csvData) {
    this.loadResult.setReady(csvData);
    /* apply CsvProfile recommendations for default viz type */
    if (typeof CsvProfile !== 'undefined') {
      var rec = CsvProfile.recommendForViz(this.config.vizType, fields);
      if (rec.tsField) this.config.setTsField(rec.tsField);
      if (rec.dataFields && rec.dataFields.length > 0) {
        this.config.setDataFields(rec.dataFields);
      }
    }
  }
}

ChartCard.prototype._buildDom = function () {
  var cfg = this.config;
  var cardEl = document.createElement('div');
  cardEl.className = 'card';
  cardEl.setAttribute('data-card-id', this.id);
  cardEl.innerHTML =
    '<div class="card-header">' +
      '<span class="card-title">Chart #' + this.id + ' — <span class="card-viz-label">' + cfg.vizType + '</span></span>' +
      '<span class="card-actions">' +
        '<input type="button" value="Re-render" class="card-action-btn card-render-btn"></input>' +
        '<input type="button" value="Delete" class="card-action-btn danger card-delete-btn"></input>' +
      '</span>' +
    '</div>' +
    '<div class="card-body">' +
      '<div class="card-controls">' +
        '<div class="table">' +
          '<div class="row">' +
            '<div class="left"><span class="menu-labels">Common parameters:</span></div>' +
            '<div class="middle">Viz type:' +
              '<select class="visualization-selector">' +
                this._buildVizOptions() +
              '</select>' +
            '</div>' +
            '<div class="middle">Data fields:' +
              '<select class="data-param-selector" multiple="multiple"></select>' +
            '</div>' +
            '<div class="middle">Timestamp / x field:' +
              '<select class="ts-param-selector"></select>' +
            '</div>' +
            '<div class="middle">Ts format:' +
              '<select class="ts-format-selector">' +
                '<option value="seconds" selected>seconds since epoch</option>' +
                '<option value="ms">milliseconds since epoch</option>' +
                '<option value="custom">custom format</option>' +
              '</select>' +
            '</div>' +
            '<div class="right">' +
              '<input type="button" value="Render" class="card-render-btn"></input>' +
            '</div>' +
          '</div>' +
          '<div class="row card-histogram-row">' +
            '<div class="left"><span class="menu-labels">Histogram parameters:</span></div>' +
            '<div class="middle">Min x: <input class="hist-min-x" type="text" size="5" value="' + cfg.histogram.minX + '"></input></div>' +
            '<div class="middle">Max x: <input class="hist-max-x" type="text" size="5" value="' + cfg.histogram.maxX + '"></input></div>' +
            '<div class="middle">Bins: <input class="hist-bin-size" type="text" size="3" value="' + cfg.histogram.binSize + '"></input></div>' +
          '</div>' +
        '</div>' +
      '</div>' +
      '<div class="card-note"></div>' +
      '<div class="card-canvas" id="' + this.canvasId + '"></div>' +
    '</div>';
  return cardEl;
};

ChartCard.prototype._buildVizOptions = function () {
  var types = ['timeseries', 'histogram', 'table', 'trendplot'];
  var labels = { timeseries: 'timeseries', histogram: 'histogram', table: 'table', trendplot: 'Trend plot (x/y)' };
  var html = '';
  for (var i = 0; i < types.length; i++) {
    var t = types[i];
    html += '<option value="' + t + '"' + (t === this.config.vizType ? ' selected' : '') + '>' + labels[t] + '</option>';
  }
  return html;
};

ChartCard.prototype.mount = function (container) {
  this.el = this._buildDom();
  container.appendChild(this.el);
  this._populateFieldSelectors();
  this._refreshHistogramRowVisibility();
  this._bindEvents();
  this._setNote('');
};

ChartCard.prototype._getEls = function () {
  if (!this.el) return null;
  return {
    root: this.el,
    viz: this.el.querySelector('.visualization-selector'),
    data: this.el.querySelector('.data-param-selector'),
    ts: this.el.querySelector('.ts-param-selector'),
    tsFmt: this.el.querySelector('.ts-format-selector'),
    histMinX: this.el.querySelector('.hist-min-x'),
    histMaxX: this.el.querySelector('.hist-max-x'),
    histBin: this.el.querySelector('.hist-bin-size'),
    histRow: this.el.querySelector('.card-histogram-row'),
    note: this.el.querySelector('.card-note'),
    titleLabel: this.el.querySelector('.card-viz-label')
  };
};

ChartCard.prototype._populateFieldSelectors = function () {
  var els = this._getEls();
  if (!els) return;
  var fields = this.config.fields;

  while (els.data.firstChild) els.data.removeChild(els.data.firstChild);
  while (els.ts.firstChild)   els.ts.removeChild(els.ts.firstChild);

  var defOpt = document.createElement('option');
  defOpt.setAttribute('value', 'default-opt');
  defOpt.appendChild(document.createTextNode('Which parameter as timestamp/x?'));
  els.ts.appendChild(defOpt);

  defOpt = document.createElement('option');
  defOpt.setAttribute('value', 'default-opt');
  defOpt.appendChild(document.createTextNode('Which parameters?'));
  els.data.appendChild(defOpt);

  for (var i = 0; i < fields.length; i++) {
    var f = fields[i];
    var opt = document.createElement('option');
    opt.setAttribute('value', f);
    opt.appendChild(document.createTextNode(f));
    if (this.config.tsField === f) opt.setAttribute('selected', 'selected');
    els.ts.appendChild(opt);

    opt = document.createElement('option');
    opt.setAttribute('value', f);
    opt.appendChild(document.createTextNode(f));
    if (this.config.dataFields.indexOf(f) >= 0) opt.setAttribute('selected', 'selected');
    els.data.appendChild(opt);
  }
};

ChartCard.prototype._refreshHistogramRowVisibility = function () {
  var els = this._getEls();
  if (!els) return;
  var isHist = this.config.vizType === 'histogram';
  els.histRow.style.display = isHist ? '' : 'none';
  if (isHist) {
    els.data.removeAttribute('multiple');
  } else {
    els.data.setAttribute('multiple', 'multiple');
  }
};

ChartCard.prototype._setNote = function (msg) {
  var els = this._getEls();
  if (!els) return;
  if (msg) {
    els.note.textContent = msg;
    els.note.classList.add('visible');
  } else {
    els.note.textContent = '';
    els.note.classList.remove('visible');
  }
};

ChartCard.prototype._bindEvents = function () {
  var self = this;
  var els = this._getEls();
  if (!els) return;

  els.viz.addEventListener('change', function () {
    self.config.setVizType(els.viz.value);
    els.titleLabel.textContent = self.config.vizType;
    /* re-apply CsvProfile recommendations for new viz type */
    if (typeof CsvProfile !== 'undefined' && self.config.fields.length > 0) {
      var rec = CsvProfile.recommendForViz(self.config.vizType, self.config.fields);
      if (rec.tsField && !self.config.tsField) self.config.setTsField(rec.tsField);
      if (rec.dataFields && rec.dataFields.length > 0 && self.config.dataFields.length === 0) {
        self.config.setDataFields(rec.dataFields);
      }
    }
    self._refreshHistogramRowVisibility();
    self._populateFieldSelectors();
  }, false);

  els.data.addEventListener('change', function () {
    var selected = [];
    for (var i = 0; i < els.data.selectedOptions.length; i++) {
      var v = els.data.selectedOptions[i].value;
      if (v !== 'default-opt') selected.push(v);
    }
    self.config.setDataFields(selected);
  }, false);

  els.ts.addEventListener('change', function () {
    var v = els.ts.value;
    self.config.setTsField(v === 'default-opt' ? null : v);
  }, false);

  els.tsFmt.addEventListener('change', function () {
    if (els.tsFmt.value === 'custom') {
      var custom = prompt(
        'Custom date format (recognized by d3.js). Leave empty to default to ISO8601: %Y-%m-%dT%H:%M:%S.%LZ'
      );
      self.config.setTsFormat(custom == null ? '' : custom);
    } else {
      self.config.setTsFormat(els.tsFmt.value);
    }
  }, false);

  var renderButtons = els.root.querySelectorAll('.card-render-btn');
  for (var i = 0; i < renderButtons.length; i++) {
    renderButtons[i].addEventListener('click', function () {
      self.render();
    }, false);
  }

  var selfForDelete = this;
  var deleteButtons = els.root.querySelectorAll('.card-delete-btn');
  for (var i = 0; i < deleteButtons.length; i++) {
    deleteButtons[i].addEventListener('click', function () {
      if (confirm('Delete this chart card?')) {
        if (typeof ChartPanel !== 'undefined') {
          ChartPanel.removeCard(selfForDelete.id);
        }
      }
    }, false);
  }

  ['histMinX', 'histMaxX', 'histBin'].forEach(function (key) {
    els[key].addEventListener('change', function () {
      self.config.setHistogram(
        parseInt(els.histBin.value, 10) || 10,
        parseInt(els.histMinX.value, 10) || 0,
        parseInt(els.histMaxX.value, 10) || 0
      );
    }, false);
  });
};

ChartCard.prototype._clearCanvas = function () {
  var canvas = document.getElementById(this.canvasId);
  if (!canvas) return;
  while (canvas.firstChild) canvas.removeChild(canvas.firstChild);
};

ChartCard.prototype.render = function () {
  var validation = this.config.validate();
  if (!validation.valid) {
    this._setNote(validation.message);
    return;
  }

  if (!this.loadResult.isReady()) {
    if (this.loadResult.isError()) {
      this._setNote('CSV load error: ' + this.loadResult.getError());
    } else {
      this._setNote('CSV data not available yet.');
    }
    return;
  }

  var cfg = this.config;
  var data = this.loadResult.getData();

  this._clearCanvas();
  this._setNote('Rendering, please wait...');

  try {
    switch (cfg.vizType) {
      case 'histogram':
        var histData = [];
        for (var i = 0; i < data.length; i++) {
          histData.push(data[i][cfg.dataFields[0]]);
        }
        renderGenericHistogram(
          this.canvasId,
          histData,
          { min: cfg.histogram.minX, max: cfg.histogram.maxX },
          cfg.histogram.binSize
        );
        this._setNote('');
        break;

      case 'table':
        renderGenericTable(this.canvasId, data, cfg.dataFields);
        this._setNote('');
        break;

      case 'trendplot':
        renderGenericTrendplot(
          this.canvasId, data, cfg.tsField,
          cfg.dataFields, cfg.settings
        );
        this._setNote('');
        break;

      case 'timeseries':
      default:
        cfg.settings.xAxisLabel = 'Time';
        renderGenericTimeseries(
          this.canvasId, data, cfg.tsField,
          cfg.dataFields, cfg.tsFormat, cfg.settings
        );
        this._setNote('');
        break;
    }
  } catch (err) {
    var msg = err && err.message ? err.message : String(err);
    this._setNote('Render error: ' + msg);
    if (typeof console !== 'undefined') console.error(err);
  }
};

ChartCard.prototype.updateCsvData = function (data) {
  this.loadResult.setReady(data);
  var fields = Object.keys(data[0]);
  this.config.setFields(fields);
  if (typeof CsvProfile !== 'undefined') {
    var rec = CsvProfile.recommendForViz(this.config.vizType, fields);
    if (rec.tsField && !this.config.tsField) this.config.setTsField(rec.tsField);
    if (rec.dataFields && rec.dataFields.length > 0 && this.config.dataFields.length === 0) {
      this.config.setDataFields(rec.dataFields);
    }
  }
  if (this.el) {
    this._populateFieldSelectors();
  }
};

ChartCard.prototype.destroy = function () {
  if (this.el && this.el.parentNode) {
    this.el.parentNode.removeChild(this.el);
  }
  this.el = null;
};

/* ---------- ChartPanel: top-level controller ---------- */

var ChartPanel = (function () {
  var active = false;
  var nextCardId = 1;
  var cards = {};
  var container = null;
  var emptyStateEl = null;

  function init() {
    container = document.getElementById('cards-container');
    emptyStateEl = document.getElementById('empty-state');
  }

  function activate(csvData) {
    if (!container) init();
    active = true;
    _updateEmptyState();

    var data = csvData;
    if (!data && typeof window !== 'undefined' && window.csvLoadResult && window.csvLoadResult.isReady()) {
      data = window.csvLoadResult.getData();
    }

    if (data) {
      if (Object.keys(cards).length === 0) {
        addCard(data);
      } else {
        var ids = Object.keys(cards);
        for (var i = 0; i < ids.length; i++) {
          cards[ids[i]].updateCsvData(data);
        }
      }
    }
  }

  function deactivate() {
    active = false;
  }

  function isActive() {
    return active;
  }

  function addCard(csvData) {
    var id = nextCardId++;
    var dataToUse = csvData;

    if (!dataToUse) {
      var ids = Object.keys(cards);
      if (ids.length > 0 && cards[ids[0]].loadResult.isReady()) {
        dataToUse = cards[ids[0]].loadResult.getData();
      } else if (typeof window !== 'undefined' && window.csvLoadResult && window.csvLoadResult.isReady()) {
        dataToUse = window.csvLoadResult.getData();
      } else if (typeof window !== 'undefined' && window.csvData) {
        dataToUse = window.csvData;
      }
    }

    var card = new ChartCard(id, dataToUse);
    cards[id] = card;
    card.mount(container);
    _updateEmptyState();
    return id;
  }

  function removeCard(id) {
    if (cards[id]) {
      cards[id].destroy();
      delete cards[id];
      _updateEmptyState();
    }
  }

  function notifyCsvLoaded(data) {
    var ids = Object.keys(cards);
    for (var i = 0; i < ids.length; i++) {
      cards[ids[i]].updateCsvData(data);
    }
  }

  function _updateEmptyState() {
    if (!emptyStateEl) return;
    var hasCards = Object.keys(cards).length > 0;
    emptyStateEl.style.display = hasCards ? 'none' : 'block';
  }

  function getCardCount() {
    return Object.keys(cards).length;
  }

  return {
    activate: activate,
    deactivate: deactivate,
    isActive: isActive,
    addCard: addCard,
    removeCard: removeCard,
    notifyCsvLoaded: notifyCsvLoaded,
    getCardCount: getCardCount
  };
})();

if (typeof document !== 'undefined') {
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', function () {
      var addBtn = document.getElementById('add-card-btn');
      if (addBtn) {
        addBtn.addEventListener('click', function () {
          ChartPanel.addCard();
        }, false);
      }
    }, false);
  } else {
    var addBtn = document.getElementById('add-card-btn');
    if (addBtn) {
      addBtn.addEventListener('click', function () {
        ChartPanel.addCard();
      }, false);
    }
  }
}
