import { BadRequestException } from '@nestjs/common';

export interface DateWindow {
  gte?: Date;
  lte?: Date;
}

// Türkiye 2016'dan beri yaz saati uygulamıyor: sabit UTC+3.
const TR_OFFSET = '+03:00';

function parseDay(day: string, endOfDay: boolean): Date {
  const d = new Date(`${day}T${endOfDay ? '23:59:59.999' : '00:00:00.000'}${TR_OFFSET}`);
  // 2026-02-31 gibi geçersiz günler Date'te kayar; geri çevirip karşılaştırarak yakalanır.
  const back = new Date(d.getTime() + 3 * 3600 * 1000).toISOString().slice(0, 10);
  if (Number.isNaN(d.getTime()) || back !== day) {
    throw new BadRequestException(`Geçersiz tarih: ${day}`);
  }
  return d;
}

/** "YYYY-AA-GG" uçlarından Prisma tarih filtresi üretir; ikisi de yoksa undefined. */
export function toDateWindow(from?: string, to?: string): DateWindow | undefined {
  if (!from && !to) return undefined;
  const window: DateWindow = {};
  if (from) window.gte = parseDay(from, false);
  if (to) window.lte = parseDay(to, true);
  if (window.gte && window.lte && window.gte > window.lte) {
    throw new BadRequestException('Başlangıç tarihi bitiş tarihinden sonra olamaz.');
  }
  return window;
}
