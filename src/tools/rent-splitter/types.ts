import { formatCurrencyAmount, getCurrencyMeta } from '../../lib/currencies';
import { exportSummaryCardPng } from '../../lib/summaryCard';
import { distributeByLargestRemainder, fromMinor, toMinor } from '../split-bills/ledgerMath';

export type RentSplitMode = 'equal' | 'area' | 'income' | 'weight' | 'exact';
export type UtilitySplitMode = 'equal' | 'prorated' | 'assigned';

export interface HouseholdMember {
  id: string;
  name: string;
  roomArea: number;
  monthlyIncome: number;
  customWeight: number;
  customExact: number;
  moveInDay: number;
  moveOutDay: number;
}

export interface UtilityBill {
  id: string;
  name: string;
  amount: number;
  splitMode: UtilitySplitMode;
  assignedMemberId: string;
  payerId: string;
}

export interface HouseholdPeriod {
  id: string;
  name: string;
  periodMonth: string;
  dueDate: string;
  currency: string;
  totalRent: number;
  rentSplitMode: RentSplitMode;
  prorateRentByDays: boolean;
  rentPayerId: string;
  members: HouseholdMember[];
  utilities: UtilityBill[];
  updatedAt: string;
}

export interface MemberRentRow {
  member: HouseholdMember;
  daysInHouse: number;
  rentShareMinor: number;
  utilitiesShareMinor: number;
  totalOwedMinor: number;
  totalPaidMinor: number;
  netMinor: number;
  rentShare: number;
  utilitiesShare: number;
  totalOwed: number;
  totalPaid: number;
  net: number;
}

export interface RentTransfer {
  fromName: string;
  toName: string;
  amount: number;
}

export interface RentComputationResult {
  daysInMonth: number;
  totalRent: number;
  totalUtilities: number;
  grandTotal: number;
  allocationDiff: number;
  error: string;
  rows: MemberRentRow[];
  transfers: RentTransfer[];
}

export function getDaysInPeriodMonth(periodMonth: string): number {
  const m = /^(\d{4})-(\d{2})$/.exec(periodMonth);
  if (!m) return 30;
  return new Date(Number(m[1]), Number(m[2]), 0).getDate();
}

export function getCurrentPeriodMonth(): string {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
}

export function getDefaultDueDate(periodMonth: string): string {
  return `${periodMonth}-01`;
}

export function createDefaultHousehold(): HouseholdPeriod {
  const periodMonth = getCurrentPeriodMonth();
  const days = getDaysInPeriodMonth(periodMonth);
  return {
    id: `hh-${Date.now()}`,
    name: 'Shared Apartment',
    periodMonth,
    dueDate: getDefaultDueDate(periodMonth),
    currency: 'USD',
    totalRent: 2400,
    rentSplitMode: 'area',
    prorateRentByDays: true,
    rentPayerId: 'rm-1',
    members: [
      { id: 'rm-1', name: 'Alex', roomArea: 18, monthlyIncome: 4500, customWeight: 1, customExact: 900, moveInDay: 1, moveOutDay: days },
      { id: 'rm-2', name: 'Sam', roomArea: 14, monthlyIncome: 3800, customWeight: 1, customExact: 800, moveInDay: 1, moveOutDay: days },
      { id: 'rm-3', name: 'Jordan', roomArea: 12, monthlyIncome: 3200, customWeight: 1, customExact: 700, moveInDay: 1, moveOutDay: days },
    ],
    utilities: [
      { id: 'ut-elec', name: 'Electricity', amount: 112.5, splitMode: 'prorated', assignedMemberId: 'rm-1', payerId: 'rm-1' },
      { id: 'ut-water', name: 'Water', amount: 42, splitMode: 'equal', assignedMemberId: 'rm-2', payerId: 'rm-2' },
      { id: 'ut-net', name: 'Internet', amount: 65, splitMode: 'equal', assignedMemberId: 'rm-3', payerId: 'rm-3' },
    ],
    updatedAt: new Date().toISOString(),
  };
}

