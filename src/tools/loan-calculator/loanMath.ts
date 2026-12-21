import { formatCurrencyAmount, getCurrencyMeta } from '../../lib/currencies';
import { exportSummaryCardPng } from '../../lib/summaryCard';

export type LoanMethod = 'reducing' | 'flat';

export interface LoanScenario {
  id: string;
  label: string;
  principal: number;
  annualRatePercent: number;
  termMonths: number;
  method: LoanMethod;
  extraMonthlyPayment: number;
  fixedFee: number;
  startDate: string;
}

export interface AmortizationRow {
  month: number;
  dueDate: string;
  payment: number;
  principalPaid: number;
  interestPaid: number;
  extraPaid: number;
  balance: number;
}

export interface LoanCalculationResult {
  monthlyPayment: number;
  totalInterest: number;
  totalFee: number;
  totalRepayment: number;
  effectiveMonths: number;
  monthsSaved: number;
  schedule: AmortizationRow[];
}

export function getTodayIso(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

export function addMonthsLocal(isoDate: string, monthsToAdd: number): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(isoDate);
  const year = match ? Number(match[1]) : new Date().getFullYear();
  const month = match ? Number(match[2]) - 1 : new Date().getMonth();
  const day = match ? Number(match[3]) : new Date().getDate();
  const target = new Date(year, month + monthsToAdd, 1);
  const maxDay = new Date(target.getFullYear(), target.getMonth() + 1, 0).getDate();
  const safeDay = Math.min(day, maxDay);
  return `${target.getFullYear()}-${String(target.getMonth() + 1).padStart(2, '0')}-${String(safeDay).padStart(2, '0')}`;
}

export function createDefaultScenarios(): LoanScenario[] {
  const start = getTodayIso();
  return [
    {
      id: 'offer-a',
      label: 'Offer A — Bank Loan',
      principal: 15000,
      annualRatePercent: 6.5,
      termMonths: 36,
      method: 'reducing',
      extraMonthlyPayment: 0,
      fixedFee: 150,
      startDate: start,
    },
    {
      id: 'offer-b',
      label: 'Offer B — Flat Installment',
      principal: 15000,
      annualRatePercent: 4.2,
      termMonths: 36,
      method: 'flat',
      extraMonthlyPayment: 0,
      fixedFee: 0,
      startDate: start,
    },
    {
      id: 'offer-c',
      label: 'Offer C — Extra Payment',
      principal: 15000,
      annualRatePercent: 6.5,
      termMonths: 36,
      method: 'reducing',
      extraMonthlyPayment: 100,
      fixedFee: 150,
      startDate: start,
    },
  ];
}

