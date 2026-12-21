import { GLOBAL_CURRENCIES, GLOBAL_CURRENCY_SYMBOLS } from '../../lib/currencies';

export type PayBasis = 'annual' | 'monthly' | 'hourly';

export type PayCurrency = string;

export type OvertimeMultiplier = 1.5 | 2;

export type PreTaxMode = 'percent' | 'monthly';

export interface PostTaxItem {
  id: string;
  label: string;
  monthlyAmount: number;
}

export interface PayProfile {
  label: string;
  basis: PayBasis;
  currency: PayCurrency;
  basePay: number;
  hoursPerWeek: number;
  weeksPerYear: number;
  overtimeHoursPerMonth: number;
  overtimeMultiplier: OvertimeMultiplier;
  taxRatePercent: number;
  preTaxMode: PreTaxMode;
  preTaxValue: number;
  postTaxItems: PostTaxItem[];
}

export interface PayPeriodBreakdown {
  key: 'annual' | 'monthly' | 'biweekly' | 'weekly' | 'daily' | 'effectiveHourly';
  label: string;
  divisorNote: string;
  gross: number;
  preTax: number;
  tax: number;
  postTax: number;
  net: number;
}

export interface PayCalculationResult {
  annualBasePay: number;
  annualOvertimePay: number;
  annualGross: number;
  annualPreTax: number;
  taxableIncome: number;
  annualTax: number;
  annualPostTax: number;
  annualNet: number;
  monthlyGross: number;
  monthlyNet: number;
  baseHourlyRate: number;
  overtimeHourlyRate: number;
  effectiveGrossHourly: number;
  effectiveNetHourly: number;
  regularAnnualHours: number;
  annualOvertimeHours: number;
  totalAnnualHours: number;
  netSharePercent: number;
  taxSharePercent: number;
  preTaxSharePercent: number;
  postTaxSharePercent: number;
  effectiveTotalReductionPercent: number;
  deductionsExceedGross: boolean;
  periods: PayPeriodBreakdown[];
}

export interface PayPreset {
  id: string;
  label: string;
  profile: Omit<PayProfile, 'label'>;
}

export const PAY_CURRENCIES: readonly { code: PayCurrency; symbol: string; label: string }[] =
  GLOBAL_CURRENCIES.map((c) => ({
    code: c.code,
    symbol: c.spaceAfterSymbol ? `${c.symbol} ` : c.symbol,
    label: c.code,
  }));

export const CURRENCY_SYMBOLS: Record<PayCurrency, string> = GLOBAL_CURRENCY_SYMBOLS;

export const PAY_PRESETS: readonly PayPreset[] = [
  {
    id: 'student-part-time',
    label: 'Part-Time Student ($20/hr)',
    profile: {
      basis: 'hourly',
      currency: 'USD',
      basePay: 20,
      hoursPerWeek: 20,
      weeksPerYear: 44,
      overtimeHoursPerMonth: 0,
      overtimeMultiplier: 1.5,
      taxRatePercent: 10,
      preTaxMode: 'monthly',
      preTaxValue: 0,
      postTaxItems: [
        { id: 'pt-transit', label: 'Transit Pass', monthlyAmount: 55 },
      ],
    },
  },
  {
    id: 'us-salaried',
    label: 'US Salaried ($110k)',
    profile: {
      basis: 'annual',
      currency: 'USD',
      basePay: 110000,
      hoursPerWeek: 40,
      weeksPerYear: 52,
      overtimeHoursPerMonth: 0,
      overtimeMultiplier: 1.5,
      taxRatePercent: 22,
      preTaxMode: 'percent',
      preTaxValue: 6,
      postTaxItems: [
        { id: 'pt-health', label: 'Health Insurance', monthlyAmount: 220 },
        { id: 'pt-dental', label: 'Dental & Vision', monthlyAmount: 35 },
      ],
    },
  },
  {
    id: 'hourly-contractor',
    label: 'Hourly ($65/hr + OT)',
    profile: {
      basis: 'hourly',
      currency: 'USD',
      basePay: 65,
      hoursPerWeek: 40,
      weeksPerYear: 48,
      overtimeHoursPerMonth: 12,
      overtimeMultiplier: 1.5,
      taxRatePercent: 24,
      preTaxMode: 'percent',
      preTaxValue: 10,
      postTaxItems: [
        { id: 'pt-health', label: 'Private Health Plan', monthlyAmount: 420 },
      ],
    },
  },
  {
    id: 'id-monthly',
    label: 'Jakarta (Rp 25M/mo)',
    profile: {
      basis: 'monthly',
      currency: 'IDR',
      basePay: 25000000,
      hoursPerWeek: 40,
      weeksPerYear: 52,
      overtimeHoursPerMonth: 8,
      overtimeMultiplier: 1.5,
      taxRatePercent: 15,
      preTaxMode: 'percent',
      preTaxValue: 3,
      postTaxItems: [
        { id: 'pt-bpjs', label: 'BPJS & Insurance', monthlyAmount: 450000 },
      ],
    },
  },
  {
    id: 'sg-monthly',
    label: 'Singapore (S$9.5k/mo)',
    profile: {
      basis: 'monthly',
      currency: 'SGD',
      basePay: 9500,
      hoursPerWeek: 40,
      weeksPerYear: 52,
      overtimeHoursPerMonth: 0,
      overtimeMultiplier: 1.5,
      taxRatePercent: 11.5,
      preTaxMode: 'percent',
      preTaxValue: 20,
      postTaxItems: [
        { id: 'pt-med', label: 'Supplemental Medical', monthlyAmount: 120 },
      ],
    },
  },
];

