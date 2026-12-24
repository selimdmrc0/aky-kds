import { findUnitOption, getUnitCatalog, normalizeUnit, standardUnit, toStandard } from '../src/common/units.util';

describe('birim dönüşümü', () => {
  const catalog = getUnitCatalog();

  it('47 tahlilin her birinde tam bir standart birim var', () => {
    expect(catalog.byCode.size).toBe(47);
    for (const [, opts] of catalog.byCode) {
      expect(opts.filter((o) => o.isStandard)).toHaveLength(1);
      expect(opts[0].isStandard).toBe(true);
    }
  });

  it('her alternatif birim için gidiş-dönüş tutarlı', () => {
    for (const [code, opts] of catalog.byCode) {
      for (const o of opts) {
        const std = 12.34;
        const entered = (std - o.offset) / o.factor;
        const back = toStandard(code, entered, o.unit)!;
        expect(back).not.toBeNull();
        expect(back.value).toBeCloseTo(std, 2);
      }
    }
  });

  it.each([
    ['crea', 88.4, 'µmol/L', 1.0],
    ['glu', 5.55, 'mmol/L', 100],
    ['hgb', 135, 'g/L', 13.5],
    ['tbil', 17.1, 'umol/L', 1.0],
    ['ua', 297.4, 'µmol/L', 5.0],
    ['tchol', 5.17, 'mmol/L', 200],
    ['tg', 1.69, 'mmol/L', 150],
    ['ca', 2.5, 'mmol/L', 10.0],
    ['hba1c', 48, 'mmol/mol', 6.5],
    ['bun', 42.8, 'mg/dL üre', 20],
    ['bun', 7.14, 'mmol/L', 20],
    ['wbc', 6100, '/uL', 6.1],
    ['alb', 42, 'g/L', 4.2],
    ['alt', 0.5, 'µkat/L', 30],
  ])('%s: %d %s ≈ %d standart', (code, value, unit, expected) => {
    expect(toStandard(code, value, unit)!.value).toBeCloseTo(expected, 0);
  });

  it('laboratuvar yazım farklarını tanır', () => {
    expect(normalizeUnit('x10^3/µL')).toBe(normalizeUnit('10^3/uL'));
    expect(normalizeUnit('x10³/μL')).toBe(normalizeUnit('10^3/uL'));
    expect(normalizeUnit('10^3/mm3')).toBe(normalizeUnit('10^3/uL'));
    expect(normalizeUnit('mg/dl')).toBe(normalizeUnit('mg/dL'));
    expect(normalizeUnit('mL/min/1.73m²')).toBe(normalizeUnit('mL/dk/1.73m2'));
    expect(normalizeUnit('IU/L')).toBe(normalizeUnit('U/L'));
    expect(findUnitOption('wbc', 'x10^9/L')).toBeDefined();
    expect(findUnitOption('bun', 'mg/dL (üre)')!.unit).toBe('mg/dL üre');
  });

  it('birim verilmezse standart kabul edilir, tanımsız birim null döner', () => {
    expect(toStandard('hgb', 13, undefined)).toEqual({ value: 13, unit: 'g/dL', converted: false });
    expect(toStandard('hgb', 13, 'mg/dL')).toBeNull();
    expect(toStandard('yok', 1, undefined)).toBeNull();
    expect(standardUnit('egfr')).toBe('mL/dk/1.73m2');
  });
});
