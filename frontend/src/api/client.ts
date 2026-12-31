import {
  AdminDecisionDto,
  AdminStatsDto,
  AuditLogDto,
  AuditVerifyResultDto,
  AuthUser,
  CaseDetailDto,
  CaseListItem,
  DecisionReason,
  DecisionType,
  LabTest,
  LoginResponse,
  Paginated,
  PhysicianRef,
  Sex,
  Specialty,
} from '../types/api';

// Oturum belirteci tarayıcıda JavaScript'in erişemediği httpOnly çerezde tutulur
// (backend /auth/login ayarlar, /auth/logout siler). Burada belirteç saklanmaz.

/** Eski sürümlerin localStorage'a yazdığı belirteci temizler (bir kez, açılışta). */
export function clearLegacyStoredSession(): void {
  try {
    localStorage.removeItem('akykds_token');
    localStorage.removeItem('akykds_user');
  } catch {
    /* depolama kapalıysa yok say */
  }
}

/** Oturum süresi dolunca (401) çağrılacak dinleyici; AuthProvider bunu kaydeder. */
let unauthorizedHandler: (() => void) | null = null;
export function onUnauthorized(handler: (() => void) | null): void {
  unauthorizedHandler = handler;
}

export class ApiError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
  const headers = new Headers(init.headers);
  if (!headers.has('Content-Type') && init.body) {
    headers.set('Content-Type', 'application/json');
  }

  const res = await fetch(`/api${path}`, {
    ...init,
    headers,
    credentials: 'same-origin', // httpOnly oturum çerezi
  });

  // Giriş isteğindeki 401 "yanlış parola" demektir; oturum sonlandırılmaz.
  if (res.status === 401 && path !== '/auth/login') {
    unauthorizedHandler?.();
  }

  const text = await res.text();
  let data: unknown = null;
  if (text) {
    try {
      data = JSON.parse(text);
    } catch {
      data = text;
    }
  }

  if (!res.ok) {
    const msg =
      typeof data === 'object' && data !== null && 'message' in data
        ? Array.isArray((data as { message: unknown }).message)
          ? (data as { message: string[] }).message.join(', ')
          : String((data as { message: unknown }).message)
        : `İstek başarısız (${res.status})`;
    throw new ApiError(res.status, msg);
  }

  return data as T;
}

/** Yönetici raporları için tarih aralığı (YYYY-AA-GG, iki uç dahil). */
export interface DateRange {
  from?: string;
  to?: string;
}

function rangeQuery(range?: DateRange): string {
  const q = new URLSearchParams();
  if (range?.from) q.set('from', range.from);
  if (range?.to) q.set('to', range.to);
  return q.toString() ? `?${q.toString()}` : '';
}

