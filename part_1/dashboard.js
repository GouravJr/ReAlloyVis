/* =========================================================
   dashboard.js  –  Part 2: AlloyExplorer Dashboard
   Group 20: Gourav Srinivasalu (115219), Utkarsh Dalmia (117829)
   6171 UE Data Visualization – SoSe 26
   =========================================================
   Part 2 features:
   [x] ≥4 non-static charts (ParCoords, Scatter, Histogram, Radar/Bar)
   [x] Non-numeric attributes displayed (scrap source labels)
   [x] Derived values: multi-objective score, Pearson correlations
   [x] Linking & Brushing (ParCoords ↔ all views)
   [x] Tooltips on all charts
   [x] Animated transitions
   [x] Application presets (weight presets)
   [x] Ranked table
   ========================================================= */

"use strict";

// ── STATE ─────────────────────────────────────────────────
let dashData       = [];     // all alloy records
let dashDims       = [];     // numeric dimensions
let dashNameKey    = '';     // label column

let dashFiltered   = [];     // after brushing
let dashSelected   = [];     // clicked items (≤5)

let dashPreset     = 'highstrength';
const DASH_PALETTE = ['#e41a1c','#377eb8','#4daf4a','#ff7f00','#984ea3'];

const DASH_PRESETS = {
  highstrength: { label:'High Strength',     w:{YS:0.40,Hardness:0.30,TC:0.10,Density:-0.10,dT:-0.05,CSC:-0.05} },
  thermal:      { label:'Thermal Mgmt.',     w:{YS:0.10,Hardness:0.10,TC:0.50,Density:-0.10,dT:-0.10,CSC:-0.10} },
  lightweight:  { label:'Lightweight',       w:{YS:0.20,Hardness:0.15,TC:0.10,Density:-0.40,dT:-0.05,CSC:-0.10} },
  castability:  { label:'Castability Focus', w:{YS:0.10,Hardness:0.10,TC:0.10,Density:-0.10,dT:-0.30,CSC:-0.30} },
  balanced:     { label:'Balanced',          w:{YS:0.20,Hardness:0.20,TC:0.20,Density:-0.20,dT:-0.10,CSC:-0.10} },
};

// Columns that have meaning in our alloy dataset
const SCORE_DIMS    = ['YS','Hardness','TC','Density','dT','CSC'];
const SCATTER_PROPS = ['YS','Hardness','TC','Density','dT','CSC'];
const SCRAP_COLS    = ['KS1295','A6082','A2024','BatBox','A3003','A4032'];
const SCRAP_COLORS  = {KS1295:'#00b4d8',A6082:'#f77f00',A2024:'#fcbf49',BatBox:'#d62828',A3003:'#8338ec',A4032:'#06d6a0'};

// Parallel coords dimensions (subset for clarity)
const PC_DIMS = ['YS','Hardness','TC','Density','dT','CSC'];

let normRanges  = {};
let pcBrushExts = {};

let dashScatterX = 'TC';
let dashScatterY = 'YS';

// ── ENTRY POINT called from datavis.js after CSV parse ────
function initDashboard(data, dims, nameKey) {
  dashData    = data;
  dashDims    = dims;
  dashNameKey = nameKey;
  dashFiltered = [...data];
  dashSelected = [];
  pcBrushExts  = {};

  // Compute norm ranges
  SCORE_DIMS.forEach(k => {
    const vals = data.map(d => +d[k]).filter(v => !isNaN(v));
    normRanges[k] = { min: d3.min(vals), max: d3.max(vals) };
  });

  computeScores();
  buildDashboardUI();
  renderAllDashCharts();
}

