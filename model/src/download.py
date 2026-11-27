"""NHANES döngü dosyalarını data/raw/ altına indirir.

Kullanım (model/ klasöründen):
    python -m src.download --cycles 2013-2014,2015-2016,2017-2020,2021-2023
Dosya zaten varsa atlanır. Bir döngüde dosya bulunamazsa diğer döngüler
indirilmeye devam eder ve eksik dosyalar özetlenir.
"""
from __future__ import annotations

import argparse
import sys
import urllib.request

from .config import CYCLE_BASES, DATA_RAW, DEFAULT_CYCLES_V2, NHANES_CYCLES, cycle_filename

URL_TEMPLATES = [
    "https://wwwn.cdc.gov/Nchs/Data/Nhanes/Public/{year}/DataFiles/{fname}.xpt",
    "https://wwwn.cdc.gov/Nchs/Nhanes/{alt_dir}/{fname}.XPT",
    "https://wwwn.cdc.gov/Nchs/Nhanes/{alt_dir}/{fname}.xpt",
]


def download_file(fname: str, year: str, alt_dir: str) -> tuple[bool, str]:
    target = DATA_RAW / f"{fname}.xpt"
    if target.exists() and target.stat().st_size > 0:
        return True, f"[atla] {fname}"

    last_err: Exception | None = None
    for tpl in URL_TEMPLATES:
        url = tpl.format(fname=fname, year=year, alt_dir=alt_dir)
        try:
            req = urllib.request.Request(url, headers={"User-Agent": "aky-kds/0.2"})
            with urllib.request.urlopen(req, timeout=120) as r:
                data = r.read()
            if data[:6] != b"HEADER":
                raise ValueError("XPT değil")
            target.write_bytes(data)
            return True, f"[ok]   {fname}  ({len(data) / 1e6:.1f} MB)  <- {url}"
        except Exception as e:  # noqa: BLE001
            last_err = e
    return False, f"[HATA] {fname} indirilemedi: {last_err}"


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description="NHANES çoklu döngü indirme")
    parser.add_argument("--cycles", default=",".join(DEFAULT_CYCLES_V2))
    parser.add_argument("--include-trigly", action="store_true", help="v1 uyumu için TRIGLY dosyasını da indir")
    args = parser.parse_args(argv)

    cycles = [c.strip() for c in args.cycles.split(",") if c.strip()]
    for c in cycles:
        if c not in NHANES_CYCLES:
            raise ValueError(f"Bilinmeyen döngü: {c}. Geçerliler: {list(NHANES_CYCLES)}")

    DATA_RAW.mkdir(parents=True, exist_ok=True)
    bases = list(CYCLE_BASES) + (["TRIGLY"] if args.include_trigly else [])

    failures: dict[str, list[str]] = {}
    for c in cycles:
        spec = NHANES_CYCLES[c]
        print(f"=== Döngü: {c} ===")
        for base in bases:
            fname = cycle_filename(c, base)
            ok, msg = download_file(fname, spec["year"], spec["alt_dir"])
            print(" ", msg)
            if not ok:
                failures.setdefault(c, []).append(fname)

    if failures:
        print("\nEksik/indirilemeyen dosyalar:", failures)
        # Çekirdek 3 döngü (H, I, P) eksikse hata kodu döndür
        core_fail = any(c in failures for c in ("2013-2014", "2015-2016", "2017-2020"))
        return 1 if core_fail else 0
    return 0


if __name__ == "__main__":
    sys.exit(main())
