/* common.js - 通用工具与依赖检查
 *
 * 本文件是 dashboard/lib 下最先加载的脚本，提供：
 *   1. 全局 URL 辅助函数 getBaseUrl()；
 *   2. 轻量的依赖注册/检查机制，让页面启动时能快速定位
 *      "哪个脚本漏加载 / 顺序错了"，避免后续新增图表时
 *      出现隐式全局变量依赖。
 *
 * 所有元数据（requires / provides）来自 deps.manifest.json，
 * 这是唯一真源。脚本只需调用 declareDashboardScript("脚本名")
 * 即可注册，无需重复声明依赖。
 */

(function (global) {
    // —— 1. 同步加载 manifest（唯一真源）——
    var manifest = null;
    (function loadManifest() {
        // 优先用 document.currentScript 推导路径，否则回退到默认路径
        var basePath = "lib/";
        try {
            var cur = document.currentScript;
            if (cur && cur.src) {
                var src = cur.src;
                var lastSlash = src.lastIndexOf("/");
                if (lastSlash >= 0) {
                    basePath = src.slice(0, lastSlash + 1);
                }
            }
        } catch (e) { /* 忽略，用默认路径 */ }

        var xhr = new XMLHttpRequest();
        try {
            xhr.open("GET", basePath + "deps.manifest.json", false); // 同步
            xhr.send();
            if (xhr.status === 200 || xhr.status === 0) {
                manifest = JSON.parse(xhr.responseText);
            }
        } catch (e) {
            // manifest 加载失败，后续校验会退化为仅检查已声明的符号
            console.warn("[dashboard/lib] 无法加载 deps.manifest.json，依赖检查将降级");
        }
    })();

    if (!global.__dashboardDeps) {
        global.__dashboardDeps = {
            declared: {},     // 脚本名 -> { requires: [..], provides: [..] }
            provided: {}      // 符号名 -> 来自哪个脚本
        };
    }

    function _resolveSym(sym) {
        var parts = sym.split(".");
        var cur = global;
        for (var i = 0; i < parts.length; i++) {
            if (cur == null || typeof cur[parts[i]] === "undefined") return undefined;
            cur = cur[parts[i]];
        }
        return cur;
    }

    function _lookupMeta(name) {
        if (manifest && manifest.scripts && manifest.scripts[name]) {
            return manifest.scripts[name];
        }
        return null;
    }

    /**
     * 声明一个脚本的依赖 —— 声明即校验。
     *
     * 只需传入脚本名（basename），requires/provides 自动从
     * deps.manifest.json 中读取。若 manifest 中找不到该脚本，
     * 则退化为空依赖（仅注册不校验）。
     *
     * @param {string} name - 脚本标识（如 "generic_trendplot.js"）
     */
    global.declareDashboardScript = function (name) {
        var deps = global.__dashboardDeps;
        if (deps.declared[name]) return;

        var meta = _lookupMeta(name);
        var requires = meta ? (meta.requires || []) : [];
        var provides = meta ? (meta.provides || []) : [];

        // —— 声明即校验：立即检查依赖，缺失则当场阻断 ——
        var missing = [];
        for (var i = 0; i < requires.length; i++) {
            var sym = requires[i];
            if (typeof _resolveSym(sym) === "undefined") {
                missing.push(sym);
            }
        }
        if (missing.length > 0) {
            var msg = "[dashboard/lib] [" + name + "] 声明即校验失败："
                    + "以下全局符号尚未定义，可能是脚本加载顺序错误或脚本缺失："
                    + missing.join(", ");
            console.error(msg);
            throw new Error(msg);
        }

        deps.declared[name] = { requires: requires, provides: provides };
        for (var j = 0; j < provides.length; j++) {
            deps.provided[provides[j]] = name;
        }
    };

    /**
     * 启动期检查：校验所有已声明脚本的 requires 是否都能在全局找到。
     * 若有缺失，以清晰的错误信息抛错，方便定位。
     */
    global.checkDashboardDeps = function () {
        var deps = global.__dashboardDeps;
        var missing = [];
        var scripts = Object.keys(deps.declared);
        for (var i = 0; i < scripts.length; i++) {
            var name = scripts[i];
            var reqs = deps.declared[name].requires;
            for (var j = 0; j < reqs.length; j++) {
                var sym = reqs[j];
                if (typeof _resolveSym(sym) === "undefined") {
                    missing.push("[" + name + "] requires '" + sym + "' but it is not defined");
                }
            }
        }
        if (missing.length > 0) {
            var msg = "[dashboard/lib] 依赖检查失败，请核对脚本加载顺序与是否缺失：\n  - "
                    + missing.join("\n  - ");
            console.error(msg);
            throw new Error(msg);
        }
        console.info("[dashboard/lib] 依赖检查通过，已加载脚本: " + scripts.join(", "));
    };
})(window);


function getBaseUrl() {
    var port = window.location.port == "" ? "" : ":" + window.location.port;
    var baseUrl = window.location.protocol + "//" + window.location.hostname + port;
    return baseUrl;
}
