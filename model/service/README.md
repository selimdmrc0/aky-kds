# Model Servisi (FastAPI)

> Aşama 3 (Hafta 9) kapsamında tamamlandı.

Giriş-çıkış sözleşmesi: [docs/model-servisi-sozlesmesi.md](../../docs/model-servisi-sozlesmesi.md) · Model kartı: [docs/model-card.md](../../docs/model-card.md)

## Uçlar

| Uç | Açıklama |
| --- | --- |
| `POST /v1/predict` | Top-3 uzmanlık önerisi, kalibre olasılık, kural kontrolü, Türkçe SHAP gerekçesi, uyarılar |
| `GET /v1/features` | 47 tahlil kodu, Türkçe adı, standart birimi ve cinsiyete göre referans aralıkları |
| `GET /v1/specialties` | 7 uzmanlık sınıfı (`is_referral`, `is_critical`) |
| `GET /health` | Servis sağlık durumu ve aktif `model_version` |

## Çalıştırma ve Test (`model/` klasöründen)

Eğitilmiş ikili dosyalar (`model.joblib`, `booster.json`) git'e girmediği için ilk kurulumda `v2` model dosyalarını üretin:

```bash
python -m src.train_xgb --version v2
python -m src.calibrate --version v2
python -m src.decision_rules --version v2
python -m src.threshold --version v2
```

Servisi başlatma ve testler (`AKY_MODEL_DIR` verilmezse `artifacts/xgb_v2` kullanılır):

```bash
uvicorn service.main:app --reload --port 8000
# Swagger arayüzü: http://localhost:8000/docs

pytest -v
```