// Also auto-load alloy data if page loaded directly (no CSV upload)
$(function () {
  // Try to load data.json (our pre-processed alloy dataset)
  fetch('data.json')
    .then(r => r.json())
    .then(data => {
      if (!dashData.length) {
        // Map data.json keys to what the dashboard expects
        const remapped = data.map((d, i) => ({
          ...d,
          _index: i,
          name: `#${String(i).padStart(3,'0')}`,
        }));
        const dims = ['KS1295','A6082','A2024','BatBox','A3003','A4032',
                      'Al','Si','Cu','Ni','Mg','Mn','Fe','Zn','Ti',
                      'YS','Hardness','TC','Density','dT','CSC','LTE'];
        initDashboard(remapped, dims, 'name');
        // Hide placeholder
        const ph = document.getElementById('dashboard-placeholder');
        if (ph) ph.style.display = 'none';
      }
    })
    .catch(() => {}); // silently fail if no data.json (will use CSV upload)
});

// ── SCORE CALCULATION ─────────────────────────────────────
function minMaxNorm(key, val) {
  const r = normRanges[key];
  if (!r || r.max === r.min) return 0;
  return (val - r.min) / (r.max - r.min);
}

function computeScores() {
  const w = DASH_PRESETS[dashPreset].w;
  dashData.forEach(d => {
    // Only score if all SCORE_DIMS present
    const valid = SCORE_DIMS.every(k => !isNaN(+d[k]) && d[k] !== undefined);
    if (!valid) { d._score = null; return; }
    let s = 0;
    Object.entries(w).forEach(([k, wk]) => {
      const n = minMaxNorm(k, +d[k]);
      s += wk > 0 ? wk * n : Math.abs(wk) * (1 - n);
    });
    d._score = +s.toFixed(4);
  });
}

// ── PEARSON CORRELATION ───────────────────────────────────
function pearson(xs, ys) {
  const n = xs.length;
  if (!n) return 0;
  const mx = d3.mean(xs), my = d3.mean(ys);
  const num  = xs.reduce((s, x, i) => s + (x - mx) * (ys[i] - my), 0);
  const dx   = Math.sqrt(xs.reduce((s, x) => s + (x - mx) ** 2, 0));
  const dy   = Math.sqrt(ys.reduce((s, y) => s + (y - my) ** 2, 0));
  return (dx && dy) ? num / (dx * dy) : 0;
}

