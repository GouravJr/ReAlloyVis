ReAlloyVis — Visual Decision Support for Recycled Aluminium Alloy Discovery
Group 20 — Gourav Srinivasalu (115219), Utkarsh Dalmia (117829)
6171 UE Data Visualization — Part 2 Submission


HOW TO START THE DASHBOARD
---------------------------
The dashboard loads its data via fetch(), which browsers block on the local
file system (file://) for security reasons. It must be served over a local
HTTP server — it will NOT work by double-clicking index.html directly.

1. Open a terminal in this folder (the folder containing this readme.txt).
2. Make sure Python 3 is installed (any recent version works; no packages
   need to be installed for this step — only the standard library is used).
3. Run:

       python -m http.server 8000

   (On some systems the command is "python3" instead of "python".)

4. Open a web browser and go to:

       http://localhost:8000/part_2/index.html

5. The dashboard should load within a few seconds. To stop the server,
   return to the terminal and press Ctrl+C.

No other setup, build step, install step, or additional software is required.
Any modern browser (Chrome, Firefox, Edge) is sufficient. No internet
connection is required to run it, except that D3.js is loaded from a CDN
(cdnjs.cloudflare.com) in index.html — an internet connection is needed the
first time it loads unless the browser has it cached.


FOLDER STRUCTURE
-----------------
data/
    alloy_dataset.txt   Raw dataset (324,632 rows, 137 columns), as provided
                        by the IEEE SciVis Contest 2025 challenge.
    alloys.json         Preprocessed, analysis-ready data used directly by
                        the dashboard (see "Preprocessing" below).

docs/
    spec_sheet.pdf      Our Part 1 concept specification.
    mockup.png          The planned dashboard mockup from the spec sheet.

part_2/
    index.html          Main dashboard page — open this (via the server).
    style.css           All styling.
    state.js            Shared application state and cross-view filtering.
    viz-parcoords.js    Parallel coordinates view.
    viz-embedding.js    2D embedding (UMAP) scatterplot view.
    viz-tradeoff.js     Trade-off scatterplot + Pareto front view.
    viz-radar.js        Radar comparison view.
    viz-ranking.js      Candidate ranking table + detail card view.
    dashboard.js        Orchestrator — wires all views together.

preprocess.py           Python script that turns the raw dataset into
                        data/alloys.json (see below). Already run — you do
                        not need to re-run it to view the dashboard.

readme.txt              This file.


PREPROCESSING (already done — informational only)
--------------------------------------------------
preprocess.py was run once, offline, to prepare the data. It:
  - Loads the raw 324,632-row dataset and drops 3 columns that are 100% NaN
    (no other rows/columns are dropped; this is documented inline in the
    script).
  - Derives a dominant secondary/strengthening-phase label per candidate from
    the phase volume fraction columns (the always-present α-Al primary
    matrix phase is deliberately excluded from this calculation, since it
    exceeds 74% in every row and would otherwise always win by definition —
    excluding it surfaces the phase that actually varies between alloys).
  - Computes two application-specific scores (High Strength, Lightweight)
    from normalized property values.
  - Computes a 2D UMAP embedding of the candidate design space.
  - Runs k-means clustering (k=5).
  - Computes a fixed Pareto front over 4 objectives (yield strength, density,
    hot-cracking susceptibility, thermal conductivity).
  - Stratified-samples down to 4,002 rows for browser performance (all 335
    Pareto-optimal candidates are kept regardless of sampling).
  - Exports the result as data/alloys.json (~1.4 MB, 20 fields per record).

Re-running preprocess.py requires Python 3 with pandas, scikit-learn, and
umap-learn installed, and is only necessary if the raw dataset changes.


DASHBOARD OVERVIEW
--------------------
Five linked, interactive views, built with D3.js v7:

1. Parallel Coordinates — primary filtering view across scrap-input ratios
   and key properties. Brushing any axis filters all other views. Line color
   encodes the active application score (viridis scale).
2. 2D Embedding Scatter (UMAP) — candidate design-space overview, colorable
   by cluster, dominant phase, or any of 6 properties (plasma scale for
   continuous properties); rectangle selection also filters other views.
   Canvas-rendered for performance.
3. Trade-off Scatterplot — X/Y axes restricted to the 4 properties the
   Pareto front is computed over (Yield Strength, Density, Thermal
   Conductivity, CSC), with a gold-highlighted Pareto front overlay and
   connecting skyline line; colorable by any of 6 properties.
4. Radar Comparison — normalized multi-attribute comparison of up to 4
   selected candidates, including dominant phase in each entry's legend.
5. Ranking Table + Detail Cards — top candidates by the active application
   score preset (High Strength / Lightweight), with scrap-mixture, dominant
   phase, and full property detail on click. Respects active filters.

All views are cross-linked: brushing, selection, and clicking in any one
view updates the others.

Color encoding conventions used throughout:
  - Continuous properties (score, YS, Hardness, Density, TC, CSC, delta_T):
    shared d3.scaleSequential objects (viridis for scores, plasma for raw
    properties) — the same variable always maps to the same colors in every
    view that encodes it.
  - Categorical fields: cluster uses d3.schemeTableau10, scrap-source
    identity uses d3.schemeSet2, dominant phase uses d3.schemeAccent —
    deliberately different schemes so none of them share swatch colors.
  - Gold is reserved exclusively for Pareto-optimal / selected-candidate
    highlighting and is not reused anywhere else in the dashboard.
  - Every color-encoding view includes a legend or gradient key.


KNOWN LIMITATIONS
-------------------
- Requires a local HTTP server to run (see "How to start" above) due to
  browser fetch() restrictions on file://.
- Requires an internet connection on first load to fetch D3.js from a CDN.
- The dashboard operates on a stratified 4,002-row sample of the full
  324,632-row dataset for performance reasons (full detail in preprocess.py).