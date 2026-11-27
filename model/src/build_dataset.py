"""Ham NHANES dosyalarından modele hazır geniş tabloyu üretir (v1 veya çoklu döngü v2).

Kullanım (model/ klasöründen):
    python -m src.build_dataset --version v2

Çıktılar:
    data/processed/dataset_{version}.parquet
    data/processed/conditions_{version}.parquet
    data/processed/flags_{version}.parquet
    docs/results/dataset_{version}_summary.json
"""
from __future__ import annotations

import argparse
import json
import sys

import numpy as np
import pandas as pd

from .config import (
    CYCLE_BASES,
    DATA_PROCESSED,
    DATA_RAW,
    DATASET_VERSION,
    DEFAULT_CYCLES_V1,
    DEFAULT_CYCLES_V2,
    NHANES_CYCLES,
    RESULTS,
    cycle_filename,
)
from .features import FEATURES
from .featurize import add_derived_features, add_panel_flags, egfr_ckd_epi_2021
from .labels import CLASSES, DISEASE_CLASSES, PRIORITY_ORDER, assign_label, derive_conditions

MAX_MISSING = 0.50
MIN_AGE = 20
MIN_CLASS_COUNT_THRESHOLD = 150

REQUIRED_LABEL_COLS = {
    "DEMO": ["RIDAGEYR", "RIAGENDR"],
    "MCQ": ["MCQ053", "MCQ160L", "MCQ160B", "MCQ160C", "MCQ160D", "MCQ160E", "MCQ010", "MCQ035", "MCQ220", "MCQ160F", "MCQ160A", "MCQ160M"],
    "DIQ": ["DIQ010"],
    "KIQ_U": ["KIQ022"],
}
KEY_LAB_VARS = {"CBC": ["LBXHGB", "LBXHCT", "LBXWBCSI"], "BIOPRO": ["LBXSCR", "LBXSGL", "LBXSATSI", "LBXSASSI"], "GHB": ["LBXGH"], "TCHOL": ["LBXTC"], "HDL": ["LBDHDD"]}


def load_xpt(fname: str) -> pd.DataFrame:
    df = pd.read_sas(DATA_RAW / f"{fname}.xpt", format="xport")
    df["SEQN"] = df["SEQN"].astype(int)
    return df.set_index("SEQN")


def inspect_cycle(cycle: str, include_trigly: bool = False) -> tuple[bool, str | None, dict[str, pd.DataFrame]]:
    """Döngünün tüm dosyalarını yükler ve zorunlu etiket/tahlil sütunlarını denetler."""
    bases = list(CYCLE_BASES) + (["TRIGLY"] if include_trigly else [])
    raw: dict[str, pd.DataFrame] = {}
    missing_files = []
    for base in bases:
        fname = cycle_filename(cycle, base)
        path = DATA_RAW / f"{fname}.xpt"
        if not path.exists() or path.stat().st_size == 0:
            missing_files.append(fname)
        else:
            raw[base] = load_xpt(fname)
    if missing_files:
        return False, f"Eksik dosyalar: {', '.join(missing_files)}", {}

    missing_cols: list[str] = []
    for base, cols in REQUIRED_LABEL_COLS.items():
        for col in cols:
            if col not in raw[base].columns:
                missing_cols.append(f"{base}.{col}")
    mcq_cols = set(raw["MCQ"].columns)
    if "MCQ160P" not in mcq_cols and not any(c in mcq_cols for c in ("MCQ160G", "MCQ160K", "MCQ160O")):
        missing_cols.append("MCQ.(MCQ160P veya MCQ160G/K/O)")
    for base, cols in KEY_LAB_VARS.items():
        for col in cols:
            if col not in raw[base].columns:
                missing_cols.append(f"{base}.{col}")

    if missing_cols:
        return False, f"Eksik zorunlu değişkenler: {', '.join(missing_cols)}", {}
    return True, None, raw