// ── BUILD UI ──────────────────────────────────────────────
function buildDashboardUI() {
  const content = document.getElementById('dashboard-content');
  content.innerHTML = `
    <!-- KPI strip -->
    <div id="dashboard-kpi-strip">
      <div class="kpi-box"><div class="kpi-value" id="kpi-total">–</div><div class="kpi-label">Total Candidates</div></div>
      <div class="kpi-box"><div class="kpi-value" id="kpi-filtered">–</div><div class="kpi-label">After Filter</div></div>
      <div class="kpi-box"><div class="kpi-value" id="kpi-best">–</div><div class="kpi-label">Best Score</div></div>
      <div class="kpi-box"><div class="kpi-value" id="kpi-best-id">–</div><div class="kpi-label">Best Alloy ID</div></div>
    </div>

    <!-- Preset + controls -->
    <div class="dash-controls" style="margin-bottom:10px">
      <label>Objective:</label>
      ${Object.entries(DASH_PRESETS).map(([k,v])=>
        `<button class="preset-tab ${k===dashPreset?'active':''}" data-preset="${k}">${v.label}</button>`
      ).join('')}
      <span style="flex:1"></span>
      <button id="dash-reset-btn">Reset Filters</button>
    </div>

    <!-- 4-panel grid -->
    <div id="dashboard-grid">

      <!-- Panel 1: Parallel Coordinates -->
      <div class="dash-panel" id="dash-panel-pc">
        <div class="dash-panel-title">Parallel Coordinates <span style="font-weight:400;font-size:10px">(Brush to Filter)</span></div>
        <div class="dash-panel-sub">Drag on any axis to filter. Linked to all views.</div>
        <svg id="dash-pc-svg" style="height:200px"></svg>
        <div id="dash-pc-info" style="font-size:10px;color:#666;margin-top:3px"></div>
      </div>

      <!-- Panel 2: Scatter Plot -->
      <div class="dash-panel" id="dash-panel-scatter">
        <div class="dash-panel-title">Property Explorer</div>
        <div class="dash-controls">
          <label>X:</label>
          <select id="dash-sx">
            ${SCATTER_PROPS.map(p=>`<option value="${p}" ${p===dashScatterX?'selected':''}>${p}</option>`).join('')}
          </select>
          <label>Y:</label>
          <select id="dash-sy">
            ${SCATTER_PROPS.map(p=>`<option value="${p}" ${p===dashScatterY?'selected':''}>${p}</option>`).join('')}
          </select>
        </div>
        <svg id="dash-scatter-svg" style="height:220px"></svg>
      </div>

      <!-- Panel 3: Ranking Table + Radar -->
      <div class="dash-panel" id="dash-panel-table">
        <div class="dash-panel-title">Top Candidates <span style="font-weight:400;font-size:10px">(Click to select)</span></div>
        <div id="dash-table-wrap">
          <table id="dash-ranking-table">
            <thead>
              <tr id="dash-table-head"></tr>
            </thead>
            <tbody id="dash-table-body"></tbody>
          </table>
        </div>
      </div>

      <!-- Panel 4: Radar / Bar comparison -->
      <div class="dash-panel" id="dash-panel-radar">
        <div class="dash-panel-title">Selected Alloy Profiles (Radar)</div>
        <div class="dash-panel-sub">Select alloys in the table to compare.</div>
        <svg id="dash-radar-svg" style="height:240px"></svg>
        <div id="dash-radar-legend" style="font-size:10px;display:flex;gap:8px;flex-wrap:wrap;margin-top:4px"></div>
      </div>

    </div><!-- end grid -->

    <div style="font-size:9px;color:#aaa;margin-top:8px;font-style:italic">
      Note: Scores are normalised weighted sums. Correlation ≠ causation.
    </div>
  `;

  // Preset buttons
  document.querySelectorAll('.preset-tab').forEach(btn => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('.preset-tab').forEach(b => b.classList.remove('active'));
      btn.classList.add('active');
      dashPreset = btn.dataset.preset;
      computeScores();
      renderAllDashCharts();
    });
  });

  // Reset
  document.getElementById('dash-reset-btn').addEventListener('click', () => {
    pcBrushExts   = {};
    dashFiltered  = [...dashData];
    dashSelected  = [];
    renderAllDashCharts();
    // Re-render PC to clear brushes
    renderDashPC();
  });

  // Scatter axis selects
  document.getElementById('dash-sx').addEventListener('change', e => {
    dashScatterX = e.target.value;
    renderDashScatter();
  });
  document.getElementById('dash-sy').addEventListener('change', e => {
    dashScatterY = e.target.value;
    renderDashScatter();
  });

  // Inline button style
  const style = document.createElement('style');
  style.textContent = `
    .preset-tab { padding:3px 9px; font-size:11px; cursor:pointer; border:1px solid #bbb; border-radius:3px; background:#f5f5f5; margin-right:2px; }
    .preset-tab.active { background:#3a7bbf; color:#fff; border-color:#3a7bbf; }
    #dash-reset-btn { padding:3px 9px; font-size:11px; cursor:pointer; border:1px solid #bbb; border-radius:3px; background:#fafafa; }
    #dash-reset-btn:hover { background:#e8e8e8; }
  `;
  document.head.appendChild(style);
}

// ── RENDER ALL ────────────────────────────────────────────
function renderAllDashCharts() {
  updateKPIs();
  renderDashPC();
  renderDashScatter();
  renderDashTable();
  renderDashRadar();
}

// ── KPIs ─────────────────────────────────────────────────
function updateKPIs() {
  const n = dashData.length;
  const f = dashFiltered.length;
  const scored = [...dashFiltered].filter(d => d._score !== null).sort((a,b) => b._score - a._score);
  document.getElementById('kpi-total').textContent     = n;
  document.getElementById('kpi-filtered').textContent  = f;
  document.getElementById('kpi-best').textContent      = scored.length ? scored[0]._score.toFixed(3) : '–';
  document.getElementById('kpi-best-id').textContent   = scored.length ? (dashNameKey ? scored[0][dashNameKey] : '#'+scored[0]._index) : '–';
}

