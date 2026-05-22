//based off http://bl.ocks.org/jltran/bcd2a30fd9c08f8b9f87

function renderGenericHistogram(baseElementIdToRenderInside,dataset,binDomain,binSize){

  var sizing = createSizing({top: 50, right: 50, bottom: 50, left: 50}, 960, 500);

  dataset.forEach(function(d) {
    if(typeof d !== 'number'){
        d = +d;
    }
  });

  var x = d3.scale.linear().domain([binDomain.min, binDomain.max]).range([0, sizing.width]);

  var n = dataset.length;
  var data = d3.layout.histogram().bins(x.ticks(binSize))(dataset);

  var jstat = this.jStat(dataset);
  for(var i = 0; i < data.length; i++){
    data[i]['cum'] = jstat.normal(jstat.mean(), jstat.stdev()).cdf(data[i].x);
  }

  var yhist = d3.scale.linear()
                  .domain([0, d3.max(data, function(d) { return d.y; })])
                  .range([sizing.height, 0]);

  var ycum = d3.scale.linear().domain([0, 1]).range([sizing.height, 0]);

  var svg = createSvgContainer(baseElementIdToRenderInside, sizing);

  var bar = svg.selectAll(".bar")
                .data(data)
                .enter().append("g")
                .attr("class", "bar")
                .attr("transform", function(d) { return "translate(" + x(d.x) + "," + yhist(d.y) + ")"; });

  bar.append("rect")
      .style("fill", "steelblue")
      .style("shape-rendering", "crispEdges")
      .attr("x", 1)
      .attr("width", sizing.width/binSize/1.3)
      .attr("height", function(d) { return sizing.height - yhist(d.y); });

  var guide = d3.svg.line()
                .x(function(d){ return x(d.x) })
                .y(function(d){ return ycum(d.cum) })
                .interpolate('basis');

  svg.append('path')
      .datum(data)
      .attr('d', guide)
      .attr('class', 'line')
      .style("fill", "none")
      .style("stroke", "purple")
      .style("stroke-width", "1.5px");

  createXAxis(svg, x, sizing.height);

  createYAxis(svg, yhist, "Count (Histogram)");

  createYAxis(svg, ycum, "CDF", "right", sizing.width, {y: 4, dy: "-.71em"});
}
