import { formatCurrencyAmount, getCurrencyMeta } from '../../lib/currencies';
import { exportSummaryCardPng } from '../../lib/summaryCard';
import type {
  GroupLedger,
  LedgerComputationResult,
  LedgerExpense,
  LedgerExpenseValidation,
  LedgerMemberBalance,
  LedgerTransfer,
} from './ledgerTypes';

export function toMinor(amount: number, currency: string): number {
  const { minorFactor } = getCurrencyMeta(currency);
  return Math.round((Number.isFinite(amount) ? amount : 0) * minorFactor);
}

export function fromMinor(units: number, currency: string): number {
  const { minorFactor } = getCurrencyMeta(currency);
  return units / minorFactor;
}

export function distributeByLargestRemainder(totalMinor: number, weights: number[]): number[] {
  const count = weights.length;
  if (count === 0) return [];
  const safeWeights = weights.map((w) => (Number.isFinite(w) && w > 0 ? w : 0));
  const weightSum = safeWeights.reduce((sum, w) => sum + w, 0);
  if (weightSum <= 0) {
    return new Array<number>(count).fill(0);
  }

  const raw = safeWeights.map((w) => (totalMinor * w) / weightSum);
  const base = raw.map((val) => Math.trunc(val));
  let remainder = totalMinor - base.reduce((sum, val) => sum + val, 0);

  const ranked = raw
    .map((val, idx) => ({ idx, frac: Math.abs(val - base[idx]) }))
    .sort((a, b) => b.frac - a.frac || a.idx - b.idx);

  let cursor = 0;
  while (remainder !== 0 && ranked.length > 0) {
    const idx = ranked[cursor % ranked.length].idx;
    if (remainder > 0) {
      base[idx] += 1;
      remainder -= 1;
    } else {
      base[idx] -= 1;
      remainder += 1;
    }
    cursor += 1;
  }

  return base;
}

function validateAndAllocateExpense(
  expense: LedgerExpense,
  currency: string,
  validMemberIds: ReadonlySet<string>
): LedgerExpenseValidation {
  const totalMinor = toMinor(Math.max(0, expense.amount), currency);
  const participants = expense.participantIds.filter((id) => validMemberIds.has(id));
  const shareMinorByMember: Record<string, number> = {};

  if (participants.length === 0) {
    return {
      expenseId: expense.id,
      isValid: false,
      error: 'Select at least one participant.',
      shareMinorByMember,
    };
  }

  if (totalMinor <= 0) {
    return {
      expenseId: expense.id,
      isValid: false,
      error: 'Amount must be greater than zero.',
      shareMinorByMember,
    };
  }

  if (expense.splitMode === 'equal') {
    const allocations = distributeByLargestRemainder(
      totalMinor,
      participants.map(() => 1)
    );
    participants.forEach((pid, idx) => {
      shareMinorByMember[pid] = allocations[idx];
    });
    return { expenseId: expense.id, isValid: true, error: '', shareMinorByMember };
  }

  if (expense.splitMode === 'exact') {
    let sumMinor = 0;
    for (const pid of participants) {
      const m = toMinor(Math.max(0, expense.splitValues[pid] ?? 0), currency);
      shareMinorByMember[pid] = m;
      sumMinor += m;
    }
    if (sumMinor !== totalMinor) {
      const diff = fromMinor(totalMinor - sumMinor, currency);
      return {
        expenseId: expense.id,
        isValid: false,
        error: `Exact amounts differ by ${formatCurrencyAmount(diff, currency)}.`,
        shareMinorByMember,
      };
    }
    return { expenseId: expense.id, isValid: true, error: '', shareMinorByMember };
  }

  if (expense.splitMode === 'percent') {
    const weights = participants.map((pid) => Math.max(0, expense.splitValues[pid] ?? 0));
    const pctSum = weights.reduce((s, v) => s + v, 0);
    if (Math.abs(pctSum - 100) > 0.05) {
      return {
        expenseId: expense.id,
        isValid: false,
        error: `Percentages sum to ${pctSum.toFixed(2)}% (must be 100%).`,
        shareMinorByMember,
      };
    }
    const allocations = distributeByLargestRemainder(totalMinor, weights);
    participants.forEach((pid, idx) => {
      shareMinorByMember[pid] = allocations[idx];
    });
    return { expenseId: expense.id, isValid: true, error: '', shareMinorByMember };
  }

  const weights = participants.map((pid) => Math.max(0, expense.splitValues[pid] ?? 1));
  const weightSum = weights.reduce((s, v) => s + v, 0);
  if (weightSum <= 0) {
    return {
      expenseId: expense.id,
      isValid: false,
      error: 'Shares total must be greater than zero.',
      shareMinorByMember,
    };
  }
  const allocations = distributeByLargestRemainder(totalMinor, weights);
  participants.forEach((pid, idx) => {
    shareMinorByMember[pid] = allocations[idx];
  });
  return { expenseId: expense.id, isValid: true, error: '', shareMinorByMember };
}