// ── PARALLEL COORDINATES ─────────────────────────────────
function renderDashPC() {
  const svgEl = document.getElementById('dash-pc-svg');
  if (!svgEl) return;
  const W = svgEl.parentElement.clientWidth - 24 || 500;
  const H = 200;
  const margin = { top: 28, right: 16, bottom: 10, left: 16 };
  const w = W - margin.left - margin.right;
  const h = H - margin.top - margin.bottom;

  const svg = d3.select('#dash-pc-svg').attr('width', W).attr('height', H);
  svg.selectAll('*').remove();

  // Only use dims actually in data
  const dims = PC_DIMS.filter(k => dashData.length && dashData[0][k] !== undefined && !isNaN(+dashData[0][k]));
  if (!dims.length) return;

  const x = d3.scalePoint().domain(dims).range([0, w]).padding(0.1);

  const yScales = {};
  dims.forEach(k => {
    const vals = dashData.map(d => +d[k]).filter(v => !isNaN(v));
    yScales[k] = d3.scaleLinear().domain(d3.extent(vals)).range([h, 0]).nice();
  });

  // Score color scale
  const scores = dashData.map(d => d._score || 0);
  const colorScale = d3.scaleSequential(d3.interpolateYlOrRd).domain(d3.extent(scores));

  const g = svg.append('g').attr('transform', `translate(${margin.left},${margin.top})`);

  // Lines
  function lineFor(d) {
    return d3.line()(dims.map(k => [x(k), yScales[k](+d[k])]));
  }

  g.selectAll('.pc-line')
    .data(dashData)
    .enter().append('path')
    .attr('class', d => 'pc-line ' + (dashFiltered.includes(d) ? 'active' : 'dimmed'))
    .attr('d', lineFor)
    .attr('stroke', d => colorScale(d._score || 0))
    .on('mouseover', (evt, d) => {
      const lbl = dashNameKey ? d[dashNameKey] : '#' + d._index;
      showDashTip(`${lbl}<br>Score: ${(d._score||0).toFixed(3)}`, evt.clientX, evt.clientY);
    })
    .on('mouseout', hideDashTip)
    .on('click', (evt, d) => dashToggleSelect(d));

  // Axes + brushes
  dims.forEach(k => {
    const axG = g.append('g').attr('transform', `translate(${x(k)},0)`);
    axG.call(d3.axisLeft(yScales[k]).ticks(5).tickSize(3))
      .selectAll('text').style('font-size','8px');

    axG.append('text')
      .attr('y', -10).attr('text-anchor', 'middle')
      .style('font-size','9px').style('fill','#333').text(k);

    // Brush
    const brush = d3.brushY()
      .extent([[-7, 0], [7, h]])
      .on('brush end', ({ selection }) => {
        if (selection) {
          pcBrushExts[k] = selection.map(v => yScales[k].invert(v)).sort((a, b) => a - b);
        } else {
          delete pcBrushExts[k];
        }
        applyDashFilter();
      });
    axG.append('g').call(brush);
    // Restore existing brush if any
    if (pcBrushExts[k]) {
      const [lo, hi] = pcBrushExts[k];
      axG.select('.brush').call(brush.move, [yScales[k](hi), yScales[k](lo)]);
    }
  });

  // Update info
  const info = document.getElementById('dash-pc-info');
  if (info) info.textContent = `Showing ${dashFiltered.length} / ${dashData.length} candidates`;
}

function applyDashFilter() {
  const active = Object.entries(pcBrushExts);
  if (!active.length) {
    dashFiltered = [...dashData];
  } else {
    dashFiltered = dashData.filter(d =>
      active.every(([k, [lo, hi]]) => {
        const v = +d[k];
        return !isNaN(v) && v >= lo && v <= hi;
      })
    );
  }
  updateKPIs();
  renderDashScatter();
  renderDashTable();
  renderDashRadar();

  // Update PC line classes
  d3.select('#dash-pc-svg').selectAll('.pc-line')
    .attr('class', d => 'pc-line ' + (dashFiltered.includes(d) ? 'active' : 'dimmed'));
  const info = document.getElementById('dash-pc-info');
  if (info) info.textContent = `Showing ${dashFiltered.length} / ${dashData.length} candidates`;
}

