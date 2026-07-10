// ReAlloyVis — shared app state, scales, and small DOM helpers used by every view module.

const SCRAP = ['KS1295', 'A6082', 'A2024', 'BatBox', 'A3003', 'A4032'];
const PROPS = ['YS', 'Hardness', 'Density', 'TC', 'CSC', 'delta_T'];
// The fixed Pareto front (preprocess.py) is computed over exactly these 4
// objectives. Any other property pair is a coherent scatter but NOT a valid
// 2D slice of that front, so the trade-off view's X/Y axes are restricted to
// this list -- Hardness and delta_T are still available as a color channel.
const PARETO_PROPS = ['YS', 'Density', 'TC', 'CSC'];
const PROP_LABEL = {
  YS: 'Yield Strength', Hardness: 'Hardness', Density: 'Density',
  TC: 'Therm. Conductivity', CSC: 'CSC', delta_T: 'ΔT'
};
const PROP_UNIT = {
  YS: 'MPa', Hardness: 'HV', Density: 'g/cc', TC: 'W/mK', CSC: 'mm', delta_T: '°C',
  KS1295: '%', A6082: '%', A2024: '%', BatBox: '%', A3003: '%', A4032: '%'
};
// Properties where a LOWER value is better (used to invert the radar chart
// and to know which direction "best" points for the Pareto front).
const LOWER_IS_BETTER = { Density: true, CSC: true, delta_T: true };

// Selection-slot colors (which of up to 4 clicked candidates a dot belongs
// to) are a UI affordance, not a data encoding, so they're exempt from the
// categorical-scheme audit below -- but the "3rd slot" intentionally reuses
// the same gold as the Pareto-front marker, per the one sanctioned dual use
// of that hue ("Pareto/selected state").
const SELECT_COLORS = ['#22d3ee', '#34d399', '#fbbf24', '#fb7185'];

const App = {
  raw: [],
  filtered: [],
  scales: {},
  state: {
    preset: 'score_highstrength',
    brushes: {},       // dim -> [lo, hi] in data domain, active parallel-coords brushes
    rectSelect: null,  // {x0,x1,y0,y1} in umap_x/umap_y domain, from embedding scatter
    selected: [],       // up to 4 ids, used for radar + cross-view highlight
    focus: null,        // most recently clicked id, drives the detail card
    embedColor: 'cluster',
    tradeoff: { x: 'Density', y: 'YS', color: 'CSC' }
  },
  listeners: [],

  onUpdate(fn) { this.listeners.push(fn); },

  notify() {
    this.computeFiltered();
    this.listeners.forEach(fn => fn());
  },

  // Coalesces bursts of brush 'brush' events (which can fire far faster than
  // the display refresh rate) down to at most one full 5-view re-render per
  // animation frame. Profiling showed a 25-step drag firing 25 synchronous
  // ~35ms renders back-to-back was the actual cause of brush-time jank.
  // Always follow the drag with a direct notify() on brush 'end' so the
  // final frame reflects the exact release position, not a coalesced one.
  requestRender() {
    if (this._rafScheduled) return;
    this._rafScheduled = true;
    requestAnimationFrame(() => {
      this._rafScheduled = false;
      this.notify();
    });
  },

  computeFiltered() {
    const brushes = Object.entries(this.state.brushes);
    const rect = this.state.rectSelect;
    this.filtered = this.raw.filter(d => {
      for (const [k, [lo, hi]] of brushes) {
        if (d[k] < lo || d[k] > hi) return false;
      }
      if (rect && (d.umap_x < rect.x0 || d.umap_x > rect.x1 || d.umap_y < rect.y0 || d.umap_y > rect.y1)) {
        return false;
      }
      return true;
    });
  },

  scoreField() { return this.state.preset; },

  click(id) {
    this.state.focus = id;
    const i = this.state.selected.indexOf(id);
    if (i >= 0) {
      this.state.selected.splice(i, 1);
    } else {
      if (this.state.selected.length >= 4) this.state.selected.shift();
      this.state.selected.push(id);
    }
    this.notify();
  },

  reset() {
    this.state.brushes = {};
    this.state.rectSelect = null;
    Parcoords.clearBrushes();
    Embedding.clearBrush();
    this.notify();
  },

  byId(id) { return this._idIndex.get(id); },

  setupScales() {
    this._idIndex = new Map(this.raw.map(d => [d.id, d]));

    // Categorical fields -> qualitative schemes (not arbitrary hex), one
    // scheme per field so the two never share swatch colors by coincidence.
    this.scales.cluster = d3.scaleOrdinal(d3.range(5), d3.schemeTableau10);
    this.scales.scrap = d3.scaleOrdinal(SCRAP, d3.schemeSet2);
    const phases = Array.from(new Set(this.raw.map(d => d.dominant_phase))).sort();
    this.scales.phase = d3.scaleOrdinal(phases, d3.schemeAccent);

    // Continuous fields -> perceptually-uniform sequential scales. Score
    // uses viridis, raw properties use plasma, so the two families read as
    // visually distinct at a glance; each field gets exactly one scale
    // object, reused by every view that colors by it, so e.g. Density is
    // pixel-identical in the embedding scatter and the trade-off scatter.
    this.scales.score = {};
    ['score_highstrength', 'score_lightweight'].forEach(key => {
      this.scales.score[key] = d3.scaleSequential(d3.interpolateViridis)
        .domain(d3.extent(this.raw, d => d[key]));
    });

    this.scales.prop = {};
    PROPS.forEach(p => {
      this.scales.prop[p] = d3.scaleSequential(d3.interpolatePlasma)
        .domain(d3.extent(this.raw, d => d[p]));
    });

    // Fixed 0..1 min-max domains reused by the radar chart so every axis is
    // normalized against the FULL dataset, not just the current filter.
    this.scales.norm = {};
    PROPS.forEach(p => {
      this.scales.norm[p] = d3.scaleLinear().domain(d3.extent(this.raw, d => d[p])).range([0, 1]);
    });
  },

  // Dispatches whatever key the embedding view's "color by" dropdown is
  // currently set to -- a categorical field, one of the two scores, or a
  // raw property -- to its one shared scale.
  pointColor(d) {
    const key = this.state.embedColor;
    if (key === 'cluster') return this.scales.cluster(d.cluster);
    if (key === 'dominant_phase') return this.scales.phase(d.dominant_phase);
    if (this.scales.score[key]) return this.scales.score[key](d[key]);
    return this.scales.prop[key](d[key]);
  },

  scoreColor(d) {
    return this.scales.score[this.state.preset](d[this.state.preset]);
  },

  selectColor(id) {
    const i = this.state.selected.indexOf(id);
    return i >= 0 ? SELECT_COLORS[i] : null;
  }
};

