/* =========================================================
   datavis.js  –  Part 1: Data Loading, Scatterplot, Radar Chart
   Group 20: Gourav Srinivasalu (115219), Utkarsh Dalmia (117829)
   6171 UE Data Visualization – SoSe 26
   =========================================================
   Part 1 checklist:
   [x] Load & parse CSV (d3.csvParse)
   [x] dimensions[] array of numeric attrs
   [x] Data table with hover highlight
   [x] Axes: labelled, scaled per selection
   [x] Scatter points: position + size from 3 dims
   [x] Animated transitions on axis change
   [x] Click selection (max 8, unique colors, no duplicates)
   [x] Deselection via legend X button (preserve color order)
   [x] Radar chart linked to scatter (all numeric dims shown)
   [x] Radar gridlines
   ========================================================= */

"use strict";

// ── GLOBAL STATE ─────────────────────────────────────────
let rawData    = [];      // parsed CSV rows (objects)
let dimensions = [];      // numeric attribute names
let nameKey    = '';      // first non-numeric column (label)

// Selection state
const MAX_SELECTIONS = 8;
// Color palette – distinct, easy to differentiate
const PALETTE = [
  '#e41a1c','#377eb8','#4daf4a','#ff7f00',
  '#984ea3','#a65628','#f781bf','#999999'
];
// colorSlots[i] = { data: rowObj, color: str } | null
let colorSlots = Array(MAX_SELECTIONS).fill(null);

// Current scatterplot axis selections
let selX    = '';
let selY    = '';
let selSize = '';

// SVG dimensions
const SCATTER_MARGIN = { top: 20, right: 30, bottom: 50, left: 60 };
const RADAR_MARGIN   = { top: 50, right: 50, bottom: 50, left: 50 };

let scatterW = 0, scatterH = 0;
let radarW   = 0, radarH   = 0;
let radarCX  = 0, radarCY  = 0, radarR = 0;

// Tooltip
const tooltip = d3.select('body').append('div').attr('id','tooltip');

// ── JQUERY UI TABS INIT ───────────────────────────────────
$(function () {
  $('#tabs').tabs();
  bindFileUpload();
  window.addEventListener('resize', onResize);
});

// ── FILE UPLOAD ──────────────────────────────────────────
function bindFileUpload() {
  document.getElementById('file-input').addEventListener('change', function (e) {
    const file = e.target.files[0];
    if (!file) return;
    document.getElementById('file-name-display').textContent = file.name;

    const reader = new FileReader();
    reader.onload = function (ev) {
      const text = ev.target.result;
      parseData(text);
    };
    reader.readAsText(file);
  });
}

// ── PARSE CSV ────────────────────────────────────────────
function parseData(csvText) {
  // Use d3.csvParse – returns array of objects; column names = keys
  const parsed = d3.csvParse(csvText);

  if (!parsed || parsed.length === 0) {
    alert('Could not parse CSV or file is empty.');
    return;
  }

  // Identify name column (first non-numeric) and numeric dimensions
  const cols = parsed.columns;
  dimensions = [];
  nameKey    = '';

  // Coerce numeric columns to numbers
  cols.forEach(col => {
    const sampleVals = parsed.slice(0, 20).map(r => r[col]).filter(v => v !== '');
    const allNum = sampleVals.every(v => !isNaN(+v) && v !== '');
    if (allNum && sampleVals.length > 0) {
      dimensions.push(col);
    } else if (nameKey === '') {
      nameKey = col; // first non-numeric = label
    }
  });

  // Convert numeric fields to numbers
  rawData = parsed.map((row, i) => {
    const obj = {};
    cols.forEach(col => {
      if (dimensions.includes(col)) {
        obj[col] = +row[col];
      } else {
        obj[col] = row[col];
      }
    });
    obj._index = i; // stable index
    return obj;
  });

  // Reset selection state
  colorSlots = Array(MAX_SELECTIONS).fill(null);

  // Build visualizations
  buildDataTable();
  buildAxisSelects();
  renderScatterplot();
  renderRadarChart();
  updateLegend();

  // Notify dashboard
  if (typeof initDashboard === 'function') {
    initDashboard(rawData, dimensions, nameKey);
  }
  // Show dashboard placeholder or render
  const ph = document.getElementById('dashboard-placeholder');
  if (ph) ph.style.display = 'none';
}

