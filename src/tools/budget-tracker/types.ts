import { formatCurrencyAmount, getCurrencyMeta } from '../../lib/currencies';
import { exportSummaryCardPng } from '../../lib/summaryCard';

export type TransactionType = 'expense' | 'income';

export const DEFAULT_BUDGET_CATEGORIES: readonly string[] = [
  'Housing',
  'Groceries',
  'Dining',
  'Transport',
  'Utilities',
  'Health',
  'Subscriptions',
  'Shopping',
  'Entertainment',
  'Other',
];

export interface BudgetTransaction {
  id: string;
  date: string;
  type: TransactionType;
  category: string;
  amount: number;
  note: string;
  account: string;
}

export interface RecurringTemplate {
  id: string;
  label: string;
  type: TransactionType;
  category: string;
  amount: number;
  dayOfMonth: number;
  account: string;
}

export interface BudgetDocument {
  id: string;
  name: string;
  currency: string;
  monthlyIncomeTarget: number;
  rolloverEnabled: boolean;
  categoryLimits: Record<string, number>;
  transactions: BudgetTransaction[];
  recurringTemplates: RecurringTemplate[];
  updatedAt: string;
}

export interface CategoryBreakdownRow {
  category: string;
  limit: number;
  rolloverFromPrev: number;
  effectiveLimit: number;
  spent: number;
  remaining: number;
  percentUsed: number;
}

export interface MonthSummary {
  monthKey: string;
  income: number;
  spent: number;
  net: number;
  savingsRatePercent: number;
  totalLimit: number;
  transactions: BudgetTransaction[];
  categories: CategoryBreakdownRow[];
}

export function getCurrentMonthKey(): string {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
}

export function getTodayIsoLocal(): string {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
}

