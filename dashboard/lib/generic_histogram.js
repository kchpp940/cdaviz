//based off http://bl.ocks.org/jltran/bcd2a30fd9c08f8b9f87

//Define general dimensions
var histogramSizing = {'margins': {}, 'width': 0, 'height': 0};
histogramSizing.margins = {top: 50, right: 50, bottom: 50, left: 50};
histogramSizing.width = 960 - histogramSizing.margins.left - histogramSizing.margins.right;
histogramSizing.height = 500 - histogramSizing.margins.top - histogramSizing.margins.bottom;

function createHistogramConfig(min, max, binCount) {
  return {
    min: min,
    max: max,
    binCount: binCount,
    validate: function() {
      var errors = [];
      if (typeof this.min !== 'number' || isNaN(this.min)) {
        errors.push("Min X is not a valid number");
      }
      if (typeof this.max !== 'number' || isNaN(this.max)) {
        errors.push("Max X is not a valid number");
      }
      if (errors.length === 0 && this.min >= this.max) {
        errors.push("Min X must be less than Max X");
      }
      if (typeof this.binCount !== 'number' || isNaN(this.binCount) ||
          this.binCount <= 0 || Math.floor(this.binCount) !== this.binCount) {
        errors.push("Bin count must be a positive integer");
      }
      return errors;
    }
  };
}

function cleanAndFilterData(dataset, config) {
  var result = {
    validData: [],
    invalidCount: 0,
    outOfRangeCount: 0
  };

  if (!Array.isArray(dataset)) {
    return result;
  }

  for (var i = 0; i < dataset.length; i++) {
    var d = dataset[i];
    var num;

    if (typeof d === 'number') {
      num = d;
    } else if (typeof d === 'string' && d.trim() !== '') {
      num = Number(d.trim());
    } else {
      result.invalidCount++;
      continue;
    }

    if (isNaN(num) || !isFinite(num)) {
      result.invalidCount++;
      continue;
    }

    if (num < config.min || num > config.max) {
      result.outOfRangeCount++;
      continue;
    }

    result.validData.push(num);
  }

  return result;
}

function renderGenericHistogram(baseElementIdToRenderInside, dataset, binDomain, binCount) {

  var note = document.getElementById('note');

  if (!Array.isArray(dataset) || dataset.length === 0) {
    note.innerHTML = "ERROR: No data available for histogram.";
    return;
  }

  var config = createHistogramConfig(
    binDomain ? binDomain.min : undefined,
    binDomain ? binDomain.max : undefined,
    binCount
  );

  var configErrors = config.validate();
  if (configErrors.length > 0) {
    note.innerHTML = "ERROR: " + configErrors.join("; ") + ".";
    return;
  }

  var dataResult = cleanAndFilterData(dataset, config);

  if (dataResult.validData.length === 0) {
    var msg = "ERROR: No valid numeric values found";
    if (dataResult.outOfRangeCount > 0 && dataResult.invalidCount === 0) {
      msg += " - all " + dataResult.outOfRangeCount + " value(s) are outside the specified range [" + config.min + ", " + config.max + "]";
    } else if (dataResult.invalidCount > 0 && dataResult.outOfRangeCount === 0) {
      msg += " in the selected data column";
    } else if (dataResult.invalidCount > 0 && dataResult.outOfRangeCount > 0) {
      msg += " - " + dataResult.invalidCount + " invalid value(s) and " + dataResult.outOfRangeCount + " out-of-range value(s)";
    }
    note.innerHTML = msg + ".";
    return;
  }

  var warnings = [];
  if (dataResult.invalidCount > 0) {
    warnings.push(dataResult.invalidCount + " invalid value(s) skipped");
  }
  if (dataResult.outOfRangeCount > 0) {
    warnings.push(dataResult.outOfRangeCount + " value(s) outside [" + config.min + ", " + config.max + "] skipped");
  }
  if (warnings.length > 0) {
    note.innerHTML = "WARNING: " + warnings.join("; ") + ". Using " + dataResult.validData.length + " valid in-range value(s).";
  } else {
    note.innerHTML = "";
  }

  var x = d3.scale.linear()
              .domain([config.min, config.max])
              .range([0, histogramSizing.width]);

  var n = dataResult.validData.length;
  var histogramData = d3.layout.histogram()
                          .range([config.min, config.max])
                          .bins(x.ticks(config.binCount))
                          (dataResult.validData);

  //Calculate empirical CDF based on cumulative bin counts
  var cumulativeCount = 0;
  var totalCount = dataResult.validData.length;
  for (var i = 0; i < histogramData.length; i++) {
    cumulativeCount += histogramData[i].y;
    histogramData[i]['cum'] = totalCount > 0 ? cumulativeCount / totalCount : 0;
  }

  //Axes and scales
  var yhist = d3.scale.linear()
                  .domain([0, d3.max(histogramData, function(d) { return d.y; })])
                  .range([histogramSizing.height, 0]);

  var ycum = d3.scale.linear().domain([0, 1]).range([histogramSizing.height, 0]);

  var xAxis = d3.svg.axis().scale(x).orient('bottom');
  var yAxis = d3.svg.axis().scale(yhist).orient('left');
  var yAxis2 = d3.svg.axis().scale(ycum).orient('right');

  //Draw svg
  var svg = d3.select("#"+baseElementIdToRenderInside).append("svg")
              .attr("width", histogramSizing.width + histogramSizing.margins.left + histogramSizing.margins.right)
              .attr("height", histogramSizing.height + histogramSizing.margins.top + histogramSizing.margins.bottom)
              .append("g")
              .attr("transform", "translate(" + histogramSizing.margins.left + "," + histogramSizing.margins.top + ")")
              .style("font", "10px sans-serif");

  //Draw histogram
  var bar = svg.selectAll(".bar")
                .data(histogramData)
                .enter().append("g")
                .attr("class", "bar")
                .attr("transform", function(d) { return "translate(" + x(d.x) + "," + yhist(d.y) + ")"; });

  bar.append("rect")
      .style("fill", "steelblue")
      .style("shape-rendering", "crispEdges")
      .attr("x", 1)
      .attr("width", histogramSizing.width/config.binCount/1.3)
      .attr("height", function(d) { return histogramSizing.height - yhist(d.y); });


  //Draw CDF line
  var guide = d3.svg.line()
                .x(function(d){ return x(d.x) })
                .y(function(d){ return ycum(d.cum) })
                .interpolate('basis');

  var line = svg.append('path')
                .datum(histogramData)
                .attr('d', guide)
                .attr('class', 'line')
                .style("fill", "none")
                .style("stroke", "purple")
                .style("stroke-width", "1.5px");


  //Draw axes
  svg.append("g")
      .style("shape-rendering", "crispEdges")
      .style("fill", "none")
      .style("stroke", "#000")
      .attr("class", "x axis")
      .attr("transform", "translate(0," + histogramSizing.height + ")")
      .call(xAxis);

  svg.append("g")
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
      .text("Count (Histogram)");

  svg.append("g")
      .style("shape-rendering", "crispEdges")
      .style("fill", "none")
      .style("stroke", "#000")
      .attr("class", "y axis")
      .attr("transform", "translate(" + [histogramSizing.width, 0] + ")")
      .call(yAxis2)
      .append("text")
      .attr("transform", "rotate(-90)")
      .attr("y", 4)
      .attr("dy", "-.71em")
      .style("text-anchor", "end")
      .text("CDF");
}
