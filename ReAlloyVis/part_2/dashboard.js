// ReAlloyVis Part 2 — orchestrator: loads data, wires presets/reset/stats, renders all views.

function updateStats() {
  document.getElementById('stat-total').textContent = App.raw.length.toLocaleString();
  document.getElementById('stat-filtered').textContent = App.filtered.length.toLocaleString();
  const best = App.filtered.length ? d3.max(App.filtered, d => d[App.state.preset]) : 0;
  document.getElementById('stat-best').textContent = best.toFixed(3);
  document.getElementById('stat-preset').textContent =
    App.state.preset === 'score_highstrength' ? 'High Strength' : 'Lightweight';
  document.getElementById('stat-selected').textContent = App.state.selected.length;
}

function renderAll() {
  Parcoords.render();
  Embedding.render();
  Tradeoff.render();
  Radar.render();
  Ranking.render();
  updateStats();
}

function wireControls() {
  document.querySelectorAll('.preset-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('.preset-btn').forEach(b => b.classList.remove('active'));
      btn.classList.add('active');
      App.state.preset = btn.dataset.preset;
      App.notify();
    });
  });

  document.getElementById('reset-all').addEventListener('click', () => App.reset());
}

fetch('../data/alloys.json')
  .then(res => res.json())
  .then(data => {
    App.raw = data;
    App.filtered = data.slice();
    App.setupScales();

    Parcoords.init();
    Embedding.init();
    Tradeoff.init();
    Radar.init();
    Ranking.init();
    wireControls();

    App.onUpdate(renderAll);
    renderAll();
  })
  .catch(err => {
    document.querySelector('main.grid').innerHTML =
      `<div class="card span-full" style="color:var(--rose)">
         Failed to load data/alloys.json: ${err}.<br>
         If you opened this file directly (file://), start a local server instead:
         <code>python -m http.server</code> from the project root, then open
         http://localhost:8000/part_2/index.html
       </div>`;
    console.error(err);
  });
