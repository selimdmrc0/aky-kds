import { ResultFlag, Sex } from '@prisma/client';
import { computeEgfrCkdEpi2021, evaluateLabFlag, pickReferenceRange } from '../src/common/reference.util';

describe('reference.util', () => {
  it('computes CKD-EPI 2021 eGFR consistently for male and female', () => {
    const egfrF = computeEgfrCkdEpi2021(0.8, 54, Sex.FEMALE);
    const egfrM = computeEgfrCkdEpi2021(1.1, 60, Sex.MALE);
    expect(egfrF).toBeGreaterThan(80);
    expect(egfrM).toBeGreaterThan(70);
    expect(egfrM).toBeLessThan(90);
  });

  it('picks sex-specific range before universal fallback', () => {
    const ranges = [
      { sex: Sex.MALE, low: 13.5, high: 17.5, criticalLow: 7.0, criticalHigh: 20.0 },
      { sex: Sex.FEMALE, low: 12.0, high: 16.0, criticalLow: 7.0, criticalHigh: 20.0 },
    ];
    expect(pickReferenceRange(ranges, Sex.MALE)?.low).toBe(13.5);
    expect(pickReferenceRange(ranges, Sex.FEMALE)?.low).toBe(12.0);
  });

  it('prefers an age-specific range when age fits, otherwise falls back to the general range', () => {
    const ranges = [
      { sex: null, ageMin: null, ageMax: null, low: 7, high: 20 },
      { sex: null, ageMin: 60, ageMax: null, low: 8, high: 23 },
      { sex: Sex.FEMALE, ageMin: 18, ageMax: 30, low: 5, high: 18 },
    ];
    expect(pickReferenceRange(ranges, Sex.MALE, 45)?.high).toBe(20);
    expect(pickReferenceRange(ranges, Sex.MALE, 60)?.high).toBe(23);
    expect(pickReferenceRange(ranges, Sex.FEMALE, 72)?.high).toBe(23);
    // Yaş + cinsiyete özel satır en özelidir
    expect(pickReferenceRange(ranges, Sex.FEMALE, 25)?.high).toBe(18);
    expect(pickReferenceRange(ranges, Sex.MALE, 25)?.high).toBe(20);
    // Yaş bilinmiyorsa yaşa özel satırlar kullanılmaz
    expect(pickReferenceRange(ranges, Sex.MALE)?.high).toBe(20);
    expect(pickReferenceRange([{ sex: null, ageMin: 60, ageMax: null, low: 8, high: 23 }], Sex.MALE, 30)).toBeUndefined();
  });

  it('evaluates NORMAL, LOW, HIGH, CRITICAL_LOW and CRITICAL_HIGH', () => {
    const rng = { low: 12.0, high: 16.0, criticalLow: 7.0, criticalHigh: 20.0 };
    expect(evaluateLabFlag(13.5, rng)).toBe(ResultFlag.NORMAL);
    expect(evaluateLabFlag(10.0, rng)).toBe(ResultFlag.LOW);
    expect(evaluateLabFlag(17.2, rng)).toBe(ResultFlag.HIGH);
    expect(evaluateLabFlag(6.1, rng)).toBe(ResultFlag.CRITICAL_LOW);
    expect(evaluateLabFlag(21.0, rng)).toBe(ResultFlag.CRITICAL_HIGH);
  });
});