export function computeLedgerSettlements(ledger: GroupLedger): LedgerComputationResult {
  const validIds = new Set(ledger.members.map((m) => m.id));
  const paidByMember = new Map<string, number>();
  const owedByMember = new Map<string, number>();
  for (const m of ledger.members) {
    paidByMember.set(m.id, 0);
    owedByMember.set(m.id, 0);
  }

  const validations: LedgerExpenseValidation[] = [];
  let totalSpentMinor = 0;
  let hasErrors = false;

  for (const expense of ledger.expenses) {
    const val = validateAndAllocateExpense(expense, ledger.currency, validIds);
    validations.push(val);
    if (!val.isValid) {
      hasErrors = true;
      continue;
    }

    const totalMinor = toMinor(Math.max(0, expense.amount), ledger.currency);
    if (!expense.isSettlement) {
      totalSpentMinor += totalMinor;
    }

    if (validIds.has(expense.payerId)) {
      paidByMember.set(expense.payerId, (paidByMember.get(expense.payerId) ?? 0) + totalMinor);
    }
    for (const [pid, shareMinor] of Object.entries(val.shareMinorByMember)) {
      owedByMember.set(pid, (owedByMember.get(pid) ?? 0) + shareMinor);
    }
  }

  const balances: LedgerMemberBalance[] = ledger.members.map((member) => {
    const paidMinor = paidByMember.get(member.id) ?? 0;
    const owedMinor = owedByMember.get(member.id) ?? 0;
    const netMinor = paidMinor - owedMinor;
    return {
      member,
      paidMinor,
      owedMinor,
      netMinor,
      paid: fromMinor(paidMinor, ledger.currency),
      owed: fromMinor(owedMinor, ledger.currency),
      net: fromMinor(netMinor, ledger.currency),
    };
  });

  const debtors = balances
    .filter((b) => b.netMinor < 0)
    .map((b) => ({ id: b.member.id, name: b.member.name, remaining: -b.netMinor }))
    .sort((a, b) => b.remaining - a.remaining);

  const creditors = balances
    .filter((b) => b.netMinor > 0)
    .map((b) => ({ id: b.member.id, name: b.member.name, remaining: b.netMinor }))
    .sort((a, b) => b.remaining - a.remaining);

  const transfers: LedgerTransfer[] = [];
  let dIdx = 0;
  let cIdx = 0;
  while (dIdx < debtors.length && cIdx < creditors.length) {
    const debtor = debtors[dIdx];
    const creditor = creditors[cIdx];
    const settleMinor = Math.min(debtor.remaining, creditor.remaining);
    if (settleMinor > 0) {
      transfers.push({
        fromId: debtor.id,
        fromName: debtor.name,
        toId: creditor.id,
        toName: creditor.name,
        amountMinor: settleMinor,
        amount: fromMinor(settleMinor, ledger.currency),
      });
    }
    debtor.remaining -= settleMinor;
    creditor.remaining -= settleMinor;
    if (debtor.remaining === 0) dIdx += 1;
    if (creditor.remaining === 0) cIdx += 1;
  }

  return {
    totalSpent: fromMinor(totalSpentMinor, ledger.currency),
    balances,
    transfers,
    validations,
    hasErrors,
  };
}

