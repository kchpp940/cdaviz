function getBaseUrl(){
  var port = window.location.port == "" ? "" : ":"+ window.location.port;
  var baseUrl = window.location.protocol + "//" + window.location.hostname + port;
  return baseUrl;
}

var ERROR_TYPES = {
  FILE_TOO_LARGE: 'file_too_large',
  FILE_NOT_FOUND: 'file_not_found',
  EMPTY_FILE: 'empty_file',
  EMPTY_RESPONSE: 'empty_response',
  PARSE_ERROR: 'parse_error',
  NO_DATA: 'no_data',
  NO_HEADER: 'no_header',
  NETWORK_ERROR: 'network_error',
  READ_ERROR: 'read_error',
  MEMORY_ERROR: 'memory_error',
  UNKNOWN_ERROR: 'unknown_error'
};

var ERROR_MESSAGES = {
  file_too_large: '文件过大，无法读取',
  file_not_found: '文件不存在',
  empty_file: 'CSV文件内容为空',
  empty_response: '服务器返回空数据',
  parse_error: 'CSV格式解析失败',
  no_data: '没有有效的数据行',
  no_header: '无法识别CSV表头',
  network_error: '网络连接失败，无法加载CSV文件',
  read_error: '文件读取失败',
  memory_error: '内存不足，无法读取大文件',
  unknown_error: '未知错误'
};

var MAX_FILE_SIZE = 100 * 1024 * 1024;

function formatFileSize(bytes){
  if(!bytes || bytes === 0) return 'unknown';
  if(bytes < 1024) return bytes + ' B';
  if(bytes < 1024 * 1024) return (bytes / 1024).toFixed(2) + ' KB';
  if(bytes < 1024 * 1024 * 1024) return (bytes / (1024 * 1024)).toFixed(2) + ' MB';
  return (bytes / (1024 * 1024 * 1024)).toFixed(2) + ' GB';
}

var CsvLoadResult = {
  ok: false,
  data: null,
  error: null,
  message: '',
  filename: '',
  fileSize: 0,
  maxSize: 0,
  details: '',
  statusCode: 0,
  
  reset: function() {
    this.ok = false;
    this.data = null;
    this.error = null;
    this.message = '';
    this.filename = '';
    this.fileSize = 0;
    this.maxSize = 0;
    this.details = '';
    this.statusCode = 0;
  },
  
  setSuccess: function(data, filename) {
    this.reset();
    this.ok = true;
    this.data = data;
    this.filename = filename || '';
  },
  
  setError: function(error, message, options) {
    this.reset();
    this.ok = false;
    this.error = error;
    this.message = message;
    if(options) {
      if(options.filename) this.filename = options.filename;
      if(options.fileSize) this.fileSize = options.fileSize;
      if(options.maxSize) this.maxSize = options.maxSize;
      if(options.details) this.details = options.details;
      if(options.statusCode) this.statusCode = options.statusCode;
    }
  },
  
  getErrorInfo: function() {
    if(this.ok) return null;
    return {
      error: this.error,
      message: this.message,
      filename: this.filename,
      fileSize: this.fileSize,
      maxSize: this.maxSize,
      details: this.details,
      statusCode: this.statusCode
    };
  }
};

var FileLoadStatus = {
  getStatusKey: function(filename) {
    return 'csvFileStatus_' + filename;
  },
  
  getErrorKey: function(filename) {
    return 'csvLoadError_' + filename;
  },
  
  setLoadStatus: function(filename, status) {
    localStorage.setItem(this.getStatusKey(filename), JSON.stringify(status));
  },
  
  getLoadStatus: function(filename) {
    var str = localStorage.getItem(this.getStatusKey(filename));
    if(str) {
      try{ return JSON.parse(str); }catch(e){}
    }
    return null;
  },
  
  clearLoadStatus: function(filename) {
    localStorage.removeItem(this.getStatusKey(filename));
    localStorage.removeItem(this.getErrorKey(filename));
  },
  
  setError: function(filename, errorInfo) {
    localStorage.setItem(this.getErrorKey(filename), JSON.stringify(errorInfo));
  },
  
  getError: function(filename) {
    var str = localStorage.getItem(this.getErrorKey(filename));
    if(str) {
      try{ return JSON.parse(str); }catch(e){}
    }
    return null;
  },
  
  clearAll: function() {
    var prefix = 'csvFileStatus_';
    var errorPrefix = 'csvLoadError_';
    for(var i = localStorage.length - 1; i >= 0; i--) {
      var key = localStorage.key(i);
      if(key.indexOf(prefix) === 0 || key.indexOf(errorPrefix) === 0) {
        localStorage.removeItem(key);
      }
    }
  }
};

function handleLoadError(errorType, options){
  var message = ERROR_MESSAGES[errorType] || ERROR_MESSAGES[ERROR_TYPES.UNKNOWN_ERROR];
  CsvLoadResult.setError(errorType, message, options);
  return CsvLoadResult;
}

function formatErrorDisplay(errorInfo){
  if(!errorInfo || !errorInfo.error) return '';
  var message = ERROR_MESSAGES[errorInfo.error] || errorInfo.message || '加载失败';
  return message + 
    (errorInfo.filename ? ' (' + errorInfo.filename + ')' : '') +
    (errorInfo.fileSize ? ' 当前大小: ' + formatFileSize(errorInfo.fileSize) : '') +
    (errorInfo.maxSize ? '，最大支持: ' + formatFileSize(errorInfo.maxSize) : '');
}
