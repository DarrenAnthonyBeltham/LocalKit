import { getCurrencyMeta } from '../../lib/currencies';

export function roundMoney(value: number, currency: string): number {
  const { minorFactor } = getCurrencyMeta(currency);
  return Math.round((Number.isFinite(value) ? value : 0) * minorFactor) / minorFactor;
}

export function computePercentOf(percent: number, total: number): number {
  return (percent / 100) * total;
}

export function computeWhatPercent(part: number, whole: number): number {
  if (whole === 0) return 0;
  return (part / whole) * 100;
}

export function computePercentChange(from: number, to: number): number {
  if (from === 0) return 0;
  return ((to - from) / Math.abs(from)) * 100;
}

export function computeDiscount(
  originalPrice: number,
  discountPercents: number[],
  currency: string
): { finalPrice: number; totalSaved: number; effectivePercent: number } {
  let factor = 1;
  for (const pct of discountPercents) {
    const safePct = Math.max(0, Math.min(100, Number.isFinite(pct) ? pct : 0));
    factor *= 1 - safePct / 100;
  }
  const finalPrice = roundMoney(Math.max(0, originalPrice) * factor, currency);
  const totalSaved = roundMoney(Math.max(0, originalPrice) - finalPrice, currency);
  const effectivePercent = originalPrice > 0 ? ((originalPrice - finalPrice) / originalPrice) * 100 : 0;
  return { finalPrice, totalSaved, effectivePercent };
}

export function computeReverseDiscount(
  salePrice: number,
  discountPercent: number,
  currency: string
): { originalPrice: number; saved: number } | null {
  if (discountPercent >= 100 || discountPercent < 0) return null;
  const denom = 1 - discountPercent / 100;
  if (denom <= 0) return null;
  const originalPrice = roundMoney(Math.max(0, salePrice) / denom, currency);
  const saved = roundMoney(originalPrice - Math.max(0, salePrice), currency);
  return { originalPrice, saved };
}

export function computeTipSplit(
  billAmount: number,
  tipPercent: number,
  people: number,
  rounding: 'exact' | 'up' | 'down',
  currency: string
): { tipAmount: number; total: number; perPerson: number } {
  const safeBill = Math.max(0, billAmount);
  const safePeople = Math.max(1, Math.round(people || 1));
  const tipAmount = roundMoney(safeBill * (Math.max(0, tipPercent) / 100), currency);
  const total = roundMoney(safeBill + tipAmount, currency);
  const rawPer = total / safePeople;
  let perPerson = roundMoney(rawPer, currency);
  if (rounding === 'up') perPerson = Math.ceil(rawPer);
  if (rounding === 'down') perPerson = Math.floor(rawPer);
  return { tipAmount, total, perPerson };
}

export function computeTaxAddRemove(
  amount: number,
  taxPercent: number,
  currency: string
): {
  exclusiveNet: number;
  exclusiveTax: number;
  exclusiveGross: number;
  inclusiveNet: number;
  inclusiveTax: number;
} {
  const safeAmt = Math.max(0, amount);
  const rate = Math.max(0, taxPercent) / 100;
  const exclusiveTax = roundMoney(safeAmt * rate, currency);
  const exclusiveGross = roundMoney(safeAmt + exclusiveTax, currency);
  const inclusiveNet = roundMoney(safeAmt / (1 + rate), currency);
  const inclusiveTax = roundMoney(safeAmt - inclusiveNet, currency);
  return {
    exclusiveNet: roundMoney(safeAmt, currency),
    exclusiveTax,
    exclusiveGross,
    inclusiveNet,
    inclusiveTax,
  };
}

export function computeMarkupAndMargin(
  cost: number,
  sellingPrice: number
): { profit: number; markupPercent: number; marginPercent: number } {
  const profit = sellingPrice - cost;
  const markupPercent = cost > 0 ? (profit / cost) * 100 : 0;
  const marginPercent = sellingPrice > 0 ? (profit / sellingPrice) * 100 : 0;
  return { profit, markupPercent, marginPercent };
}