// ── Shared tooltip ──────────────────────────────────────────────────────
const tipEl = document.getElementById('tooltip');

function showTooltip(event, rows, title) {
  let html = `<div class="tip-title">${title}</div>`;
  rows.forEach(([k, v]) => {
    html += `<div class="tip-row"><span>${k}</span><span class="tip-val">${v}</span></div>`;
  });
  tipEl.innerHTML = html;
  tipEl.style.display = 'block';
  moveTooltip(event);
}
function moveTooltip(event) {
  const pad = 16;
  let x = event.clientX + pad;
  let y = event.clientY + pad;
  if (x + 260 > window.innerWidth) x = event.clientX - 260 - pad;
  if (y + 140 > window.innerHeight) y = event.clientY - 140;
  tipEl.style.left = x + 'px';
  tipEl.style.top = y + 'px';
}
function hideTooltip() { tipEl.style.display = 'none'; }

// ── Shared continuous-scale legend (used by every view that colors by a
// score or property, so the same d3.scaleSequential always renders the same
// gradient + the same domain labels wherever it appears) ──────────────────
function gradientCss(interpolator, stops = 10) {
  const colors = d3.range(stops).map(i => interpolator(i / (stops - 1)));
  return `linear-gradient(to right, ${colors.join(',')})`;
}

function renderGradientLegend(container, { scale, label, unit }) {
  const [lo, hi] = scale.domain();
  const fmt = v => (Math.abs(v) >= 10 ? v.toFixed(0) : v.toFixed(2));
  const el = document.createElement('span');
  el.className = 'legend-gradient';
  el.innerHTML = `
    <span>${label}${unit ? ' (' + unit + ')' : ''}</span>
    <span class="legend-gradient-bar" style="background:${gradientCss(scale.interpolator())}"></span>
    <span>${fmt(lo)} → ${fmt(hi)}</span>`;
  container.appendChild(el);
}

function alloyTooltipRows(d) {
  return [
    ['YS', d.YS.toFixed(0) + ' MPa'],
    ['Hardness', d.Hardness.toFixed(0) + ' HV'],
    ['Density', d.Density.toFixed(2) + ' g/cc'],
    ['TC', d.TC.toFixed(0) + ' W/mK'],
    ['CSC', d.CSC.toFixed(2) + ' mm'],
    ['Cluster', '#' + d.cluster],
    ['Pareto', d.pareto ? 'yes' : 'no']
  ];
}
