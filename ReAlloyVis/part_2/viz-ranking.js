// View 5 — Candidate ranking table + detail card.
const Ranking = (function () {
  const TOP_N = 60;

  function init() {
    const el = document.getElementById('legend-scrap');
    SCRAP.forEach(s => {
      const item = document.createElement('span');
      item.className = 'legend-item';
      item.innerHTML = `<span class="legend-swatch" style="background:${App.scales.scrap(s)}"></span>${s}`;
      el.appendChild(item);
    });
  }

  function render() {
    const preset = App.state.preset;
    const ranked = App.filtered.slice().sort((a, b) => b[preset] - a[preset]).slice(0, TOP_N);
    const bestId = ranked.length ? ranked[0].id : null;
    const selectedIds = App.state.selected;

    const tbody = document.getElementById('ranking-tbody');
    tbody.innerHTML = '';
    ranked.forEach((d, i) => {
      const tr = document.createElement('tr');
      tr.className = (d.id === bestId ? 'row-best ' : '') + (selectedIds.includes(d.id) ? 'row-selected' : '');
      tr.innerHTML = `
        <td>${i + 1}${d.id === bestId ? ' 🏆' : ''}</td>
        <td>${d.id}</td>
        <td>${scrapSwatches(d)}</td>
        <td>${phaseCell(d)}</td>
        <td>${d.YS.toFixed(0)}</td>
        <td>${d.Hardness.toFixed(0)}</td>
        <td>${d.TC.toFixed(0)}</td>
        <td>${d.Density.toFixed(2)}</td>
        <td>${d.delta_T.toFixed(0)}</td>
        <td>${d.CSC.toFixed(2)}</td>
        <td class="score-cell">${d[preset].toFixed(3)}</td>`;
      tr.addEventListener('click', () => App.click(d.id));
      tr.addEventListener('mouseover', e => showTooltip(e, alloyTooltipRows(d), d.id));
      tr.addEventListener('mousemove', moveTooltip);
      tr.addEventListener('mouseout', hideTooltip);
      tbody.appendChild(tr);
    });

    renderDetail();
  }

  function scrapSwatches(d) {
    return SCRAP.filter(s => d[s] > 0.5)
      .sort((a, b) => d[b] - d[a])
      .map(s => `<span class="scrap-swatch" style="background:${App.scales.scrap(s)}" title="${s}: ${d[s].toFixed(1)}%"></span>`)
      .join('');
  }

  // Full phase labels (e.g. "Al2Cu (θ, C16)") are too long for a table cell;
  // show the short form with a swatch, keep the full label as a tooltip.
  function phaseCell(d) {
    const short = d.dominant_phase.split(' (')[0];
    return `<span class="scrap-swatch" style="background:${App.scales.phase(d.dominant_phase)}" title="${d.dominant_phase}"></span>${short}`;
  }

  function renderDetail() {
    const el = document.getElementById('detail-card');
    const id = App.state.focus;
    if (!id) {
      el.innerHTML = '<div class="detail-empty">Click a row or a point to see candidate details.</div>';
      return;
    }
    const d = App.byId(id);
    const maxScrap = d3.max(SCRAP, s => d[s]);

    let scrapHtml = '';
    SCRAP.forEach(s => {
      if (d[s] <= 0) return;
      scrapHtml += `
        <div class="detail-bar-row">
          <span class="detail-bar-label">${s}</span>
          <span class="detail-bar-track"><span class="detail-bar-fill" style="width:${(d[s] / maxScrap) * 100}%;background:${App.scales.scrap(s)}"></span></span>
          <span class="detail-bar-value">${d[s].toFixed(1)}%</span>
        </div>`;
    });

    el.innerHTML = `
      <div class="detail-id">${d.id}</div>
      <div class="detail-phase">${d.dominant_phase} · Cluster ${d.cluster}${d.pareto ? ' · <span style="color:var(--amber)">Pareto-optimal</span>' : ''}</div>
      <div class="detail-section-title">Scrap Mixture</div>
      ${scrapHtml}
      <div class="detail-section-title">Predicted Properties</div>
      <div class="detail-props">
        <div><span>YS</span><span>${d.YS.toFixed(0)} MPa</span></div>
        <div><span>Hardness</span><span>${d.Hardness.toFixed(0)} HV</span></div>
        <div><span>Density</span><span>${d.Density.toFixed(2)} g/cc</span></div>
        <div><span>TC</span><span>${d.TC.toFixed(0)} W/mK</span></div>
        <div><span>ΔT</span><span>${d.delta_T.toFixed(0)} °C</span></div>
        <div><span>CSC</span><span>${d.CSC.toFixed(2)} mm</span></div>
      </div>
      <div class="detail-section-title">Score</div>
      <div class="detail-props">
        <div><span>High Strength</span><span>${d.score_highstrength.toFixed(3)}</span></div>
        <div><span>Lightweight</span><span>${d.score_lightweight.toFixed(3)}</span></div>
      </div>`;
  }

  return { init, render };
})();
