function getBaseUrl(){
  var port = window.location.port == "" ? "" : ":"+ window.location.port;
  var baseUrl = window.location.protocol + "//" + window.location.hostname + port;
  return baseUrl;
}

var DashboardState = (function () {
  var STORAGE_KEY = "cdaviz.dashboard.state.v3";

  function defaultDashboardConfig() {
    return {
      visualization: null,
      dataFields: [],
      tsField: null,
      tsFormat: "seconds",
      histogram: {
        binSize: 10,
        domain: { min: 0, max: 10 }
      }
    };
  }

  function defaultState() {
    return {
      fileSelection: {
        selectedCsv: null,
        fileMeta: null
      },
      dashboards: {}
    };
  }

  function computeFingerprint(fileMeta) {
    if (!fileMeta || !fileMeta.filename) return null;
    return fileMeta.filename + "|" + (fileMeta.size || 0) + "|" + (fileMeta.mtime || 0);
  }

  function load() {
    try {
      var raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return defaultState();
      var parsed = JSON.parse(raw);
      if (!parsed || typeof parsed !== "object") return defaultState();
      if (!parsed.dashboards || typeof parsed.dashboards !== "object") {
        parsed.dashboards = {};
      }
      if (!parsed.fileSelection || typeof parsed.fileSelection !== "object") {
        parsed.fileSelection = { selectedCsv: null, fileMeta: null };
      }
      return parsed;
    } catch (e) {
      return defaultState();
    }
  }

  function save(state) {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  }

  function update(patch) {
    var state = load();
    var merged = deepMerge(state, patch);
    save(merged);
    return merged;
  }

  function deepMerge(target, source) {
    if (source === null || typeof source !== "object") return source;
    var out = Array.isArray(target) ? target.slice() : (target && typeof target === "object" ? shallowCopy(target) : {});
    for (var key in source) {
      if (!source.hasOwnProperty(key)) continue;
      var srcVal = source[key];
      if (srcVal && typeof srcVal === "object" && !Array.isArray(srcVal)) {
        out[key] = deepMerge(out[key] || {}, srcVal);
      } else {
        out[key] = srcVal;
      }
    }
    return out;
  }

  function shallowCopy(obj) {
    var out = {};
    for (var key in obj) {
      if (obj.hasOwnProperty(key)) out[key] = obj[key];
    }
    return out;
  }

  function reset() {
    localStorage.removeItem(STORAGE_KEY);
  }

  function setSelectedCsv(fileMeta) {
    if (!fileMeta) {
      return update({ fileSelection: { selectedCsv: null, fileMeta: null } });
    }
    var filename = typeof fileMeta === "string" ? fileMeta : fileMeta.filename;
    return update({
      fileSelection: {
        selectedCsv: filename,
        fileMeta: typeof fileMeta === "string" ? null : fileMeta
      }
    });
  }

  function getSelectedCsv() {
    var state = load();
    return state && state.fileSelection ? state.fileSelection.selectedCsv : null;
  }

  function getSelectedFileMeta() {
    var state = load();
    return state && state.fileSelection ? state.fileSelection.fileMeta : null;
  }

  function getDashboard(fileMeta) {
    if (!fileMeta) return defaultDashboardConfig();
    var fingerprint = typeof fileMeta === "string" ? fileMeta : computeFingerprint(fileMeta);
    if (!fingerprint) return defaultDashboardConfig();
    var state = load();
    var config = state.dashboards && state.dashboards[fingerprint];
    if (!config || typeof config !== "object") return defaultDashboardConfig();
    return deepMerge(defaultDashboardConfig(), config);
  }

  function setDashboard(fileMeta, patch) {
    if (!fileMeta) return load();
    var fingerprint = typeof fileMeta === "string" ? fileMeta : computeFingerprint(fileMeta);
    if (!fingerprint) return load();
    var state = load();
    var existing = state.dashboards[fingerprint] || {};
    var merged = deepMerge(existing, patch);
    state.dashboards[fingerprint] = merged;
    save(state);
    return state;
  }

  function clearDashboard(fileMeta) {
    if (!fileMeta) return load();
    var fingerprint = typeof fileMeta === "string" ? fileMeta : computeFingerprint(fileMeta);
    if (!fingerprint) return load();
    var state = load();
    if (state.dashboards && state.dashboards[fingerprint]) {
      delete state.dashboards[fingerprint];
      save(state);
    }
    return state;
  }

  function validateDashboardConfig(config, availableFields) {
    if (!config || !availableFields || !availableFields.length) {
      return { valid: false, degraded: true, cleaned: defaultDashboardConfig(), removed: { dataFields: [], tsField: null } };
    }

    var fieldSet = {};
    for (var i = 0; i < availableFields.length; i++) {
      fieldSet[availableFields[i]] = true;
    }

    var removedDataFields = [];
    var validDataFields = [];
    if (config.dataFields && config.dataFields.length) {
      for (var j = 0; j < config.dataFields.length; j++) {
        if (fieldSet[config.dataFields[j]]) {
          validDataFields.push(config.dataFields[j]);
        } else {
          removedDataFields.push(config.dataFields[j]);
        }
      }
    }

    var removedTsField = null;
    var validTsField = config.tsField;
    if (config.tsField && !fieldSet[config.tsField]) {
      removedTsField = config.tsField;
      validTsField = null;
    }

    var degraded = removedDataFields.length > 0 || removedTsField !== null;

    var cleaned = deepMerge(defaultDashboardConfig(), config);
    cleaned.dataFields = validDataFields;
    cleaned.tsField = validTsField;

    return {
      valid: !degraded && validDataFields.length > 0,
      degraded: degraded,
      cleaned: cleaned,
      removed: {
        dataFields: removedDataFields,
        tsField: removedTsField
      }
    };
  }

  return {
    STORAGE_KEY: STORAGE_KEY,
    defaultState: defaultState,
    defaultDashboardConfig: defaultDashboardConfig,
    computeFingerprint: computeFingerprint,
    load: load,
    save: save,
    update: update,
    reset: reset,
    setSelectedCsv: setSelectedCsv,
    getSelectedCsv: getSelectedCsv,
    getSelectedFileMeta: getSelectedFileMeta,
    getDashboard: getDashboard,
    setDashboard: setDashboard,
    clearDashboard: clearDashboard,
    validateDashboardConfig: validateDashboardConfig
  };
})();
