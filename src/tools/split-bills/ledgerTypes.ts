import type { CurrencyCode } from './types';

export type LedgerSplitMode = 'equal' | 'exact' | 'percent' | 'shares';

export type LedgerCategory =
  | 'Food'
  | 'Transport'
  | 'Lodging'
  | 'Activities'
  | 'Groceries'
  | 'Utilities'
  | 'Other';

export const LEDGER_CATEGORIES: readonly LedgerCategory[] = [
  'Food',
  'Transport',
  'Lodging',
  'Activities',
  'Groceries',
  'Utilities',
  'Other',
];

export interface LedgerMember {
  id: string;
  name: string;
}

export interface LedgerExpense {
  id: string;
  title: string;
  amount: number;
  payerId: string;
  participantIds: string[];
  splitMode: LedgerSplitMode;
  splitValues: Record<string, number>;
  category: LedgerCategory;
  date: string;
  note: string;
  isSettlement?: boolean;
}

export interface GroupLedger {
  id: string;
  title: string;
  currency: CurrencyCode;
  members: LedgerMember[];
  expenses: LedgerExpense[];
  updatedAt: string;
}

export interface LedgerMemberBalance {
  member: LedgerMember;
  paidMinor: number;
  owedMinor: number;
  netMinor: number;
  paid: number;
  owed: number;
  net: number;
}

export interface LedgerTransfer {
  fromId: string;
  fromName: string;
  toId: string;
  toName: string;
  amountMinor: number;
  amount: number;
}

export interface LedgerExpenseValidation {
  expenseId: string;
  isValid: boolean;
  error: string;
  shareMinorByMember: Record<string, number>;
}

export interface LedgerComputationResult {
  totalSpent: number;
  balances: LedgerMemberBalance[];
  transfers: LedgerTransfer[];
  validations: LedgerExpenseValidation[];
  hasErrors: boolean;
}

export function getTodayLocalDate(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function createDefaultLedger(): GroupLedger {
  const meId = 'mem-me';
  const aId = 'mem-a';
  const bId = 'mem-b';
  return {
    id: `ledger-${Date.now()}`,
    title: 'Weekend Trip Ledger',
    currency: 'USD',
    members: [
      { id: meId, name: 'Me' },
      { id: aId, name: 'Person 2' },
      { id: bId, name: 'Person 3' },
    ],
    expenses: [],
    updatedAt: new Date().toISOString(),
  };
}

export function createSampleTripLedger(): GroupLedger {
  const m1 = 'sample-alex';
  const m2 = 'sample-sam';
  const m3 = 'sample-maya';
  const today = getTodayLocalDate();
  return {
    id: `ledger-sample-${Date.now()}`,
    title: 'Demo Coast Trip (Fictional)',
    currency: 'USD',
    members: [
      { id: m1, name: 'Alex' },
      { id: m2, name: 'Sam' },
      { id: m3, name: 'Maya' },
    ],
    expenses: [
      {
        id: 'exp-hotel',
        title: 'Cabin Booking',
        amount: 300,
        payerId: m1,
        participantIds: [m1, m2, m3],
        splitMode: 'equal',
        splitValues: {},
        category: 'Lodging',
        date: today,
        note: 'Two nights shared cabin',
      },
      {
        id: 'exp-groceries',
        title: 'Groceries & Snacks',
        amount: 95.5,
        payerId: m2,
        participantIds: [m1, m2, m3],
        splitMode: 'shares',
        splitValues: { [m1]: 2, [m2]: 1, [m3]: 1 },
        category: 'Groceries',
        date: today,
        note: 'Weighted shares example',
      },
      {
        id: 'exp-fuel',
        title: 'Car Fuel',
        amount: 60.01,
        payerId: m3,
        participantIds: [m1, m2, m3],
        splitMode: 'equal',
        splitValues: {},
        category: 'Transport',
        date: today,
        note: 'Tests 0.01 remainder distribution',
      },
    ],
    updatedAt: new Date().toISOString(),
  };
}

export function normalizeGroupLedger(raw: unknown): GroupLedger {
  const fallback = createDefaultLedger();
  if (!raw || typeof raw !== 'object') return fallback;
  const obj = raw as Partial<GroupLedger>;

  const members: LedgerMember[] = Array.isArray(obj.members)
    ? obj.members
        .filter((m): m is LedgerMember => Boolean(m && typeof m.id === 'string' && typeof m.name === 'string'))
        .map((m) => ({ id: m.id, name: m.name.trim() || 'Member' }))
    : fallback.members;

  const memberIds = new Set(members.map((m) => m.id));
  const expenses: LedgerExpense[] = Array.isArray(obj.expenses)
    ? obj.expenses
        .filter((e): e is LedgerExpense => Boolean(e && typeof e.id === 'string'))
        .map((e) => {
          const validParticipants = Array.isArray(e.participantIds)
            ? e.participantIds.filter((pid) => memberIds.has(pid))
            : [];
          const splitMode: LedgerSplitMode =
            e.splitMode === 'exact' || e.splitMode === 'percent' || e.splitMode === 'shares'
              ? e.splitMode
              : 'equal';
          const category: LedgerCategory =
            typeof e.category === 'string' &&
            (LEDGER_CATEGORIES as readonly string[]).includes(e.category)
              ? (e.category as LedgerCategory)
              : 'Other';
          const splitValues: Record<string, number> = {};
          if (e.splitValues && typeof e.splitValues === 'object') {
            for (const [k, v] of Object.entries(e.splitValues)) {
              const num = Number(v);
              if (Number.isFinite(num) && num >= 0) {
                splitValues[k] = num;
              }
            }
          }
          return {
            id: e.id,
            title: typeof e.title === 'string' && e.title.trim() ? e.title.trim() : 'Expense',
            amount: Number.isFinite(Number(e.amount)) ? Math.max(0, Number(e.amount)) : 0,
            payerId: memberIds.has(e.payerId) ? e.payerId : members[0]?.id ?? '',
            participantIds: validParticipants,
            splitMode,
            splitValues,
            category,
            date:
              typeof e.date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(e.date)
                ? e.date
                : getTodayLocalDate(),
            note: typeof e.note === 'string' ? e.note : '',
            isSettlement: Boolean(e.isSettlement),
          };
        })
    : [];

  return {
    id: typeof obj.id === 'string' && obj.id ? obj.id : fallback.id,
    title: typeof obj.title === 'string' && obj.title.trim() ? obj.title : fallback.title,
    currency: typeof obj.currency === 'string' && obj.currency.trim() ? obj.currency : 'USD',
    members: members.length > 0 ? members : fallback.members,
    expenses,
    updatedAt: typeof obj.updatedAt === 'string' && obj.updatedAt ? obj.updatedAt : fallback.updatedAt,
  };
}
