"""
ReAlloyVis Part 2 preprocessing.

Reads the raw 324,632-row / 137-column alloy dataset, derives dashboard-ready
fields (dominant phase, application scores, 2D embedding, clusters, Pareto
front), downsamples, and writes data/alloys.json for the D3 dashboard.

Run: python preprocess.py
"""
import json
import sys
import warnings

# Windows consoles default to cp1252, which can't print the 'α' (alpha)
# used in the phase label below -- reconfigure stdout to UTF-8 so this script
# is safe to re-run and inspect output from directly.
if hasattr(sys.stdout, "reconfigure"):
    sys.stdout.reconfigure(encoding="utf-8")

import numpy as np
import pandas as pd
from sklearn.cluster import KMeans
from sklearn.decomposition import PCA
from sklearn.preprocessing import StandardScaler

try:
    from umap import UMAP
    HAVE_UMAP = True
except ImportError:
    HAVE_UMAP = False

RAW_PATH = "data/alloy_dataset.txt"
OUT_PATH = "data/alloys.json"

SCRAP_RENAME = {
    "KS1295[%]": "KS1295",
    "6082[%]": "A6082",
    "2024[%]": "A2024",
    "bat-box[%]": "BatBox",
    "3003[%]": "A3003",
    "4032[%]": "A4032",
}
SCRAP_COLS = list(SCRAP_RENAME.values())

PROP_RENAME = {
    "YS(MPa)": "YS",
    "hardness(Vickers)": "Hardness",
    "Density(g/cm3)": "Density",
    "Therm.conductivity(W/(mK))": "TC",
    "CSC": "CSC",
    "delta_T": "delta_T",
}
PROP_COLS = list(PROP_RENAME.values())

# Readable names for the Vf_* phase columns (chemical-formula suffix -> label)
PHASE_LABELS = {
    "Vf_FCC_A1": "α-Al Matrix (FCC_A1)",
    "Vf_DIAMOND_A4": "Si (Diamond_A4)",
    "Vf_AL15SI2M4": "Al15Si2M4",
    "Vf_AL3X": "Al3X",
    "Vf_AL6MN": "Al6Mn",
    "Vf_MG2ZN3": "Mg2Zn3",
    "Vf_AL3NI2": "Al3Ni2",
    "Vf_AL3NI_D011": "Al3Ni (D011)",
    "Vf_AL7CU4NI": "Al7Cu4Ni",
    "Vf_AL2CU_C16": "Al2Cu (θ, C16)",
    "Vf_Q_ALCUMGSI": "Q-phase (AlCuMgSi)",
    "Vf_AL7CU2FE": "Al7Cu2Fe",
    "Vf_MG2SI_C1": "Mg2Si (C1)",
    "Vf_AL9FE2SI2": "Al9Fe2Si2",
    "Vf_AL18FE2MG7SI10": "Al18Fe2Mg7Si10",
}

# Score presets: (w_YS, w_Hardness, w_TC, w_Density, w_deltaT, w_CSC)
# Score = w1*YS + w2*Hardness + w3*TC - w4*Density - w5*deltaT - w6*CSC
SCORE_PRESETS = {
    "score_highstrength": (0.40, 0.30, 0.10, 0.10, 0.05, 0.05),
    "score_lightweight": (0.20, 0.15, 0.10, 0.40, 0.05, 0.10),
}

N_CLUSTERS = 5
SAMPLE_TARGET = 4000
RANDOM_STATE = 42


def load_raw():
    # Source file is CP1252-encoded (degree signs in column headers) and has
    # 67 trailing empty columns from stray tabs in the header row.
    df = pd.read_csv(RAW_PATH, sep="\t", encoding="cp1252")
    df = df.loc[:, ~df.columns.str.match(r"^Unnamed")]
    return df


