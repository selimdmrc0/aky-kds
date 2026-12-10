import { CaseStatus, DecisionReason, DecisionType, PredictionStatus, ResultFlag, Sex } from '../types/api';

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

export const SPECIALTY_TR_BY_CODE: Record<string, string> = {
  HEMATOLOGY: 'Hematoloji',
  ENDOCRINOLOGY: 'Endokrinoloji',
  NEPHROLOGY: 'Nefroloji',
  GASTROENTEROLOGY: 'Gastroenteroloji / Hepatoloji',
  CARDIOLOGY: 'Kardiyoloji',
  PULMONOLOGY: 'Göğüs Hastalıkları',
  NO_REFERRAL: 'Sevk gerekmiyor',
};

export function formatPct(p: number | null | undefined): string {
  if (p == null || Number.isNaN(p)) return '-';
  return `%${(p * 100).toFixed(1)}`;
}

export function formatDateTime(iso: string): string {
  return new Date(iso).toLocaleString('tr-TR');
}
