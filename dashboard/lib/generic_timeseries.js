//based off
//http://bl.ocks.org/mbostock/3883245
//http://bl.ocks.org/ZJONSSON/3918369

function renderGenericTimeseries(baseElementIdToRenderInside,dataset,timestampField,dataFields,tsFormat,settings){

  var sizing = createSizing({top: 20, right: 80, bottom: 30, left: 50}, 960, 500, settings);

  var tsFormatToUse = "%Y-%m-%dT%H:%M:%S.%LZ";
  if(tsFormat != "seconds" && tsFormat != "ms" && tsFormat != ""){
    tsFormatToUse = tsFormat;
  }
  var parseDate = d3.time.format.utc(tsFormatToUse).parse;
  dataset.forEach(function(d) {
    if(!(d[timestampField] instanceof Date)){
      switch(tsFormat){
      case "seconds":
        d[timestampField] = new Date(+d[timestampField]*1000);
        break;
      case "ms":
        d[timestampField] = new Date(+d[timestampField]);
        break;
      default:
        d[timestampField] = parseDate(d[timestampField]);
      }
    }
    for(var i = 0; i < dataFields.length; i++){
      if(typeof d[dataFields[i]] !== 'number'){
          d[dataFields[i]] = +d[dataFields[i]];
      }
    }
  });

  dataset.sort(function(a,b) {
    return a[timestampField] - b[timestampField];
  });

  var color = d3.scale.category20();
  color.domain(dataFields);

  var x = d3.time.scale().range([0, sizing.width]);
  var y = d3.scale.linear().range([sizing.height, 0]);
  y.tickFormat(formatAxisTick);

  var line = d3.svg.line()
      .interpolate("basis")
      .x(function(d) { return x(d.date); })
      .y(function(d) { return y(d.dataField); });

  var svg = createSvgContainer(baseElementIdToRenderInside, sizing);

  var fieldsToPlot = color.domain().map(function(name) {
    return {
      name: name,
      values: dataset.map(function(d) {
        return {date: d[timestampField], dataField: parseFloat(d[name].toFixed(2))};
      })
    };
  });

  x.domain(d3.extent(dataset, function(d) { return d[timestampField]; }));

  y.domain([
    d3.min(fieldsToPlot, function(c) { return d3.min(c.values, function(v) { return v.dataField; }); }),
    d3.max(fieldsToPlot, function(c) { return d3.max(c.values, function(v) { return v.dataField; }); })
  ]);

  createYAxis(svg, y, settings.yAxisLabel);

  createXAxis(svg, x, sizing.height);

  var plotFields = svg.selectAll(".fields-to-plot")
      .data(fieldsToPlot)
      .enter().append("g")
      .attr("class", "fields-to-plot");

  plotFields.append("path")
      .attr("class", "line")
      .attr("d", function(d) { return line(d.values); })
      .attr("data-legend", function(d) { return d.name})
      .style("stroke", function(d) { return color(d.name); })
      .style("stroke-width", "1.5px")
      .style("fill", "none");

  plotFields.append("text")
      .datum(function(d) { return {name: d.name, value: d.values[d.values.length - 1]}; })
      .attr("transform", function(d) { return "translate(" + x(d.value.date) + "," + y(d.value.dataField) + ")"; })
      .attr("x", 3)
      .attr("dy", ".35em")
      .text(function(d) { return d.name; });

  var legend = svg.append("g")
      .attr("class","legend")
      .attr("transform","translate(50,30)")
      .style("font-size","12px")
      .call(d3.legend);
}
