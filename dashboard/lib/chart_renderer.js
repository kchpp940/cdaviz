/* Unified chart rendering registry.
 *
 * Page layer:  ChartRenderer.render(cfg)
 * Chart modules: ChartRenderer.register("charttype", adapter)
 *
 * Each adapter must provide:
 *   - validate(cfg) : { ok: true } or { ok: false, message: "..." }
 *   - render(cfg)   : renders into cfg.target using cfg.dataset
 *
 * This file contains ONLY the registry + base validation + dispatch.
 * Per-chart adapters live inside their respective generic_*.js modules.
 */
var ChartRenderer = (function () {

  var adapters = {};

  function register(type, adapter) {
    adapters[type] = adapter;
  }

  function baseValidate(cfg) {
    if (!cfg || !cfg.type) {
      return { ok: false, message: "Render config is missing a chart type." };
    }
    if (!cfg.target) {
      return { ok: false, message: "Render config is missing a target element id." };
    }
    if (!cfg.dataset || cfg.dataset.length === 0) {
      return { ok: false, message: "Render config has no dataset to visualize." };
    }
    return { ok: true };
  }

  function render(cfg) {
    var baseResult = baseValidate(cfg);
    if (!baseResult.ok) {
      alert(baseResult.message);
      return false;
    }
    var adapter = adapters[cfg.type];
    if (!adapter) {
      alert("Unknown chart type: " + cfg.type);
      return false;
    }
    if (adapter.validate) {
      var result = adapter.validate(cfg);
      if (result && !result.ok) {
        alert(result.message);
        return false;
      }
    }
    adapter.render(cfg);
    return true;
  }

  return {
    render: render,
    register: register
  };
})();
