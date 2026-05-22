var ConfigManager = (function() {

    var STORAGE_PREFIX = 'cdaviz:config:';

    function key(filename) { return STORAGE_PREFIX + filename; }

    function hasLocalStorage() {
        try { return !!window.localStorage; } catch (e) { return false; }
    }

    function load(filename) {
        if (!hasLocalStorage()) return null;
        try {
            var raw = localStorage.getItem(key(filename));
            if (!raw) return null;
            return JSON.parse(raw);
        } catch (e) {
            return null;
        }
    }

    function save(filename, config) {
        if (!hasLocalStorage()) return false;
        try {
            localStorage.setItem(key(filename), JSON.stringify(config));
            return true;
        } catch (e) {
            return false;
        }
    }

    function remove(filename) {
        if (!hasLocalStorage()) return false;
        try { localStorage.removeItem(key(filename)); return true; } catch (e) { return false; }
    }

    function list() {
        if (!hasLocalStorage()) return [];
        var result = [];
        try {
            for (var i = 0; i < localStorage.length; i++) {
                var k = localStorage.key(i);
                if (k && k.indexOf(STORAGE_PREFIX) === 0) {
                    result.push(k.slice(STORAGE_PREFIX.length));
                }
            }
        } catch (e) { }
        return result;
    }

    return {
        load: load,
        save: save,
        remove: remove,
        list: list
    };
})();

function CsvLoadResult(dataSource, config) {
    this.source = dataSource || null;
    this.config = config || null;
    this.ok = !!(dataSource && dataSource.data && dataSource.data.length > 0 && !dataSource.error);
    this.error = dataSource ? (dataSource.error || null) : 'NO_SOURCE';
}

CsvLoadResult.prototype.getFields = function() {
    if (!this.source) return [];
    return this.source.fields || [];
};

CsvLoadResult.prototype.getRows = function() {
    if (!this.source) return [];
    return this.source.data || this.source.rows || [];
};

CsvLoadResult.prototype.getProfile = function() {
    if (!this.source) return null;
    return this.source.profile || null;
};

CsvLoadResult.prototype.getTypeLabel = function() {
    if (!this.source) return 'unknown';
    return this.source.type || 'unknown';
};
