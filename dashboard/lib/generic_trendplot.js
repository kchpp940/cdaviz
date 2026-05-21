//based off
//http://bl.ocks.org/benvandyke/8459843
//and perhaps
//http://bl.ocks.org/mbostock/3883245
//http://bl.ocks.org/ZJONSSON/3918369

//Define general dimensions
var chartSizing = {'margins': {}, 'width': 0, 'height': 0};
chartSizing.margins = {top: 20, right: 80, bottom: 30, left: 50};
chartSizing.width = 960 - chartSizing.margins.left - chartSizing.margins.right;
chartSizing.height = 500 - chartSizing.margins.top - chartSizing.margins.bottom;

function isValidNumber(val) {
  return val != null && !isNaN(val) && isFinite(val);
}

function isValidRegressionResult(reg) {
  if (!reg || !reg.equation) return false;
  for (var i = 0; i < reg.equation.length; i++) {
    if (!isValidNumber(reg.equation[i])) return false;
  }
  return isValidNumber(reg.r2);
}

function filterPtsForRegressionType(pts, type) {
  switch (type) {
    case "logarithmic":
      return pts.filter(function(p) { return p[0] > 0; });
    case "power":
      return pts.filter(function(p) { return p[0] > 0 && p[1] > 0; });
    case "exponential":
      return pts.filter(function(p) { return p[1] > 0; });
    case "polynomial":
    case "linear":
    default:
      return pts;
  }
}

function formatEquation(reg, type) {
  if (!isValidRegressionResult(reg)) return null;
  switch (type) {
    case "linear":
      return "Lin: y = " + reg.equation[0].toFixed(4) + "x + " + reg.equation[1].toFixed(2) + ", r2 = " + reg.r2.toFixed(3);
    case "polynomial":
      return "Poly: y = " + reg.equation[2].toFixed(4) + "x^2 + " + reg.equation[1].toFixed(4) + "x + " + reg.equation[0].toFixed(2) + ", r2 = " + reg.r2.toFixed(3);
    case "exponential":
      return "Exp: y = " + reg.equation[0].toFixed(4) + "e^(" + reg.equation[1].toFixed(4) + "x), r2 = " + reg.r2.toFixed(3);
    case "power":
      return "Pow: y = " + reg.equation[0].toFixed(4) + "x^" + reg.equation[1].toFixed(2) + ", r2 = " + reg.r2.toFixed(3);
    case "logarithmic":
      return "Log: y = " + reg.string + ", r2 = " + reg.r2.toFixed(3);
    default:
      return null;
  }
}

function calculateRegressionValue(reg, type, x) {
  if (!isValidRegressionResult(reg)) return null;
  var y;
  switch (type) {
    case "polynomial":
      y = reg.equation[2] * Math.pow(x, 2) + reg.equation[1] * x + reg.equation[0];
      break;
    case "exponential":
      y = reg.equation[0] * Math.exp(x * reg.equation[1]);
      break;
    case "power":
      y = reg.equation[0] * Math.pow(x, reg.equation[1]);
      break;
    case "logarithmic":
      y = reg.equation[0] + reg.equation[1] * Math.log(x);
      break;
    case "linear":
    default:
      y = reg.equation[0] * x + reg.equation[1];
  }
  return isValidNumber(y) ? y : null;
}

