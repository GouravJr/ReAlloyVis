<div align="center">

# ♻️ ReAlloyVis

### Visual Decision Support for Recycled Aluminium Alloy Discovery

[![University](https://img.shields.io/badge/University%20of%20Passau-Data%20Visualization-blue?style=flat-square)](https://www.uni-passau.de)
[![Course](https://img.shields.io/badge/6171%20UE-SoSe%202026-orange?style=flat-square)](#)
[![Group](https://img.shields.io/badge/Group-20-green?style=flat-square)](#)
[![D3.js](https://img.shields.io/badge/D3.js-v7-f97316?style=flat-square&logo=d3.js)](https://d3js.org)

**Gourav Srinivasalu (115219) · Utkarsh Dalmia (117829)**

*Faculty of Computer Science and Mathematics – Chair of Cognitive Sensor Systems*

---

[🚀 Quick Start](#-quick-start) · [✨ Features](#-features) · [📊 Dataset](#-dataset) · [🗂️ Structure](#️-project-structure) · [🛠️ Tech Stack](#️-tech-stack)

</div>

---

## 📌 Overview

The transition from combustion engines to **e-mobility** will make large quantities of end-of-life aluminium piston alloys available as secondary raw material. These alloys are chemically complex — containing Si, Cu, Mg, Ni, Mn, Fe, Zn, Cr, Ti, Zr and V — and can be recombined into new recycle-based aluminium alloys instead of being treated as waste.

**ReAlloyVis** is an interactive visual analytics dashboard that helps engineers and researchers explore a high-dimensional alloy design space (324,632 candidates from the IEEE SciVis Contest 2025 challenge) and identify the most promising recycled aluminium alloy candidates from scrap-based mixtures.

> 💡 **Main question:** *Which recycled aluminium alloy candidate is most promising for a selected application — and how can this choice be justified using visual evidence?*

### Core analysis tasks

- 🔍 **Explore** the alloy design space and filter candidates by scrap composition and material properties
- ⚖️ **Compare** candidates across strength, hardness, density, thermal conductivity and hot-cracking susceptibility (CSC)
- 🏆 **Rank** candidates using a configurable multi-objective application score
- 🎯 **Identify trade-offs** via a Pareto-optimal front over the four core objectives

---

## 🚀 Quick Start

The dashboard loads its data via `fetch()`, which browsers block on `file://` for security reasons — it must be served over a local HTTP server.

```bash
# 1. Clone the repo
git clone https://github.com/GouravJr/ReAlloyVis.git
cd ReAlloyVis

# 2. Serve it locally (any of these work)
python -m http.server 8000
# or, in VS Code: right-click part_2/index.html → "Open with Live Server"

# 3. Open in your browser
http://localhost:8000/part_2/index.html
```

No build step, no npm install, no backend — just a static server.

---

## ✨ Features

### Part 2 — Alloy Discovery Dashboard
*Five linked, interactive D3.js views over a stratified sample of the alloy design space*

| View | Description |
|---|---|
| 📈 **Parallel Coordinates** | Primary filter view — 6 scrap-input ratios + 5 key properties. Brushing any axis cross-filters every other view. Line color encodes the active application score. |
| 🗺️ **2D Embedding (UMAP)** | Design-space overview via UMAP projection. Colorable by cluster (k-means, k=5), dominant secondary phase, or any of 6 properties. Rectangle-select to filter. Canvas-rendered for performance. |
| ⚖️ **Trade-off Explorer** | Scatterplot with user-selectable X/Y axes (restricted to the 4 Pareto objectives: YS, Density, Thermal Conductivity, CSC) and a highlighted Pareto-optimal front + connecting skyline line. |
| 🕸️ **Radar Comparison** | Normalized, multi-attribute profile of up to 4 selected candidates side by side, including dominant phase. |
| 🏅 **Candidate Ranking + Detail Cards** | Top candidates by the active score preset, respecting all active filters. Click any row for full scrap-mixture, property, and phase detail. |

**Interactions:** linking & brushing across all 5 views, click-to-select with persistent highlighting, dropdown-driven axis/color-encoding changes, application-preset switching (recomputes ranking live), and a global reset control.

### Derived / non-numeric attributes
- **Dominant secondary phase** — computed per candidate from phase volume fraction columns, deliberately excluding the always-present α-Al primary matrix phase (which exceeds 74% in every row and would otherwise always win by definition), so the field reflects the strengthening/intermetallic phase that actually varies between alloys.
- **k-means cluster label** (k=5) over the embedding space.
- **Pareto-optimal flag**, computed once over 4 fixed objectives.
- **Application score** — two configurable presets (see formula below).

### Application Score Formula

```
Score = w₁·YS + w₂·Hardness + w₃·TC − w₄·Density − w₅·ΔT − w₆·CSC
```

All properties are min-max normalized to [0, 1] before weighting. Two presets are implemented:

| Preset | Emphasis |
|---|---|
| **High Strength** | Prioritizes yield strength and hardness — aerospace-oriented lightweight high-strength discovery |
| **Lightweight** | Prioritizes low density while still penalizing poor castability (CSC) and thermal mismatch (ΔT) |

---

## 📊 Dataset

| Property | Details |
|---|---|
| **Source** | [IEEE SciVis Contest 2025](https://sciviscontest2025.github.io/data/) |
| **Raw dataset** | 324,632 candidate alloy mixtures, 137 columns |
| **Visualized sample** | 4,002 candidates, stratified across clusters (all 335 Pareto-optimal candidates retained regardless of sampling) |
| **Scrap sources** | KS1295, 6082, 2024, bat-box, 3003, 4032 (% contribution) |
| **Chemical composition** | Al, Si, Cu, Ni, Mg, Mn, Fe, Cr, Ti, Zr, V, Zn |
| **Predicted properties** | Yield Strength (MPa), Hardness (HV), Thermal Conductivity (W/mK), Density (g/cm³), ΔT (°C), CSC (mm), eutectic fraction |

The raw dataset (`alloy_dataset.txt`, ~220 MB) is **not tracked** in this repository (see `.gitignore`) due to GitHub file-size limits. The pre-processed `data/alloys.json` (~1.4 MB, 4,002 rows × 20 fields) is included and is everything the dashboard needs to run. See `preprocess.py` for the full pipeline (cleaning, dominant-phase derivation, scoring, UMAP, clustering, Pareto front, stratified sampling).

---

## 🗂️ Project Structure

```
ReAlloyVis/
│
├── 📁 data/
│   ├── alloy_dataset.txt        # Raw dataset (gitignored — see Dataset section)
│   └── alloys.json              # Preprocessed data used by the dashboard
│
├── 📁 docs/
│   ├── spec_sheet.pdf           # Part 1 concept specification
│   └── mockup.png               # Planned dashboard mockup
│
├── 📁 part_1/                   # Part 1 submission (generic CSV visualization tool)
│
├── 📁 part_2/                   # Part 2 dashboard — the main deliverable
│   ├── index.html
│   ├── style.css
│   ├── state.js                 # Shared app state, filters, color scales
│   ├── viz-parcoords.js
│   ├── viz-embedding.js
│   ├── viz-tradeoff.js
│   ├── viz-radar.js
│   ├── viz-ranking.js
│   ├── dashboard.js             # Orchestrator wiring all 5 views together
│   └── readme.txt               # Submission-specific run instructions
│
├── 📁 reference/                # Earlier design draft, kept for reference
│
├── preprocess.py                 # Raw data → alloys.json pipeline
└── README.md
```

---

## 🛠️ Tech Stack

| Tool | Purpose |
|---|---|
| [D3.js](https://d3js.org/) v7 | All 5 dashboard views — scales, axes, brushing, transitions, Canvas + SVG rendering |
| Python (pandas, scikit-learn, umap-learn) | Offline preprocessing: cleaning, phase derivation, scoring, UMAP, k-means, Pareto front |

No build tools, no bundler, no frontend framework, no backend — a static HTML/CSS/JS dashboard over a precomputed JSON file.

### Design choices worth noting
- **Static preprocessing over a live backend**: 324,632 rows × 137 columns is impractical to embed/reduce in-browser, so PCA/UMAP/clustering/scoring run once offline in Python and the dashboard only ever reads a light, analysis-ready JSON.
- **Perceptually uniform, colorblind-safe color encoding**: continuous properties use shared `d3.scaleSequential` objects (viridis for scores, plasma for raw properties) so the same variable always maps to the same colors across every view; categorical fields use distinct D3 categorical schemes (Tableau10, Set2, Accent) that never share swatch colors; a single reserved highlight color is used exclusively for Pareto-optimal/selected state.
- **Canvas rendering** for the two point-cloud views (embedding scatter, trade-off scatter) after profiling showed brush-triggered SVG re-renders across ~4,000 DOM elements per view were the main performance bottleneck; brush updates are also coalesced via `requestAnimationFrame` rather than firing a full re-render on every drag tick.

---

## 👥 Team

| Name | Matriculation Number |
|---|---|
| Gourav Srinivasalu | 115219 |
| Utkarsh Dalmia | 117829 |

---

## 📄 License

Created for academic purposes as part of the **6171 UE Data Visualization** course at the University of Passau, SoSe 2026. All rights reserved.
