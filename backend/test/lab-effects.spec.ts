import * as fs from 'node:fs';
import * as path from 'node:path';
import { buildOutOfRange, Direction, findEffect, GENERIC_TEXT, LAB_EFFECTS } from '../src/public/lab-effects';

const names = new Map(
  ['hgb', 'hct', 'crea', 'egfr', 'tg', 'tchol', 'lym_pct', 'neu_pct', 'yeni'].map((c) => [c, { nameTr: c.toUpperCase(), unit: 'u' }]),
);
const item = (code: string, flag: string, value = 1) => ({ code, flag, value, low: 2, high: 3 });

/** Referans tablosuna göre oluşabilecek tüm (kod, yön, kritik mi) durumları */
function reachable(): Array<{ code: string; direction: Direction; critical: boolean }> {
  const csv = fs.readFileSync(path.resolve(__dirname, '../../model/src/reference_ranges.csv'), 'utf-8');
  const [header, ...lines] = csv.trim().split(/\r?\n/).map((l) => l.split(','));
  const col = (name: string) => header.indexOf(name);
  return lines.flatMap((r) => {
    const code = r[col('code')];
    const out: Array<{ code: string; direction: Direction; critical: boolean }> = [];
    if (Number(r[col('low')]) > 0) out.push({ code, direction: 'LOW', critical: false });
    if (r[col('high')] !== '') out.push({ code, direction: 'HIGH', critical: false });
    if (r[col('critical_low')] !== '') out.push({ code, direction: 'LOW', critical: true });
    if (r[col('critical_high')] !== '') out.push({ code, direction: 'HIGH', critical: true });
    return out;
  });
}

describe('Referans dışı değerlerin olası etkileri', () => {
  it('has a text for every direction the reference table can produce, and a separate critical text', () => {
    const cases = reachable();
    expect(cases.length).toBeGreaterThan(80);
    const missing = cases
      .filter(({ code, direction, critical }) => {
        const e = findEffect(code, direction);
        return !e || (critical && !e.criticalText);
      })
      .map((c) => `${c.code}:${c.direction}${c.critical ? ':kritik' : ''}`);
    expect(missing).toEqual([]);
  });

  it('maps each test and direction once and cites MedlinePlus for every text', () => {
    const keys = LAB_EFFECTS.flatMap((e) => e.keys);
    expect(new Set(keys).size).toBe(keys.length);
    for (const e of LAB_EFFECTS) {
      expect(e.sources.length).toBeGreaterThan(0);
      for (const s of e.sources) expect(s.url).toMatch(/^https:\/\/medlineplus\.gov\//);
    }
  });

  it('lists a value found in both lists once, with the critical text', () => {
    const [g, ...rest] = buildOutOfRange([item('tg', 'CRITICAL_HIGH', 1250)], [item('tg', 'CRITICAL_HIGH', 1250)], names);
    expect(rest).toEqual([]);
    expect(g.critical).toBe(true);
    expect(g.labs).toEqual([{ code: 'tg', nameTr: 'TG', unit: 'u', value: 1250, low: 2, high: 3, direction: 'HIGH', critical: true }]);
    expect(g.text).toContain('karın ağrısı');
    expect(findEffect('tg', 'HIGH')!.text).not.toContain('karın ağrısı');
  });

  it('groups related tests, even when their directions differ', () => {
    const groups = buildOutOfRange(
      [item('hgb', 'LOW'), item('crea', 'HIGH'), item('hct', 'LOW'), item('egfr', 'LOW'), item('lym_pct', 'HIGH'), item('neu_pct', 'LOW')],
      [],
      names,
    );
    expect(groups.map((g) => g.labs.map((l) => l.code))).toEqual([['hgb', 'hct'], ['crea', 'egfr'], ['lym_pct', 'neu_pct']]);
  });

  it('puts critical groups first', () => {
    const groups = buildOutOfRange([item('tchol', 'HIGH'), item('hgb', 'CRITICAL_LOW')], [item('hgb', 'CRITICAL_LOW')], names);
    expect(groups.map((g) => g.labs[0].code)).toEqual(['hgb', 'tchol']);
  });

  it('keeps a value without a text visible with a neutral sentence', () => {
    const [g] = buildOutOfRange([item('yeni', 'HIGH')], [], names);
    expect(g.labs[0].nameTr).toBe('YENI');
    expect(g).toMatchObject({ text: GENERIC_TEXT, sources: [] });
  });

  it('returns nothing when every value is in range', () => {
    expect(buildOutOfRange([], [], names)).toEqual([]);
  });
});