export function shiftMonthKey(monthKey: string, delta: number): string {
  const match = /^(\d{4})-(\d{2})$/.exec(monthKey);
  if (!match) return getCurrentMonthKey();
  const year = Number(match[1]);
  const month = Number(match[2]) - 1 + delta;
  const d = new Date(year, month, 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}

export function formatMonthLabel(monthKey: string): string {
  const match = /^(\d{4})-(\d{2})$/.exec(monthKey);
  if (!match) return monthKey;
  const d = new Date(Number(match[1]), Number(match[2]) - 1, 1);
  try {
    return new Intl.DateTimeFormat(undefined, { month: 'long', year: 'numeric' }).format(d);
  } catch {
    return monthKey;
  }
}

export function dateForDayInMonth(monthKey: string, dayOfMonth: number): string {
  const match = /^(\d{4})-(\d{2})$/.exec(monthKey);
  if (!match) return getTodayIsoLocal();
  const year = Number(match[1]);
  const month = Number(match[2]);
  const maxDay = new Date(year, month, 0).getDate();
  const safeDay = Math.max(1, Math.min(maxDay, Math.round(dayOfMonth || 1)));
  return `${year}-${String(month).padStart(2, '0')}-${String(safeDay).padStart(2, '0')}`;
}

export function createDefaultBudget(stamp = true): BudgetDocument {
  return {
    id: stamp ? `budget-${Date.now()}` : 'budget-draft',
    name: 'Personal Monthly Budget',
    currency: 'USD',
    monthlyIncomeTarget: 0,
    rolloverEnabled: false,
    categoryLimits: {
      Housing: 0,
      Groceries: 0,
      Dining: 0,
      Transport: 0,
      Utilities: 0,
      Subscriptions: 0,
      Other: 0,
    },
    transactions: [],
    recurringTemplates: [],
    updatedAt: stamp ? new Date().toISOString() : '',
  };
}

export function createDemoBudget(): BudgetDocument {
  const month = getCurrentMonthKey();
  const prevMonth = shiftMonthKey(month, -1);
  return {
    id: `budget-demo-${Date.now()}`,
    name: 'Demo Household Budget (Fictional)',
    currency: 'USD',
    monthlyIncomeTarget: 4200,
    rolloverEnabled: true,
    categoryLimits: {
      Housing: 1400,
      Groceries: 450,
      Dining: 220,
      Transport: 180,
      Utilities: 160,
      Health: 100,
      Subscriptions: 60,
      Shopping: 200,
      Entertainment: 120,
      Other: 100,
    },
    recurringTemplates: [
      { id: 'rec-rent', label: 'Apartment Rent', type: 'expense', category: 'Housing', amount: 1400, dayOfMonth: 1, account: 'Checking' },
      { id: 'rec-net', label: 'Fiber Internet', type: 'expense', category: 'Utilities', amount: 65, dayOfMonth: 10, account: 'Card' },
      { id: 'rec-cloud', label: 'Cloud & Music Bundle', type: 'expense', category: 'Subscriptions', amount: 34, dayOfMonth: 15, account: 'Card' },
    ],
    transactions: [
      { id: 'tx-prev-inc', date: dateForDayInMonth(prevMonth, 1), type: 'income', category: 'Salary', amount: 4200, note: 'Monthly paycheck', account: 'Checking' },
      { id: 'tx-prev-gro', date: dateForDayInMonth(prevMonth, 12), type: 'expense', category: 'Groceries', amount: 380, note: 'Supermarket runs', account: 'Card' },
      { id: 'tx-prev-din', date: dateForDayInMonth(prevMonth, 19), type: 'expense', category: 'Dining', amount: 160, note: 'Cafes & dinner', account: 'Card' },
      { id: 'tx-cur-inc', date: dateForDayInMonth(month, 1), type: 'income', category: 'Salary', amount: 4200, note: 'Monthly paycheck', account: 'Checking' },
      { id: 'tx-cur-rent', date: dateForDayInMonth(month, 1), type: 'expense', category: 'Housing', amount: 1400, note: 'Apartment rent', account: 'Checking' },
      { id: 'tx-cur-gro1', date: dateForDayInMonth(month, 4), type: 'expense', category: 'Groceries', amount: 142.5, note: 'Weekly market', account: 'Card' },
      { id: 'tx-cur-gro2', date: dateForDayInMonth(month, 11), type: 'expense', category: 'Groceries', amount: 128.4, note: 'Supermarket restock', account: 'Card' },
      { id: 'tx-cur-uti', date: dateForDayInMonth(month, 10), type: 'expense', category: 'Utilities', amount: 118.2, note: 'Power & internet', account: 'Checking' },
      { id: 'tx-cur-trn', date: dateForDayInMonth(month, 13), type: 'expense', category: 'Transport', amount: 74, note: 'Transit pass', account: 'Card' },
      { id: 'tx-cur-din', date: dateForDayInMonth(month, 14), type: 'expense', category: 'Dining', amount: 88.75, note: 'Weekend lunch', account: 'Card' },
      { id: 'tx-cur-sub', date: dateForDayInMonth(month, 15), type: 'expense', category: 'Subscriptions', amount: 34, note: 'Cloud & music', account: 'Card' },
      { id: 'tx-cur-ent', date: dateForDayInMonth(month, 18), type: 'expense', category: 'Entertainment', amount: 42, note: 'Cinema tickets', account: 'Card' },
    ],
    updatedAt: new Date().toISOString(),
  };
}

export function normalizeBudgetDocument(raw: unknown): BudgetDocument {
  const fallback = createDefaultBudget();
  if (!raw || typeof raw !== 'object') return fallback;
  const obj = raw as Partial<BudgetDocument>;

  const categoryLimits: Record<string, number> = {};
  if (obj.categoryLimits && typeof obj.categoryLimits === 'object') {
    for (const [k, v] of Object.entries(obj.categoryLimits)) {
      const n = Number(v);
      if (k.trim() && Number.isFinite(n) && n >= 0) {
        categoryLimits[k.trim()] = n;
      }
    }
  }

  const transactions: BudgetTransaction[] = Array.isArray(obj.transactions)
    ? obj.transactions
        .filter((t): t is BudgetTransaction => Boolean(t && typeof t.id === 'string'))
        .map((t) => ({
          id: t.id,
          date:
            typeof t.date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(t.date)
              ? t.date
              : getTodayIsoLocal(),
          type: t.type === 'income' ? 'income' : 'expense',
          category: typeof t.category === 'string' && t.category.trim() ? t.category.trim() : 'Other',
          amount: Number.isFinite(Number(t.amount)) ? Math.max(0, Number(t.amount)) : 0,
          note: typeof t.note === 'string' ? t.note : '',
          account: typeof t.account === 'string' ? t.account : '',
        }))
    : [];

  const recurringTemplates: RecurringTemplate[] = Array.isArray(obj.recurringTemplates)
    ? obj.recurringTemplates
        .filter((r): r is RecurringTemplate => Boolean(r && typeof r.id === 'string'))
        .map((r) => ({
          id: r.id,
          label: typeof r.label === 'string' && r.label.trim() ? r.label.trim() : 'Recurring item',
          type: r.type === 'income' ? 'income' : 'expense',
          category: typeof r.category === 'string' && r.category.trim() ? r.category.trim() : 'Other',
          amount: Number.isFinite(Number(r.amount)) ? Math.max(0, Number(r.amount)) : 0,
          dayOfMonth: Math.max(1, Math.min(31, Math.round(Number(r.dayOfMonth) || 1))),
          account: typeof r.account === 'string' ? r.account : '',
        }))
    : [];

  return {
    id: typeof obj.id === 'string' && obj.id ? obj.id : fallback.id,
    name: typeof obj.name === 'string' && obj.name.trim() ? obj.name.trim() : fallback.name,
    currency: typeof obj.currency === 'string' && obj.currency.trim() ? obj.currency : 'USD',
    monthlyIncomeTarget:
      Number.isFinite(Number(obj.monthlyIncomeTarget)) && Number(obj.monthlyIncomeTarget) >= 0
        ? Number(obj.monthlyIncomeTarget)
        : 0,
    rolloverEnabled: Boolean(obj.rolloverEnabled),
    categoryLimits: Object.keys(categoryLimits).length > 0 ? categoryLimits : fallback.categoryLimits,
    transactions,
    recurringTemplates,
    updatedAt: typeof obj.updatedAt === 'string' && obj.updatedAt ? obj.updatedAt : fallback.updatedAt,
  };
}

export function computeMonthSummary(doc: BudgetDocument, monthKey: string): MonthSummary {
  if (!monthKey) {
    const categories: CategoryBreakdownRow[] = Object.keys(doc.categoryLimits)
      .map((category) => {
        const limit = Math.max(0, Number(doc.categoryLimits[category]) || 0);
        return {
          category,
          limit,
          rolloverFromPrev: 0,
          effectiveLimit: limit,
          spent: 0,
          remaining: limit,
          percentUsed: 0,
        };
      })
      .sort((a, b) => b.limit - a.limit || a.category.localeCompare(b.category));
    const totalLimit = categories.reduce((sum, row) => sum + row.effectiveLimit, 0);
    const effectiveIncome = doc.monthlyIncomeTarget;
    return {
      monthKey: '',
      income: 0,
      spent: 0,
      net: effectiveIncome,
      savingsRatePercent: effectiveIncome > 0 ? 100 : 0,
      totalLimit,
      transactions: [],
      categories,
    };
  }

  const prevMonthKey = shiftMonthKey(monthKey, -1);
  const monthPrefix = `${monthKey}-`;
  const prevMonthPrefix = `${prevMonthKey}-`;
  const monthTxs: BudgetTransaction[] = [];

  let income = 0;
  let spent = 0;
  const spentByCat = new Map<string, number>();
  const prevSpentByCat = new Map<string, number>();

  for (const tx of doc.transactions) {
    if (tx.date.startsWith(monthPrefix)) {
      monthTxs.push(tx);
      if (tx.type === 'income') {
        income += tx.amount;
      } else {
        spent += tx.amount;
        spentByCat.set(tx.category, (spentByCat.get(tx.category) ?? 0) + tx.amount);
      }
    } else if (tx.type === 'expense' && tx.date.startsWith(prevMonthPrefix)) {
      prevSpentByCat.set(tx.category, (prevSpentByCat.get(tx.category) ?? 0) + tx.amount);
    }
  }

  monthTxs.sort((a, b) => b.date.localeCompare(a.date));

  const allCats = new Set<string>([
    ...Object.keys(doc.categoryLimits),
    ...Array.from(spentByCat.keys()),
  ]);

  let totalLimit = 0;
  const categories: CategoryBreakdownRow[] = Array.from(allCats).map((category) => {
    const limit = Math.max(0, Number(doc.categoryLimits[category]) || 0);
    const prevSpent = prevSpentByCat.get(category) ?? 0;
    const rolloverFromPrev =
      doc.rolloverEnabled && limit > 0 ? Math.max(0, limit - prevSpent) : 0;
    const effectiveLimit = limit + rolloverFromPrev;
    const catSpent = spentByCat.get(category) ?? 0;
    const remaining = effectiveLimit - catSpent;
    const percentUsed = effectiveLimit > 0 ? (catSpent / effectiveLimit) * 100 : catSpent > 0 ? 100 : 0;
    totalLimit += effectiveLimit;
    return {
      category,
      limit,
      rolloverFromPrev,
      effectiveLimit,
      spent: catSpent,
      remaining,
      percentUsed,
    };
  });

  categories.sort((a, b) => b.spent - a.spent || b.limit - a.limit || a.category.localeCompare(b.category));

  const effectiveIncome = income > 0 ? income : doc.monthlyIncomeTarget;
  const net = effectiveIncome - spent;
  const savingsRatePercent = effectiveIncome > 0 ? (net / effectiveIncome) * 100 : 0;

  return {
    monthKey,
    income,
    spent,
    net,
    savingsRatePercent,
    totalLimit,
    transactions: monthTxs,
    categories,
  };
}

function csvCell(val: string): string {
  return /[",\n\r]/.test(val) ? `"${val.replace(/"/g, '""')}"` : val;
}

export function buildBudgetCsv(doc: BudgetDocument, summary: MonthSummary): string {
  const decimals = getCurrencyMeta(doc.currency).decimals;
  const rows: string[][] = [
    ['Date', 'Type', 'Category', 'Amount', 'Currency', 'Account', 'Note'],
  ];
  for (const tx of summary.transactions) {
    rows.push([
      tx.date,
      tx.type,
      tx.category,
      tx.amount.toFixed(decimals),
      doc.currency,
      tx.account,
      tx.note,
    ]);
  }
  rows.push([]);
  rows.push(['Category Summary', 'Limit', 'Rollover', 'Spent', 'Remaining']);
  for (const cat of summary.categories) {
    rows.push([
      cat.category,
      cat.limit.toFixed(decimals),
      cat.rolloverFromPrev.toFixed(decimals),
      cat.spent.toFixed(decimals),
      cat.remaining.toFixed(decimals),
    ]);
  }
  return rows.map((r) => r.map(csvCell).join(',')).join('\r\n');
}

export async function exportBudgetSummaryPng(
  doc: BudgetDocument,
  summary: MonthSummary
): Promise<void> {
  const baseIncome = summary.income > 0 ? summary.income : doc.monthlyIncomeTarget;
  await exportSummaryCardPng({
    title: doc.name || 'Monthly Budget',
    subtitle: `${formatMonthLabel(summary.monthKey)} • ${summary.transactions.length} transactions`,
    badge: doc.currency,
    metrics: [
      { label: 'Income', value: formatCurrencyAmount(baseIncome, doc.currency) },
      { label: 'Spent', value: formatCurrencyAmount(summary.spent, doc.currency) },
      {
        label: 'Remaining',
        value: formatCurrencyAmount(summary.net, doc.currency),
        accent: summary.net >= 0 ? 'positive' : 'negative',
      },
      {
        label: 'Savings Rate',
        value: `${summary.savingsRatePercent.toFixed(1)}%`,
        accent: summary.savingsRatePercent >= 0 ? 'positive' : 'negative',
      },
    ],
    rows: summary.categories.slice(0, 8).map((c) => ({
      left: c.category,
      middle:
        c.effectiveLimit > 0
          ? `${formatCurrencyAmount(c.spent, doc.currency)} / ${formatCurrencyAmount(c.effectiveLimit, doc.currency)}`
          : formatCurrencyAmount(c.spent, doc.currency),
      right: c.effectiveLimit > 0 ? `${Math.round(c.percentUsed)}%` : 'No limit',
      highlight: c.effectiveLimit > 0 && c.remaining < 0 ? 'negative' : 'default',
    })),
    filename: `${doc.name || 'budget'}-${summary.monthKey}.png`,
  });
}
