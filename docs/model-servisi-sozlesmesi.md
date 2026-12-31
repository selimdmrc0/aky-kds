# Model Servisi Giriş-Çıkış Sözleşmesi (v2)

> Rapor §4: "Servisin giriş-çıkış sözleşmesi sabit tutulur, böylece veri seti veya model değişse bile diğer katmanlar etkilenmez."
> Bu belge NestJS (Klinik API + Bilgilendirme API) ile FastAPI model servisi (`model/service/`) arasındaki sözleşmedir. Varsayılan olarak `xgb-nhanes-v2.0` (`artifacts/xgb_v2/`) servis edilir (`AKY_MODEL_DIR` ortam değişkeni ile değiştirilebilir).

## `POST /v1/predict`

Servis `MODEL_SERVICE_KEY` ortam değişkeniyle başlatıldıysa istek `X-Service-Key: <anahtar>` başlığını taşımalıdır (Aşama 5). Başlık yoksa veya yanlışsa yanıt `401` olur. Değişken boşsa (yalnızca yerel geliştirme) anahtar istenmez.

### İstek

```json
{
  "age": 54,
  "sex": "FEMALE",
  "labs": [
    { "code": "hgb",  "value": 9.8,  "unit": "g/dL" },
    { "code": "mcv",  "value": 71.0, "unit": "fL" },
    { "code": "glu",  "value": 96.0, "unit": "mg/dL" },
    { "code": "crea", "value": 0.8,  "unit": "mg/dL" }
  ]
}
```