def clean(df):
    null_frac = df.isna().mean()
    all_null_cols = null_frac[null_frac == 1.0].index.tolist()
    print(f"Dropping fully-empty columns ({len(all_null_cols)}): {all_null_cols}")
    # These 3 columns (Vf_MG2ZN3, T_MG2ZN3, T_AL3X) are 100% NaN across all
    # 324,632 rows -- the Mg2Zn3 / Al3X phases never form in this dataset.
    # Dropped rather than imputed since there is no real value to infer.
    df = df.drop(columns=all_null_cols)

    remaining_null_frac = df.isna().mean()
    nonzero = remaining_null_frac[remaining_null_frac > 0]
    if len(nonzero):
        print(f"Columns with partial nulls after drop:\n{nonzero}")
    else:
        print("No partial nulls in any remaining column -- every row is complete.")
    return df


def compute_dominant_phase(df):
    vf_cols = [c for c in df.columns if c.startswith("Vf_")]
    print(f"Vf_* columns surviving the >90%-NaN filter ({len(vf_cols)}): {vf_cols}")

    # Vf_FCC_A1 is the primary alpha-Al matrix phase. Its volume fraction
    # never drops below ~74% in this dataset (see min/max printed below), so
    # it mathematically cannot lose an argmax against the other ~13 phases,
    # which must share the remaining <=26%. Including it here would make
    # dominant_phase a constant across every single row -- not a real
    # categorical field. Excluding it surfaces the dominant *secondary*
    # (strengthening/intermetallic) phase, which is what actually varies
    # between alloys and is what distinguishes one alloy "family" from
    # another. Vf_MG2ZN3 was already dropped in clean() as 100% NaN.
    print(f"Vf_FCC_A1 range: min={df['Vf_FCC_A1'].min():.2f} max={df['Vf_FCC_A1'].max():.2f} "
          f"(always the argmax if included -> would make dominant_phase constant)")
    secondary_cols = [c for c in vf_cols if c != "Vf_FCC_A1"]
    dominant_col = df[secondary_cols].idxmax(axis=1)
    return dominant_col.map(PHASE_LABELS)


def compute_scores(df):
    norm = {}
    for col in PROP_COLS:
        lo, hi = df[col].min(), df[col].max()
        norm[col] = (df[col] - lo) / (hi - lo)

    scores = {}
    for name, (w_ys, w_hard, w_tc, w_dens, w_dt, w_csc) in SCORE_PRESETS.items():
        scores[name] = (
            w_ys * norm["YS"]
            + w_hard * norm["Hardness"]
            + w_tc * norm["TC"]
            - w_dens * norm["Density"]
            - w_dt * norm["delta_T"]
            - w_csc * norm["CSC"]
        )
    return pd.DataFrame(scores)


def compute_embedding(features):
    scaled = StandardScaler().fit_transform(features)
    if HAVE_UMAP:
        print("Computing 2D embedding with UMAP...")
        with warnings.catch_warnings():
            warnings.simplefilter("ignore")
            reducer = UMAP(n_components=2, random_state=RANDOM_STATE, n_jobs=1)
            coords = reducer.fit_transform(scaled)
    else:
        print("umap-learn not available -- falling back to PCA for 2D embedding.")
        coords = PCA(n_components=2, random_state=RANDOM_STATE).fit_transform(scaled)
    return coords[:, 0], coords[:, 1], scaled


def compute_clusters(scaled_features):
    km = KMeans(n_clusters=N_CLUSTERS, random_state=RANDOM_STATE, n_init=10)
    return km.fit_predict(scaled_features)


