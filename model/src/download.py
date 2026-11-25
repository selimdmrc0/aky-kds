"""NHANES 2017–Mart 2020 (pre-pandemic) dosyalarını data/raw/ altına indirir.

Kullanım (model/ klasöründen):
    python -m src.download
Dosya zaten varsa atlanır.
"""
import sys
import urllib.request

from .config import DATA_RAW
from .features import ALL_FILES

URL_TEMPLATES = [
    "https://wwwn.cdc.gov/Nchs/Data/Nhanes/Public/2017/DataFiles/{name}.xpt",
    "https://wwwn.cdc.gov/Nchs/Nhanes/2017-2018/{name}.XPT",
]


def download(name: str) -> None:
    target = DATA_RAW / f"{name}.xpt"
    if target.exists() and target.stat().st_size > 0:
        print(f"[atla] {name}")
        return
    last_err = None
    for tpl in URL_TEMPLATES:
        url = tpl.format(name=name)
        try:
            req = urllib.request.Request(url, headers={"User-Agent": "aky-kds/0.1"})
            with urllib.request.urlopen(req, timeout=120) as r:
                data = r.read()
            if data[:6] != b"HEADER":  # SAS transport dosyası değilse (HTML hata sayfası vb.)
                raise ValueError("XPT değil")
            target.write_bytes(data)
            print(f"[ok]   {name}  ({len(data) / 1e6:.1f} MB)  <- {url}")
            return
        except Exception as e:  # noqa: BLE001
            last_err = e
    raise RuntimeError(f"{name} indirilemedi: {last_err}")


def main() -> int:
    DATA_RAW.mkdir(parents=True, exist_ok=True)
    for name in ALL_FILES:
        download(name)
    return 0


if __name__ == "__main__":
    sys.exit(main())
