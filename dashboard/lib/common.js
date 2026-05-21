function getBaseUrl(){
  var port = window.location.port == "" ? "" : ":"+ window.location.port;
  var baseUrl = window.location.protocol + "//" + window.location.hostname + port;
  return baseUrl;
}

var tsConfig = (function(){
  var STORAGE_KEY = "cdaviz_ts_config";
  var VALID_TYPES = ["seconds", "ms", "iso", "custom"];
  var DEFAULT_TYPE = "seconds";
  var DEFAULT_ISO_FORMAT = "%Y-%m-%dT%H:%M:%S.%LZ";

  var config = {
    type: DEFAULT_TYPE,
    customFormat: ""
  };

  function sanitizeType(type){
    if(VALID_TYPES.indexOf(type) === -1){
      return DEFAULT_TYPE;
    }
    return type;
  }

  function sanitizeCustomFormat(fmt){
    if(typeof fmt !== "string") return "";
    var trimmed = fmt.trim();
    if(trimmed.length === 0) return "";
    if(trimmed.length > 100) return "";
    return trimmed;
  }

  function load(){
    try{
      var saved = localStorage.getItem(STORAGE_KEY);
      if(saved){
        var parsed = JSON.parse(saved);
        config.type = sanitizeType(parsed.type);
        config.customFormat = sanitizeCustomFormat(parsed.customFormat);
        if(config.type === "custom" && config.customFormat === ""){
          config.type = "iso";
        }
      }
    }catch(e){
      config.type = DEFAULT_TYPE;
      config.customFormat = "";
    }
  }

  function save(){
    try{
      localStorage.setItem(STORAGE_KEY, JSON.stringify({
        type: config.type,
        customFormat: config.customFormat
      }));
    }catch(e){}
  }

  return {
    STORAGE_KEY: STORAGE_KEY,
    VALID_TYPES: VALID_TYPES.slice(),
    DEFAULT_TYPE: DEFAULT_TYPE,
    DEFAULT_ISO_FORMAT: DEFAULT_ISO_FORMAT,

    getType: function(){ return config.type; },
    getCustomFormat: function(){ return config.customFormat; },

    setType: function(type){
      var cleanType = sanitizeType(type);
      if(cleanType !== "custom"){
        config.customFormat = "";
      }
      config.type = cleanType;
      save();
    },

    setCustomFormat: function(fmt){
      var cleanFmt = sanitizeCustomFormat(fmt);
      config.customFormat = cleanFmt;
      if(config.type === "custom" && cleanFmt === ""){
        config.type = "iso";
      }
      save();
    },

    set: function(type, customFormat){
      var cleanType = sanitizeType(type);
      var cleanFmt = sanitizeCustomFormat(customFormat);
      if(cleanType === "custom" && cleanFmt === ""){
        cleanType = "iso";
      }
      config.type = cleanType;
      config.customFormat = (cleanType === "custom") ? cleanFmt : "";
      save();
    },

    resolveFormatString: function(){
      if(config.type === "custom" && config.customFormat){
        return config.customFormat;
      }
      return DEFAULT_ISO_FORMAT;
    },

    createParser: function(){
      var fmtStr = this.resolveFormatString();
      var parseDate = d3.time.format.utc(fmtStr).parse;
      var currentType = config.type;

      return function(rawValue){
        if(rawValue instanceof Date){
          return isNaN(rawValue.getTime()) ? null : rawValue;
        }
        var parsed;
        switch(currentType){
        case "seconds":
          var sec = +rawValue;
          parsed = isNaN(sec) ? null : new Date(sec * 1000);
          break;
        case "ms":
          var ms = +rawValue;
          parsed = isNaN(ms) ? null : new Date(ms);
          break;
        case "custom":
        case "iso":
        default:
          parsed = parseDate(rawValue);
        }
        return (parsed && !isNaN(parsed.getTime())) ? parsed : null;
      };
    },

    forRender: function(){
      return {
        type: config.type,
        customFormat: config.customFormat,
        formatString: this.resolveFormatString()
      };
    },

    validateAndNormalize: function(renderCfg){
      var cfg = renderCfg || {};
      var cleanType = sanitizeType(cfg.type);
      var cleanFmt = sanitizeCustomFormat(cfg.customFormat);
      if(cleanType === "custom" && cleanFmt === ""){
        cleanType = "iso";
        cleanFmt = "";
      }
      if(cleanType !== "custom"){
        cleanFmt = "";
      }
      var fmtStr = (cleanType === "custom" && cleanFmt) ? cleanFmt : DEFAULT_ISO_FORMAT;
      return {
        type: cleanType,
        customFormat: cleanFmt,
        formatString: fmtStr
      };
    },

    load: load,

    _sanitizeType: sanitizeType,
    _sanitizeCustomFormat: sanitizeCustomFormat
  };
})();

tsConfig.load();