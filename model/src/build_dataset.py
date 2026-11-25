"""Ham NHANES dosyalarından modele hazır geniş tabloyu üretir.

Kullanım (model/ klasöründen):
    python -m src.build_dataset

Genel Kural 3 kontrolü:
    Çoklu tanılılar (n_pos > 1) çıkarıldığında 4 uzmanlık sınıfı 150 kişi
    eşiğinin altında kaldığından (Nefroloji=34, Kardiyoloji=77, Hematoloji=87,
    Gastroenteroloji=91), Kural 3 yedek planı uyarınca öncelik sırası kuralına
    (multi_policy="priority") geçilmiştir. Her iki politikanın sınıf sayıları
    `docs/results/dataset_v1_summary.json` içine kaydedilir.

Çıktılar:
    data/processed/dataset_v1.parquet     kişi başına tek satır: SEQN, label, özellikler
    data/processed/conditions_v1.parquet  tüm yetişkinler için ham etiket bayrakları
    data/processed/flags_v1.parquet       referans aralığı bayrakları
    docs/results/dataset_v1_summary.json  dışlama akışı, sınıf sayıları, eksiklik, elenen tahliller
"""
from __future__ import annotations

import json
import sys

import numpy as np
import pandas as pd

from .config import DATA_PROCESSED, DATA_RAW, DATASET_VERSION, RESULTS
from .features import ALL_FILES, FEATURES
from .labels import CLASSES, DISEASE_CLASSES, PRIORITY_ORDER, assign_label, derive_conditions
from .reference import flag_frame, summarize_flags

MAX_MISSING = 0.50  # eksiklik oranı bunun üstündeki tahliller elenir
MIN_AGE = 20
MIN_CLASS_COUNT_THRESHOLD = 150


def load(name: str) -> pd.DataFrame:
    df = pd.read_sas(DATA_RAW / f"{name}.xpt", format="xport")
    df["SEQN"] = df["SEQN"].astype(int)
    return df.set_index("SEQN")


def egfr_ckd_epi_2021(crea: pd.Series, age: pd.Series, female: pd.Series) -> pd.Series:
    """CKD-EPI 2021 (ırk katsayısız). crea: mg/dL."""
    k = np.where(female == 1, 0.7, 0.9)
    a = np.where(female == 1, -0.241, -0.302)
    r = crea / k
    egfr = 142 * np.minimum(r, 1) ** a * np.maximum(r, 1) ** -1.200 * 0.9938 ** age
    return pd.Series(np.where(female == 1, egfr * 1.012, egfr), index=crea.index)


