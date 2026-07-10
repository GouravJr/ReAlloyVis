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

**ReAlloyVis** is an interactive visual analytics dashboard that helps engineers and researchers discover the most promising recycled aluminium alloy candidates from scrap-based mixtures.

> 💡 **Main question:** *Which recycled aluminium alloy candidate is most promising for a selected application — and how can this choice be justified using visual evidence?*

### Core analysis tasks

- 🔍 **Explore** possible scrap mixtures and filter candidates by composition and properties
- ⚖️ **Compare** candidates across strength, hardness, density, thermal conductivity and castability
- 🏆 **Rank** candidates using a configurable multi-objective weighted score

---

## 🚀 Quick Start

### Prerequisites
- Any modern browser (Chrome or Firefox recommended)
- [VS Code](https://code.visualstudio.com/) + [Live Server extension](https://marketplace.visualstudio.com/items?itemName=ritwickdey.LiveServer)

### Run in 3 steps

```bash
# 1. Clone the repo
git clone https://github.com/Utkarsh281999/ReAlloyVis.git
cd ReAlloyVis

# 2. Open in VS Code
code .
```

**3.** Open `part1/index.html` → right-click → **"Open with Live Server"**

> ⚠️ **Must use Live Server** — opening via `file://` will block `data.json` from loading due to browser security restrictions.

The app opens at `http://127.0.0.1:5500/part1/index.html`

---

## ✨ Features

### Part 1 — General Visualization Tool
*Works with any uploaded CSV file*

| Feature | Description |
|---|---|
| 📂 **CSV Upload** | Load any CSV via file picker — parsed automatically with `d3.csvParse()` |
| 📋 **Data Table** | Full interactive table with row hover highlighting |
| 🔵 **Scatterplot** | Configurable X / Y / Size axes — each mapped to any numeric dimension |
| 🎞️ **Animated Transitions** | Smooth D3 animations when switching axes |
| 🎨 **Click Selection** | Select up to 8 points — each gets a unique persistent colour |
| ✕ **Deselection** | Remove items via legend buttons — colour slots are preserved |
| 🕸️ **Radar Chart** | Linked to scatterplot — draws one coloured line per selected item across all dimensions |

### Part 2 — Alloy Dashboard
*Purpose-built for the 499-candidate alloy dataset*

| Feature | Description |
|---|---|
| 📈 **Parallel Coordinates** | Brush any axis to filter all 499 candidates simultaneously |
| 🔬 **Property Scatter** | Compare any two properties; colour-coded by multi-objective score |
| 🏅 **Ranking Table** | Top candidates ranked by weighted score — click any row to select |
| 🕸️ **Radar Comparison** | Normalised side-by-side profile of up to 5 selected alloys |
| ⚙️ **Application Presets** | Switch between High Strength / Thermal Mgmt. / Lightweight / Castability / Balanced |
| 🔗 **Linked Filtering** | Brushing in Parallel Coordinates instantly updates Scatter, Table and Radar |
| 🖱️ **Tooltips** | Hover tooltips on every single chart |

### Score Formula

```
Score = w₁·YS + w₂·Hardness + w₃·TC − w₄·Density − w₅·ΔT − w₆·CSC
```

All properties are min-max normalised to [0, 1] before weighting. Weights change per preset.

| Preset | w₁ YS | w₂ Hard | w₃ TC | w₄ Density | w₅ ΔT | w₆ CSC |
|---|---|---|---|---|---|---|
| High Strength | 0.40 | 0.30 | 0.10 | 0.10 | 0.05 | 0.05 |
| Thermal Mgmt. | 0.10 | 0.10 | 0.50 | 0.10 | 0.10 | 0.10 |
| Lightweight | 0.20 | 0.15 | 0.10 | 0.40 | 0.05 | 0.10 |
| Castability | 0.10 | 0.10 | 0.10 | 0.10 | 0.30 | 0.30 |
| Balanced | 0.20 | 0.20 | 0.20 | 0.20 | 0.10 | 0.10 |

---

## 📊 Dataset

| Property | Details |
|---|---|
| **Source** | [SciVis Contest 2025](https://sciviscontest2025.github.io/data/) |
| **Candidates** | 499 representative alloy candidates (sampled from ~325,000 rows) |
| **Scrap sources** | KS1295, A6082, A2024, BatBox, A3003, A4032 |
| **Chemical composition** | Al, Si, Cu, Ni, Mg, Mn, Fe, Cr, Ti, Zr, V, Zn |
| **Predicted properties** | Yield Strength (MPa), Hardness (HB), Thermal Conductivity (W/mK), Density (g/cc), ΔT (°C), CSC (mm), Linear Thermal Expansion |

The raw dataset (~300 MB) is not tracked in this repository. The pre-processed `data.json` with 499 candidates is included in `part1/` and is everything needed to run the dashboard.

---

## 🗂️ Project Structure

```
ReAlloyVis/
│
├── 📁 part1/                        # Submission files
│   ├── index.html                   # Main page — 3 tabs
│   ├── style.css                    # All styling
│   ├── datavis.js                   # Part 1: scatterplot + radar
│   ├── dashboard.js                 # Part 2: alloy dashboard
│   ├── data.json                    # 499 pre-processed alloy candidates
│   ├── cars.csv                     # Sample dataset
│   ├── flowers.csv                  # Sample dataset (Iris)
│   └── nutrients.csv                # Sample dataset (food)
│
├── 📁 docs/                         # Prototypes and experiments
│   ├── alloy_dashboard_prototype.html
│   └── alloy_dashboard_v2.html
│
├── 📁 spec_sheet/                   # Part 2 concept & specification
│   ├── 20_SpecificationSheet_pdf.pdf
│   └── alloy_dashboard_mockup.png
│
└── README.md
```

---

## 🛠️ Tech Stack

| Library | Version | Purpose |
|---|---|---|
| [D3.js](https://d3js.org/) | 7.8.5 | All visualizations (SVG rendering, scales, axes, transitions) |
| [jQuery](https://jquery.com/) | 3.7.0 | DOM utilities |
| [jQuery UI](https://jqueryui.com/) | 1.13.2 | Tab navigation, styled dropdowns |

No build tools. No bundler. No dependencies to install — just open and run.

---

## 👥 Team

| Name | Matriculation Number |
|---|---|
| Gourav Srinivasalu | 115219 |
| Utkarsh Dalmia | 117829 |

---

## 📄 License

Created for academic purposes as part of the **6171 UE Data Visualization** course at the University of Passau, SoSe 2026. All rights reserved.
