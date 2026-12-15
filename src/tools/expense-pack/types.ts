export const EXPENSE_CATEGORIES = [
  'Travel',
  'Meals',
  'Lodging',
  'Software',
  'Transport',
  'Supplies',
  'Other',
] as const;

export type ExpenseCategory = (typeof EXPENSE_CATEGORIES)[number];

export const FREE_RECEIPT_LIMIT = 5;

export const CURRENCIES: Record<string, string> = {
  USD: '$',
  EUR: '€',
  GBP: '£',
  CHF: 'CHF ',
  SGD: 'S$',
  IDR: 'Rp ',
};

export interface ReceiptEntry {
  id: string;
  date: string;
  merchant: string;
  category: ExpenseCategory;
  amount: number;
  notes: string;
  fileName: string;
  imageDataUrl: string;
  imageWidth: number;
  imageHeight: number;
}

export interface ExpensePackData {
  title: string;
  submitter: string;
  currency: string;
  notes: string;
  receipts: ReceiptEntry[];
}

export interface CategoryTotalRow {
  category: ExpenseCategory;
  count: number;
  total: number;
  sharePercent: number;
}

export function getTodayIso(): string {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function formatCurrency(amount: number, currency: string): string {
  const symbol = CURRENCIES[currency] || '$';
  const safeAmount = Number.isFinite(amount) ? amount : 0;
  const formatted = safeAmount.toLocaleString('en-US', {
    minimumFractionDigits: currency === 'IDR' ? 0 : 2,
    maximumFractionDigits: 2,
  });
  return `${symbol}${formatted}`;
}

export function isValidCategory(value: unknown): value is ExpenseCategory {
  return typeof value === 'string' && (EXPENSE_CATEGORIES as readonly string[]).includes(value);
}

export function createInitialExpensePack(): ExpensePackData {
  return {
    title: 'Client Expense Report',
    submitter: 'Studio Operations',
    currency: 'USD',
    notes: 'Reimbursable project expenses with attached receipt scans.',
    receipts: [],
  };
}

export function normalizeExpensePack(raw: unknown): ExpensePackData {
  const base = createInitialExpensePack();
  if (!raw || typeof raw !== 'object') return base;
  const src = raw as Partial<ExpensePackData>;

  const receipts: ReceiptEntry[] = Array.isArray(src.receipts)
    ? src.receipts
        .filter((r): r is ReceiptEntry => Boolean(r && typeof r === 'object'))
        .map((r, idx) => ({
          id: typeof r.id === 'string' && r.id ? r.id : `rcpt-${idx + 1}`,
          date:
            typeof r.date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(r.date)
              ? r.date
              : getTodayIso(),
          merchant: typeof r.merchant === 'string' ? r.merchant : '',
          category: isValidCategory(r.category) ? r.category : 'Other',
          amount: Number.isFinite(Number(r.amount)) ? Math.max(0, Number(r.amount)) : 0,
          notes: typeof r.notes === 'string' ? r.notes : '',
          fileName: typeof r.fileName === 'string' ? r.fileName : 'receipt.jpg',
          imageDataUrl: typeof r.imageDataUrl === 'string' ? r.imageDataUrl : '',
          imageWidth: Number.isFinite(Number(r.imageWidth)) ? Math.max(0, Number(r.imageWidth)) : 0,
          imageHeight: Number.isFinite(Number(r.imageHeight))
            ? Math.max(0, Number(r.imageHeight))
            : 0,
        }))
    : [];

  return {
    title: typeof src.title === 'string' ? src.title : base.title,
    submitter: typeof src.submitter === 'string' ? src.submitter : base.submitter,
    currency: typeof src.currency === 'string' && src.currency in CURRENCIES ? src.currency : base.currency,
    notes: typeof src.notes === 'string' ? src.notes : base.notes,
    receipts,
  };
}

export function calculateCategoryTotals(receipts: ReceiptEntry[]): {
  grandTotal: number;
  rows: CategoryTotalRow[];
} {
  const grandTotal = receipts.reduce(
    (sum, r) => sum + (Number.isFinite(r.amount) ? Math.max(0, r.amount) : 0),
    0
  );

  const map = new Map<ExpenseCategory, { count: number; total: number }>();
  for (const cat of EXPENSE_CATEGORIES) {
    map.set(cat, { count: 0, total: 0 });
  }

  for (const receipt of receipts) {
    const entry = map.get(receipt.category) ?? { count: 0, total: 0 };
    entry.count += 1;
    entry.total += Number.isFinite(receipt.amount) ? Math.max(0, receipt.amount) : 0;
    map.set(receipt.category, entry);
  }

  const rows: CategoryTotalRow[] = [];
  for (const cat of EXPENSE_CATEGORIES) {
    const item = map.get(cat);
    if (item && item.count > 0) {
      rows.push({
        category: cat,
        count: item.count,
        total: item.total,
        sharePercent: grandTotal > 0 ? Math.round((item.total / grandTotal) * 100) : 0,
      });
    }
  }

  rows.sort((a, b) => b.total - a.total);
  return { grandTotal, rows };
}
