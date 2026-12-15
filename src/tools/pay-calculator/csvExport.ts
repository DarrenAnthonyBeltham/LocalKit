import type { PayCalculationResult, PayProfile } from './types';

function csvEscape(value: string | number): string {
  const str = String(value);
  if (/[",\n\r]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

function formatCsvAmount(amount: number, decimals = 2): string {
  return Number.isFinite(amount) ? amount.toFixed(decimals) : '0.00';
}

export function buildSingleOfferCsvBlob(
  profile: PayProfile,
  result: PayCalculationResult
): Blob {
  const decimals = profile.currency === 'IDR' ? 0 : 2;
  const rows: string[][] = [
    ['LocalKit Gross-to-Net Pay Breakdown'],
    ['Offer Label', profile.label],
    ['Currency', profile.currency],
    ['Input Basis', profile.basis],
    ['Hours / Week', String(profile.hoursPerWeek)],
    ['Working Weeks / Year', String(profile.weeksPerYear)],
    ['Overtime Hours / Month', String(profile.overtimeHoursPerMonth)],
    ['Overtime Multiplier', `${profile.overtimeMultiplier}x`],
    ['Effective Tax Rate %', String(profile.taxRatePercent)],
    ['Pre-Tax Deduction', profile.preTaxMode === 'percent' ? `${profile.preTaxValue}%` : `${profile.preTaxValue}/mo`],
    [],
    ['Period', 'Divisor', 'Gross Pay', 'Pre-Tax Deductions', 'Estimated Tax', 'Post-Tax Deductions', 'Net Take-Home Pay', 'Currency'],
    ...result.periods.map((period) => [
      period.label,
      period.divisorNote,
      formatCsvAmount(period.gross, decimals),
      formatCsvAmount(period.preTax, decimals),
      formatCsvAmount(period.tax, decimals),
      formatCsvAmount(period.postTax, decimals),
      formatCsvAmount(period.net, decimals),
      profile.currency,
    ]),
  ];

  if (profile.postTaxItems.length > 0) {
    rows.push([]);
    rows.push(['Post-Tax Fixed Item', 'Monthly Amount', 'Annual Amount', 'Currency']);
    for (const item of profile.postTaxItems) {
      rows.push([
        item.label || 'Fixed Deduction',
        formatCsvAmount(item.monthlyAmount, decimals),
        formatCsvAmount(item.monthlyAmount * 12, decimals),
        profile.currency,
      ]);
    }
  }

  const csv = rows.map((row) => row.map(csvEscape).join(',')).join('\r\n');
  const bytes = new TextEncoder().encode(csv);
  return new Blob([new Uint8Array(bytes)], { type: 'text/csv;charset=utf-8' });
}

export function buildComparisonCsvBlob(
  offerA: PayProfile,
  resultA: PayCalculationResult,
  offerB: PayProfile,
  resultB: PayCalculationResult
): Blob {
  const sameCurrency = offerA.currency === offerB.currency;
  const decA = offerA.currency === 'IDR' ? 0 : 2;
  const decB = offerB.currency === 'IDR' ? 0 : 2;

  const rows: string[][] = [
    ['LocalKit Offer Comparison (Offer A vs Offer B)'],
    ['Offer A', offerA.label, offerA.currency],
    ['Offer B', offerB.label, offerB.currency],
    [],
    [
      'Period',
      `Offer A Gross (${offerA.currency})`,
      `Offer A Net (${offerA.currency})`,
      `Offer B Gross (${offerB.currency})`,
      `Offer B Net (${offerB.currency})`,
      sameCurrency ? `Net Delta B - A (${offerA.currency})` : 'Net Delta (Currency Mismatch)',
    ],
    ...resultA.periods.map((periodA, idx) => {
      const periodB = resultB.periods[idx];
      const netDelta = sameCurrency ? periodB.net - periodA.net : 0;
      return [
        periodA.label,
        formatCsvAmount(periodA.gross, decA),
        formatCsvAmount(periodA.net, decA),
        formatCsvAmount(periodB.gross, decB),
        formatCsvAmount(periodB.net, decB),
        sameCurrency ? formatCsvAmount(netDelta, decA) : 'N/A',
      ];
    }),
    [],
    ['Summary Metric', 'Offer A', 'Offer B'],
    ['Effective Tax Rate %', `${offerA.taxRatePercent}%`, `${offerB.taxRatePercent}%`],
    ['Total Annual Hours', String(Math.round(resultA.totalAnnualHours)), String(Math.round(resultB.totalAnnualHours))],
    ['Net Take-Home % of Gross', `${resultA.netSharePercent.toFixed(1)}%`, `${resultB.netSharePercent.toFixed(1)}%`],
  ];

  const csv = rows.map((row) => row.map(csvEscape).join(',')).join('\r\n');
  const bytes = new TextEncoder().encode(csv);
  return new Blob([new Uint8Array(bytes)], { type: 'text/csv;charset=utf-8' });
}
