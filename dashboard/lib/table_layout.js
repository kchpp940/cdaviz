// Table layout primitives: container creation, empty state, and data summary.
// Depends on d3.js v3 and common.js (clearElement) loaded before this file.

function createTableContainer(elementId){
  clearElement(elementId);
  var target = d3.select("#" + elementId);
  var wrapper = target.append("div").attr("class", "table-wrapper");
  wrapper.append("table").attr("border", "1").attr("class", "data-table");
  return wrapper;
}

function showEmptyState(wrapper, message){
  wrapper.select(".data-table").remove();
  wrapper.append("p")
    .attr("class", "empty-state")
    .style("font-weight", "bold")
    .style("color", "#999")
    .text(message || "No data to display.");
}

function showDataSummary(wrapper, rowCount, colCount){
  wrapper.append("p")
    .attr("class", "data-summary")
    .style("font-size", "11px")
    .style("color", "#666")
    .style("margin-top", "4px")
    .text("Showing " + rowCount + " rows x " + colCount + " columns.");
}
