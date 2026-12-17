/**
 * Tahlil birim dönüşümü.
 *
 * Tek kaynak: `model/src/unit_conversions.csv` (code, unit, factor, offset, note).
 * Standart değer = girilen değer × factor + offset. Her tahlilin standart birimi
 * (note "standart" ile başlayan satır) model servisinin beklediği birimdir.
 *
 * Birim yazımları laboratuvardan laboratuvara değişir (µ/u, mg/dl/mg/dL, x10^9/L,
 * 10^3/mm3 …); `normalizeUnit` bunları tek bir anahtara indirger.
 */
import * as fs from 'node:fs';
import * as path from 'node:path';

export interface UnitOption {
  unit: string; // gösterim (CSV'deki yazım)
  factor: number;
  offset: number;
  isStandard: boolean;
}

export interface UnitCatalog {
  /** code -> seçenekler (standart birim ilk sırada) */
  byCode: Map<string, UnitOption[]>;
}

const CSV_NAME = 'unit_conversions.csv';

/** Birim yazımını karşılaştırma anahtarına çevirir. */
export function normalizeUnit(raw: string): string {
  let u = raw.replace(/³/g, '^3').replace(/⁶/g, '^6').replace(/⁹/g, '^9').replace(/²/g, '2');
  u = u.normalize('NFKC').trim().toLowerCase();
  // "mg/dL üre", "mg/dL (üre)" -> analit niteleyicisi ayrı tutulur
  const urea = /(^|[\s(])(üre|ure|urea)\)?$/.test(u);
  if (urea) u = u.replace(/[\s(]*(üre|ure|urea)\)?$/, '');
  u = u.replace(/[µμ]/g, 'u').replace(/mcg/g, 'ug');
  u = u.replace(/×/g, 'x');
  u = u.replace(/\s+/g, '');
  u = u.replace(/^x/, '');
  u = u.replace(/10e(\d+)/g, '10^$1').replace(/10\*\*(\d+)/g, '10^$1');
  u = u.replace(/mikrolitre|mikrolt|mikrol|mcl/g, 'ul');
  u = u.replace(/^1000\//, '10^3/').replace(/^10\^3\/mm\^?3$/, '10^3/ul');
  u = u.replace(/mm\^?3/g, 'ul');
  u = u.replace(/\/min\//g, '/dk/').replace(/1,73/g, '1.73').replace(/m\^2$/, 'm2');
  u = u.replace(/^iu\//, 'u/');
  u = u.replace(/^k\/ul$/, '10^3/ul').replace(/^m\/ul$/, '10^6/ul');
  return urea ? `${u} üre` : u;
}

function findCsv(): string {
  if (process.env.UNIT_CONVERSIONS_PATH) return process.env.UNIT_CONVERSIONS_PATH;
  // src/common, dist/src/common veya prisma/ altından yukarı doğru model/src/ ara
  let dir = __dirname;
  for (let i = 0; i < 6; i++) {
    const candidate = path.join(dir, 'model', 'src', CSV_NAME);
    if (fs.existsSync(candidate)) return candidate;
    dir = path.dirname(dir);
  }
  throw new Error(`${CSV_NAME} bulunamadı (UNIT_CONVERSIONS_PATH ile belirtilebilir).`);
}

export function parseUnitCsv(text: string): UnitCatalog {
  const lines = text.trim().split(/\r?\n/);
  const header = lines[0].split(',');
  const idx = (name: string) => header.indexOf(name);
  const byCode = new Map<string, UnitOption[]>();
  for (const line of lines.slice(1)) {
    if (!line.trim()) continue;
    const cols = line.split(',');
    const code = cols[idx('code')].trim();
    const opt: UnitOption = {
      unit: cols[idx('unit')].trim(),
      factor: Number(cols[idx('factor')]),
      offset: Number(cols[idx('offset')] || 0),
      isStandard: (cols[idx('note')] ?? '').trim().startsWith('standart'),
    };
    if (!Number.isFinite(opt.factor) || !Number.isFinite(opt.offset)) {
      throw new Error(`${CSV_NAME}: geçersiz çarpan (${line})`);
    }
    const list = byCode.get(code) ?? [];
    list.push(opt);
    byCode.set(code, list);
  }
  for (const [code, list] of byCode) {
    const std = list.filter((o) => o.isStandard);
    if (std.length !== 1) throw new Error(`${CSV_NAME}: '${code}' için tam bir standart birim olmalı.`);
    list.sort((a, b) => Number(b.isStandard) - Number(a.isStandard));
  }
  return { byCode };
}

let cached: UnitCatalog | null = null;

export function getUnitCatalog(): UnitCatalog {
  if (!cached) cached = parseUnitCsv(fs.readFileSync(findCsv(), 'utf-8'));
  return cached;
}

export function standardUnit(code: string, catalog = getUnitCatalog()): string | undefined {
  return catalog.byCode.get(code)?.[0]?.unit;
}

export function findUnitOption(code: string, unit: string, catalog = getUnitCatalog()): UnitOption | undefined {
  const key = normalizeUnit(unit);
  return catalog.byCode.get(code)?.find((o) => normalizeUnit(o.unit) === key);
}

/**
 * Değeri standart birime çevirir. Birim verilmemişse standart kabul edilir.
 * Tanımsız birimde `null` döner (çağıran 400 üretir).
 */
export function toStandard(
  code: string,
  value: number,
  unit: string | undefined | null,
  catalog = getUnitCatalog(),
): { value: number; unit: string; converted: boolean } | null {
  const std = standardUnit(code, catalog);
  if (!std) return null;
  if (!unit || !unit.trim()) return { value, unit: std, converted: false };
  const opt = findUnitOption(code, unit, catalog);
  if (!opt) return null;
  if (opt.isStandard) return { value, unit: opt.unit, converted: false };
  const v = value * opt.factor + opt.offset;
  return { value: Math.round(v * 1e4) / 1e4, unit: opt.unit, converted: true };
}