function renderGenericTrendplot(baseElementIdToRenderInside,dataset,xField,yField,settings){

  if(settings.width != null){
    chartSizing.width = settings.width - chartSizing.margins.left - chartSizing.margins.right;
  }

  if(settings.height != null){
    chartSizing.height = settings.height - chartSizing.margins.top - chartSizing.margins.bottom;
  }

  var requestedYFields = Array.isArray(yField) ? yField : [yField];
  var availableFields = Object.keys(dataset[0] || {});
  var filteredInfo = {
    xFieldInvalid: false,
    xInvalidRows: 0,
    totalRows: dataset.length,
    validRows: 0,
    missingFields: [],
    emptyFields: [],
    domainFiltered: {}
  };

  if (availableFields.indexOf(xField) < 0) {
    filteredInfo.xFieldInvalid = true;
    var note = document.getElementById('note');
    if (note) note.innerHTML = "x 字段 '" + xField + "' 不存在于数据中，无法绘制趋势图。";
    return;
  }

  var pointTable = [];
  dataset.forEach(function(d) {
    var xv = parseFloat(d[xField]);
    if (!isValidNumber(xv)) {
      filteredInfo.xInvalidRows++;
      return;
    }
    var row = { x: xv, seriesValues: {} };
    requestedYFields.forEach(function(yF) {
      if (availableFields.indexOf(yF) >= 0) {
        var yv = parseFloat(d[yF]);
        if (isValidNumber(yv)) {
          row.seriesValues[yF] = yv;
        }
      }
    });
    pointTable.push(row);
  });
  filteredInfo.validRows = pointTable.length;

  var validFields = [];
  requestedYFields.forEach(function(yF) {
    if (availableFields.indexOf(yF) < 0) {
      filteredInfo.missingFields.push(yF);
      return;
    }
    var pts = [];
    pointTable.forEach(function(row) {
      if (row.seriesValues.hasOwnProperty(yF)) {
        pts.push([row.x, row.seriesValues[yF]]);
      }
    });
    if (pts.length < 2) {
      filteredInfo.emptyFields.push(yF);
      return;
    }
    validFields.push({ field: yF, pts: pts });
  });

  var allRegTypes = ["linear", "polynomial", "exponential", "power", "logarithmic"];
  var regressionTypes = (settings && Array.isArray(settings.regressionTypes) && settings.regressionTypes.length > 0)
    ? settings.regressionTypes.filter(function(t) { return allRegTypes.indexOf(t) >= 0; })
    : allRegTypes;

  var seriesList = validFields.map(function(vf, fi) {
    var basePts = vf.pts;
    var field = vf.field;
    var regResults = {};
    var validRegTypes = [];

    regressionTypes.forEach(function(type) {
      var filteredPts = filterPtsForRegressionType(basePts, type);
      var skipped = basePts.length - filteredPts.length;
      if (skipped > 0) {
        if (!filteredInfo.domainFiltered[field]) {
          filteredInfo.domainFiltered[field] = {};
        }
        filteredInfo.domainFiltered[field][type] = skipped;
      }
      if (filteredPts.length < 2) return;
      try {
        var reg;
        if (type === "polynomial") {
          reg = regression('polynomial', filteredPts, 2);
        } else {
          reg = regression(type, filteredPts);
        }
        if (isValidRegressionResult(reg)) {
          regResults[type] = { reg: reg, pts: filteredPts };
          validRegTypes.push(type);
        }
      } catch (e) {
      }
    });

    var lines = [];
    var eqs = [];
    validRegTypes.forEach(function(type) {
      var entry = regResults[type];
      var eq = formatEquation(entry.reg, type);
      if (eq) eqs.push(eq);
      var extrapolatedPts = [];
      for (var i = 0; i < entry.pts.length; i++) {
        var val = entry.pts[i][0];
        var yVal = calculateRegressionValue(entry.reg, type, val);
        if (yVal != null) {
          extrapolatedPts.push({x: val, y: yVal});
        }
      }
      if (extrapolatedPts.length > 0) {
        lines.push({
          type: type,
          name: field + " (" + type + ")",
          values: extrapolatedPts,
          colorIndex: fi
        });
      }
    });

    return {
      field: field,
      colorIndex: fi,
      scatterPts: basePts,
      regressionLines: lines,
      equations: eqs
    };
  }).filter(function(s) {
    return s.regressionLines.length > 0;
  });

  var note = document.getElementById('note');
  if (note) {
    var msgs = [];
    if (filteredInfo.xInvalidRows > 0) {
      msgs.push("x 无效 " + filteredInfo.xInvalidRows + "/" + filteredInfo.totalRows + " 行");
    }
    if (filteredInfo.missingFields.length > 0) {
      msgs.push("不存在: " + filteredInfo.missingFields.join(", "));
    }
    if (filteredInfo.emptyFields.length > 0) {
      msgs.push("数据不足: " + filteredInfo.emptyFields.join(", "));
    }
    var domainMsgs = [];
    Object.keys(filteredInfo.domainFiltered).forEach(function(f) {
      var types = filteredInfo.domainFiltered[f];
      var typeNames = Object.keys(types).map(function(t) {
        return t + "(-" + types[t] + ")";
      });
      domainMsgs.push(f + "[" + typeNames.join(",") + "]");
    });
    if (domainMsgs.length > 0) {
      msgs.push("定义域过滤: " + domainMsgs.join(" "));
    }
    if (msgs.length > 0) {
      note.innerHTML = "提示: " + msgs.join("；") + "。";
    } else {
      note.innerHTML = "";
    }
  }

  if (seriesList.length === 0) {
    if (note) note.innerHTML = "没有可用于趋势分析的有效数据字段。";
    return;
  }

  dataset.sort(function(a,b) {
    return a[xField] - b[xField];
  });

  var allEqs = seriesList.map(function(s) {
    return s.field + " -> " + s.equations.join("; ");
  }).join(" | ");

  var color = d3.scale.category20();

  var regressionLinesToPlot = [];
  seriesList.forEach(function(s) {
    s.regressionLines.forEach(function(rl) {
      regressionLinesToPlot.push(rl);
    });
  });

  var x = d3.scale.linear()
          .domain([0, d3.max(pointTable, function(row) { return row.x; })])
          .range([ 0, chartSizing.width ]);

  var allYValues = [];
  seriesList.forEach(function(s) {
    s.scatterPts.forEach(function(p) {
      allYValues.push(p[1]);
    });
    s.regressionLines.forEach(function(rl) {
      rl.values.forEach(function(v) {
        allYValues.push(v.y);
      });
    });
  });
  var yMax = d3.max(allYValues.filter(isValidNumber)) || 1;

  var y = d3.scale.linear()
          .domain([0, yMax])
          .range([ chartSizing.height, 0 ]);

  var xAxis = d3.svg.axis().scale(x).orient("bottom");
  var yAxis = d3.svg.axis().scale(y).orient("left");
  yAxis.tickFormat(function(d){
    var reformat;
    if(d < 99.99){
      reformat = d3.format(".2g");
    }else{
      reformat = d3.format(".2s");
    }
    return reformat(d);
  });

  var svg = d3.select("#"+baseElementIdToRenderInside).append("svg")
      .attr("width", chartSizing.width + chartSizing.margins.left + chartSizing.margins.right)
      .attr("height", chartSizing.height + chartSizing.margins.top + chartSizing.margins.bottom)
      .append("g")
      .attr("transform", "translate(" + chartSizing.margins.left + "," + chartSizing.margins.top + ")")
      .style("font", "10px sans-serif");

  var g = svg.append("g")
      .style("shape-rendering", "crispEdges")
      .style("fill", "none")
      .style("stroke", "#000")
      .attr("class", "y axis")
      .call(yAxis)
      .append("text")
      .attr("transform", "rotate(-90)")
      .attr("y", 6)
      .attr("dy", ".71em")
      .style("text-anchor", "end")
      .text(function(d){
          return settings.yAxisLabel;
      });

  svg.append("g")
      .style("shape-rendering", "crispEdges")
      .style("fill", "none")
      .style("stroke", "#000")
      .attr("class", "x axis")
      .attr("transform", "translate(0," + chartSizing.height + ")")
      .call(xAxis);

  seriesList.forEach(function(s) {
    svg.selectAll("scatter-dots-" + s.field)
        .data(s.scatterPts)
        .enter().append("svg:circle")
            .attr("cx", function (d) { return x(d[0]); } )
            .attr("cy", function (d) { return y(d[1]); } )
            .attr("r", 5)
            .style("fill", color(s.colorIndex * 5))
            .style("opacity", 0.6);
  });

  var line = d3.svg.line()
      .interpolate("basis")
      .x(function(d) { return x(d.x); })
      .y(function(d) { return y(d.y); });

  var plotFields = svg.selectAll(".lines-to-plot")
      .data(regressionLinesToPlot)
      .enter().append("g")
      .attr("class", "lines-to-plot");

  plotFields.append("path")
      .attr("class", "line")
      .attr("d", function(d) { return line(d.values); })
      .attr("data-legend", function(d) { return d.name})
      .style("stroke", function(d) { return color(d.colorIndex * 5); })
      .style("stroke-width", "1.5px")
      .style("fill", "none");

  plotFields.append("text")
      .datum(function(d) { return {name: d.name, value: d.values[d.values.length - 1]}; })
      .attr("transform", function(d) { return "translate(" + x(d.value.x) + "," + y(d.value.y) + ")"; })
      .attr("x", 3)
      .attr("dy", ".35em")
      .text(function(d) { return d.name; });

  var legend = svg.append("g")
      .attr("class","legend")
      .attr("transform","translate(50,30)")
      .style("font-size","12px")
      .call(d3.legend);

  var regLineInfo = svg.append("g")
      .attr("class","legend")
      .attr("transform","translate(20,0)")
      .style("font-size","8px")
      .append("text")
      .text(function() { return allEqs; });

}
