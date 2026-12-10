import { ResultFlag, Sex } from '@prisma/client';

export interface RangeBounds {
  low?: number | null;
  high?: number | null;
  criticalLow?: number | null;
  criticalHigh?: number | null;
}

export interface RangeEntry extends RangeBounds {
  sex?: Sex | null;
}

/**
 * CKD-EPI 2021 (ırk katsayısız) eGFR hesabı — `model/src/featurize.py` ile birebir aynı.
 */
export function computeEgfrCkdEpi2021(crea: number, age: number, sex: Sex): number {
  const isFemale = sex === Sex.FEMALE;
  const k = isFemale ? 0.7 : 0.9;
  const a = isFemale ? -0.241 : -0.302;
  const r = crea / k;
  const base = 142 * Math.pow(Math.min(r, 1), a) * Math.pow(Math.max(r, 1), -1.2) * Math.pow(0.9938, age);
  return Number((isFemale ? base * 1.012 : base).toFixed(2));
}

export function pickReferenceRange<T extends RangeEntry>(ranges: T[], sex: Sex): T | undefined {
  return ranges.find((r) => r.sex === sex) ?? ranges.find((r) => r.sex == null);
}

export function evaluateLabFlag(value: number, range?: RangeBounds | null): ResultFlag {
  if (!range) return ResultFlag.NORMAL;
  if (range.criticalLow != null && value < range.criticalLow) return ResultFlag.CRITICAL_LOW;
  if (range.criticalHigh != null && value > range.criticalHigh) return ResultFlag.CRITICAL_HIGH;
  if (range.low != null && value < range.low) return ResultFlag.LOW;
  if (range.high != null && value > range.high) return ResultFlag.HIGH;
  return ResultFlag.NORMAL;
}
