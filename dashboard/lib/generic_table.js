//based off...
//http://www.d3noob.org/2013/02/add-html-table-to-your-d3js-graph.html
//http://bl.ocks.org/d3noob/473f0cf66196a008cf99
//http://stackoverflow.com/questions/9268645/creating-a-table-linked-to-a-csv-file

function renderGenericTable(baseElementIdToRenderInside,data,columns) {

    var wrapper = createTableContainer(baseElementIdToRenderInside);
    var table = wrapper.select(".data-table");

    if (!data || data.length === 0 || !columns || columns.length === 0) {
        showEmptyState(wrapper, "No rows or columns to display.");
        return wrapper;
    }

    var thead = table.append("thead"),
        tbody = table.append("tbody");

    thead.append("tr")
        .selectAll("th")
        .data(columns)
        .enter()
        .append("th")
            .text(function(column) { return column; });

    var rows = tbody.selectAll("tr")
        .data(data)
        .enter()
        .append("tr");

    rows.selectAll("td")
        .data(function(row) {
            return columns.map(function(column) {
                return {column: column, value: row[column]};
            });
        })
        .enter()
        .append("td")
        .attr("style", "font: 10px sans-serif;")
            .html(function(d) { return d.value; });

    showDataSummary(wrapper, data.length, columns.length);

    return wrapper;
}
