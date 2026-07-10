// View 1 — Parallel Coordinates (primary filter view).
const Parcoords = (function () {
  const DIMS = [...SCRAP, ...['YS', 'Hardness', 'TC', 'Density', 'CSC']];
  let g, xScale, yScales, height, brushBehaviors = {};

  function init() {
    const container = d3.select('#vis-parcoords');
    const margin = { top: 30, right: 40, bottom: 10, left: 40 };
    const width = container.node().clientWidth - margin.left - margin.right;
    height = 250;

    const svg = container.append('svg')
      .attr('width', width + margin.left + margin.right)
      .attr('height', height + margin.top + margin.bottom);
    g = svg.append('g').attr('transform', `translate(${margin.left},${margin.top})`);

    xScale = d3.scalePoint().domain(DIMS).range([0, width]).padding(0.06);
    yScales = {};
    DIMS.forEach(d => {
      yScales[d] = d3.scaleLinear().domain(d3.extent(App.raw, r => r[d])).nice().range([height, 0]);
    });

    const lineGen = d3.line();
    const pathOf = d => lineGen(DIMS.map(dim => [xScale(dim), yScales[dim](d[dim])]));

    g.append('g').attr('class', 'pc-lines')
      .selectAll('path')
      .data(App.raw, d => d.id)
      .join('path')
      .attr('class', 'pc-line')
      .attr('d', pathOf)
      .on('mouseover', function (event, d) {
        d3.select(this).raise();
        showTooltip(event, alloyTooltipRows(d), d.id);
      })
      .on('mousemove', moveTooltip)
      .on('mouseout', hideTooltip)
      .on('click', (event, d) => App.click(d.id));

    const axisG = g.selectAll('.pc-axis')
      .data(DIMS)
      .join('g')
      .attr('class', 'pc-axis')
      .attr('transform', d => `translate(${xScale(d)},0)`)
      .each(function (d) { d3.select(this).call(d3.axisLeft(yScales[d]).ticks(5)); });

    axisG.append('text')
      .attr('class', 'pc-axis-label')
      .attr('y', -12)
      .text(d => d + (PROP_UNIT[d] ? ` (${PROP_UNIT[d]})` : ''));

    axisG.append('g')
      .attr('class', 'brush')
      .each(function (dim) {
        const brush = d3.brushY()
          .extent([[-8, 0], [8, height]])
          .on('brush end', event => brushed(event, dim));
        brushBehaviors[dim] = brush;
        d3.select(this).call(brush);
      });
  }

  function brushed(event, dim) {
    if (event.selection) {
      const [y1, y0] = event.selection.map(yScales[dim].invert);
      App.state.brushes[dim] = [y0, y1];
    } else {
      delete App.state.brushes[dim];
    }
    // 'brush' fires on every intermediate drag tick (can be far more than
    // 60/s); coalesce those to one render per frame. 'end' renders directly
    // so the release position is always reflected exactly, with no delay.
    if (event.type === 'end') App.notify();
    else App.requestRender();
  }

  function render() {
    const filteredIds = new Set(App.filtered.map(d => d.id));
    const selectedIds = App.state.selected;
    g.selectAll('.pc-line')
      .classed('pc-dim', d => !filteredIds.has(d.id))
      .classed('pc-hl', d => selectedIds.includes(d.id))
      .style('stroke', d => {
        const i = selectedIds.indexOf(d.id);
        return i >= 0 ? SELECT_COLORS[i] : App.scoreColor(d);
      });
    renderLegend();
  }

  function renderLegend() {
    const el = document.getElementById('legend-parcoords');
    el.innerHTML = '';
    const label = App.state.preset === 'score_highstrength' ? 'Line color — High Strength score' : 'Line color — Lightweight score';
    renderGradientLegend(el, { scale: App.scales.score[App.state.preset], label });
  }

  function clearBrushes() {
    Object.entries(brushBehaviors).forEach(([dim, brush]) => {
      g.selectAll('.pc-axis').filter(d => d === dim).select('.brush').call(brush.move, null);
    });
  }

  return { init, render, clearBrushes };
})();
