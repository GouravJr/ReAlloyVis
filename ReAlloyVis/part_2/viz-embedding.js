// View 2 — 2D UMAP embedding scatter (rect-select filters all views).
//
// Rendered on <canvas> rather than ~4,000 SVG <circle> elements: profiling
// (Chrome DevTools Performance) showed updating that many DOM nodes' attrs
// on every render cost ~9ms of scripting plus real Layout/Paint/Commit time.
// A canvas redraw of the same 4,000 points is a handful of draw calls with
// no per-node style recalculation. Axes stay as a plain (non-interactive)
// SVG overlay; the canvas underneath owns all mouse interaction.
const Embedding = (function () {
  let ctx, x, y, quad, width, height, margin;
  let dragStart = null, dragging = false, dragCurrent = null;
  const DRAG_THRESHOLD = 4; // px of movement before a mousedown counts as a drag, not a click
  const HIT_RADIUS = 8; // px

  function init() {
    const container = d3.select('#vis-embedding').style('position', 'relative');
    margin = { top: 10, right: 16, bottom: 30, left: 36 };
    width = container.node().clientWidth - margin.left - margin.right;
    height = 320;
    const totalW = width + margin.left + margin.right;
    const totalH = height + margin.top + margin.bottom;
    // Canvas + SVG children are both position:absolute (out of flow), so
    // without an explicit height this container collapses to 0 and the next
    // grid card ends up stacked on top of it, stealing its pointer events.
    container.style('height', totalH + 'px');

    x = d3.scaleLinear().domain(d3.extent(App.raw, d => d.umap_x)).nice().range([0, width]);
    y = d3.scaleLinear().domain(d3.extent(App.raw, d => d.umap_y)).nice().range([height, 0]);
    quad = d3.quadtree().x(d => x(d.umap_x)).y(d => y(d.umap_y)).addAll(App.raw);

    const svg = container.append('svg')
      .attr('width', totalW).attr('height', totalH)
      .style('position', 'absolute').style('left', 0).style('top', 0)
      .style('pointer-events', 'none');
    const g = svg.append('g').attr('transform', `translate(${margin.left},${margin.top})`);
    g.append('g').attr('transform', `translate(0,${height})`).call(d3.axisBottom(x).ticks(6));
    g.append('g').call(d3.axisLeft(y).ticks(6));

    const canvas = container.append('canvas')
      .attr('width', totalW).attr('height', totalH)
      .style('position', 'absolute').style('left', 0).style('top', 0)
      .style('cursor', 'crosshair');
    ctx = canvas.node().getContext('2d');

    const node = canvas.node();
    node.addEventListener('mousedown', onMouseDown);
    node.addEventListener('mousemove', onMouseMove);
    window.addEventListener('mouseup', onMouseUp);
    node.addEventListener('mouseleave', () => hideTooltip());

    const propGroup = document.getElementById('embed-color-props');
    PROPS.forEach(p => {
      const opt = document.createElement('option');
      opt.value = p;
      opt.textContent = `${PROP_LABEL[p]} (${PROP_UNIT[p]})`;
      propGroup.appendChild(opt);
    });

    document.getElementById('sel-embed-color').addEventListener('change', function () {
      App.state.embedColor = this.value;
      draw();
      renderLegend();
    });

    renderLegend();
  }

  function localXY(event) {
    return [event.offsetX - margin.left, event.offsetY - margin.top];
  }

  function onMouseDown(event) {
    const [lx, ly] = localXY(event);
    dragStart = [lx, ly];
    dragCurrent = dragStart;
    dragging = false;
  }

  function onMouseMove(event) {
    const [lx, ly] = localXY(event);
    if (dragStart) {
      if (!dragging && Math.hypot(lx - dragStart[0], ly - dragStart[1]) > DRAG_THRESHOLD) dragging = true;
      if (dragging) {
        dragCurrent = [lx, ly];
        draw();
        drawSelectionRect(dragStart, dragCurrent);
        hideTooltip();
        return;
      }
    }
    const found = quad.find(lx, ly, HIT_RADIUS);
    if (found) showTooltip(event, alloyTooltipRows(found), found.id);
    else hideTooltip();
  }

  function onMouseUp() {
    if (!dragStart) return;
    if (dragging) {
      const [x0px, x1px] = [dragStart[0], dragCurrent[0]].sort((a, b) => a - b);
      const [y0px, y1px] = [dragStart[1], dragCurrent[1]].sort((a, b) => a - b);
      App.state.rectSelect = { x0: x.invert(x0px), x1: x.invert(x1px), y0: y.invert(y1px), y1: y.invert(y0px) };
      App.notify();
    } else {
      const found = quad.find(dragStart[0], dragStart[1], HIT_RADIUS);
      if (found) App.click(found.id);
      else draw(); // clear the (below-threshold) drag preview if one was ever drawn
    }
    dragStart = null;
    dragging = false;
  }

  function clearBrush() {
    App.state.rectSelect = null;
    draw();
  }

  function drawSelectionRect(a, b) {
    ctx.save();
    ctx.translate(margin.left, margin.top);
    const rx = Math.min(a[0], b[0]), ry = Math.min(a[1], b[1]);
    const rw = Math.abs(b[0] - a[0]), rh = Math.abs(b[1] - a[1]);
    ctx.fillStyle = 'rgba(34,211,238,0.12)';
    ctx.strokeStyle = 'rgba(34,211,238,0.6)';
    ctx.lineWidth = 1;
    ctx.fillRect(rx, ry, rw, rh);
    ctx.strokeRect(rx, ry, rw, rh);
    ctx.restore();
  }

  function draw() {
    const filteredIds = new Set(App.filtered.map(d => d.id));
    const selectedIds = App.state.selected;
    ctx.clearRect(0, 0, ctx.canvas.width, ctx.canvas.height);
    ctx.save();
    ctx.translate(margin.left, margin.top);
    for (const d of App.raw) {
      const cx = x(d.umap_x), cy = y(d.umap_y);
      const i = selectedIds.indexOf(d.id);
      const r = i >= 0 ? 5.5 : 2.5;
      // ~4,000 points on a ~700x320 canvas means dense clusters fully
      // overlap at full opacity, blending into a solid mass. Selected points
      // stay opaque so they still pop; everything else is translucent so
      // overlap density itself becomes visible (darker = more points there)
      // instead of just clipping to whichever point drew last.
      ctx.globalAlpha = i >= 0 ? 1 : (filteredIds.has(d.id) ? 0.5 : 0.06);
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, 2 * Math.PI);
      ctx.fillStyle = i >= 0 ? SELECT_COLORS[i] : App.pointColor(d);
      ctx.fill();
      if (i >= 0) {
        ctx.globalAlpha = 1;
        ctx.lineWidth = 1.5;
        ctx.strokeStyle = '#f0f4f8';
        ctx.stroke();
      }
    }
    ctx.restore();
  }

  function renderLegend() {
    const el = document.getElementById('legend-embedding');
    el.innerHTML = '';
    const key = App.state.embedColor;
    if (key === 'cluster') {
      d3.range(5).forEach(c => {
        const item = document.createElement('span');
        item.className = 'legend-item';
        item.innerHTML = `<span class="legend-dot" style="background:${App.scales.cluster(c)}"></span>Cluster ${c}`;
        el.appendChild(item);
      });
    } else if (key === 'dominant_phase') {
      App.scales.phase.domain().forEach(phase => {
        const item = document.createElement('span');
        item.className = 'legend-item';
        item.innerHTML = `<span class="legend-dot" style="background:${App.scales.phase(phase)}"></span>${phase}`;
        el.appendChild(item);
      });
    } else if (App.scales.score[key]) {
      const label = key === 'score_highstrength' ? 'High Strength score' : 'Lightweight score';
      renderGradientLegend(el, { scale: App.scales.score[key], label });
    } else {
      renderGradientLegend(el, { scale: App.scales.prop[key], label: PROP_LABEL[key], unit: PROP_UNIT[key] });
    }
  }

  return { init, render: draw, clearBrush };
})();
