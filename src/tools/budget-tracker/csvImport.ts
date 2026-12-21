import type { BudgetTransaction } from './types';

export interface ParsedCsvTable {
  headers: string[];
  rows: string[][];
}

export interface CsvColumnMapping {
  dateIndex: number;
  noteIndex: number;
  amountIndex: number;
  debitIndex: number;
  creditIndex: number;
  categoryIndex: number;
  accountIndex: number;
}

export interface CsvPreviewResult {
  valid: BudgetTransaction[];
  invalidCount: number;
  duplicateCount: number;
  errors: string[];
}

export function parseCsvText(raw: string): ParsedCsvTable {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let inQuotes = false;

  const text = raw.replace(/^\uFEFF/, '');
  for (let i = 0; i < text.length; i += 1) {
    const ch = text[i];
    const next = text[i + 1];

    if (inQuotes) {
      if (ch === '"' && next === '"') {
        cell += '"';
        i += 1;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        cell += ch;
      }
      continue;
    }

    if (ch === '"') {
      inQuotes = true;
    } else if (ch === ',') {
      row.push(cell.trim());
      cell = '';
    } else if (ch === '\r' && next === '\n') {
      row.push(cell.trim());
      if (row.some((c) => c.length > 0)) rows.push(row);
      row = [];
      cell = '';
      i += 1;
    } else if (ch === '\n' || ch === '\r') {
      row.push(cell.trim());
      if (row.some((c) => c.length > 0)) rows.push(row);
      row = [];
      cell = '';
    } else {
      cell += ch;
    }
  }

  row.push(cell.trim());
  if (row.some((c) => c.length > 0)) {
    rows.push(row);
  }

  if (rows.length === 0) {
    return { headers: [], rows: [] };
  }

  return {
    headers: rows[0],
    rows: rows.slice(1),
  };
}

export function guessCsvMapping(headers: string[]): CsvColumnMapping {
  const lower = headers.map((h) => h.toLowerCase());
  const findIdx = (patterns: RegExp[]) =>
    lower.findIndex((h) => patterns.some((p) => p.test(h)));

  return {
    dateIndex: findIdx([/\bdate\b/, /posted/, /day/]),
    noteIndex: findIdx([/desc/, /memo/, /note/, /merchant/, /payee/, /name/, /title/]),
    amountIndex: findIdx([/^amount$/, /total/, /\bvalue\b/]),
    debitIndex: findIdx([/debit/, /outflow/, /withdraw/, /expense/]),
    creditIndex: findIdx([/credit/, /inflow/, /deposit/, /income/]),
    categoryIndex: findIdx([/cat/, /group/]),
    accountIndex: findIdx([/account/, /card/, /method/, /bank/]),
  };
}