export function createDefaultOfferA(): PayProfile {
  return {
    label: 'Offer A — Base Role',
    basis: 'annual',
    currency: 'USD',
    basePay: 110000,
    hoursPerWeek: 40,
    weeksPerYear: 52,
    overtimeHoursPerMonth: 0,
    overtimeMultiplier: 1.5,
    taxRatePercent: 22,
    preTaxMode: 'percent',
    preTaxValue: 6,
    postTaxItems: [
      { id: 'a-health', label: 'Health Insurance', monthlyAmount: 220 },
      { id: 'a-dental', label: 'Dental & Vision', monthlyAmount: 35 },
    ],
  };
}

export function createDefaultOfferB(): PayProfile {
  return {
    label: 'Offer B — Counteroffer',
    basis: 'annual',
    currency: 'USD',
    basePay: 128000,
    hoursPerWeek: 45,
    weeksPerYear: 50,
    overtimeHoursPerMonth: 10,
    overtimeMultiplier: 1.5,
    taxRatePercent: 24,
    preTaxMode: 'percent',
    preTaxValue: 8,
    postTaxItems: [
      { id: 'b-health', label: 'Health Insurance', monthlyAmount: 310 },
      { id: 'b-commute', label: 'Commuter Pass', monthlyAmount: 140 },
    ],
  };
}

function clamp(val: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, val));
}

function safeNonNegative(val: number): number {
  return Number.isFinite(val) ? Math.max(0, val) : 0;
}