def main() -> int:
    raw = {n: load(n) for n in ALL_FILES}

    # ── Demografi ──
    demo = raw["P_DEMO"]
    base = pd.DataFrame(index=demo.index)
    base["age"] = demo["RIDAGEYR"]
    base["sex_female"] = (demo["RIAGENDR"] == 2).astype(int)
    pregnant = demo["RIDEXPRG"] == 1

    # ── Tahliller ──
    for f in FEATURES:
        src = raw[f.file]
        base[f.code] = src[f.nhanes_var].reindex(base.index) if f.nhanes_var in src.columns else np.nan
    base["egfr"] = egfr_ckd_epi_2021(base["crea"], base["age"], base["sex_female"])
    panels = {"cbc": "hgb", "biopro": "crea", "ghb": "hba1c", "lipid": "tchol"}
    for p, marker in panels.items():
        base[f"{p}_measured"] = base[marker].notna().astype(int)

    # ── Etiket bayrakları ──
    q = raw["P_MCQ"].join(raw["P_DIQ"], how="outer").join(raw["P_KIQ_U"], how="outer").reindex(base.index)
    cond = derive_conditions(q)

    # ── Dışlama akışı ──
    flow = []
    m = pd.Series(True, index=base.index)

    def step(desc: str, keep: pd.Series) -> None:
        nonlocal m
        before = int(m.sum())
        m = m & keep
        flow.append({"step": desc, "excluded": before - int(m.sum()), "remaining": int(m.sum())})

    flow.append({"step": "NHANES 2017–Mart 2020 tüm katılımcılar (P_DEMO)", "excluded": 0, "remaining": int(m.sum())})
    step(f"Yaş < {MIN_AGE}", base["age"] >= MIN_AGE)
    step("Gebe", ~pregnant)
    step("Tahlil verisi yok (Hb ve kreatinin ikisi de eksik)", base["hgb"].notna() | base["crea"].notna())
    adults_with_labs = m.copy()
    step("Etiket sorularında belirsiz cevap (7/9/eksik)", ~cond["any_uncertain"])
    step("Tabloda sınıfı olmayan beyan (kanser, inme, artrit, tiroid)", ~cond["other_condition"])
    step("Prediyabet (DIQ010 = 3)", ~cond["prediabetes"])

    # Kural 3 kontrolü: önce tek-tanı (n_pos <= 1) sayılarını hesapla
    single_mask = m & (cond["n_pos"] <= 1)
    single_labels = assign_label(cond, multi_policy="exclude")[single_mask]
    single_counts = single_labels.value_counts().reindex(CLASSES).fillna(0).astype(int)
    under_threshold = [c for c in DISEASE_CLASSES if single_counts[c] < MIN_CLASS_COUNT_THRESHOLD]

    # 4 sınıf <150 kaldığı için Kural 3 yedek planı: öncelik sırası kuralı (multi_policy="priority")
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
    lab_codes = [f.code for f in FEATURES] + ["egfr"]
    missing = df[lab_codes].isna().mean().sort_values(ascending=False)
    dropped = missing[missing > MAX_MISSING].index.tolist()
    kept = [c for c in lab_codes if c not in dropped]
    df = df.drop(columns=dropped)

    # ── Referans aralığı özetleri (özellik + analiz) ──
    flags = flag_frame(df, kept)
    summ = summarize_flags(flags)
    df["n_abnormal"] = summ["n_abnormal"]
    analysis = summ.join(df["label"])

    # ── Kaydet ──
    DATA_PROCESSED.mkdir(parents=True, exist_ok=True)
    RESULTS.mkdir(parents=True, exist_ok=True)
    df.reset_index().to_parquet(DATA_PROCESSED / f"dataset_{DATASET_VERSION}.parquet", index=False)
    cond[adults_with_labs].reset_index().to_parquet(DATA_PROCESSED / f"conditions_{DATASET_VERSION}.parquet", index=False)
    flags.reset_index().to_parquet(DATA_PROCESSED / f"flags_{DATASET_VERSION}.parquet", index=False)

    counts = df["label"].value_counts().reindex(CLASSES).fillna(0).astype(int)
    multi = cond[m & (cond["n_pos"] > 1)]
    multi_by_class = multi[DISEASE_CLASSES].sum().astype(int).to_dict()

    rule_by_class = analysis.groupby("label")[["all_normal_strict", "all_normal_core", "core_complete"]].mean().round(4)
    summary = {
        "version": DATASET_VERSION,
        "multi_label_policy": multi_policy,
        "priority_order": PRIORITY_ORDER,
        "min_class_count_threshold": MIN_CLASS_COUNT_THRESHOLD,
        "classes_under_threshold_if_single_only": under_threshold,
        "class_counts_single_only": single_counts.to_dict(),
        "flow": flow,
        "class_counts": counts.to_dict(),
        "class_pct": (counts / counts.sum() * 100).round(2).to_dict(),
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
    (RESULTS / f"dataset_{DATASET_VERSION}_summary.json").write_text(
        json.dumps(summary, ensure_ascii=False, indent=2), encoding="utf-8"
    )

    print("Dışlama akışı:")
    for s in flow:
        print(f"  -{s['excluded']:>6}  -> {s['remaining']:>6}  {s['step']}")
    print("\nTek-tanı (n_pos<=1) sınıf sayıları:\n", single_counts.to_string())
    print(f"\nSeçilen politika ({multi_policy}) sınıf sayıları:\n", counts.to_string())
    print(f"\nTahlil: {len(kept)} tutuldu, elenen (eksiklik > {MAX_MISSING:.0%}):", summary["features_dropped_missing"])
    print("\nKural kontrolü (sınıf bazında oran):\n", rule_by_class.to_string())
    return 0


if __name__ == "__main__":
    sys.exit(main())