def build_cycle_frame(raw: dict[str, pd.DataFrame], feats_to_use: list) -> tuple[pd.DataFrame, pd.Series, pd.DataFrame]:
    demo = raw["DEMO"]
    base = pd.DataFrame(index=demo.index)
    base["age"] = demo["RIDAGEYR"]
    base["sex_female"] = (demo["RIAGENDR"] == 2).astype(int)
    pregnant = (demo["RIDEXPRG"] == 1) if "RIDEXPRG" in demo.columns else pd.Series(False, index=demo.index)

    for f in feats_to_use:
        base_name = f.file.removeprefix("P_")
        src = raw.get(base_name)
        base[f.code] = src[f.nhanes_var].reindex(base.index) if (src is not None and f.nhanes_var in src.columns) else np.nan

    base["egfr"] = egfr_ckd_epi_2021(base["crea"], base["age"], base["sex_female"])
    base = add_panel_flags(base)

    q = raw["MCQ"].join(raw["DIQ"], how="outer").join(raw["KIQ_U"], how="outer").reindex(base.index)
    cond = derive_conditions(q)
    return base, pregnant, cond


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description="NHANES veri seti oluşturma")
    parser.add_argument("--version", default=DATASET_VERSION, choices=["v1", "v2"])
    parser.add_argument("--cycles", default=None, help="Virgülle ayrılmış döngü listesi")
    args = parser.parse_args(argv)

    version = args.version
    if args.cycles:
        req_cycles = [c.strip() for c in args.cycles.split(",") if c.strip()]
    else:
        req_cycles = DEFAULT_CYCLES_V1 if version == "v1" else DEFAULT_CYCLES_V2

    include_trigly = version == "v1"
    feats_to_use = FEATURES if include_trigly else [f for f in FEATURES if f.code != "ldl"]

    used_cycles: list[str] = []
    skipped_cycles: dict[str, str] = {}
    bases_list, preg_list, cond_list, cycle_series_list = [], [], [], []

    for c in req_cycles:
        if c not in NHANES_CYCLES:
            raise ValueError(f"Bilinmeyen döngü: {c}")
        ok, reason, raw = inspect_cycle(c, include_trigly=include_trigly)
        if not ok:
            print(f"[UYARI] {c} döngüsü atlandı -> {reason}")
            skipped_cycles[c] = reason or "bilinmeyen hata"
            continue
        b, p, cd = build_cycle_frame(raw, feats_to_use)
        used_cycles.append(c)
        bases_list.append(b)
        preg_list.append(p)
        cond_list.append(cd)
        cycle_series_list.append(pd.Series(c, index=b.index, name="cycle"))

    if not used_cycles:
        raise RuntimeError("Hiçbir geçerli NHANES döngüsü yüklenemedi.")

    base = pd.concat(bases_list)
    pregnant = pd.concat(preg_list)
    cond = pd.concat(cond_list)
    cycle_s = pd.concat(cycle_series_list)
    assert base.index.is_unique, "Döngüler arasında yinelenen SEQN tespit edildi!"

    # ── Dışlama akışı ──
    flow = []
    m = pd.Series(True, index=base.index)

    def step(desc: str, keep: pd.Series) -> None:
        nonlocal m
        before = int(m.sum())
        m = m & keep
        flow.append({"step": desc, "excluded": before - int(m.sum()), "remaining": int(m.sum())})

    flow.append({"step": f"NHANES tüm katılımcılar ({', '.join(used_cycles)})", "excluded": 0, "remaining": int(m.sum())})
    step(f"Yaş < {MIN_AGE}", base["age"] >= MIN_AGE)
    step("Gebe", ~pregnant)
    step("Tahlil verisi yok (Hb ve kreatinin ikisi de eksik)", base["hgb"].notna() | base["crea"].notna())
    adults_with_labs = m.copy()
    step("Etiket sorularında belirsiz cevap (7/9/eksik)", ~cond["any_uncertain"])
    step("Tabloda sınıfı olmayan beyan (kanser, inme, artrit, tiroid)", ~cond["other_condition"])
    step("Prediyabet (DIQ010 = 3)", ~cond["prediabetes"])

    single_mask = m & (cond["n_pos"] <= 1)
    single_labels = assign_label(cond, multi_policy="exclude")[single_mask]
    single_counts = single_labels.value_counts().reindex(CLASSES).fillna(0).astype(int)
    under_threshold = [c for c in DISEASE_CLASSES if single_counts[c] < MIN_CLASS_COUNT_THRESHOLD]

    multi_policy = "priority" if under_threshold else "exclude"
    if multi_policy == "exclude":
        step("Birden fazla sınıfa giren (v1 tek-tanı kuralı)", cond["n_pos"] <= 1)
    else:
        flow.append({
            "step": f"Çoklu tanılılar (n={int((m & (cond['n_pos'] > 1)).sum())}) Kural 3 öncelik sırasıyla tutuldu ({' > '.join(PRIORITY_ORDER)})",
            "excluded": 0,
            "remaining": int(m.sum()),
        })

    label = assign_label(cond, multi_policy=multi_policy)
    df = base[m].copy()
    df.insert(0, "label", label[m])

    # ── Eksiklik ve tahlil eleme ──
    lab_codes = [f.code for f in feats_to_use] + ["egfr"]
    missing = df[lab_codes].isna().mean().sort_values(ascending=False)
    dropped = missing[missing > MAX_MISSING].index.tolist()
    kept = [c for c in lab_codes if c not in dropped]
    df = df.drop(columns=dropped)

    # ── Referans aralığı özetleri (özellik + analiz) ──
    df, flags, summ = add_derived_features(df, kept)
    analysis = summ.join(df["label"])

    # ── Kaydet ──
    DATA_PROCESSED.mkdir(parents=True, exist_ok=True)
    RESULTS.mkdir(parents=True, exist_ok=True)
    df.reset_index().to_parquet(DATA_PROCESSED / f"dataset_{version}.parquet", index=False)
    cond[adults_with_labs].reset_index().to_parquet(DATA_PROCESSED / f"conditions_{version}.parquet", index=False)
    flags.reset_index().to_parquet(DATA_PROCESSED / f"flags_{version}.parquet", index=False)

    counts = df["label"].value_counts().reindex(CLASSES).fillna(0).astype(int)
    multi = cond[m & (cond["n_pos"] > 1)]
    multi_by_class = multi[DISEASE_CLASSES].sum().astype(int).to_dict()

    # Döngü bazında sınıf sayıları ve tahlil medyanları (kayma kontrolü)
    df_with_cycle = df.join(cycle_s)
    counts_by_cycle = (
        pd.crosstab(df_with_cycle["cycle"], df_with_cycle["label"])
        .reindex(index=used_cycles, columns=CLASSES, fill_value=0)
        .to_dict(orient="index")
    )
    drift_labs = [c for c in ("hgb", "crea", "hba1c", "alt", "tchol", "egfr") if c in df.columns]
    cycle_lab_medians = df_with_cycle.groupby("cycle")[drift_labs].median().round(3).reindex(used_cycles).to_dict(orient="index")

    rule_by_class = analysis.groupby("label")[["all_normal_strict", "all_normal_core", "core_complete"]].mean().round(4)
    summary = {
        "version": version,
        "cycles_requested": req_cycles,
        "cycles_used": used_cycles,
        "cycles_skipped": skipped_cycles,
        "multi_label_policy": multi_policy,
        "priority_order": PRIORITY_ORDER,
        "min_class_count_threshold": MIN_CLASS_COUNT_THRESHOLD,
        "classes_under_threshold_if_single_only": under_threshold,
        "class_counts_single_only": single_counts.to_dict(),
        "flow": flow,
        "class_counts": counts.to_dict(),
        "class_pct": (counts / counts.sum() * 100).round(2).to_dict(),
        "counts_by_cycle": counts_by_cycle,
        "cycle_lab_medians": cycle_lab_medians,
        "multi_label_n": int(len(multi)),
        "multi_label_by_class": multi_by_class,
        "n_features_lab": len(kept),
        "features_kept": kept,
        "features_dropped_missing": {c: round(float(missing[c]), 4) for c in dropped},
        "missing_rate": {c: round(float(missing[c]), 4) for c in kept},
        "rule_check_by_class": rule_by_class.to_dict(orient="index"),
        "age_mean_by_class": df.groupby("label")["age"].mean().round(1).to_dict(),
        "female_pct_by_class": (df.groupby("label")["sex_female"].mean() * 100).round(1).to_dict(),
    }
    (RESULTS / f"dataset_{version}_summary.json").write_text(
        json.dumps(summary, ensure_ascii=False, indent=2), encoding="utf-8"
    )

    print(f"\n=== Veri Seti ({version}) — Döngüler: {used_cycles} ===")
    if skipped_cycles:
        print("Atlanan döngüler:", skipped_cycles)
    print("Dışlama akışı:")
    for s in flow:
        print(f"  -{s['excluded']:>6}  -> {s['remaining']:>6}  {s['step']}")
    print("\nTek-tanı (n_pos<=1) sınıf sayıları:\n", single_counts.to_string())
    print(f"\nSeçilen politika ({multi_policy}) sınıf sayıları (N={len(df)}):\n", counts.to_string())
    print("\nDöngü bazında medyan tahliller (kayma kontrolü):\n", pd.DataFrame(cycle_lab_medians).T.to_string())
    return 0


if __name__ == "__main__":
    sys.exit(main())