export function calculatePayBreakdown(profile: PayProfile): PayCalculationResult {
  const basePay = safeNonNegative(profile.basePay);
  const hoursPerWeek = clamp(safeNonNegative(profile.hoursPerWeek), 0, 168);
  const weeksPerYear = clamp(safeNonNegative(profile.weeksPerYear), 0, 52);
  const overtimeHoursPerMonth = clamp(safeNonNegative(profile.overtimeHoursPerMonth), 0, 300);
  const overtimeMultiplier: OvertimeMultiplier = profile.overtimeMultiplier === 2 ? 2 : 1.5;
  const taxRatePercent = clamp(safeNonNegative(profile.taxRatePercent), 0, 100);

  const regularAnnualHours = hoursPerWeek * weeksPerYear;
  const annualOvertimeHours = overtimeHoursPerMonth * 12;
  const totalAnnualHours = regularAnnualHours + annualOvertimeHours;

  let annualBasePay = 0;
  let baseHourlyRate = 0;

  if (profile.basis === 'annual') {
    annualBasePay = basePay;
    baseHourlyRate = regularAnnualHours > 0 ? annualBasePay / regularAnnualHours : 0;
  } else if (profile.basis === 'monthly') {
    annualBasePay = basePay * 12;
    baseHourlyRate = regularAnnualHours > 0 ? annualBasePay / regularAnnualHours : 0;
  } else {
    baseHourlyRate = basePay;
    annualBasePay = baseHourlyRate * regularAnnualHours;
  }

  const overtimeHourlyRate = baseHourlyRate * overtimeMultiplier;
  const annualOvertimePay = annualOvertimeHours * overtimeHourlyRate;
  const annualGross = annualBasePay + annualOvertimePay;

  const preTaxVal = safeNonNegative(profile.preTaxValue);
  const annualPreTax =
    profile.preTaxMode === 'percent'
      ? annualGross * (clamp(preTaxVal, 0, 100) / 100)
      : preTaxVal * 12;

  const taxableIncome = Math.max(0, annualGross - annualPreTax);
  const annualTax = taxableIncome * (taxRatePercent / 100);

  const monthlyPostTax = profile.postTaxItems.reduce(
    (sum, item) => sum + safeNonNegative(item.monthlyAmount),
    0
  );
  const annualPostTax = monthlyPostTax * 12;

  const annualNet = annualGross - annualPreTax - annualTax - annualPostTax;
  const monthlyGross = annualGross / 12;
  const monthlyNet = annualNet / 12;

  const effectiveGrossHourly = totalAnnualHours > 0 ? annualGross / totalAnnualHours : 0;
  const effectiveNetHourly = totalAnnualHours > 0 ? annualNet / totalAnnualHours : 0;

  const deductionsExceedGross = annualGross > 0 && annualNet < 0;

  let netSharePercent = 0;
  let taxSharePercent = 0;
  let preTaxSharePercent = 0;
  let postTaxSharePercent = 0;

  if (annualGross > 0) {
    const rawPreTaxPct = Math.max(0, (annualPreTax / annualGross) * 100);
    const rawTaxPct = Math.max(0, (annualTax / annualGross) * 100);
    const rawPostTaxPct = Math.max(0, (annualPostTax / annualGross) * 100);
    const rawNetPct = Math.max(0, (annualNet / annualGross) * 100);
    const totalPct = rawNetPct + rawTaxPct + rawPreTaxPct + rawPostTaxPct;

    if (totalPct > 0) {
      netSharePercent = (rawNetPct / totalPct) * 100;
      taxSharePercent = (rawTaxPct / totalPct) * 100;
      preTaxSharePercent = (rawPreTaxPct / totalPct) * 100;
      postTaxSharePercent = (rawPostTaxPct / totalPct) * 100;
    }
  }

  const effectiveTotalReductionPercent =
    annualGross > 0 ? ((annualGross - annualNet) / annualGross) * 100 : 0;

  const workingWeeksDivisor = weeksPerYear > 0 ? weeksPerYear : 52;
  const workingDaysDivisor = workingWeeksDivisor * 5;

  const buildPeriod = (
    key: PayPeriodBreakdown['key'],
    label: string,
    divisorNote: string,
    divisor: number
  ): PayPeriodBreakdown => {
    if (divisor <= 0) {
      return { key, label, divisorNote, gross: 0, preTax: 0, tax: 0, postTax: 0, net: 0 };
    }
    return {
      key,
      label,
      divisorNote,
      gross: annualGross / divisor,
      preTax: annualPreTax / divisor,
      tax: annualTax / divisor,
      postTax: annualPostTax / divisor,
      net: annualNet / divisor,
    };
  };

  const periods: PayPeriodBreakdown[] = [
    buildPeriod('annual', 'Annual', '1× / yr', 1),
    buildPeriod('monthly', 'Monthly', '÷ 12', 12),
    buildPeriod('biweekly', 'Bi-Weekly', '÷ 26', 26),
    buildPeriod('weekly', 'Weekly', `÷ ${workingWeeksDivisor}w`, workingWeeksDivisor),
    buildPeriod('daily', 'Daily', `÷ ${workingDaysDivisor}d`, workingDaysDivisor),
    buildPeriod(
      'effectiveHourly',
      'Effective Hourly',
      totalAnnualHours > 0 ? `÷ ${Math.round(totalAnnualHours)}h` : '0h',
      totalAnnualHours
    ),
  ];

  return {
    annualBasePay,
    annualOvertimePay,
    annualGross,
    annualPreTax,
    taxableIncome,
    annualTax,
    annualPostTax,
    annualNet,
    monthlyGross,
    monthlyNet,
    baseHourlyRate,
    overtimeHourlyRate,
    effectiveGrossHourly,
    effectiveNetHourly,
    regularAnnualHours,
    annualOvertimeHours,
    totalAnnualHours,
    netSharePercent,
    taxSharePercent,
    preTaxSharePercent,
    postTaxSharePercent,
    effectiveTotalReductionPercent,
    deductionsExceedGross,
    periods,
  };
}

