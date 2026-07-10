// View 4 — Radar/profile comparison for up to 4 selected candidates + filtered average.
const Radar = (function () {
  const AXES = ['YS', 'Hardness', 'TC', 'Density', 'CSC', 'delta_T'];
  let cx, cy, radius, angleSlice, g;

  function init() {
    const container = d3.select('#vis-radar');
    const size = 320;
    radius = 110;
    cx = size / 2;
    cy = size / 2 + 6;
    angleSlice = (2 * Math.PI) / AXES.length;

    const svg = container.append('svg').attr('width', size).attr('height', size + 10);
    g = svg.append('g');

    const levels = 4;
    for (let l = 1; l <= levels; l++) {
      g.append('polygon')
        .attr('class', 'radar-grid')
        .attr('points', polygonPoints(AXES.map(() => l / levels)));
    }

    AXES.forEach((axis, i) => {
      const [ex, ey] = pt(i, 1);
      g.append('line').attr('class', 'radar-grid').attr('x1', cx).attr('y1', cy).attr('x2', ex).attr('y2', ey);
      const [lx, ly] = pt(i, 1.18);
      g.append('text')
        .attr('class', 'radar-axis-label')
        .attr('x', lx).attr('y', ly)
        .text(axis + (LOWER_IS_BETTER[axis] ? ' ↓' : ' ↑'));
    });

    g.append('path').attr('class', 'radar-shape radar-shape-avg').attr('id', 'radar-avg');
    for (let i = 0; i < 4; i++) {
      g.append('path')
        .attr('class', 'radar-shape')
        .attr('id', 'radar-sel-' + i)
        .style('fill', SELECT_COLORS[i])
        .style('stroke', SELECT_COLORS[i])
        .style('display', 'none');
    }
  }

  function pt(axisIndex, value) {
    const angle = angleSlice * axisIndex - Math.PI / 2;
    return [cx + radius * value * Math.cos(angle), cy + radius * value * Math.sin(angle)];
  }

  function polygonPoints(values) {
    return values.map((v, i) => pt(i, v).join(',')).join(' ');
  }

  function normValue(d, axis) {
    const norm = App.scales.norm[axis](d[axis]);
    return LOWER_IS_BETTER[axis] ? 1 - norm : norm;
  }

  function shapeD(values) {
    const points = values.map((v, i) => pt(i, Math.max(v, 0.02)));
    return 'M' + points.map(p => p.join(',')).join('L') + 'Z';
  }

  function render() {
    const selected = App.state.selected;

    const pool = App.filtered.length ? App.filtered : App.raw;
    const avgValues = AXES.map(axis => d3.mean(pool, d => normValue(d, axis)));
    g.select('#radar-avg').transition().duration(400).attr('d', shapeD(avgValues));

    for (let i = 0; i < 4; i++) {
      const path = g.select('#radar-sel-' + i);
      const id = selected[i];
      if (!id) { path.style('display', 'none'); continue; }
      const d = App.byId(id);
      const values = AXES.map(axis => normValue(d, axis));
      path.style('display', null).transition().duration(400).attr('d', shapeD(values));
    }

    renderLegend();
  }

  function renderLegend() {
    const el = document.getElementById('legend-radar');
    el.innerHTML = '';
    App.state.selected.forEach((id, i) => {
      const d = App.byId(id);
      const phaseShort = d.dominant_phase.split(' (')[0];
      const item = document.createElement('span');
      item.className = 'legend-item';
      item.innerHTML = `<span class="legend-dot" style="background:${SELECT_COLORS[i]}"></span>${id} · ${phaseShort}`;
      el.appendChild(item);
    });
    const avg = document.createElement('span');
    avg.className = 'legend-item';
    avg.innerHTML = `<span class="legend-dot" style="background:transparent;border:1.5px dashed var(--text-dim)"></span>Average (Filtered)`;
    el.appendChild(avg);
    if (!App.state.selected.length) {
      const hint = document.createElement('span');
      hint.className = 'legend-item';
      hint.style.fontStyle = 'italic';
      hint.textContent = 'no candidates selected yet';
      el.appendChild(hint);
    }
  }

  return { init, render };
})();