function normalizeDateCell(raw: string): string | null {
  const trimmed = raw.trim();
  const iso = /^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})$/.exec(trimmed);
  if (iso) {
    const y = Number(iso[1]);
    const m = Number(iso[2]);
    const d = Number(iso[3]);
    if (m >= 1 && m <= 12 && d >= 1 && d <= 31) {
      return `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
    }
  }
  const dmy = /^(\d{1,2})[-/.](\d{1,2})[-/.](\d{4})$/.exec(trimmed);
  if (dmy) {
    const a = Number(dmy[1]);
    const b = Number(dmy[2]);
    const y = Number(dmy[3]);
    if (a >= 1 && a <= 31 && b >= 1 && b <= 12) {
      return `${y}-${String(b).padStart(2, '0')}-${String(a).padStart(2, '0')}`;
    }
    if (a >= 1 && a <= 12 && b >= 1 && b <= 31) {
      return `${y}-${String(a).padStart(2, '0')}-${String(b).padStart(2, '0')}`;
    }
  }
  return null;
}

function parseAmountCell(raw: string): number | null {
  const cleaned = raw.replace(/[^0-9,.-]/g, '').trim();
  if (!cleaned) return null;
  let normalized = cleaned;
  if (cleaned.includes(',') && cleaned.includes('.')) {
    if (cleaned.lastIndexOf(',') > cleaned.lastIndexOf('.')) {
      normalized = cleaned.replace(/\./g, '').replace(',', '.');
    } else {
      normalized = cleaned.replace(/,/g, '');
    }
  } else if (/,\d{2}$/.test(cleaned)) {
    normalized = cleaned.replace(',', '.');
  } else {
    normalized = cleaned.replace(/,/g, '');
  }
  const num = Number(normalized);
  return Number.isFinite(num) ? num : null;
}

export function buildTxDedupeKey(date: string, amount: number, note: string): string {
  return `${date}|${amount.toFixed(2)}|${note.trim().toLowerCase()}`;
}

export function mapCsvRowsToTransactions(
  table: ParsedCsvTable,
  mapping: CsvColumnMapping,
  existingTransactions: BudgetTransaction[],
  deduplicate: boolean
): CsvPreviewResult {
  const existingKeys = new Set(
    existingTransactions.map((tx) => buildTxDedupeKey(tx.date, tx.amount, tx.note))
  );
  const seenInBatch = new Set<string>();
  const valid: BudgetTransaction[] = [];
  const errors: string[] = [];
  let invalidCount = 0;
  let duplicateCount = 0;

  for (let i = 0; i < table.rows.length; i += 1) {
    const row = table.rows[i];
    const rowNum = i + 2;

    const rawDate = mapping.dateIndex >= 0 ? row[mapping.dateIndex] ?? '' : '';
    const isoDate = normalizeDateCell(rawDate);
    if (!isoDate) {
      invalidCount += 1;
      if (errors.length < 5) errors.push(`Row ${rowNum}: invalid date "${rawDate}".`);
      continue;
    }

    const note =
      mapping.noteIndex >= 0 ? (row[mapping.noteIndex] ?? '').trim() || 'Imported transaction' : 'Imported transaction';
    const category =
      mapping.categoryIndex >= 0 ? (row[mapping.categoryIndex] ?? '').trim() || 'Other' : 'Other';
    const account =
      mapping.accountIndex >= 0 ? (row[mapping.accountIndex] ?? '').trim() : '';

    let amount = 0;
    let type: 'expense' | 'income' = 'expense';

    if (mapping.amountIndex >= 0) {
      const parsedAmt = parseAmountCell(row[mapping.amountIndex] ?? '');
      if (parsedAmt === null || parsedAmt === 0) {
        invalidCount += 1;
        if (errors.length < 5) errors.push(`Row ${rowNum}: invalid amount.`);
        continue;
      }
      if (parsedAmt > 0 && /salary|payroll|deposit|income|refund/i.test(`${category} ${note}`)) {
        type = 'income';
        amount = parsedAmt;
      } else if (parsedAmt < 0) {
        type = 'expense';
        amount = Math.abs(parsedAmt);
      } else {
        type = 'expense';
        amount = parsedAmt;
      }
    } else if (mapping.debitIndex >= 0 || mapping.creditIndex >= 0) {
      const debit = mapping.debitIndex >= 0 ? parseAmountCell(row[mapping.debitIndex] ?? '') : null;
      const credit = mapping.creditIndex >= 0 ? parseAmountCell(row[mapping.creditIndex] ?? '') : null;
      if (debit && debit > 0) {
        type = 'expense';
        amount = Math.abs(debit);
      } else if (credit && credit > 0) {
        type = 'income';
        amount = Math.abs(credit);
      } else {
        invalidCount += 1;
        if (errors.length < 5) errors.push(`Row ${rowNum}: missing debit/credit value.`);
        continue;
      }
    } else {
      invalidCount += 1;
      if (errors.length < 5) errors.push('Map an Amount column or Debit/Credit columns.');
      break;
    }

    const dedupeKey = buildTxDedupeKey(isoDate, amount, note);
    if (deduplicate && (existingKeys.has(dedupeKey) || seenInBatch.has(dedupeKey))) {
      duplicateCount += 1;
      continue;
    }
    seenInBatch.add(dedupeKey);

    valid.push({
      id: `csv-${Date.now()}-${i}`,
      date: isoDate,
      type,
      category,
      amount,
      note,
      account,
    });
  }

  return { valid, invalidCount, duplicateCount, errors };
}
