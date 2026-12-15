import { calculateCategoryTotals, type ExpensePackData } from './types';

function csvEscape(value: string | number): string {
  const str = String(value);
  if (/[",\n\r]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function generateExpensePackCsvBlob(pack: ExpensePackData): Blob {
  const { grandTotal, rows: categoryRows } = calculateCategoryTotals(pack.receipts);
  const lines: string[] = [];

  lines.push(['Report Title', pack.title, 'Submitter', pack.submitter, 'Currency', pack.currency].map(csvEscape).join(','));
  lines.push('');
  lines.push(['Index', 'Date', 'Merchant', 'Category', 'Amount', 'Currency', 'Notes', 'File Name'].map(csvEscape).join(','));

  pack.receipts.forEach((receipt, idx) => {
    lines.push(
      [
        idx + 1,
        receipt.date,
        receipt.merchant,
        receipt.category,
        receipt.amount.toFixed(2),
        pack.currency,
        receipt.notes,
        receipt.fileName,
      ]
        .map(csvEscape)
        .join(',')
    );
  });

  lines.push('');
  lines.push(['Category Summary', 'Receipt Count', 'Share %', 'Total', 'Currency'].map(csvEscape).join(','));

  for (const row of categoryRows) {
    lines.push(
      [row.category, row.count, `${row.sharePercent}%`, row.total.toFixed(2), pack.currency]
        .map(csvEscape)
        .join(',')
    );
  }

  lines.push(['Grand Total', pack.receipts.length, '100%', grandTotal.toFixed(2), pack.currency].map(csvEscape).join(','));

  const csvContent = lines.join('\r\n');
  const bytes = new TextEncoder().encode(csvContent);
  return new Blob([new Uint8Array(bytes)], { type: 'text/csv;charset=utf-8' });
}