export function normalizeHousehold(raw: unknown): HouseholdPeriod {
  const fallback = createDefaultHousehold();
  if (!raw || typeof raw !== 'object') return fallback;
  const obj = raw as Partial<HouseholdPeriod>;
  const periodMonth =
    typeof obj.periodMonth === 'string' && /^\d{4}-\d{2}$/.test(obj.periodMonth)
      ? obj.periodMonth
      : fallback.periodMonth;
  const maxDays = getDaysInPeriodMonth(periodMonth);

  const members: HouseholdMember[] = Array.isArray(obj.members)
    ? obj.members
        .filter((m): m is HouseholdMember => Boolean(m && typeof m.id === 'string'))
        .map((m) => ({
          id: m.id,
          name: typeof m.name === 'string' && m.name.trim() ? m.name.trim() : 'Roommate',
          roomArea: Math.max(0, Number(m.roomArea) || 0),
          monthlyIncome: Math.max(0, Number(m.monthlyIncome) || 0),
          customWeight: Math.max(0, Number(m.customWeight) || 0),
          customExact: Math.max(0, Number(m.customExact) || 0),
          moveInDay: Math.max(1, Math.min(maxDays, Math.round(Number(m.moveInDay) || 1))),
          moveOutDay: Math.max(1, Math.min(maxDays, Math.round(Number(m.moveOutDay) || maxDays))),
        }))
    : fallback.members;

  const memberIds = new Set(members.map((m) => m.id));
  const utilities: UtilityBill[] = Array.isArray(obj.utilities)
    ? obj.utilities
        .filter((u): u is UtilityBill => Boolean(u && typeof u.id === 'string'))
        .map((u) => ({
          id: u.id,
          name: typeof u.name === 'string' && u.name.trim() ? u.name.trim() : 'Utility',
          amount: Math.max(0, Number(u.amount) || 0),
          splitMode:
            u.splitMode === 'prorated' || u.splitMode === 'assigned' ? u.splitMode : 'equal',
          assignedMemberId: memberIds.has(u.assignedMemberId) ? u.assignedMemberId : members[0]?.id ?? '',
          payerId: memberIds.has(u.payerId) ? u.payerId : members[0]?.id ?? '',
        }))
    : [];

  return {
    id: typeof obj.id === 'string' && obj.id ? obj.id : fallback.id,
    name: typeof obj.name === 'string' && obj.name.trim() ? obj.name.trim() : fallback.name,
    periodMonth,
    dueDate:
      typeof obj.dueDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(obj.dueDate)
        ? obj.dueDate
        : getDefaultDueDate(periodMonth),
    currency: typeof obj.currency === 'string' && obj.currency.trim() ? obj.currency : 'USD',
    totalRent: Math.max(0, Number(obj.totalRent) || 0),
    rentSplitMode:
      obj.rentSplitMode === 'area' ||
      obj.rentSplitMode === 'income' ||
      obj.rentSplitMode === 'weight' ||
      obj.rentSplitMode === 'exact'
        ? obj.rentSplitMode
        : 'equal',
    prorateRentByDays: Boolean(obj.prorateRentByDays),
    rentPayerId:
      typeof obj.rentPayerId === 'string' && memberIds.has(obj.rentPayerId)
        ? obj.rentPayerId
        : members[0]?.id ?? '',
    members: members.length > 0 ? members : fallback.members,
    utilities,
    updatedAt: typeof obj.updatedAt === 'string' && obj.updatedAt ? obj.updatedAt : fallback.updatedAt,
  };
}

