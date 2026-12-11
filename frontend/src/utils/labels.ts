import {
  CaseStatus,
  DecisionReason,
  DecisionType,
  NotificationTemplate,
  PredictionStatus,
  ResultFlag,
  Sex,
} from '../types/api';

export const SEX_LABEL: Record<Sex, string> = {
  MALE: 'Erkek',
  FEMALE: 'Kadın',
};

export const CASE_STATUS_LABEL: Record<CaseStatus, string> = {
  PENDING_PREDICTION: 'Tahmin Bekliyor',
  AWAITING_DECISION: 'Hekim Onayı Bekliyor',
  DECIDED: 'Karar Verildi',
};

export const PREDICTION_STATUS_LABEL: Record<PredictionStatus, string> = {
  AUTO_SUGGESTION: 'Otomatik Öneri',
  MANUAL_REVIEW: 'Manuel İnceleme',
};

export const FLAG_LABEL: Record<ResultFlag, string> = {
  NORMAL: 'Normal',
  LOW: 'Düşük',
  HIGH: 'Yüksek',
  CRITICAL_LOW: 'Kritik Düşük',
  CRITICAL_HIGH: 'Kritik Yüksek',
};

export const FLAG_BADGE: Record<ResultFlag, string> = {
  NORMAL: 'secondary',
  LOW: 'warning',
  HIGH: 'warning',
  CRITICAL_LOW: 'danger',
  CRITICAL_HIGH: 'danger',
};

export const DECISION_TYPE_LABEL: Record<DecisionType, string> = {
  APPROVE: 'Onayla',
  OVERRIDE: 'Değiştir (Override)',
  REJECT: 'Reddet / Ek Veri İste',
};

export const DECISION_REASON_LABEL: Record<DecisionReason, string> = {
  CLINICAL_JUDGEMENT: 'Klinik değerlendirme / muayene bulgusu',
  PATIENT_HISTORY: 'Hasta öyküsü / ek hastalık',
  DEPARTMENT_AVAILABILITY: 'Bölüm yoğunluğu / uygunluk',
  SUSPECTED_MODEL_ERROR: 'Model önerisinde klinik uyumsuzluk şüphesi',
  INSUFFICIENT_DATA: 'Yetersiz laboratuvar verisi / tekrar tahlil',
  OTHER: 'Diğer (not ile belirtiniz)',
};

export function formatPct(p: number | null | undefined): string {
  if (p == null || Number.isNaN(p)) return '-';
  return `%${(p * 100).toLocaleString('tr-TR', { minimumFractionDigits: 1, maximumFractionDigits: 1 })}`;
}

export function formatDateTime(iso: string): string {
  return new Date(iso).toLocaleString('tr-TR');
}

/** Model servisinin döndürdüğü uyarı kodlarının Türkçe karşılıkları. */
export const WARNING_LABEL: Record<string, string> = {
  out_of_scope_age: 'Hasta 20 yaşından küçük: model ≥20 yaş verisiyle eğitildi, öneri güvenilir olmayabilir.',
  few_labs: 'Zorunlu çekirdek tahlillerin yarısından azı girilmiş: öneri sınırlı veriye dayanıyor.',
  critical_value: 'En az bir tahlil kritik aralıkta.',
  critical_specialty_alert: 'Kritik bir bölüm için taban orana göre belirgin artış var.',
};

/** Tahlil dışı model özelliklerinin Türkçe adları (SHAP gösterimi için). */
export const MODEL_FEATURE_LABEL: Record<string, string> = {
  age: 'Yaş',
  sex_female: 'Cinsiyet (kadın)',
  n_abnormal: 'Referans dışı tahlil sayısı',
  cbc_measured: 'Tam kan sayımı yapılmış',
  biopro_measured: 'Biyokimya paneli yapılmış',
  ghb_measured: 'HbA1c ölçülmüş',
  lipid_measured: 'Lipid paneli yapılmış',
  egfr: 'eGFR (CKD-EPI 2021)',
};

const NUMBER_FORMAT = new Intl.NumberFormat('tr-TR', { maximumFractionDigits: 2 });

/** Sayıyı Türkçe biçimde yazar (ondalık ayırıcı virgül): 7.5 → "7,5". */
export function formatNumber(value: number | null | undefined): string {
  if (value == null || Number.isNaN(value)) return '-';
  return NUMBER_FORMAT.format(value);
}

/** Referans aralığını okunur biçimde yazar: "12–16", "≥ 60", "≤ 200". */
export function formatRange(low: number | null | undefined, high: number | null | undefined): string {
  if (low != null && high != null) return `${formatNumber(low)} – ${formatNumber(high)}`;
  if (low != null) return `≥ ${formatNumber(low)}`;
  if (high != null) return `≤ ${formatNumber(high)}`;
  return '-';
}

export const NOTIFICATION_TEMPLATE_LABEL: Record<NotificationTemplate, string> = {
  REFERRAL: 'Bölüme yönlendirme',
  NORMAL_RESULT: 'Sonuçlar normal',
  NO_REFERRAL_REVIEWED: 'Değerlendirildi, sevk yok',
  REVIEW_REQUIRED: 'Hekime başvuru',
};