export function calculateLoan(scenario: LoanScenario): LoanCalculationResult {
  const principal = Math.max(0, Number.isFinite(scenario.principal) ? scenario.principal : 0);
  const annualRate = Math.max(0, Number.isFinite(scenario.annualRatePercent) ? scenario.annualRatePercent : 0);
  const termMonths = Math.max(1, Math.min(600, Math.round(Number(scenario.termMonths) || 1)));
  const extraMonthly = Math.max(0, Number.isFinite(scenario.extraMonthlyPayment) ? scenario.extraMonthlyPayment : 0);
  const fixedFee = Math.max(0, Number.isFinite(scenario.fixedFee) ? scenario.fixedFee : 0);
  const startDate = /^\d{4}-\d{2}-\d{2}$/.test(scenario.startDate) ? scenario.startDate : getTodayIso();

  if (principal === 0) {
    return {
      monthlyPayment: 0,
      totalInterest: 0,
      totalFee: fixedFee,
      totalRepayment: fixedFee,
      effectiveMonths: 0,
      monthsSaved: 0,
      schedule: [],
    };
  }

  const schedule: AmortizationRow[] = [];

  if (scenario.method === 'flat') {
    const years = termMonths / 12;
    const totalFlatInterest = principal * (annualRate / 100) * years;
    const principalPerMonth = principal / termMonths;
    const interestPerMonth = totalFlatInterest / termMonths;
    const scheduledMonthly = principalPerMonth + interestPerMonth;
    let remainingBalance = principal;
    let accumulatedInterest = 0;

    for (let m = 1; m <= termMonths; m += 1) {
      if (remainingBalance <= 0.0001) break;
      const principalPaid =
        m === termMonths
          ? remainingBalance
          : Math.min(remainingBalance, principalPerMonth + extraMonthly);
      const extraUsed = Math.max(0, principalPaid - Math.min(remainingBalance, principalPerMonth));
      const interestPaid = interestPerMonth;
      remainingBalance = Math.max(0, remainingBalance - principalPaid);
      accumulatedInterest += interestPaid;
      schedule.push({
        month: m,
        dueDate: addMonthsLocal(startDate, m),
        payment: principalPaid + interestPaid,
        principalPaid,
        interestPaid,
        extraPaid: extraUsed,
        balance: remainingBalance < 0.005 ? 0 : remainingBalance,
      });
    }

    return {
      monthlyPayment: scheduledMonthly,
      totalInterest: accumulatedInterest,
      totalFee: fixedFee,
      totalRepayment: principal + accumulatedInterest + fixedFee,
      effectiveMonths: schedule.length,
      monthsSaved: Math.max(0, termMonths - schedule.length),
      schedule,
    };
  }

  const monthlyRate = annualRate / 100 / 12;
  const scheduledMonthly =
    monthlyRate === 0
      ? principal / termMonths
      : (principal * monthlyRate * Math.pow(1 + monthlyRate, termMonths)) /
        (Math.pow(1 + monthlyRate, termMonths) - 1);

  let balance = principal;
  let totalInterest = 0;

  for (let m = 1; m <= termMonths; m += 1) {
    if (balance <= 0.0001) break;
    const interestPaid = balance * monthlyRate;
    const basePrincipal = Math.min(balance, Math.max(0, scheduledMonthly - interestPaid));
    const maxExtra = Math.max(0, balance - basePrincipal);
    const extraUsed = m === termMonths ? maxExtra : Math.min(maxExtra, extraMonthly);
    const principalPaid = m === termMonths ? balance : basePrincipal + extraUsed;
    balance = Math.max(0, balance - principalPaid);
    totalInterest += interestPaid;

    schedule.push({
      month: m,
      dueDate: addMonthsLocal(startDate, m),
      payment: principalPaid + interestPaid,
      principalPaid,
      interestPaid,
      extraPaid: extraUsed,
      balance: balance < 0.005 ? 0 : balance,
    });
  }

  return {
    monthlyPayment: scheduledMonthly,
    totalInterest,
    totalFee: fixedFee,
    totalRepayment: principal + totalInterest + fixedFee,
    effectiveMonths: schedule.length,
    monthsSaved: Math.max(0, termMonths - schedule.length),
    schedule,
  };
}

export function buildAmortizationCsv(
  scenario: LoanScenario,
  result: LoanCalculationResult,
  currency: string
): string {
  const d = getCurrencyMeta(currency).decimals;
  const rows: string[][] = [
    ['Month', 'Due Date', 'Payment', 'Principal', 'Interest', 'Extra Payment', 'Remaining Balance'],
  ];
  for (const row of result.schedule) {
    rows.push([
      String(row.month),
      row.dueDate,
      row.payment.toFixed(d),
      row.principalPaid.toFixed(d),
      row.interestPaid.toFixed(d),
      row.extraPaid.toFixed(d),
      row.balance.toFixed(d),
    ]);
  }
  rows.push([]);
  rows.push(['Scenario', scenario.label]);
  rows.push(['Method', scenario.method]);
  rows.push(['Total Interest', result.totalInterest.toFixed(d)]);
  rows.push(['Fixed Fee', result.totalFee.toFixed(d)]);
  rows.push(['Total Repayment', result.totalRepayment.toFixed(d)]);
  return rows
    .map((row) => row.map((c) => (/[",\n\r]/.test(c) ? `"${c.replace(/"/g, '""')}"` : c)).join(','))
    .join('\r\n');
}

export async function exportLoanComparisonPng(
  scenarios: LoanScenario[],
  results: LoanCalculationResult[],
  currency: string
): Promise<void> {
  await exportSummaryCardPng({
    title: 'Loan / Installment Comparison',
    subtitle: 'Educational estimate • Monthly compounding assumption for reducing-balance loans',
    badge: currency,
    metrics: scenarios.slice(0, 3).map((s, idx) => ({
      label: s.label,
      value: formatCurrencyAmount(results[idx].monthlyPayment, currency),
    })),
    rows: scenarios.map((s, idx) => ({
      left: `${s.label} (${s.method})`,
      middle: `${s.annualRatePercent}% • ${results[idx].effectiveMonths} mo • Int ${formatCurrencyAmount(results[idx].totalInterest, currency)}`,
      right: formatCurrencyAmount(results[idx].totalRepayment, currency),
    })),
    filename: 'loan-comparison-estimate.png',
  });
}
