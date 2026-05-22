// Chart layout primitives: sizing, SVG container, and axis helpers.
// Depends on d3.js v3 loaded before this file.

function createSizing(margins, totalWidth, totalHeight, settings){
  var sizing = {
    margins: margins || {top: 20, right: 80, bottom: 30, left: 50},
    width: 0,
    height: 0
  };
  sizing.width  = (totalWidth  || 960) - sizing.margins.left - sizing.margins.right;
  sizing.height = (totalHeight || 500) - sizing.margins.top  - sizing.margins.bottom;

  if (settings) {
    if (settings.width  != null) {
      sizing.width  = settings.width  - sizing.margins.left - sizing.margins.right;
    }
    if (settings.height != null) {
      sizing.height = settings.height - sizing.margins.top  - sizing.margins.bottom;
    }
  }
  return sizing;
}

function createSvgContainer(elementId, sizing){
  var target = d3.select("#" + elementId);
  return target.append("svg")
    .attr("width",  sizing.width  + sizing.margins.left + sizing.margins.right)
    .attr("height", sizing.height + sizing.margins.top  + sizing.margins.bottom)
    .append("g")
    .attr("transform", "translate(" + sizing.margins.left + "," + sizing.margins.top + ")")
    .style("font", "10px sans-serif");
}

function formatAxisTick(d){
  var reformat;
  if (d < 99.99) {
    reformat = d3.format(".2g");
  } else {
    reformat = d3.format(".2s");
  }
  return reformat(d);
}

function createXAxis(svg, xScale, height){
  var xAxis = d3.svg.axis().scale(xScale).orient("bottom");
  svg.append("g")
    .style("shape-rendering", "crispEdges")
    .style("fill", "none")
    .style("stroke", "#000")
    .attr("class", "x axis")
    .attr("transform", "translate(0," + height + ")")
    .call(xAxis);
}

function createYAxis(svg, yScale, label, orient, offset, labelOpts){
  orient = orient || "left";
  offset = offset || 0;
  labelOpts = labelOpts || {};
  var labelY  = labelOpts.y  != null ? labelOpts.y  : 6;
  var labelDy = labelOpts.dy != null ? labelOpts.dy : ".71em";
  var tickFmt = labelOpts.tickFormat != null ? labelOpts.tickFormat : formatAxisTick;

  var yAxis = d3.svg.axis().scale(yScale).orient(orient);
  yAxis.tickFormat(tickFmt);

  var g = svg.append("g")
    .style("shape-rendering", "crispEdges")
    .style("fill", "none")
    .style("stroke", "#000")
    .attr("class", "y axis");

  if (offset) {
    g.attr("transform", "translate(" + offset + ",0)");
  }

  g.call(yAxis)
   .append("text")
   .attr("transform", "rotate(-90)")
   .attr("y", labelY)
   .attr("dy", labelDy)
   .style("text-anchor", "end")
   .text(function() { return label || "Value"; });

  return g;
}