export function formatMoney(
  amount: number,
  currency: PayCurrency,
  decimalsOverride?: number
): string {
  const safe = Number.isFinite(amount) ? amount : 0;
  const isNegative = safe < 0;
  const abs = Math.abs(safe);
  const symbol = CURRENCY_SYMBOLS[currency] || '$';
  const decimals = decimalsOverride ?? (currency === 'IDR' ? 0 : 2);
  const formatted = abs.toLocaleString('en-US', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  });
  return `${isNegative ? '-' : ''}${symbol}${formatted}`;
}

export function formatSignedMoney(
  delta: number,
  currency: PayCurrency,
  decimalsOverride?: number
): string {
  if (!Number.isFinite(delta) || Math.abs(delta) < 0.005) {
    return formatMoney(0, currency, decimalsOverride);
  }
  const sign = delta > 0 ? '+' : '-';
  return `${sign}${formatMoney(Math.abs(delta), currency, decimalsOverride)}`;
}

export function normalizePayProfile(raw: unknown, fallback: PayProfile): PayProfile {
  if (!raw || typeof raw !== 'object') return fallback;
  const obj = raw as Record<string, unknown>;
  const validCurrencies: PayCurrency[] = ['USD', 'IDR', 'EUR', 'GBP', 'SGD'];
  const validBases: PayBasis[] = ['annual', 'monthly', 'hourly'];

  const currency = validCurrencies.includes(obj.currency as PayCurrency)
    ? (obj.currency as PayCurrency)
    : fallback.currency;

  const basis = validBases.includes(obj.basis as PayBasis)
    ? (obj.basis as PayBasis)
    : fallback.basis;

  const postTaxItems: PostTaxItem[] = Array.isArray(obj.postTaxItems)
    ? obj.postTaxItems
        .filter((item): item is Record<string, unknown> => Boolean(item && typeof item === 'object'))
        .map((item, idx) => ({
          id: typeof item.id === 'string' && item.id ? item.id : `pt-${idx}`,
          label: typeof item.label === 'string' ? item.label : 'Fixed Deduction',
          monthlyAmount: safeNonNegative(Number(item.monthlyAmount)),
        }))
    : fallback.postTaxItems;

  return {
    label: typeof obj.label === 'string' && obj.label.trim() ? obj.label : fallback.label,
    basis,
    currency,
    basePay: Number.isFinite(Number(obj.basePay)) ? safeNonNegative(Number(obj.basePay)) : fallback.basePay,
    hoursPerWeek: Number.isFinite(Number(obj.hoursPerWeek))
      ? clamp(Number(obj.hoursPerWeek), 1, 80)
      : fallback.hoursPerWeek,
    weeksPerYear: Number.isFinite(Number(obj.weeksPerYear))
      ? clamp(Number(obj.weeksPerYear), 1, 52)
      : fallback.weeksPerYear,
    overtimeHoursPerMonth: Number.isFinite(Number(obj.overtimeHoursPerMonth))
      ? clamp(Number(obj.overtimeHoursPerMonth), 0, 160)
      : fallback.overtimeHoursPerMonth,
    overtimeMultiplier: obj.overtimeMultiplier === 2 ? 2 : 1.5,
    taxRatePercent: Number.isFinite(Number(obj.taxRatePercent))
      ? clamp(Number(obj.taxRatePercent), 0, 65)
      : fallback.taxRatePercent,
    preTaxMode: obj.preTaxMode === 'monthly' ? 'monthly' : 'percent',
    preTaxValue: Number.isFinite(Number(obj.preTaxValue))
      ? safeNonNegative(Number(obj.preTaxValue))
      : fallback.preTaxValue,
    postTaxItems,
  };
}