function escapeCsvCell(value: string): string {
  if (/[",\n\r]/.test(value)) {
    return `"${value.replace(/"/g, '""')}"`;
  }
  return value;
}

export function buildLedgerCsv(ledger: GroupLedger, result: LedgerComputationResult): string {
  const memberName = new Map(ledger.members.map((m) => [m.id, m.name]));
  const rows: string[][] = [
    ['Date', 'Type', 'Category', 'Title', 'Paid By', 'Amount', 'Currency', 'Split Mode', 'Participants', 'Note'],
  ];

  for (const exp of ledger.expenses) {
    rows.push([
      exp.date,
      exp.isSettlement ? 'Settlement' : 'Expense',
      exp.category,
      exp.title,
      memberName.get(exp.payerId) ?? '',
      exp.amount.toFixed(getCurrencyMeta(ledger.currency).decimals),
      ledger.currency,
      exp.splitMode,
      exp.participantIds.map((id) => memberName.get(id) ?? id).join('; '),
      exp.note,
    ]);
  }

  rows.push([]);
  rows.push(['Balances', 'Paid', 'Owed', 'Net']);
  for (const b of result.balances) {
    const decimals = getCurrencyMeta(ledger.currency).decimals;
    rows.push([b.member.name, b.paid.toFixed(decimals), b.owed.toFixed(decimals), b.net.toFixed(decimals)]);
  }

  rows.push([]);
  rows.push(['Suggested Transfers', 'From', 'To', 'Amount']);
  for (const t of result.transfers) {
    rows.push([
      'Transfer',
      t.fromName,
      t.toName,
      t.amount.toFixed(getCurrencyMeta(ledger.currency).decimals),
    ]);
  }

  return rows.map((row) => row.map(escapeCsvCell).join(',')).join('\r\n');
}

export function buildLedgerTextSummary(
  ledger: GroupLedger,
  result: LedgerComputationResult
): string {
  const lines = [
    `${ledger.title} — Group Ledger`,
    `Total group spending: ${formatCurrencyAmount(result.totalSpent, ledger.currency)}`,
    '',
    'Net Balances:',
  ];
  for (const b of result.balances) {
    const sign = b.net > 0 ? '+' : '';
    lines.push(
      `• ${b.member.name}: ${sign}${formatCurrencyAmount(b.net, ledger.currency)} (paid ${formatCurrencyAmount(b.paid, ledger.currency)})`
    );
  }
  lines.push('');
  lines.push('Suggested Settle-Up Transfers:');
  if (result.transfers.length === 0) {
    lines.push('• All settled up.');
  } else {
    for (const t of result.transfers) {
      lines.push(
        `• ${t.fromName} -> ${t.toName}: ${formatCurrencyAmount(t.amount, ledger.currency)}`
      );
    }
  }
  return lines.join('\n');
}

export async function exportLedgerSummaryPng(
  ledger: GroupLedger,
  result: LedgerComputationResult
): Promise<void> {
  await exportSummaryCardPng({
    title: ledger.title || 'Group Ledger',
    subtitle: `${ledger.members.length} members • ${ledger.expenses.filter((e) => !e.isSettlement).length} expenses • Greedy settle-up`,
    badge: ledger.currency,
    metrics: [
      { label: 'Total Spent', value: formatCurrencyAmount(result.totalSpent, ledger.currency) },
      { label: 'Transfers', value: String(result.transfers.length) },
      { label: 'Members', value: String(ledger.members.length) },
    ],
    rows:
      result.transfers.length > 0
        ? result.transfers.map((t) => ({
            left: `${t.fromName} → ${t.toName}`,
            middle: 'Settle transfer',
            right: formatCurrencyAmount(t.amount, ledger.currency),
            highlight: 'positive',
          }))
        : result.balances.map((b) => ({
            left: b.member.name,
            middle: `Paid ${formatCurrencyAmount(b.paid, ledger.currency)}`,
            right:
              b.net === 0
                ? 'Settled'
                : `${b.net > 0 ? '+' : ''}${formatCurrencyAmount(b.net, ledger.currency)}`,
            highlight: b.net > 0 ? 'positive' : b.net < 0 ? 'negative' : 'default',
          })),
    filename: `${ledger.title || 'group-ledger'}-settle-up.png`,
  });
}