// ── DATA TABLE ───────────────────────────────────────────
function buildDataTable() {
  const container = document.getElementById('data-table-container');
  container.innerHTML = '';

  if (rawData.length === 0) return;

  const cols = nameKey
    ? [nameKey, ...dimensions]
    : dimensions;

  const table  = document.createElement('table');
  const thead  = document.createElement('thead');
  const trHead = document.createElement('tr');

  cols.forEach(col => {
    const th = document.createElement('th');
    th.textContent = col.toUpperCase();
    trHead.appendChild(th);
  });
  thead.appendChild(trHead);
  table.appendChild(thead);

  const tbody = document.createElement('tbody');
  rawData.forEach(row => {
    const tr = document.createElement('tr');
    cols.forEach(col => {
      const td = document.createElement('td');
      const v  = row[col];
      td.textContent = (typeof v === 'number') ? (Number.isInteger(v) ? v : +v.toFixed(4)) : (v || '–');
      tr.appendChild(td);
    });
    // Hover handled by CSS :hover
    tbody.appendChild(tr);
  });
  table.appendChild(tbody);
  container.appendChild(table);
}

// ── AXIS SELECTS ─────────────────────────────────────────
function buildAxisSelects() {
  ['select-x', 'select-y', 'select-size'].forEach(id => {
    const sel = document.getElementById(id);
    sel.innerHTML = '';
    dimensions.forEach((dim, i) => {
      const opt = document.createElement('option');
      opt.value       = dim;
      opt.textContent = dim;
      sel.appendChild(opt);
    });
  });

  // Default selections
  selX    = dimensions[0] || '';
  selY    = dimensions[1] || dimensions[0] || '';
  selSize = dimensions[2] || dimensions[0] || '';

  document.getElementById('select-x').value    = selX;
  document.getElementById('select-y').value    = selY;
  document.getElementById('select-size').value = selSize;

  // Use jQuery UI selectmenu for styled dropdowns (as specified)
  $('.dim-select').selectmenu({
    width: 170,
    change: function (event, ui) {
      selX    = document.getElementById('select-x').value;
      selY    = document.getElementById('select-y').value;
      selSize = document.getElementById('select-size').value;
      updateScatterplotAnimated();
    }
  });
}

// ── SCATTERPLOT ──────────────────────────────────────────
function getSVGSize(svgId) {
  const el = document.getElementById(svgId);
  return { w: el.clientWidth || 500, h: el.clientHeight || 430 };
}

function renderScatterplot() {
  if (rawData.length === 0 || dimensions.length === 0) return;

  selX    = document.getElementById('select-x').value    || dimensions[0];
  selY    = document.getElementById('select-y').value    || dimensions[1] || dimensions[0];
  selSize = document.getElementById('select-size').value || dimensions[2] || dimensions[0];

  const { w, h } = getSVGSize('scatterplot');
  scatterW = w - SCATTER_MARGIN.left - SCATTER_MARGIN.right;
  scatterH = h - SCATTER_MARGIN.top  - SCATTER_MARGIN.bottom;

  const svg = d3.select('#scatterplot');
  svg.selectAll('*').remove();
  svg.attr('width', w).attr('height', h);

  const g = svg.append('g')
    .attr('id', 'scatter-g')
    .attr('transform', `translate(${SCATTER_MARGIN.left},${SCATTER_MARGIN.top})`);

  // Scales
  const xScale    = makeLinearScale(selX, [0, scatterW]);
  const yScale    = makeLinearScale(selY, [scatterH, 0]);
  const sizeScale = makeSizeScale(selSize);

  // Axes
  const xAxis = d3.axisBottom(xScale).ticks(8);
  const yAxis = d3.axisLeft(yScale).ticks(8);

  g.append('g')
    .attr('class', 'axis axis-x')
    .attr('transform', `translate(0,${scatterH})`)
    .call(xAxis);

  g.append('g')
    .attr('class', 'axis axis-y')
    .call(yAxis);

  // Axis labels
  g.append('text')
    .attr('class', 'axis-label')
    .attr('x', scatterW / 2)
    .attr('y', scatterH + 38)
    .attr('text-anchor', 'middle')
    .text(selX);

  g.append('text')
    .attr('class', 'axis-label')
    .attr('transform', 'rotate(-90)')
    .attr('x', -scatterH / 2)
    .attr('y', -44)
    .attr('text-anchor', 'middle')
    .text(selY);

  // Points
  g.selectAll('.scatter-point')
    .data(rawData)
    .enter()
    .append('circle')
    .attr('class', 'scatter-point')
    .attr('cx', d => xScale(d[selX]))
    .attr('cy', d => yScale(d[selY]))
    .attr('r',  d => sizeScale(d[selSize]))
    .attr('fill', d => getPointColor(d))
    .classed('selected', d => isSelected(d))
    .classed('dimmed',   d => hasSelections() && !isSelected(d))
    .on('mouseover', (evt, d) => {
      const label = nameKey ? d[nameKey] : `Item ${d._index}`;
      tooltip.style('display', 'block')
        .html(`<strong>${label}</strong><br/>
               ${selX}: ${(+d[selX]).toFixed(2)}<br/>
               ${selY}: ${(+d[selY]).toFixed(2)}<br/>
               ${selSize}: ${(+d[selSize]).toFixed(2)}`)
        .style('left', (evt.clientX + 12) + 'px')
        .style('top',  (evt.clientY - 10) + 'px');
    })
    .on('mousemove', (evt) => {
      tooltip.style('left', (evt.clientX + 12) + 'px')
             .style('top',  (evt.clientY - 10) + 'px');
    })
    .on('mouseout', () => tooltip.style('display', 'none'))
    .on('click',    (evt, d) => toggleSelection(d));
}

