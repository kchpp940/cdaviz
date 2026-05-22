var ConfigManager = (function () {
  var CONFIG_STORAGE_PREFIX = "cdaviz:configs:";
  var CONFIG_SCHEMA_VERSION = 2;

  var _ctx = null;

  function requireCtx() {
    if (!_ctx) throw new Error("ConfigManager: not initialized. Call ConfigManager.init(ctx) first.");
    return _ctx;
  }

  function safeCall(fn) {
    var args = Array.prototype.slice.call(arguments, 1);
    if (typeof fn === "function") return fn.apply(null, args);
    return undefined;
  }

  function fingerprintOf(data) {
    if (!data || !data.length) return "";
    var keys = [];
    for (var k in data[0]) {
      if (Object.prototype.hasOwnProperty.call(data[0], k)) keys.push(k);
    }
    keys.sort();
    var sampleSize = Math.min(data.length, 20);
    var numericFields = [];
    for (var i = 0; i < keys.length; i++) {
      var field = keys[i];
      var numericCount = 0;
      for (var j = 0; j < sampleSize; j++) {
        var v = data[j][field];
        if (v !== "" && v != null && !isNaN(+v)) numericCount++;
      }
      if (numericCount / sampleSize >= 0.8) numericFields.push(field);
    }
    return keys.join("|") + "::" + numericFields.join("|");
  }

  function buildFieldProfile(data) {
    var profile = { fields: [], numericFields: [], rowCount: 0, fingerprint: "" };
    if (!data || !data.length) return profile;
    profile.rowCount = data.length;
    var keys = [];
    for (var k in data[0]) {
      if (Object.prototype.hasOwnProperty.call(data[0], k)) keys.push(k);
    }
    keys.sort();
    profile.fields = keys.slice();
    var sampleSize = Math.min(data.length, 20);
    for (var i = 0; i < keys.length; i++) {
      var field = keys[i];
      var numericCount = 0;
      for (var j = 0; j < sampleSize; j++) {
        var v = data[j][field];
        if (v !== "" && v != null && !isNaN(+v)) numericCount++;
      }
      if (numericCount / sampleSize >= 0.8) profile.numericFields.push(field);
    }
    profile.fingerprint = profile.fields.join("|") + "::" + profile.numericFields.join("|");
    return profile;
  }

  function currentCsvName() {
    var c = requireCtx();
    return safeCall(c.getSelectedCsv) || "default";
  }

  function currentCsvData() {
    var c = requireCtx();
    return safeCall(c.getCsvData) || null;
  }

  function storageKeyFor(csvName, fingerprint) {
    var name = (csvName || "default") + "";
    var fp = fingerprint || "";
    return CONFIG_STORAGE_PREFIX + name.replace(/\s+/g, "_") + ":" + fp;
  }

  function currentFingerprint() {
    return fingerprintOf(currentCsvData());
  }

  function currentStorageKey() {
    return storageKeyFor(currentCsvName(), currentFingerprint());
  }

  function allStorageKeysForCsv(csvName) {
    var prefix = CONFIG_STORAGE_PREFIX + (csvName || "default").replace(/\s+/g, "_") + ":";
    var keys = [];
    for (var i = 0; i < localStorage.length; i++) {
      var k = localStorage.key(i);
      if (k && k.indexOf(prefix) === 0) keys.push(k);
    }
    return keys;
  }

  function readBucket(key) {
    try {
      var raw = localStorage.getItem(key);
      if (!raw) return {};
      var parsed = JSON.parse(raw);
      return (parsed && typeof parsed === "object") ? parsed : {};
    } catch (e) {
      return {};
    }
  }

  function writeBucket(key, configs) {
    localStorage.setItem(key, JSON.stringify(configs));
  }

  function readAllBucketsForCsv(csvName) {
    var keys = allStorageKeysForCsv(csvName);
    var result = {};
    for (var i = 0; i < keys.length; i++) {
      var bucket = readBucket(keys[i]);
      for (var name in bucket) {
        if (Object.prototype.hasOwnProperty.call(bucket, name)) {
          result[name] = bucket[name];
        }
      }
    }
    return result;
  }

  function findBucketKeyForName(csvName, configName) {
    var keys = allStorageKeysForCsv(csvName);
    for (var i = 0; i < keys.length; i++) {
      var bucket = readBucket(keys[i]);
      if (bucket && Object.prototype.hasOwnProperty.call(bucket, configName)) {
        return keys[i];
      }
    }
    return null;
  }

  function listNames() {
    var configs = readAllBucketsForCsv(currentCsvName());
    return Object.keys(configs).sort();
  }

  function list() {
    return listNames();
  }

  function refreshSelector() {
    var c = requireCtx();
    if (typeof c.refreshSelector === "function") {
      c.refreshSelector(listNames());
      return;
    }
    var sel = document.getElementById("config-selector");
    if (!sel) return;
    while (sel.firstChild) sel.removeChild(sel.firstChild);
    var names = listNames();
    var opt;
    if (names.length === 0) {
      opt = document.createElement("option");
      opt.setAttribute("value", "");
      opt.innerHTML = "(no saved configs)";
      sel.appendChild(opt);
      return;
    }
    var placeholder = document.createElement("option");
    placeholder.setAttribute("value", "");
    placeholder.innerHTML = "Choose a saved config...";
    sel.appendChild(placeholder);
    for (var i = 0; i < names.length; i++) {
      opt = document.createElement("option");
      opt.setAttribute("value", names[i]);
      opt.innerHTML = names[i];
      sel.appendChild(opt);
    }
  }

  function collectCurrentConfig() {
    var c = requireCtx();
    var cfg = {};
    cfg.schemaVersion = CONFIG_SCHEMA_VERSION;
    cfg.savedAt = (new Date()).toISOString();
    cfg.csvName = currentCsvName();
    cfg.fieldProfile = buildFieldProfile(currentCsvData());
    cfg.visualizationType = safeCall(c.getVisualizationType);
    cfg.dataFields = safeCall(c.getDataFields) || [];
    cfg.tsField = safeCall(c.getTsField);
    cfg.tsFormat = safeCall(c.getTsFormat);
    cfg.tsFormatSelectorValue = safeCall(c.getTsFormatSelectorValue);
    cfg.histogram = safeCall(c.getHistogram) || { minBinX: "0", maxBinX: "10", binSize: "10" };
    cfg.trendRegressionType = safeCall(c.getTrendRegressionType) || "all";
    cfg.chart = safeCall(c.getChartSize) || { width: "960", height: "500" };
    return cfg;
  }

  function save(name) {
    name = (name || "").trim();
    if (!name) return { ok: false, error: "Please enter a name for the config." };
    var cfg = collectCurrentConfig();
    var key = currentStorageKey();
    var bucket = readBucket(key);
    bucket[name] = cfg;
    writeBucket(key, bucket);
    refreshSelector();
    var sel = document.getElementById("config-selector");
    if (sel) sel.value = name;
    return { ok: true, config: cfg };
  }

  function validate(cfg) {
    var issues = [];
    if (!cfg) return { ok: false, issues: ["Config is empty."], sanitized: null };
    if (!cfg.schemaVersion) {
      issues.push("Config has no schemaVersion; treating as legacy.");
    } else if (cfg.schemaVersion > CONFIG_SCHEMA_VERSION) {
      issues.push("Config schema version " + cfg.schemaVersion + " is newer than current " + CONFIG_SCHEMA_VERSION + "; parts may be ignored.");
    }

    var data = currentCsvData();
    var currentProfile = buildFieldProfile(data);
    if (currentProfile.fields.length === 0) {
      issues.push("CSV field profile is not available yet.");
    }

    var sanitized = {
      schemaVersion: CONFIG_SCHEMA_VERSION,
      savedAt: cfg.savedAt || null,
      csvName: currentCsvName(),
      fieldProfile: currentProfile,
      visualizationType: cfg.visualizationType || "timeseries",
      dataFields: [],
      tsField: cfg.tsField || null,
      tsFormat: cfg.tsFormat || "seconds",
      tsFormatSelectorValue: cfg.tsFormatSelectorValue || "seconds",
      histogram: {
        minBinX: cfg.histogram && cfg.histogram.minBinX != null ? cfg.histogram.minBinX : "0",
        maxBinX: cfg.histogram && cfg.histogram.maxBinX != null ? cfg.histogram.maxBinX : "10",
        binSize: cfg.histogram && cfg.histogram.binSize != null ? cfg.histogram.binSize : "10"
      },
      trendRegressionType: cfg.trendRegressionType || "all",
      chart: {
        width: cfg.chart && cfg.chart.width != null ? cfg.chart.width : "960",
        height: cfg.chart && cfg.chart.height != null ? cfg.chart.height : "500"
      }
    };

    var validVizTypes = ["timeseries", "histogram", "table", "trendplot"];
    if (validVizTypes.indexOf(sanitized.visualizationType) === -1) {
      issues.push("Invalid visualizationType: " + sanitized.visualizationType + "; falling back to timeseries.");
      sanitized.visualizationType = "timeseries";
    }

    if (currentProfile.fields.length > 0) {
      if (cfg.dataFields && cfg.dataFields.length) {
        for (var i = 0; i < cfg.dataFields.length; i++) {
          var f = cfg.dataFields[i];
          if (currentProfile.fields.indexOf(f) !== -1) {
            sanitized.dataFields.push(f);
          } else {
            issues.push("Data field '" + f + "' not in current CSV; dropped.");
          }
        }
      }
      if (sanitized.tsField && currentProfile.fields.indexOf(sanitized.tsField) === -1) {
        issues.push("Timestamp field '" + sanitized.tsField + "' not in current CSV; cleared.");
        sanitized.tsField = null;
      }
    }

    var validTsFmt = ["seconds", "ms", "custom"];
    if (validTsFmt.indexOf(sanitized.tsFormatSelectorValue) === -1) {
      issues.push("Invalid tsFormatSelectorValue: " + sanitized.tsFormatSelectorValue + "; using seconds.");
      sanitized.tsFormatSelectorValue = "seconds";
      sanitized.tsFormat = "seconds";
    }

    var validReg = ["all", "linear", "polynomial", "exponential", "power", "logarithmic"];
    if (validReg.indexOf(sanitized.trendRegressionType) === -1) {
      issues.push("Invalid trendRegressionType: " + sanitized.trendRegressionType + "; using all.");
      sanitized.trendRegressionType = "all";
    }

    var h = sanitized.histogram;
    h.minBinX = parseFloat(h.minBinX);
    h.maxBinX = parseFloat(h.maxBinX);
    h.binSize = parseInt(h.binSize, 10);
    if (isNaN(h.minBinX)) { h.minBinX = 0; issues.push("Invalid histogram minBinX; using 0."); }
    if (isNaN(h.maxBinX)) { h.maxBinX = 10; issues.push("Invalid histogram maxBinX; using 10."); }
    if (isNaN(h.binSize) || h.binSize <= 0) { h.binSize = 10; issues.push("Invalid histogram binSize; using 10."); }
    if (h.minBinX >= h.maxBinX) {
      issues.push("histogram minBinX (" + h.minBinX + ") >= maxBinX (" + h.maxBinX + "); reset to defaults.");
      h.minBinX = 0;
      h.maxBinX = 10;
    }

    sanitized.chart.width = parseInt(sanitized.chart.width, 10);
    sanitized.chart.height = parseInt(sanitized.chart.height, 10);
    if (isNaN(sanitized.chart.width) || sanitized.chart.width <= 0) {
      sanitized.chart.width = 960;
      issues.push("Invalid chart width; using 960.");
    }
    if (isNaN(sanitized.chart.height) || sanitized.chart.height <= 0) {
      sanitized.chart.height = 500;
      issues.push("Invalid chart height; using 500.");
    }

    if (cfg.fieldProfile && cfg.fieldProfile.fingerprint && currentProfile.fingerprint && cfg.fieldProfile.fingerprint !== currentProfile.fingerprint) {
      issues.push("Current CSV field profile differs from the profile when config was saved.");
    }

    return { ok: true, issues: issues, sanitized: sanitized };
  }

  function applyConfigToUi(sanitized) {
    if (!sanitized) return;
    var c = requireCtx();

    if (sanitized.visualizationType != null) safeCall(c.setVisualizationType, sanitized.visualizationType);
    safeCall(c.resetParamFields);
    safeCall(c.populateParamSelectors);

    if (sanitized.dataFields && sanitized.dataFields.length) safeCall(c.setDataFields, sanitized.dataFields);
    if (sanitized.tsField != null) safeCall(c.setTsField, sanitized.tsField);
    if (sanitized.tsFormatSelectorValue != null) safeCall(c.setTsFormatSelectorValue, sanitized.tsFormatSelectorValue);
    safeCall(c.setTsFormat, sanitized.tsFormat || "seconds");
    if (sanitized.histogram) safeCall(c.setHistogram, sanitized.histogram);
    if (sanitized.trendRegressionType != null) safeCall(c.setTrendRegressionType, sanitized.trendRegressionType);
    if (sanitized.chart) safeCall(c.setChartSize, sanitized.chart);
  }

  function load(name) {
    name = (name || "").trim();
    if (!name) return { ok: false, error: "Please select a config to load." };
    var csvName = currentCsvName();
    var bucketKey = findBucketKeyForName(csvName, name);
    if (!bucketKey) return { ok: false, error: "Config not found." };
    var bucket = readBucket(bucketKey);
    var cfg = bucket[name];
    if (!cfg) return { ok: false, error: "Config not found." };
    var result = validate(cfg);
    if (!result.ok) {
      return { ok: false, error: result.issues.join(" ") || "Config validation failed." };
    }
    applyConfigToUi(result.sanitized);
    var nameInput = document.getElementById("config-name");
    if (nameInput) nameInput.value = name;
    return { ok: true, issues: result.issues };
  }

  function remove(name) {
    name = (name || "").trim();
    if (!name) return { ok: false, error: "Please select a config to delete." };
    var csvName = currentCsvName();
    var bucketKey = findBucketKeyForName(csvName, name);
    if (!bucketKey) return { ok: false, error: "Config not found." };
    var bucket = readBucket(bucketKey);
    delete bucket[name];
    if (Object.keys(bucket).length === 0) {
      localStorage.removeItem(bucketKey);
    } else {
      writeBucket(bucketKey, bucket);
    }
    refreshSelector();
    return { ok: true };
  }

  function init(context) {
    _ctx = context || {};
  }

  return {
    SCHEMA_VERSION: CONFIG_SCHEMA_VERSION,
    init: init,
    stableKey: storageKeyFor,
    buildFieldProfile: buildFieldProfile,
    list: list,
    listNames: listNames,
    refreshSelector: refreshSelector,
    save: save,
    load: load,
    remove: remove,
    validate: validate,
    collect: collectCurrentConfig
  };
})();
