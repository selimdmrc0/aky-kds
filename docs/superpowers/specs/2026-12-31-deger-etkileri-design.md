# Referans dışı değerlerin olası etkileri — tasarım

**Durum:** Onaylandı (31.12.2026). Kapsam: yalnızca halka açık sonuç ekranı (`/tahlil-yukle`).

## Amaç

Final sunumunda danışman hoca, düşük veya yüksek çıkan değerlerin neye yol açabileceğinin ekranda gösterilmesini istedi (ör. baş ağrısı, baş dönmesi, şiddetli karın ağrısı). Kullanıcı hasta olduğundan metinler sade dildedir.

Bugünkü ekran yalnızca SHAP'ın ilk 3 nedeni arasındaki referans dışı değerleri listeler; diğer anormal değerler görünmez. Yeni bölüm **tüm** referans dışı değerleri gösterir.

## Yaklaşımlar

| Yol | Değerlendirme |
| --- | --- |
| **Backend'de sabit, kaynaklı metin tablosu (seçilen)** | Aynı girdi her zaman aynı metni verir; önceden denetlenebilir. |
| Veritabanı tablosu | Panelden düzenlenebilir; sabit metin için migration ve seed gerektirir. |
| Çalışma anında yapay zekâ metni | Sağlık verisi dışarı gider, metin değişkendir, denetlenemez. |

## Kurallar

- Hangi değerin düşük/yüksek/kritik olduğu yeniden hesaplanmaz; model servisinin `rule_check` sonucu kullanılır.
- Hafif ve kritik sapmanın metni ayrıdır. Kritik sınırı olan her yön için kritik metin zorunludur.
- Belirti uydurulmaz. Genelde belirti vermeyen sapmada bu yazılır.
- Dil olasılık bildirir ("görülebilir", "yol açabilir"); tanı koymaz.
- İlişkili tahliller tek açıklamada toplanır (ör. hemoglobin, hematokrit, eritrosit). Kritik gruplar önce gelir.
- Her metnin kaynağı (MedlinePlus) ekranda bağlantı olarak görünür.
- Metinler hekim tarafından doğrulanmadı; belgelerde belirtilir.
- Üstteki genel kritik uyarı, "hekiminize danışın" notu ve veri saklamama ilkesi değişmez.

## Kapsam dışı

Hekim ekranı, SMS metinleri, model ve eğitim verisi, tedavi önerisi.