export function computeRentSplit(household: HouseholdPeriod): RentComputationResult {
  const daysInMonth = getDaysInPeriodMonth(household.periodMonth);
  const members = household.members;
  const rentMinor = toMinor(Math.max(0, household.totalRent), household.currency);

  const memberDays = members.map((m) => {
    const start = Math.max(1, Math.min(daysInMonth, Math.round(m.moveInDay || 1)));
    const end = Math.max(1, Math.min(daysInMonth, Math.round(m.moveOutDay || daysInMonth)));
    return end >= start ? end - start + 1 : 0;
  });

  let error = '';
  let rentAllocations = new Array<number>(members.length).fill(0);
  let allocationDiffMinor = 0;

  if (household.rentSplitMode === 'exact') {
    let sumExact = 0;
    rentAllocations = members.map((m) => {
      const val = toMinor(Math.max(0, m.customExact), household.currency);
      sumExact += val;
      return val;
    });
    allocationDiffMinor = rentMinor - sumExact;
    if (allocationDiffMinor !== 0) {
      error = `Exact rent shares differ from total rent by ${formatCurrencyAmount(
        fromMinor(allocationDiffMinor, household.currency),
        household.currency
      )}.`;
    }
  } else {
    const baseWeights = members.map((m) => {
      if (household.rentSplitMode === 'area') return Math.max(0, m.roomArea);
      if (household.rentSplitMode === 'income') return Math.max(0, m.monthlyIncome);
      if (household.rentSplitMode === 'weight') return Math.max(0, m.customWeight);
      return 1;
    });
    const combinedWeights = baseWeights.map((w, idx) =>
      household.prorateRentByDays ? w * memberDays[idx] : w
    );
    const weightSum = combinedWeights.reduce((s, v) => s + v, 0);
    if (weightSum <= 0 && rentMinor > 0) {
      error = 'Total split weights (or occupied days) must be greater than zero.';
    } else {
      rentAllocations = distributeByLargestRemainder(rentMinor, combinedWeights);
    }
  }

  const utilOwedMinor = new Array<number>(members.length).fill(0);
  const paidMinor = new Array<number>(members.length).fill(0);
  const rentPayerIdx = members.findIndex((m) => m.id === household.rentPayerId);
  if (rentPayerIdx >= 0) {
    paidMinor[rentPayerIdx] += rentMinor;
  }

  let totalUtilitiesMinor = 0;
  for (const bill of household.utilities) {
    const billMinor = toMinor(Math.max(0, bill.amount), household.currency);
    totalUtilitiesMinor += billMinor;
    const payerIdx = members.findIndex((m) => m.id === bill.payerId);
    if (payerIdx >= 0) paidMinor[payerIdx] += billMinor;

    if (bill.splitMode === 'assigned') {
      const targetIdx = members.findIndex((m) => m.id === bill.assignedMemberId);
      if (targetIdx >= 0) utilOwedMinor[targetIdx] += billMinor;
    } else if (bill.splitMode === 'prorated') {
      const alloc = distributeByLargestRemainder(billMinor, memberDays);
      alloc.forEach((v, idx) => {
        utilOwedMinor[idx] += v;
      });
    } else {
      const alloc = distributeByLargestRemainder(
        billMinor,
        members.map(() => 1)
      );
      alloc.forEach((v, idx) => {
        utilOwedMinor[idx] += v;
      });
    }
  }

  const rows: MemberRentRow[] = members.map((member, idx) => {
    const rMinor = rentAllocations[idx] ?? 0;
    const uMinor = utilOwedMinor[idx] ?? 0;
    const owedMinor = rMinor + uMinor;
    const pMinor = paidMinor[idx] ?? 0;
    const netMinor = pMinor - owedMinor;
    return {
      member,
      daysInHouse: memberDays[idx],
      rentShareMinor: rMinor,
      utilitiesShareMinor: uMinor,
      totalOwedMinor: owedMinor,
      totalPaidMinor: pMinor,
      netMinor,
      rentShare: fromMinor(rMinor, household.currency),
      utilitiesShare: fromMinor(uMinor, household.currency),
      totalOwed: fromMinor(owedMinor, household.currency),
      totalPaid: fromMinor(pMinor, household.currency),
      net: fromMinor(netMinor, household.currency),
    };
  });

  const debtors = rows
    .filter((r) => r.netMinor < 0)
    .map((r) => ({ name: r.member.name, rem: -r.netMinor }))
    .sort((a, b) => b.rem - a.rem);
  const creditors = rows
    .filter((r) => r.netMinor > 0)
    .map((r) => ({ name: r.member.name, rem: r.netMinor }))
    .sort((a, b) => b.rem - a.rem);

  const transfers: RentTransfer[] = [];
  let di = 0;
  let ci = 0;
  while (di < debtors.length && ci < creditors.length) {
    const amt = Math.min(debtors[di].rem, creditors[ci].rem);
    if (amt > 0) {
      transfers.push({
        fromName: debtors[di].name,
        toName: creditors[ci].name,
        amount: fromMinor(amt, household.currency),
      });
    }
    debtors[di].rem -= amt;
    creditors[ci].rem -= amt;
    if (debtors[di].rem === 0) di += 1;
    if (creditors[ci].rem === 0) ci += 1;
  }

  return {
    daysInMonth,
    totalRent: fromMinor(rentMinor, household.currency),
    totalUtilities: fromMinor(totalUtilitiesMinor, household.currency),
    grandTotal: fromMinor(rentMinor + totalUtilitiesMinor, household.currency),
    allocationDiff: fromMinor(allocationDiffMinor, household.currency),
    error,
    rows,
    transfers,
  };
}

export function buildRentCsv(household: HouseholdPeriod, result: RentComputationResult): string {
  const d = getCurrencyMeta(household.currency).decimals;
  const rows: string[][] = [
    ['Member', 'Days', 'Rent Share', 'Utilities Share', 'Total Owed', 'Paid Upfront', 'Net Balance'],
  ];
  for (const r of result.rows) {
    rows.push([
      r.member.name,
      String(r.daysInHouse),
      r.rentShare.toFixed(d),
      r.utilitiesShare.toFixed(d),
      r.totalOwed.toFixed(d),
      r.totalPaid.toFixed(d),
      r.net.toFixed(d),
    ]);
  }
  return rows
    .map((row) => row.map((v) => (/[",\n\r]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v)).join(','))
    .join('\r\n');
}

export async function exportRentSummaryPng(
  household: HouseholdPeriod,
  result: RentComputationResult
): Promise<void> {
  await exportSummaryCardPng({
    title: household.name || 'Rent & Utilities Split',
    subtitle: `${household.periodMonth} • Mode: ${household.rentSplitMode}${household.prorateRentByDays ? ' (prorated)' : ''} • Due ${household.dueDate}`,
    badge: household.currency,
    metrics: [
      { label: 'Total Rent', value: formatCurrencyAmount(result.totalRent, household.currency) },
      { label: 'Utilities', value: formatCurrencyAmount(result.totalUtilities, household.currency) },
      { label: 'Grand Total', value: formatCurrencyAmount(result.grandTotal, household.currency) },
    ],
    rows: result.rows.map((r) => ({
      left: `${r.member.name} (${r.daysInHouse}d)`,
      middle: `Rent ${formatCurrencyAmount(r.rentShare, household.currency)} + Util ${formatCurrencyAmount(r.utilitiesShare, household.currency)}`,
      right: formatCurrencyAmount(r.totalOwed, household.currency),
    })),
    filename: `${household.name || 'rent-split'}-${household.periodMonth}.png`,
  });
}
