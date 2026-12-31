export type Role = 'PHYSICIAN' | 'ADMIN';
export type Sex = 'MALE' | 'FEMALE';
export type ResultFlag = 'NORMAL' | 'LOW' | 'HIGH' | 'CRITICAL_LOW' | 'CRITICAL_HIGH';
export type CaseStatus = 'PENDING_PREDICTION' | 'AWAITING_DECISION' | 'DECIDED';
export type PredictionStatus = 'AUTO_SUGGESTION' | 'MANUAL_REVIEW';
export type DecisionType = 'APPROVE' | 'OVERRIDE' | 'REJECT';
export type DecisionReason =
  | 'CLINICAL_JUDGEMENT'
  | 'PATIENT_HISTORY'
  | 'DEPARTMENT_AVAILABILITY'
  | 'SUSPECTED_MODEL_ERROR'
  | 'INSUFFICIENT_DATA'
  | 'OTHER';
export type NotificationTemplate = 'REFERRAL' | 'NORMAL_RESULT' | 'NO_REFERRAL_REVIEWED' | 'REVIEW_REQUIRED';

export interface AuthUser {
  id: string;
  email: string;
  fullName: string;
  role: Role;
}

export interface LoginResponse {
  accessToken: string;
  user: AuthUser;
}

export interface Specialty {
  id: number;
  code: string;
  nameTr: string;
  isReferral: boolean;
  isCritical: boolean;
  isActive: boolean;
}

export interface ReferenceRange {
  id: number;
  sex: Sex | null;
  ageMin: number | null;
  ageMax: number | null;
  low: number | null;
  high: number | null;
  criticalLow: number | null;
  criticalHigh: number | null;
}

export interface LabTest {
  id: number;
  code: string;
  nameTr: string;
  unit: string;
  requiredCore: boolean;
  referenceRanges: ReferenceRange[];
  /** Girilebilecek birimler; ilk eleman standart birim */
  units?: string[];
}

export interface PatientSummary {
  id: string;
  protocolNo: string;
  birthYear: number;
  sex: Sex;
  phoneMasked: string | null;
}

export interface PredictionItemDto {
  id: string;
  rank: number;
  specialtyId: number;
  probability: number;
  lift: number | null;
  specialty: Specialty;
}

export interface CriticalAlertDto {
  specialty: string;
  probability: number;
  prior: number;
  lift: number;
}

export interface PredictionExplanationDto {
  id: string;
  rank: number;
  featureCode: string;
  featureValue: number | null;
  shapValue: number;
  text: string | null;
}

export interface PredictionSummary {
  id: string;
  modelVersion: string;
  status: PredictionStatus;
  topConfidence: number;
  threshold: number;
  allNormalByRule: boolean;
  criticalAlerts: CriticalAlertDto[];
  warnings: string[];
  disclaimer?: string | null;
  top1?: PredictionItemDto | null;
}

export interface PhysicianRef {
  id: string;
  fullName: string;
  email?: string;
}

export interface CaseListItem {
  id: string;
  collectedAt: string;
  ageAtCase: number;
  status: CaseStatus;
  createdAt: string;
  patient: PatientSummary;
  assignedPhysician: PhysicianRef | null;
  labCount: number;
  abnormalCount: number;
  criticalCount: number;
  prediction: PredictionSummary | null;
  decision: {
    id: string;
    type: DecisionType;
    reason: DecisionReason | null;
    decidedAt: string;
    selectedSpecialty: Specialty | null;
    physician: { id: string; fullName: string };
  } | null;
}

export interface CaseLabResultDto {
  id: string;
  value: number; // standart birimde (labTest.unit)
  unit: string; // girilen birim
  originalValue: number | null; // girilen birimdeki değer (dönüşüm yapıldıysa)
  flag: ResultFlag;
  labTest: {
    id: number;
    code: string;
    nameTr: string;
    unit: string;
    requiredCore: boolean;
  };
  referenceRange: {
    low: number | null;
    high: number | null;
    criticalLow: number | null;
    criticalHigh: number | null;
  } | null;
}

export interface SimulatedNotificationDto {
  id: string;
  decisionId: string;
  patientId: string;
  channel: string;
  template: NotificationTemplate;
  message: string;
  sentAt: string;
}

export interface CaseDetailDto {
  id: string;
  collectedAt: string;
  ageAtCase: number;
  status: CaseStatus;
  createdAt: string;
  patient: PatientSummary;
  assignedPhysician: PhysicianRef | null;
  results: CaseLabResultDto[];
  prediction: (PredictionSummary & {
    items: PredictionItemDto[];
    explanations: PredictionExplanationDto[];
  }) | null;
  decision: {
    id: string;
    type: DecisionType;
    reason: DecisionReason | null;
    note: string | null;
    timeToDecisionMs: number | null;
    decidedAt: string;
    selectedSpecialty: Specialty | null;
    physician: { id: string; fullName: string; email: string };
    notification: SimulatedNotificationDto | null;
  } | null;
  predictionError?: string | null;
}

export interface PhysicianStatDto {
  physicianId: string;
  fullName: string;
  email: string;
  totalDecisions: number;
  approveCount: number;
  overrideCount: number;
  rejectCount: number;
  approvalRate: number | null;
  avgTimeToDecisionMs: number | null;
  automationBiasWarning: boolean;
}

export interface AdminStatsDto {
  cases: {
    total: number;
    pendingPrediction: number;
    awaitingDecision: number;
    decided: number;
    manualReviewPredictions: number;
  };
  decisions: {
    total: number;
    byType: { APPROVE: number; OVERRIDE: number; REJECT: number };
    approvalRate: number | null;
    overrideRate: number | null;
    rejectRate: number | null;
    reasonCounts: Record<string, number>;
  };
  physicians: PhysicianStatDto[];
}

export interface AdminDecisionDto {
  id: string;
  caseId: string;
  decidedAt: string;
  ageAtCase: number;
  sex: Sex;
  type: DecisionType;
  selectedSpecialty: { code: string; nameTr: string } | null;
  selectedRank: number | null;
  reason: DecisionReason | null;
  timeToDecisionMs: number | null;
  physician: { id: string; fullName: string };
  predictionStatus: PredictionStatus | null;
  modelVersion: string | null;
  modelTop1: { code: string; nameTr: string; probability: number } | null;
}

export interface AuditLogDto {
  id: string;
  action: string;
  entityType: string;
  entityId: string;
  payload: Record<string, unknown> | null;
  prevHash: string | null;
  hash: string;
  createdAt: string;
  actor: { id: string; fullName: string; email: string; role: Role } | null;
}

export interface AuditVerifyResultDto {
  valid: boolean;
  totalLogs: number;
  brokenAtId: string | null;
}

export interface Paginated<T> {
  items: T[];
  total: number;
  page: number;
  pageSize: number;
}
