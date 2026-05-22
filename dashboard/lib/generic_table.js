//based off...
//http://www.d3noob.org/2013/02/add-html-table-to-your-d3js-graph.html
//http://bl.ocks.org/d3noob/473f0cf66196a008cf99
//http://stackoverflow.com/questions/9268645/creating-a-table-linked-to-a-csv-file
//extended with per-column sorting, keyword filter, and pagination to handle large CSVs.
//Refactored into an instance-level TableController so each table owns its own state
//and internal sort/filter/pagination never depends on a global singleton.

var genericTableStyle = "font: 10px sans-serif;";
var genericTableHeaderSortAscStyle = "background: #9ecae1;";
var genericTableHeaderSortDescStyle = "background: #6baed6;";
var genericTableHeaderStyle = "cursor: pointer; background: #e6e6e6; padding: 4px 8px; text-align: left; font-weight: bold;";
var genericTableCellStyle = "padding: 2px 6px; border: 1px solid #ccc;";
var genericTableToolbarStyle = "margin-bottom: 6px; font: 12px sans-serif;";
var genericTablePagerStyle = "margin-top: 6px; font: 12px sans-serif;";

function _genericTableAsc(a, b, col) {
    var va = a[col], vb = b[col];
    var na = parseFloat(va), nb = parseFloat(vb);
    if (!isNaN(na) && !isNaN(nb)) { return na - nb; }
    if (va < vb) return -1;
    if (va > vb) return 1;
    return 0;
}

function _genericTableDesc(a, b, col) {
    return _genericTableAsc(b, a, col);
}

function _genericTableApplyFilter(data, columns, keyword) {
    if (!keyword) return data;
    var kw = keyword.toLowerCase();
    return data.filter(function (row) {
        for (var i = 0; i < columns.length; i++) {
            var v = row[columns[i]];
            if (v != null && String(v).toLowerCase().indexOf(kw) >= 0) return true;
        }
        return false;
    });
}

function _genericTableSortArray(data, sortCol, sortDir) {
    if (!sortCol) return data;
    var copy = data.slice();
    if (sortDir === "asc") {
        copy.sort(function (a, b) { return _genericTableAsc(a, b, sortCol); });
    } else {
        copy.sort(function (a, b) { return _genericTableDesc(a, b, sortCol); });
    }
    return copy;
}

function _genericTableAllColumns(data) {
    if (!data || data.length === 0) return [];
    var cols = [];
    var seen = {};
    for (var i = 0; i < Math.min(data.length, 10); i++) {
        for (var k in data[i]) {
            if (!seen[k]) {
                seen[k] = true;
                cols.push(k);
            }
        }
    }
    return cols;
}

function TableController(baseElementId, data, columns) {
    this.baseElementId = baseElementId;
    this.data = data;
    this.columns = (columns && columns.length) ? columns.slice() : _genericTableAllColumns(data);
    this.sortCol = null;
    this.sortDir = "asc";
    this.keyword = "";
    this.page = 1;
    this.pageSize = 50;
    this._root = null;
    this._thead = null;
    this._tbody = null;
    this._toolbar = null;
    this._pager = null;
    this._totalLabel = null;
}

TableController.prototype.render = function () {
    var self = this;
    self._root = d3.select("#" + self.baseElementId);

    self._toolbar = self._root.append("div")
        .attr("class", "generic-table-toolbar")
        .attr("style", genericTableToolbarStyle);

    self._toolbar.append("label").text("Filter: ");
    var filterInput = self._toolbar.append("input")
        .attr("type", "text")
        .attr("size", "30")
        .attr("placeholder", "keyword (searches all visible columns)");
    filterInput.on("input", function () {
        self.keyword = this.value;
        self.page = 1;
        self._drawBody();
    });

    self._toolbar.append("label")
        .attr("style", "margin-left: 16px;")
        .text("Rows per page: ");
    var pageSizeSelect = self._toolbar.append("select");
    [10, 25, 50, 100, 250, 500].forEach(function (n) {
        pageSizeSelect.append("option")
            .attr("value", n)
            .property("selected", n === self.pageSize)
            .text(n);
    });
    pageSizeSelect.on("change", function () {
        self.pageSize = parseInt(this.value, 10);
        self.page = 1;
        self._drawBody();
    });

    self._totalLabel = self._toolbar.append("span")
        .attr("style", "margin-left: 16px;");

    var table = self._root.append("table")
        .attr("border", "1")
        .attr("class", "generic-table");
    self._thead = table.append("thead");
    self._tbody = table.append("tbody");

    self._drawHeader();
    self._drawBody();
    return table;
};

TableController.prototype._drawHeader = function () {
    var self = this;
    self._thead.selectAll("tr").remove();
    self._thead.append("tr")
        .selectAll("th")
        .data(self.columns)
        .enter()
        .append("th")
        .attr("style", function (d) {
            var s = genericTableHeaderStyle + genericTableStyle;
            if (d === self.sortCol) {
                s += self.sortDir === "asc"
                    ? genericTableHeaderSortAscStyle
                    : genericTableHeaderSortDescStyle;
            }
            return s;
        })
        .text(function (d) {
            var suffix = d === self.sortCol
                ? (self.sortDir === "asc" ? " ▲" : " ▼")
                : "";
            return d + suffix;
        })
        .on("click", function (d) {
            if (self.sortCol === d) {
                self.sortDir = self.sortDir === "asc" ? "desc" : "asc";
            } else {
                self.sortCol = d;
                self.sortDir = "asc";
            }
            self._drawHeader();
            self._drawBody();
        });
};

