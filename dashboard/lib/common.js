// Common utilities: base URL, DOM cleanup, and note display.
// This file has no external dependencies and is safe to load first.

function getBaseUrl(){
  var port = window.location.port == "" ? "" : ":"+ window.location.port;
  var baseUrl = window.location.protocol + "//" + window.location.hostname + port;
  return baseUrl;
}

function clearElement(elementId){
  var el = document.getElementById(elementId);
  if (el) {
    while (el.firstChild) {
      el.removeChild(el.firstChild);
    }
  }
}

function showNote(elementId, message){
  var el = document.getElementById(elementId);
  if (el) {
    el.innerHTML = message || "";
  }
}