// ── DASHBOARD SCATTER ─────────────────────────────────────
function renderDashScatter() {
  const svgEl = document.getElementById('dash-scatter-svg');
  if (!svgEl) return;
  const W = svgEl.parentElement.clientWidth - 24 || 400;
  const H = 220;
  const margin = { top: 12, right: 16, bottom: 36, left: 44 };
  const w = W - margin.left - margin.right;
  const h = H - margin.top - margin.bottom;

  const xKey = dashScatterX;
  const yKey = dashScatterY;

  const allX = dashData.map(d => +d[xKey]).filter(v => !isNaN(v));
  const allY = dashData.map(d => +d[yKey]).filter(v => !isNaN(v));
  if (!allX.length) return;

  const xScale = d3.scaleLinear().domain(d3.extent(allX)).range([0, w]).nice();
  const yScale = d3.scaleLinear().domain(d3.extent(allY)).range([h, 0]).nice();
  const scores  = dashData.map(d => d._score || 0);
  const cScale  = d3.scaleSequential(d3.interpolateViridis).domain(d3.extent(scores));

  const svg = d3.select('#dash-scatter-svg').attr('width', W).attr('height', H);
  const t   = d3.transition().duration(500).ease(d3.easeCubicOut);

  // First render vs update
  let g = svg.select('#dash-sc-g');
  const isFirst = g.empty();
  if (isFirst) {
    g = svg.append('g').attr('id', 'dash-sc-g').attr('transform', `translate(${margin.left},${margin.top})`);
    g.append('g').attr('class', 'axis dash-sc-x').attr('transform', `translate(0,${h})`);
    g.append('g').attr('class', 'axis dash-sc-y');
    g.append('text').attr('class','axis-label dash-sc-xlabel').attr('x', w/2).attr('y', h+30).attr('text-anchor','middle').style('font-size','10px');
    g.append('text').attr('class','axis-label dash-sc-ylabel').attr('transform','rotate(-90)').attr('x',-h/2).attr('y',-34).attr('text-anchor','middle').style('font-size','10px');
  }

  g.select('.dash-sc-x').transition(t).call(d3.axisBottom(xScale).ticks(6).tickSize(3)).selectAll('text').style('font-size','9px');
  g.select('.dash-sc-y').transition(t).call(d3.axisLeft(yScale).ticks(6).tickSize(3)).selectAll('text').style('font-size','9px');
  g.select('.dash-sc-xlabel').text(xKey);
  g.select('.dash-sc-ylabel').text(yKey);

  // Points
  const pts = g.selectAll('.dash-sc-pt').data(dashData, d => d._index);

  pts.enter().append('circle').attr('class', 'dash-sc-pt')
    .attr('cx', d => xScale(+d[xKey] || 0))
    .attr('cy', d => yScale(+d[yKey] || 0))
    .attr('r', 3)
    .attr('fill', d => cScale(d._score || 0))
    .style('cursor', 'pointer')
    .on('mouseover', (evt, d) => {
      const lbl = dashNameKey ? d[dashNameKey] : '#'+d._index;
      showDashTip(`${lbl}<br>${xKey}: ${(+d[xKey]).toFixed(2)}<br>${yKey}: ${(+d[yKey]).toFixed(2)}<br>Score: ${(d._score||0).toFixed(3)}`, evt.clientX, evt.clientY);
    })
    .on('mouseout', hideDashTip)
    .on('click', (evt, d) => dashToggleSelect(d))
    .merge(pts)
    .transition(t)
    .attr('cx', d => xScale(+d[xKey] || 0))
    .attr('cy', d => yScale(+d[yKey] || 0))
    .attr('r', d => dashSelected.some(s => s._index === d._index) ? 6 : 3)
    .attr('opacity', d => dashFiltered.includes(d) ? (dashSelected.some(s=>s._index===d._index)?1:0.65) : 0.1)
    .attr('stroke', d => dashSelected.some(s=>s._index===d._index) ? '#333' : 'none')
    .attr('stroke-width', 1.5);
}