| Alan | Tür | Kural |
| --- | --- | --- |
| `age` | int | 0–120 (eğitim verisi ≥20 yaş; altı için `out_of_scope_age` uyarısı) |
| `sex` | `"MALE"` \| `"FEMALE"` | zorunlu |
| `labs` | list | en az 1 öğe; aynı `code` tekrarlanamaz |
| `labs[].code` | string | `GET /v1/features` listesindeki kodlardan biri (47 tahlil) |
| `labs[].value` | number | sonlu sayı (`NaN`/`Inf` kabul edilmez) |
| `labs[].unit` | string | standart birim; farklıysa servis 422 döner (birim çevirisi backend'de) |

Eksik tahliller gönderilmez; XGBoost eksik değeri kendisi yönetir. `crea` gönderilip `egfr` gönderilmezse servis CKD-EPI 2021 formülüyle `egfr` değerini otomatik türetir.

### Yanıt (200)

```json
{
  "model_version": "xgb-nhanes-v2.0",
  "status": "MANUAL_REVIEW",
  "threshold": 0.3,
  "top3": [
    { "specialty": "HEMATOLOGY",  "probability": 0.2917, "lift": 10.28 },
    { "specialty": "NO_REFERRAL", "probability": 0.5644, "lift": 0.74 },
    { "specialty": "PULMONOLOGY", "probability": 0.0582, "lift": 0.82 }
  ],
  "critical_alerts": [
    { "specialty": "HEMATOLOGY", "probability": 0.2917, "prior": 0.028381, "lift": 10.28 }
  ],
  "rule_check": {
    "all_normal": false,
    "missing_required": ["hct", "wbc", "plt", "bun", "alt", "ast", "na", "k", "ca", "alb", "tbil"],
    "abnormal": [
      { "code": "hgb", "value": 9.8, "low": 12.0, "high": 16.0, "flag": "LOW" },
      { "code": "mcv", "value": 71.0, "low": 80.0, "high": 100.0, "flag": "LOW" }
    ],
    "critical": []
  },
  "explanations": [
    {
      "rank": 1,
      "feature": "hgb",
      "value": 9.8,
      "shap": 1.42,
      "text": "Hemoglobin referans aralığının altında (9,8 g/dL; referans 12–16). Bu değer Hematoloji önerisini en çok destekleyen etkendir."
    }
  ],
  "disclaimer": "SHAP modelin neyi kullandığını gösterir; nedensellik kanıtlamaz.",
  "warnings": ["few_labs", "critical_specialty_alert"]
}
```

| Alan | Açıklama |
| --- | --- |
| `status` | `AUTO_SUGGESTION` veya `MANUAL_REVIEW` |
| `threshold` | Doğrulama kümesiyle belirlenen aktif güven eşiği (`0.30` for `xgb-nhanes-v2.0`) |
| `top3` | **Seçenek A:** Öncül-düzeltmeli skor (`probability / prior^β`, `β = 0.85`) ile sıralanır; her öğede gerçek kalibre `probability` ve `lift = probability / prior` döndürülür (bu nedenle `top3[0].probability` her zaman `top3[1].probability`'den büyük olmayabilir) |
| `critical_alerts` | Kritik sınıflarda (`CARDIOLOGY`, `NEPHROLOGY`, `HEMATOLOGY`) `probability ≥ 0.08` ve `lift ≥ 2.0` sağlayan uyarı listesi |
| `rule_check.all_normal` | Kural tabanlı kontrol: 15 çekirdek tahlil (`REQUIRED_CORE`) eksiksiz **ve** gönderilen tüm tahliller referans aralığında |
| `rule_check.critical` | Kritik derecede anormal değerler (bilgilendirme modülünde "acilen başvurun" uyarısı için kullanılır) |
| `explanations` | Yalnızca Top-1 sınıf için SHAP; `text` şablon katmanının Türkçe çıktısı (`*_measured` bayrakları ve SHAP ≤ 0 özellikler dışlanır) |
| `disclaimer` | Sabit açıklanabilirlik uyarısı: `"SHAP modelin neyi kullandığını gösterir; nedensellik kanıtlamaz."` |
| `warnings` | Uyarı kodları listesi (bkz. aşağıda) |

**`MANUAL_REVIEW` Tetikleme Kuralları:** Aşağıdakilerden herhangi biri sağlanırsa güven skoruna bakılmaksızın `status = "MANUAL_REVIEW"` döner:
1. `top3[0].probability < threshold` (`0.30`).
2. `top3[0].specialty == "NO_REFERRAL"` ve `rule_check.all_normal = false`.
3. `rule_check.critical` listesi boş değil (kritik tahlil değeri).
4. `critical_alerts` listesi boş değil (kritik uzmanlık lift uyarısı).

**`warnings` Kodları:**
- `out_of_scope_age`: `age < 20` (eğitim verisi yetişkinler ≥20 yaş ile sınırlıdır).
- `few_labs`: 15 çekirdek tahlilden 8'inden azı (`< %50`) gönderildi.
- `critical_value`: En az bir tahlil kritik düşük/yüksek aralıktadır.
- `critical_specialty_alert`: En az bir kritik uzmanlık sınıfında `probability ≥ 0.08` ve `lift ≥ 2.0` tespit edildi.

### Hatalar

| Kod | Durum |
| --- | --- |
| 401 | Servis anahtarı eksik veya yanlış (`MODEL_SERVICE_KEY` tanımlıyken) |
| 422 | Geçersiz girdi (bilinmeyen kod, birim uyuşmazlığı, tekrarlanan kod, sayı dışı/`NaN` değer, boş `labs`) |
| 503 | Model yüklenmedi |

## `GET /v1/features`

Modelin beklediği 47 tahlil kodu, Türkçe adları, standart birimleri, çekirdek panel bilgisi ve cinsiyete göre referans/kritik aralıkları.

## `GET /v1/specialties`

Sınıf kodları, Türkçe adları, sevk ve kritik bölüm bayrakları — [etiket-esleme.md](etiket-esleme.md) ve `specialties` tablosuyla aynı.

## `GET /health`

Model yüklüyse `200`: `{ "status": "ok", "model_version": "xgb-nhanes-v2.0" }`, yüklü değilse `503`.
