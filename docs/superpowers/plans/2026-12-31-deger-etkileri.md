# Referans Dışı Değerlerin Olası Etkileri — Uygulama Planı

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** Halka açık sonuç ekranında tüm referans dışı değerleri olası etkileriyle göstermek.

**Architecture:** Metinler `backend/src/public/lab-effects.ts` içinde sabit tablodur. `PublicService.evaluate`, `rule_check.abnormal` + `rule_check.critical` listesini bu tabloyla gruplayıp `outOfRange` alanında döner. Önyüz eski gerekçe listesinin yerine bu alanı gösterir.

**Tech Stack:** NestJS, Jest, React-Bootstrap, Playwright.

**Spec:** [2026-12-31-deger-etkileri-design.md](../specs/2026-12-31-deger-etkileri-design.md)

## Global Constraints

- `explanations` alanı ve mevcut testleri değişmez. Yanıtta `CRITICAL_HIGH` gibi iç bayrak adları yer almaz.
- Yeni bağımlılık ve migration yok.

## Review Focus

- Değer hem `abnormal` hem `critical` listesinde → bir kez, kritik metinle (Görev 1).
- Yüksek kreatinin + düşük eGFR (ters yönler) → tek açıklama (Görev 1).
- Tabloda olmayan kod → genel metinle görünür, kaybolmaz (Görev 1).
- SHAP gerekçelerinde olmayan anormal değer → yine görünür (Görev 2).
- Kaynak CSV'ye yeni sınır eklenir ama metin yazılmaz → test düşer (Görev 1).

### Görev 1: Metin tablosu

**Files:** Create `backend/src/public/lab-effects.ts`; Test `backend/test/lab-effects.spec.ts`

**Produces:** `LAB_EFFECTS: LabEffect[]`, `findEffect(code, direction)`, `buildOutOfRange(abnormal: RuleItem[], critical: RuleItem[], names: Map<string, {nameTr; unit}>): OutOfRangeGroup[]`

- [x] Kapsam testi (`reference_ranges.csv` üzerinden), birleştirme, sıralama ve yedek metin testlerini yaz; düştüğünü gör.
- [x] Tabloyu ve işlevi yaz. Çalıştır: `npx jest lab-effects` → PASS

### Görev 2: API alanı

**Files:** Modify `backend/src/public/public.service.ts`, `backend/test/public.e2e-spec.ts`

- [x] SHAP'ta olmayan yüksek trigliseritin `outOfRange` içinde döndüğünü sınayan testi yaz; düştüğünü gör.
- [x] `outOfRange` alanını ekle. Çalıştır: `npm test` → PASS

### Görev 3: Sonuç ekranı

**Files:** Modify `frontend/src/api/client.ts`, `frontend/src/pages/PublicUploadPage.tsx`, `e2e/fake-model.mjs`, `e2e/tests/2-halka-acik-form.spec.ts`

- [x] E2E senaryosuna "baş dönmesi" metni ve DÜŞÜK rozeti beklentisini ekle.
- [x] Bölümü yeni alanla çiz. Sahte modelin bayrak yönünü düzelt.
- [x] `cd frontend && npm run build` ve `cd e2e && npm test` → PASS; ekranı tarayıcıda kontrol et.

### Görev 4: Belgeler

- [x] `docs/mimari.md` ve `backend/README.md` içinde özelliği ve "hekim onayından geçmedi" sınırını yaz.