// ── ANIMATED UPDATE ──────────────────────────────────────
function updateScatterplotAnimated() {
  if (rawData.length === 0) return;

  const g = d3.select('#scatter-g');
  if (g.empty()) { renderScatterplot(); return; }

  const xScale    = makeLinearScale(selX, [0, scatterW]);
  const yScale    = makeLinearScale(selY, [scatterH, 0]);
  const sizeScale = makeSizeScale(selSize);

  const t = d3.transition().duration(600).ease(d3.easeCubicInOut);

  // Animate axes
  g.select('.axis-x').transition(t).call(d3.axisBottom(xScale).ticks(8));
  g.select('.axis-y').transition(t).call(d3.axisLeft(yScale).ticks(8));

  // Animate axis labels
  g.selectAll('.axis-label').filter(function () { return d3.select(this).attr('x') != null && +d3.select(this).attr('y') > 0; })
    .text(selX);
  g.selectAll('.axis-label').filter(function () { return d3.select(this).attr('transform') === 'rotate(-90)'; })
    .text(selY);

  // Animate points
  g.selectAll('.scatter-point')
    .transition(t)
    .attr('cx',   d => xScale(d[selX]))
    .attr('cy',   d => yScale(d[selY]))
    .attr('r',    d => sizeScale(d[selSize]))
    .attr('fill', d => getPointColor(d));
}

// ── SCALE HELPERS ────────────────────────────────────────
function makeLinearScale(dim, range) {
  const vals = rawData.map(d => +d[dim]).filter(v => !isNaN(v));
  return d3.scaleLinear()
    .domain([d3.min(vals), d3.max(vals)])
    .range(range)
    .nice();
}

function makeSizeScale(dim) {
  const vals = rawData.map(d => +d[dim]).filter(v => !isNaN(v));
  return d3.scaleSqrt()
    .domain([d3.min(vals), d3.max(vals)])
    .range([3, 18]);
}

// ── SELECTION LOGIC ──────────────────────────────────────
function isSelected(d) {
  return colorSlots.some(s => s && s.data._index === d._index);
}

function hasSelections() {
  return colorSlots.some(s => s !== null);
}

function getPointColor(d) {
  const slot = colorSlots.find(s => s && s.data._index === d._index);
  return slot ? slot.color : '#555';
}

function getNextFreeSlot() {
  for (let i = 0; i < MAX_SELECTIONS; i++) {
    if (colorSlots[i] === null) return i;
  }
  return -1;
}

function toggleSelection(d) {
  const existingIdx = colorSlots.findIndex(s => s && s.data._index === d._index);
  if (existingIdx >= 0) {
    // Already selected – do nothing (deselect only via legend X)
    return;
  }
  const slot = getNextFreeSlot();
  if (slot === -1) return; // max reached

  colorSlots[slot] = { data: d, color: PALETTE[slot] };

  updateScatterColors();
  renderRadarChart();
  updateLegend();
}

function deselect(slotIndex) {
  colorSlots[slotIndex] = null;
  // Important: do NOT reassign colors – preserve order
  updateScatterColors();
  renderRadarChart();
  updateLegend();
}

function updateScatterColors() {
  const anySelected = hasSelections();
  d3.select('#scatter-g').selectAll('.scatter-point')
    .attr('fill', d => getPointColor(d))
    .classed('selected', d => isSelected(d))
    .classed('dimmed',   d => anySelected && !isSelected(d));
}

