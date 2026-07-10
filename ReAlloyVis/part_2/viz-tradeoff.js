// View 3 — Trade-off scatterplot: user-chosen X/Y/color, Pareto front highlighted.
// Canvas-rendered for the same reason as the embedding view (~4,000 points
// updated on every filter change) -- see viz-embedding.js header comment.
// Interaction is hover + click-to-select only (rect-select is the embedding
// view's job per spec), so there's no drag-threshold/rectangle state here.
const Tradeoff = (function () {
  let ctx, x, y, quad, width, height, margin, xAxisG, yAxisG;
  const HIT_RADIUS = 8;

  function init() {
    const container = d3.select('#vis-tradeoff').style('position', 'relative');
    margin = { top: 10, right: 16, bottom: 34, left: 44 };
    width = container.node().clientWidth - margin.left - margin.right;
    height = 320;
    const totalW = width + margin.left + margin.right;
    const totalH = height + margin.top + margin.bottom;
    // See viz-embedding.js: absolutely-positioned children don't size their
    // parent, so this needs an explicit height or later cards steal its events.
    container.style('height', totalH + 'px');

    const svg = container.append('svg')
      .attr('width', totalW).attr('height', totalH)
      .style('position', 'absolute').style('left', 0).style('top', 0)
      .style('pointer-events', 'none');
    const g = svg.append('g').attr('transform', `translate(${margin.left},${margin.top})`);
    xAxisG = g.append('g').attr('transform', `translate(0,${height})`);
    yAxisG = g.append('g');

    const canvas = container.append('canvas')
      .attr('width', totalW).attr('height', totalH)
      .style('position', 'absolute').style('left', 0).style('top', 0)
      .style('cursor', 'crosshair');
    ctx = canvas.node().getContext('2d');

    const node = canvas.node();
    node.addEventListener('mousemove', onMouseMove);
    node.addEventListener('click', onClick);
    node.addEventListener('mouseleave', () => hideTooltip());

    // X/Y are restricted to the 4 properties the fixed Pareto front is
    // actually computed over, so the gold front + skyline line shown is
    // always a coherent 2D slice of it. Color isn't a Pareto boundary, so
    // it stays open to every property.
    ['sel-tradeoff-x', 'sel-tradeoff-y'].forEach(id => {
      const sel = document.getElementById(id);
      PARETO_PROPS.forEach(p => {
        const opt = document.createElement('option');
        opt.value = p;
        opt.textContent = `${p} (${PROP_UNIT[p]})`;
        sel.appendChild(opt);
      });
    });
    const colorSel = document.getElementById('sel-tradeoff-color');
    PROPS.forEach(p => {
      const opt = document.createElement('option');
      opt.value = p;
      opt.textContent = `${p} (${PROP_UNIT[p]})`;
      colorSel.appendChild(opt);
    });
    document.getElementById('sel-tradeoff-x').value = App.state.tradeoff.x;
    document.getElementById('sel-tradeoff-y').value = App.state.tradeoff.y;
    document.getElementById('sel-tradeoff-color').value = App.state.tradeoff.color;

    document.getElementById('sel-tradeoff-x').addEventListener('change', function () {
      App.state.tradeoff.x = this.value; rebuildScales(); draw();
    });
    document.getElementById('sel-tradeoff-y').addEventListener('change', function () {
      App.state.tradeoff.y = this.value; rebuildScales(); draw();
    });
    document.getElementById('sel-tradeoff-color').addEventListener('change', function () {
      App.state.tradeoff.color = this.value; draw(); renderLegend();
    });

    rebuildScales();
    draw();
    renderLegend();
  }

  function renderLegend() {
    const el = document.getElementById('legend-tradeoff');
    el.innerHTML = '';
    const ck = App.state.tradeoff.color;
    renderGradientLegend(el, { scale: App.scales.prop[ck], label: 'Color — ' + PROP_LABEL[ck], unit: PROP_UNIT[ck] });
    const note = document.createElement('span');
    note.className = 'legend-item';
    note.innerHTML = `<span class="legend-ring"></span>Pareto-optimal (front + connecting line)`;
    el.appendChild(note);
  }

  function rebuildScales() {
    const { x: xk, y: yk } = App.state.tradeoff;
    x = d3.scaleLinear().domain(d3.extent(App.raw, d => d[xk])).nice().range([0, width]);
    y = d3.scaleLinear().domain(d3.extent(App.raw, d => d[yk])).nice().range([height, 0]);
    xAxisG.call(d3.axisBottom(x).ticks(6));
    yAxisG.call(d3.axisLeft(y).ticks(6));
    quad = d3.quadtree().x(d => x(d[xk])).y(d => y(d[yk])).addAll(App.raw);
  }

  function localXY(event) {
    return [event.offsetX - margin.left, event.offsetY - margin.top];
  }

  function onMouseMove(event) {
    const [lx, ly] = localXY(event);
    const found = quad.find(lx, ly, HIT_RADIUS);
    if (found) showTooltip(event, alloyTooltipRows(found), found.id);
    else hideTooltip();
  }

  function onClick(event) {
    const [lx, ly] = localXY(event);
    const found = quad.find(lx, ly, HIT_RADIUS);
    if (found) App.click(found.id);
  }

  function computeSkyline(points, xk, yk) {
    const xBetter = (a, b) => LOWER_IS_BETTER[xk] ? a < b : a > b;
    const yBetter = (a, b) => LOWER_IS_BETTER[yk] ? a < b : a > b;
    const sorted = points.slice().sort((p, q) => xBetter(p[xk], q[xk]) ? -1 : xBetter(q[xk], p[xk]) ? 1 : 0);
    const result = [];
    let bestY = null;
    for (const p of sorted) {
      if (bestY === null || yBetter(p[yk], bestY)) {
        result.push(p);
        bestY = p[yk];
      }
    }
    return result;
  }

  function draw() {
    const { x: xk, y: yk, color: ck } = App.state.tradeoff;
    const filteredIds = new Set(App.filtered.map(d => d.id));
    const selectedIds = App.state.selected;
    const colorScale = App.scales.prop[ck];

    ctx.clearRect(0, 0, ctx.canvas.width, ctx.canvas.height);
    ctx.save();
    ctx.translate(margin.left, margin.top);

    for (const d of App.raw) {
      const cx = x(d[xk]), cy = y(d[yk]);
      const i = selectedIds.indexOf(d.id);
      const r = i >= 0 ? 6 : 3.2;
      ctx.globalAlpha = filteredIds.has(d.id) ? 1 : 0.08;
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, 2 * Math.PI);
      ctx.fillStyle = i >= 0 ? SELECT_COLORS[i] : colorScale(d[ck]);
      ctx.fill();
      if (d.pareto) {
        ctx.lineWidth = 1.6;
        ctx.strokeStyle = '#fbbf24';
        ctx.stroke();
      } else if (i >= 0) {
        ctx.lineWidth = 1.5;
        ctx.strokeStyle = '#f0f4f8';
        ctx.stroke();
      }
    }

    const skyline = computeSkyline(App.raw.filter(d => d.pareto), xk, yk);
    if (skyline.length > 1) {
      ctx.globalAlpha = 0.85;
      ctx.setLineDash([3, 3]);
      ctx.strokeStyle = '#fbbf24';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      skyline.forEach((d, i) => {
        const px = x(d[xk]), py = y(d[yk]);
        if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
      });
      ctx.stroke();
      ctx.setLineDash([]);
    }
    ctx.restore();
  }

  return { init, render: draw };
})();