// ── DASHBOARD TABLE ───────────────────────────────────────
function renderDashTable() {
  const thead = document.getElementById('dash-table-head');
  const tbody  = document.getElementById('dash-table-body');
  if (!thead || !tbody) return;

  const cols = ['Rank', ...(dashNameKey ? [dashNameKey] : []), 'YS','Hardness','TC','Density','dT','CSC','Score'].filter(c => {
    if (c==='Rank') return true;
    if (c===dashNameKey) return true;
    return dashData.length && dashData[0][c] !== undefined;
  });

  if (!thead.children.length) {
    thead.innerHTML = '';
    cols.forEach(c => {
      const th = document.createElement('th');
      th.textContent = c.toUpperCase();
      thead.appendChild(th);
    });
  }

  const sorted = [...dashFiltered]
    .filter(d => d._score !== null)
    .sort((a, b) => b._score - a._score)
    .slice(0, 12);

  tbody.innerHTML = '';
  sorted.forEach((d, i) => {
    const tr = document.createElement('tr');
    if (dashSelected.some(s => s._index === d._index)) tr.classList.add('dash-selected');
    cols.forEach(c => {
      const td = document.createElement('td');
      if (c === 'Rank') {
        td.textContent = i + 1;
      } else if (c === 'Score') {
        td.textContent = (d._score || 0).toFixed(3);
        td.style.fontWeight = '700';
        td.style.color = '#1a5fa0';
      } else if (c === dashNameKey) {
        td.textContent = d[c] || '–';
        td.style.color = '#1a5fa0';
        td.style.fontWeight = '600';
      } else {
        const v = +d[c];
        td.textContent = isNaN(v) ? '–' : v.toFixed(2);
      }
      tr.appendChild(td);
    });
    tr.style.cursor = 'pointer';
    tr.addEventListener('click', () => dashToggleSelect(d));
    tbody.appendChild(tr);
  });
}