// ── LEGEND ───────────────────────────────────────────────
function updateLegend() {
  const container = document.getElementById('legend-items');
  container.innerHTML = '';

  colorSlots.forEach((slot, i) => {
    if (!slot) return;
    const label = nameKey ? slot.data[nameKey] : `Item ${slot.data._index}`;

    const row = document.createElement('div');
    row.className = 'legend-row';

    const dot = document.createElement('span');
    dot.className = 'legend-color-dot';
    dot.style.background = slot.color;

    const name = document.createElement('span');
    name.className = 'legend-name';
    name.textContent = label;
    name.title = label;

    const btn = document.createElement('button');
    btn.className = 'legend-remove-btn';
    btn.textContent = 'x';
    btn.title = 'Deselect';
    btn.addEventListener('click', () => deselect(i));

    row.appendChild(dot);
    row.appendChild(name);
    row.appendChild(btn);
    container.appendChild(row);
  });
}

// ── RADAR CHART ──────────────────────────────────────────
function renderRadarChart() {
  const { w, h } = getSVGSize('radarchart');
  radarW  = w;
  radarH  = h;
  radarCX = w / 2;
  radarCY = h / 2;
  radarR  = Math.min(w, h) / 2 - Math.max(RADAR_MARGIN.top, RADAR_MARGIN.left);

  const svg = d3.select('#radarchart');
  svg.selectAll('*').remove();
  svg.attr('width', w).attr('height', h);

  if (dimensions.length === 0) return;

  const n      = dimensions.length;
  const angles = dimensions.map((_, i) => (i / n) * 2 * Math.PI - Math.PI / 2);

  // Scales per dimension (full range of all data)
  const scales = {};
  dimensions.forEach(dim => {
    const vals = rawData.map(d => +d[dim]).filter(v => !isNaN(v));
    scales[dim] = d3.scaleLinear().domain([0, d3.max(vals)]).range([0, radarR]);
  });

  const g = svg.append('g').attr('transform', `translate(${radarCX},${radarCY})`);

  // ── Grid circles (5 levels) ──────────────────────────
  const gridLevels = 5;
  for (let lv = 1; lv <= gridLevels; lv++) {
    const r = radarR * (lv / gridLevels);
    // Polygon through all axis tips at fraction lv/gridLevels
    const pts = angles.map(a => [r * Math.cos(a), r * Math.sin(a)]);
    g.append('polygon')
      .attr('class', 'radar-grid-line')
      .attr('points', pts.map(p => p.join(',')).join(' '))
      .attr('fill', 'none');
  }

  // ── Spoke lines ──────────────────────────────────────
  angles.forEach((a, i) => {
    g.append('line')
      .attr('class', 'radar-axis-line')
      .attr('x1', 0).attr('y1', 0)
      .attr('x2', radarR * Math.cos(a))
      .attr('y2', radarR * Math.sin(a));

    // Axis labels
    const labelR = radarR + 14;
    g.append('text')
      .attr('class', 'radar-axis-label')
      .attr('x', labelR * Math.cos(a))
      .attr('y', labelR * Math.sin(a))
      .attr('text-anchor', Math.cos(a) > 0.1 ? 'start' : Math.cos(a) < -0.1 ? 'end' : 'middle')
      .attr('dominant-baseline', Math.sin(a) > 0.1 ? 'hanging' : Math.sin(a) < -0.1 ? 'auto' : 'middle')
      .text(dimensions[i]);
  });

  // ── Data lines for selected items ─────────────────────
  colorSlots.forEach(slot => {
    if (!slot) return;
    const d     = slot.data;
    const color = slot.color;

    const coords = dimensions.map((dim, i) => {
      const r = scales[dim](+d[dim]);
      return [r * Math.cos(angles[i]), r * Math.sin(angles[i])];
    });

    // Close the polygon
    const pts = [...coords, coords[0]];

    g.append('path')
      .attr('class', 'radar-data-line')
      .attr('d', 'M' + pts.map(p => p.join(',')).join('L'))
      .attr('stroke', color)
      .attr('fill', color)
      .attr('fill-opacity', 0.08);

    // Data marks at axis intersections
    coords.forEach(([cx, cy]) => {
      g.append('circle')
        .attr('class', 'radar-data-point')
        .attr('cx', cx).attr('cy', cy)
        .attr('r', 4)
        .attr('fill', color);
    });
  });
}

// ── RESIZE ───────────────────────────────────────────────
function onResize() {
  if (rawData.length === 0) return;
  renderScatterplot();
  renderRadarChart();
}
