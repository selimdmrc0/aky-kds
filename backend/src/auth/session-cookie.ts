import { CookieOptions, Request } from 'express';

/**
 * Oturum belirteci tarayıcıda JavaScript'in okuyamadığı (httpOnly) bir çerezde tutulur;
 * böylece sayfaya sızan bir betik belirteci çalamaz. SameSite=Strict, çerezin başka
 * sitelerden gelen isteklerle gönderilmesini engeller (CSRF koruması).
 */
export const SESSION_COOKIE = 'akykds_session';

export function sessionCookieOptions(maxAgeMs?: number): CookieOptions {
  return {
    httpOnly: true,
    sameSite: 'strict',
    // HTTPS arkasında çalışırken COOKIE_SECURE=1 verilmeli (yerel http için kapalı)
    secure: process.env.COOKIE_SECURE === '1',
    path: '/api',
    ...(maxAgeMs != null ? { maxAge: maxAgeMs } : {}),
  };
}

/** cookie-parser bağımlılığı olmadan tek bir çerezi okur. */
export function readCookie(req: Request, name: string): string | null {
  const header = req.headers?.cookie;
  if (!header) return null;
  for (const part of header.split(';')) {
    const idx = part.indexOf('=');
    if (idx < 0) continue;
    if (part.slice(0, idx).trim() === name) {
      try {
        return decodeURIComponent(part.slice(idx + 1).trim());
      } catch {
        return null;
      }
    }
  }
  return null;
}