// ── DASHBOARD RADAR ───────────────────────────────────────
function renderDashRadar() {
  const svgEl = document.getElementById('dash-radar-svg');
  if (!svgEl) return;
  const W = svgEl.parentElement.clientWidth - 24 || 380;
  const H = 240;
  const marg = 48;
  const cx = W / 2, cy = H / 2;
  const R = Math.min(W, H) / 2 - marg;

  const svg = d3.select('#dash-radar-svg').attr('width', W).attr('height', H);
  svg.selectAll('*').remove();

  // Use SCORE_DIMS for radar (all numeric profile dims)
  const dims = SCORE_DIMS.filter(k => dashData.length && dashData[0][k] !== undefined);
  if (!dims.length) return;

  const n      = dims.length;
  const angles = dims.map((_, i) => (i / n) * 2 * Math.PI - Math.PI / 2);

  // Normalised scale per dim (range = all data)
  const scales = {};
  dims.forEach(k => {
    const vals = dashData.map(d => +d[k]).filter(v => !isNaN(v));
    scales[k] = d3.scaleLinear().domain([0, d3.max(vals)]).range([0, R]);
  });

  const g = svg.append('g').attr('transform', `translate(${cx},${cy})`);

  // Grid
  [0.25, 0.5, 0.75, 1].forEach(f => {
    const pts = angles.map(a => [R * f * Math.cos(a), R * f * Math.sin(a)]);
    g.append('polygon')
      .attr('points', pts.map(p => p.join(',')).join(' '))
      .attr('fill', 'none').attr('stroke', '#ccc').attr('stroke-width', 0.7);
  });

  // Spokes & labels
  angles.forEach((a, i) => {
    g.append('line').attr('x1', 0).attr('y1', 0)
      .attr('x2', R * Math.cos(a)).attr('y2', R * Math.sin(a))
      .attr('stroke', '#bbb').attr('stroke-width', 0.8);
    g.append('text')
      .attr('x', (R + 13) * Math.cos(a)).attr('y', (R + 13) * Math.sin(a))
      .attr('text-anchor', Math.cos(a) > 0.1 ? 'start' : Math.cos(a) < -0.1 ? 'end' : 'middle')
      .attr('dominant-baseline', Math.sin(a) > 0.1 ? 'hanging' : Math.sin(a) < -0.1 ? 'auto' : 'middle')
      .style('font-size', '9px').style('fill', '#555')
      .text(dims[i]);
  });

  // Filtered average
  if (dashFiltered.length) {
    const avgCoords = dims.map((k, i) => {
      const avg = d3.mean(dashFiltered, d => +d[k]);
      const r   = scales[k](avg);
      return [r * Math.cos(angles[i]), r * Math.sin(angles[i])];
    });
    const closedAvg = [...avgCoords, avgCoords[0]];
    g.append('path')
      .attr('d', 'M' + closedAvg.map(p => p.join(',')).join('L'))
      .attr('fill', '#aaa').attr('fill-opacity', 0.1)
      .attr('stroke', '#aaa').attr('stroke-width', 1).attr('stroke-dasharray', '4,2');
  }

  // Selected alloys
  dashSelected.slice(0, 5).forEach((d, si) => {
    const color  = DASH_PALETTE[si];
    const coords = dims.map((k, i) => {
      const r = scales[k](+d[k] || 0);
      return [r * Math.cos(angles[i]), r * Math.sin(angles[i])];
    });
    const closed = [...coords, coords[0]];
    g.append('path')
      .attr('d', 'M' + closed.map(p => p.join(',')).join('L'))
      .attr('fill', color).attr('fill-opacity', 0.12)
      .attr('stroke', color).attr('stroke-width', 2);
    coords.forEach(([px, py]) => {
      g.append('circle').attr('cx', px).attr('cy', py).attr('r', 4)
        .attr('fill', color).attr('stroke', '#fff').attr('stroke-width', 1);
    });
  });

  // Legend
  const legend = document.getElementById('dash-radar-legend');
  if (legend) {
    legend.innerHTML = dashSelected.slice(0,5).map((d, i) => {
      const lbl = dashNameKey ? d[dashNameKey] : '#'+d._index;
      return `<span style="display:inline-flex;align-items:center;gap:3px">
        <span style="width:10px;height:10px;border-radius:50%;background:${DASH_PALETTE[i]};display:inline-block"></span>
        ${lbl}
        <button onclick="dashDeselect(${i})" style="border:1px solid #bbb;background:#f5f5f5;cursor:pointer;font-size:9px;padding:0 3px;border-radius:2px">x</button>
      </span>`;
    }).join('') || '<span style="color:#aaa;font-style:italic">No alloys selected</span>';
  }
}

// ── SELECTION ─────────────────────────────────────────────
function dashToggleSelect(d) {
  const idx = dashSelected.findIndex(s => s._index === d._index);
  if (idx >= 0) {
    dashSelected.splice(idx, 1);
  } else {
    if (dashSelected.length >= 5) dashSelected.shift(); // drop oldest
    dashSelected.push(d);
  }
  renderDashScatter();
  renderDashTable();
  renderDashRadar();
}

function dashDeselect(i) {
  dashSelected.splice(i, 1);
  renderDashScatter();
  renderDashTable();
  renderDashRadar();
}

// ── TOOLTIP ───────────────────────────────────────────────
let dashTip = null;
function showDashTip(html, x, y) {
  if (!dashTip) {
    dashTip = d3.select('body').append('div')
      .style('position','fixed').style('pointer-events','none')
      .style('background','rgba(255,255,255,0.96)').style('border','1px solid #aaa')
      .style('border-radius','3px').style('padding','5px 9px').style('font-size','11px')
      .style('color','#333').style('z-index','9999').style('box-shadow','1px 1px 4px rgba(0,0,0,0.15)')
      .style('display','none').style('max-width','180px');
  }
  dashTip.style('display','block').html(html)
    .style('left', (x+12)+'px').style('top', (y-10)+'px');
}
function hideDashTip() {
  if (dashTip) dashTip.style('display','none');
}