def compute_pareto(df):
    # Non-dominated w.r.t. YS (max), Density (min), CSC (min), TC (max).
    # A point is on the front unless some other point beats or ties it on
    # every objective and strictly beats it on at least one.
    ys = df["YS"].to_numpy()
    dens = df["Density"].to_numpy()
    csc = df["CSC"].to_numpy()
    tc = df["TC"].to_numpy()
    n = len(df)
    is_pareto = np.ones(n, dtype=bool)

    # maximize YS, TC; minimize Density, CSC -> flip minimized objectives
    obj = np.column_stack([ys, -dens, -csc, tc])

    order = np.argsort(-obj[:, 0])
    obj_sorted = obj[order]
    pareto_sorted = np.ones(n, dtype=bool)
    best = np.full(3, -np.inf)
    for i in range(n):
        row = obj_sorted[i, 1:]
        if np.all(row <= best):
            pareto_sorted[i] = False
        else:
            best = np.maximum(best, row)
    is_pareto[order] = pareto_sorted
    return is_pareto


def stratified_sample(df, cluster_col, pareto_col):
    pareto_rows = df[df[pareto_col]]
    rest = df[~df[pareto_col]]

    remaining_budget = max(SAMPLE_TARGET - len(pareto_rows), 0)
    frac = remaining_budget / len(rest) if len(rest) else 0
    frac = min(frac, 1.0)

    sampled_rest = (
        rest.groupby(cluster_col, group_keys=False)
        .apply(lambda g: g.sample(frac=frac, random_state=RANDOM_STATE), include_groups=False)
        if frac > 0
        else rest.iloc[0:0]
    )
    # groupby-apply with include_groups=False drops the cluster column; re-attach via index
    sampled_rest = rest.loc[sampled_rest.index] if frac > 0 else sampled_rest

    combined = pd.concat([pareto_rows, sampled_rest]).sort_index()
    return combined


def main():
    print(f"Loading raw dataset from {RAW_PATH} ...")
    df = load_raw()
    print(f"Raw shape: {df.shape[0]} rows x {df.shape[1]} columns")

    df = clean(df)

    df = df.rename(columns={**SCRAP_RENAME, **PROP_RENAME})
    df["dominant_phase"] = compute_dominant_phase(df)

    scores = compute_scores(df)
    df = pd.concat([df, scores], axis=1)

    embed_features = df[SCRAP_COLS + PROP_COLS]
    umap_x, umap_y, scaled = compute_embedding(embed_features)
    df["umap_x"] = umap_x
    df["umap_y"] = umap_y

    df["cluster"] = compute_clusters(scaled)

    df["pareto"] = compute_pareto(df)
    print(f"Pareto-front size: {df['pareto'].sum()} / {len(df)}")

    df["id"] = [f"AL{i:06d}" for i in range(len(df))]

    print(f"Stratified sampling to ~{SAMPLE_TARGET} rows across {N_CLUSTERS} clusters "
          f"(all {df['pareto'].sum()} Pareto points kept regardless of sample)...")
    sampled = stratified_sample(df, "cluster", "pareto")
    print(f"Sampled shape: {sampled.shape[0]} rows")

    export_cols = (
        ["id"]
        + SCRAP_COLS
        + PROP_COLS
        + ["dominant_phase", "cluster", "score_highstrength", "score_lightweight",
           "pareto", "umap_x", "umap_y"]
    )
    export_df = sampled[export_cols].copy()

    for c in SCRAP_COLS + PROP_COLS + ["score_highstrength", "score_lightweight", "umap_x", "umap_y"]:
        export_df[c] = export_df[c].astype(float).round(4)
    export_df["cluster"] = export_df["cluster"].astype(int)
    export_df["pareto"] = export_df["pareto"].astype(bool)

    records = export_df.to_dict(orient="records")
    with open(OUT_PATH, "w") as f:
        json.dump(records, f, separators=(",", ":"))

    import os
    size_kb = os.path.getsize(OUT_PATH) / 1024
    print(f"\nWrote {len(records)} records to {OUT_PATH} ({size_kb:.1f} KB)")
    print(f"Exported columns ({len(export_cols)}): {export_cols}")
    print(f"\ndominant_phase value counts (full dataset):\n{df['dominant_phase'].value_counts()}")
    print(f"\ncluster sizes (full dataset):\n{df['cluster'].value_counts().sort_index()}")


if __name__ == "__main__":
    main()