export const api = {
  login: (email: string, password: string) =>
    request<LoginResponse>('/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email, password }),
    }),

  me: () => request<AuthUser>('/auth/me'),
  /** Oturum yoksa { user: null } (401 değil) */
  session: () => request<{ user: AuthUser | null }>('/auth/session'),
  logout: () => request<void>('/auth/logout', { method: 'POST' }),

  getSpecialties: () => request<Specialty[]>('/catalog/specialties'),

  getLabTests: () => request<LabTest[]>('/catalog/lab-tests'),

  getCases: (
    params?: { status?: string; predictionStatus?: string; search?: string; page?: number; pageSize?: number },
    signal?: AbortSignal,
  ) => {
    const q = new URLSearchParams();
    if (params?.page) q.set('page', String(params.page));
    if (params?.pageSize) q.set('pageSize', String(params.pageSize));
    if (params?.status) q.set('status', params.status);
    if (params?.predictionStatus) q.set('predictionStatus', params.predictionStatus);
    if (params?.search) q.set('search', params.search);
    const suffix = q.toString() ? `?${q.toString()}` : '';
    return request<Paginated<CaseListItem>>(`/cases${suffix}`, { signal });
  },

  getCaseDetail: (id: string) => request<CaseDetailDto>(`/cases/${id}`),

  createCase: (payload: {
    protocolNo?: string;
    birthYear: number;
    sex: Sex;
    phoneMasked?: string;
    labs: { code: string; value: number; unit?: string }[];
    autoPredict?: boolean;
  }) =>
    request<CaseDetailDto>('/cases', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  predictCase: (id: string) =>
    request(`/cases/${id}/predict`, {
      method: 'POST',
    }),

  submitDecision: (
    id: string,
    payload: {
      type: DecisionType;
      selectedSpecialtyId?: number | null;
      reason?: DecisionReason;
      note?: string;
      timeToDecisionMs?: number;
    },
  ) =>
    request(`/cases/${id}/decision`, {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  reassignCase: (id: string, physicianId: string) =>
    request<CaseDetailDto>(`/cases/${id}/assignment`, {
      method: 'PATCH',
      body: JSON.stringify({ physicianId }),
    }),

  getPhysicians: () => request<PhysicianRef[]>('/admin/physicians'),

  getAdminStats: (range?: DateRange) => request<AdminStatsDto>(`/admin/stats${rangeQuery(range)}`),

  getAdminDecisions: (range?: DateRange) =>
    request<AdminDecisionDto[]>(`/admin/decisions${rangeQuery(range)}`),

  /** CSV indirme adresi (oturum çerezi aynı siteden otomatik gönderilir). */
  decisionsExportUrl: (range?: DateRange) => `/api/admin/decisions/export${rangeQuery(range)}`,

  getAuditLogs: (params?: { limit?: number; action?: string } & DateRange) => {
    const q = new URLSearchParams();
    if (params?.limit) q.set('limit', String(params.limit));
    if (params?.action) q.set('action', params.action);
    if (params?.from) q.set('from', params.from);
    if (params?.to) q.set('to', params.to);
    const suffix = q.toString() ? `?${q.toString()}` : '';
    return request<AuditLogDto[]>(`/admin/audit-logs${suffix}`);
  },

  verifyAuditLogs: () => request<AuditVerifyResultDto>('/admin/audit-logs/verify'),
};

// ───────────── Halka açık tahlil yükleme (giriş gerektirmez, oturum bilgisi gönderilmez) ─────────────

export interface PublicLabTest {
  code: string;
  nameTr: string;
  unit: string;
  requiredCore: boolean;
  units: string[];
}

export interface PublicParsedLab {
  code: string;
  value: number;
  unit: string | null;
  unitRecognized: boolean;
  sourceName: string;
}

export interface PublicParseResult {
  kind: 'pdf' | 'csv';
  labs: PublicParsedLab[];
  skipped: { sourceName: string; value: string; reason: string }[];
  age: number | null;
  sex: Sex | null;
}

/** Birlikte yorumlanan referans dışı tahliller ve olası etkileri */
export interface PublicOutOfRangeGroup {
  labs: {
    code: string;
    nameTr: string;
    unit: string;
    value: number | null;
    low: number | null;
    high: number | null;
    direction: 'LOW' | 'HIGH';
    critical: boolean;
  }[];
  critical: boolean;
  text: string;
  sources: { title: string; url: string }[];
}

export interface PublicEvaluateResult {
  modelVersion: string;
  top3: { rank: number; code: string; nameTr: string; isReferral: boolean; probability: number }[];
  hasCriticalValue: boolean;
  allNormalNoReferral: boolean;
  /** En yüksek olasılık "Sevk gerekmiyor"da (sıralama öncelik sırası olduğu için başta olmayabilir) */
  noReferralMostLikely: boolean;
  /** Yalnızca referans dışındaki tahliller için sade açıklamalar */
  explanations: string[];
  anyOutOfRange: boolean;
  /** Tüm referans dışı değerler; kritik olanlar önce */
  outOfRange: PublicOutOfRangeGroup[];
  missingRequired: string[];
  ageWarning: boolean;
  fewLabs: boolean;
  disclaimer: string | null;
}

async function publicRequest<T>(path: string, init: RequestInit = {}): Promise<T> {
  const res = await fetch(`/api/public${path}`, { ...init, credentials: 'omit' });
  const text = await res.text();
  let data: unknown = null;
  try {
    data = text ? JSON.parse(text) : null;
  } catch {
    data = text;
  }
  if (!res.ok) {
    let msg =
      typeof data === 'object' && data !== null && 'message' in data
        ? Array.isArray((data as { message: unknown }).message)
          ? (data as { message: string[] }).message.join(', ')
          : String((data as { message: unknown }).message)
        : `İstek başarısız (${res.status})`;
    if (res.status === 429) msg = 'Çok sık istek gönderildi. Lütfen bir dakika bekleyip tekrar deneyin.';
    if (res.status === 413) msg = 'Dosya çok büyük (en fazla 2 MB).';
    throw new ApiError(res.status, msg);
  }
  return data as T;
}

export const publicApi = {
  labTests: () => publicRequest<PublicLabTest[]>('/lab-tests'),
  parse: (file: File) => {
    const form = new FormData();
    form.append('file', file);
    return publicRequest<PublicParseResult>('/parse', { method: 'POST', body: form });
  },
  evaluate: (payload: {
    age: number;
    sex: Sex;
    consent: boolean;
    labs: { code: string; value: number; unit?: string }[];
  }) =>
    publicRequest<PublicEvaluateResult>('/evaluate', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    }),
};
