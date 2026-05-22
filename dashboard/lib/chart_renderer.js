var ChartRenderer = (function() {

  function _renderTimeseries(cfg) {
    var result = DataPrep.prepareTimeseries(cfg.data, cfg.fields.timestamp, cfg.fields.data, cfg.tsFormat);
    var msg = DataPrep.formatStatsMessage(result.stats);
    if (typeof cfg.noteFn === 'function') cfg.noteFn(result.stats, msg);

    if (!result.stats.hasData) {
      return { success: false, stats: result.stats, message: msg, error: result.stats.warning };
    }

    try {
      renderGenericTimeseries(cfg.target, result.data, cfg.fields.timestamp, cfg.fields.data, cfg.settings);
      return { success: true, stats: result.stats, message: msg, error: null };
    } catch (e) {
      return { success: false, stats: result.stats, message: msg, error: 'Render error: ' + e.message };
    }
  }

  function _renderHistogram(cfg) {
    var result = DataPrep.prepareHistogram(cfg.data, cfg.fields.field);
    var msg = DataPrep.formatStatsMessage(result.stats);
    if (typeof cfg.noteFn === 'function') cfg.noteFn(result.stats, msg);

    if (!result.stats.hasData) {
      return { success: false, stats: result.stats, message: msg, error: result.stats.warning };
    }

    try {
      renderGenericHistogram(cfg.target, result.data, cfg.histogram.binDomain, cfg.histogram.binSize);
      return { success: true, stats: result.stats, message: msg, error: null };
    } catch (e) {
      return { success: false, stats: result.stats, message: msg, error: 'Render error: ' + e.message };
    }
  }

  function _renderTrendplot(cfg) {
    var result = DataPrep.prepareTrendplot(cfg.data, cfg.fields.x, cfg.fields.y);
    var msg = DataPrep.formatStatsMessage(result.stats);
    if (typeof cfg.noteFn === 'function') cfg.noteFn(result.stats, msg);

    if (!result.stats.hasData) {
      return { success: false, stats: result.stats, message: msg, error: result.stats.warning };
    }

    try {
      renderGenericTrendplot(cfg.target, result.data.rows, cfg.fields.x, cfg.fields.y, cfg.settings, result.data.pts);
      return { success: true, stats: result.stats, message: msg, error: null };
    } catch (e) {
      return { success: false, stats: result.stats, message: msg, error: 'Render error: ' + e.message };
    }
  }

  function _renderTable(cfg) {
    try {
      var columns = cfg.fields.columns || cfg.fields.data || cfg.fields;
      renderGenericTable(cfg.target, cfg.data, columns);
      var msg = cfg.data.length + ' rows loaded for table view.';
      if (typeof cfg.noteFn === 'function') cfg.noteFn(null, msg);
      return {
        success: true,
        stats: { totalCount: cfg.data.length, validCount: cfg.data.length, invalidCount: 0, hasData: true, fields: {} },
        message: msg,
        error: null
      };
    } catch (e) {
      return { success: false, stats: null, message: '', error: 'Render error: ' + e.message };
    }
  }

  function render(config) {
    if (!config || !config.type) {
      return { success: false, stats: null, message: '', error: 'Invalid render config: missing type.' };
    }

    switch (config.type) {
      case 'timeseries': return _renderTimeseries(config);
      case 'histogram':  return _renderHistogram(config);
      case 'trendplot':  return _renderTrendplot(config);
      case 'table':      return _renderTable(config);
      default:
        return { success: false, stats: null, message: '', error: 'Unknown chart type: ' + config.type };
    }
  }

  return { render: render };

})();