TableController.prototype._computeVisible = function () {
    var filtered = _genericTableApplyFilter(this.data, this.columns, this.keyword);
    return _genericTableSortArray(filtered, this.sortCol, this.sortDir);
};

TableController.prototype._clampPage = function (totalRows) {
    var totalPages = Math.max(1, Math.ceil(totalRows / this.pageSize));
    if (this.page > totalPages) this.page = totalPages;
    if (this.page < 1) this.page = 1;
    return totalPages;
};

TableController.prototype._drawBody = function () {
    var self = this;
    var visible = self._computeVisible();
    var totalPages = self._clampPage(visible.length);
    var start = (self.page - 1) * self.pageSize;
    var pageRows = visible.slice(start, start + self.pageSize);

    var rows = self._tbody.selectAll("tr").data(pageRows, function (d, i) { return i; });
    rows.exit().remove();

    if (visible.length === 0) {
        var emptyRow = self._tbody.append("tr");
        emptyRow.append("td")
            .attr("colspan", self.columns.length)
            .attr("style", genericTableCellStyle + genericTableStyle + "text-align: center; color: #888; padding: 16px;")
            .text(self.keyword
                ? "No rows match the current filter."
                : "No data to display.");
    } else {
        var rowsEnter = rows.enter().append("tr");
        rowsEnter.selectAll("td")
            .data(function (row) {
                return self.columns.map(function (col) {
                    return { column: col, value: row[col] };
                });
            })
            .enter()
            .append("td")
            .attr("style", genericTableCellStyle + genericTableStyle)
            .html(function (d) { return d.value == null ? "" : d.value; });

        self._tbody.selectAll("tr").selectAll("td")
            .data(function (row) {
                return self.columns.map(function (col) {
                    return { column: col, value: row[col] };
                });
            })
            .html(function (d) { return d.value == null ? "" : d.value; });
    }

    self._totalLabel.text(
        "Showing " + (start + (pageRows.length ? 1 : 0)) +
        "–" + (start + pageRows.length) +
        " of " + visible.length +
        (self.keyword ? " (filtered from " + self.data.length + ")" : "")
    );

    self._drawPager(totalPages);
};

TableController.prototype._drawPager = function (totalPages) {
    var self = this;
    if (!self._pager) {
        self._pager = self._root.append("div")
            .attr("class", "generic-table-pager")
            .attr("style", genericTablePagerStyle);
    }
    self._pager.selectAll("*").remove();

    self._pager.append("button")
        .text("« First")
        .property("disabled", self.page === 1)
        .on("click", function () { self.page = 1; self._drawBody(); });
    self._pager.append("button")
        .text("‹ Prev")
        .property("disabled", self.page === 1)
        .on("click", function () { self.page = Math.max(1, self.page - 1); self._drawBody(); });

    var pageInput = self._pager.append("input")
        .attr("type", "number")
        .attr("min", 1)
        .attr("max", totalPages)
        .attr("size", 5)
        .attr("style", "margin: 0 6px; width: 60px;")
        .property("value", self.page);
    pageInput.on("change", function () {
        var v = parseInt(this.value, 10);
        if (!isNaN(v)) {
            self.page = Math.min(totalPages, Math.max(1, v));
            self._drawBody();
        }
    });

    self._pager.append("span")
        .attr("style", "margin: 0 6px;")
        .text("of " + totalPages);

    self._pager.append("button")
        .text("Next ›")
        .property("disabled", self.page >= totalPages)
        .on("click", function () { self.page = Math.min(totalPages, self.page + 1); self._drawBody(); });
    self._pager.append("button")
        .text("Last »")
        .property("disabled", self.page >= totalPages)
        .on("click", function () { self.page = totalPages; self._drawBody(); });
};

TableController.prototype.updateColumns = function (columns) {
    this.columns = (columns && columns.length) ? columns.slice() : _genericTableAllColumns(this.data);
    this.page = 1;
    if (this.columns.indexOf(this.sortCol) < 0) {
        this.sortCol = null;
        this.sortDir = "asc";
    }
    this._clampPage(_genericTableApplyFilter(this.data, this.columns, this.keyword).length);
    this._drawHeader();
    this._drawBody();
};

TableController.prototype.destroy = function () {
    if (this._root) {
        this._root.selectAll("*").remove();
    }
    this._root = null;
    this._thead = null;
    this._tbody = null;
    this._toolbar = null;
    this._pager = null;
    this._totalLabel = null;
};

function renderGenericTable(baseElementIdToRenderInside, data, columns) {
    var controller = new TableController(baseElementIdToRenderInside, data, columns);
    controller.render();
    return controller;
}
