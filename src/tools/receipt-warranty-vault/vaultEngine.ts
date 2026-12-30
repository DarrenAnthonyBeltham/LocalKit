import type { IcsEvent } from '../../lib/ics';

export type ReceiptVaultCategory =
  | 'Electronics'
  | 'Appliance'
  | 'Furniture'
  | 'Software'
  | 'Travel'
  | 'Meals'
  | 'Office'
  | 'Other';

export const VAULT_CATEGORIES: readonly ReceiptVaultCategory[] = [
  'Electronics',
  'Appliance',
  'Furniture',
  'Software',
  'Travel',
  'Meals',
  'Office',
  'Other',
];

export interface VaultReceiptRecord {
  id: string;
  merchant: string;
  purchaseDate: string;
  total: number;
  currency: string;
  category: ReceiptVaultCategory;
  paymentMethod: string;
  warrantyMonths: number;
  expiryDate: string;
  serialModel: string;
  notes: string;
  fileName: string;
  imageDataUrl: string;
  imageWidth: number;
  imageHeight: number;
  ocrEngine?: string;
  ocrConfidence?: number;
  ocrPass?: string;
  updatedAt: string;
}

export type WarrantyStatusKind = 'active' | 'expiring-soon' | 'expired' | 'none';

export interface WarrantyStatusInfo {
  kind: WarrantyStatusKind;
  label: string;
  daysRemaining: number | null;
}

export function getTodayLocalIso(): string {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
}

export function addMonthsLocalIso(isoDate: string, months: number): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(isoDate.trim());
  if (!m || months <= 0) return '';
  const year = Number(m[1]);
  const monthIdx = Number(m[2]) - 1 + Math.trunc(months);
  const day = Number(m[3]);
  const targetYear = year + Math.floor(monthIdx / 12);
  const targetMonth = ((monthIdx % 12) + 12) % 12;
  const maxDay = new Date(targetYear, targetMonth + 1, 0).getDate();
  const safeDay = Math.min(day, maxDay);
  return `${String(targetYear).padStart(4, '0')}-${String(targetMonth + 1).padStart(2, '0')}-${String(safeDay).padStart(2, '0')}`;
}

function toUtcDayNum(isoDate: string): number | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(isoDate.trim());
  if (!m) return null;
  return Math.floor(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])) / 86400000);
}

export function getWarrantyStatus(
  expiryDate: string,
  todayIso: string
): WarrantyStatusInfo {
  if (!expiryDate) {
    return { kind: 'none', label: 'No warranty', daysRemaining: null };
  }
  const expNum = toUtcDayNum(expiryDate);
  const todayNum = toUtcDayNum(todayIso);
  if (expNum === null || todayNum === null) {
    return { kind: 'none', label: 'No warranty', daysRemaining: null };
  }
  const days = expNum - todayNum;
  if (days < 0) {
    return { kind: 'expired', label: `Expired ${Math.abs(days)}d ago`, daysRemaining: days };
  }
  if (days <= 30) {
    return {
      kind: 'expiring-soon',
      label: days === 0 ? 'Expires today' : `Expires in ${days}d`,
      daysRemaining: days,
    };
  }
  return { kind: 'active', label: `Active (${days}d left)`, daysRemaining: days };
}

export function buildWarrantyIcsEvents(records: readonly VaultReceiptRecord[]): IcsEvent[] {
  const out: IcsEvent[] = [];
  for (const r of records) {
    if (!r.expiryDate || toUtcDayNum(r.expiryDate) === null) continue;
    const descParts = [
      `Purchased: ${r.purchaseDate || 'N/A'}`,
      r.serialModel ? `Model/Serial: ${r.serialModel}` : '',
      `Amount: ${r.currency} ${r.total}`,
      r.notes || '',
    ].filter(Boolean);
    out.push({
      uid: `lk-warranty-${r.id}@localkit.local`,
      summary: `Warranty Expiry: ${r.merchant}`,
      description: descParts.join('\n'),
      start: r.expiryDate,
      allDay: true,
      alarm: { minutesBefore: 10080, description: `7-day notice: ${r.merchant} warranty expires soon` },
    });
  }
  return out;
}

export function buildReceiptsCsv(records: readonly VaultReceiptRecord[]): string {
  const esc = (v: string) => `"${v.replace(/"/g, '""')}"`;
  const header = [
    'Merchant',
    'Purchase Date',
    'Total',
    'Currency',
    'Category',
    'Payment Method',
    'Warranty Months',
    'Expiry Date',
    'Serial / Model',
    'Notes',
  ]
    .map(esc)
    .join(',');
  const rows = records.map((r) =>
    [
      r.merchant,
      r.purchaseDate,
      String(r.total),
      r.currency,
      r.category,
      r.paymentMethod,
      String(r.warrantyMonths),
      r.expiryDate,
      r.serialModel,
      r.notes,
    ]
      .map(esc)
      .join(',')
  );
  return [header, ...rows].join('\r\n');
}

function dataUrlToUint8Array(dataUrl: string): Uint8Array | null {
  const commaIdx = dataUrl.indexOf(',');
  if (commaIdx < 0) return null;
  try {
    const bin = atob(dataUrl.slice(commaIdx + 1));
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i += 1) {
      bytes[i] = bin.charCodeAt(i);
    }
    return bytes;
  } catch {
    return null;
  }
}

export async function buildReceiptImagesZip(
  records: readonly VaultReceiptRecord[]
): Promise<Uint8Array> {
  const files: Record<string, Uint8Array> = {};
  const used = new Set<string>();
  for (const r of records) {
    if (!r.imageDataUrl) continue;
    const bytes = dataUrlToUint8Array(r.imageDataUrl);
    if (!bytes) continue;
    const slug =
      `${r.purchaseDate || 'receipt'}-${r.merchant.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`
        .replace(/^-+|-+$/g, '')
        .slice(0, 60) || 'receipt';
    let name = `${slug}.jpg`;
    let idx = 2;
    while (used.has(name)) {
      name = `${slug}-${idx}.jpg`;
      idx += 1;
    }
    used.add(name);
    files[name] = bytes;
  }
  const enc = new TextEncoder();
  files['receipts-index.csv'] = enc.encode(buildReceiptsCsv(records));
  const { zipSync } = await import('fflate');
  return zipSync(files, { level: 6 });
}

export function createSampleVaultReceipt(): VaultReceiptRecord {
  const today = getTodayLocalIso();
  const canvas = document.createElement('canvas');
  canvas.width = 480;
  canvas.height = 600;
  const ctx = canvas.getContext('2d');
  let imageDataUrl = '';
  if (ctx) {
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, 480, 600);
    ctx.strokeStyle = '#d4d4d8';
    ctx.strokeRect(18, 18, 444, 564);
    ctx.fillStyle = '#09090b';
    ctx.font = 'bold 22px monospace';
    ctx.fillText('NORDIC ELECTRONICS (SAMPLE)', 36, 70);
    ctx.font = '14px monospace';
    ctx.fillStyle = '#52525b';
    ctx.fillText(`DATE: ${today}`, 36, 108);
    ctx.fillText('MODEL: ANC-HEADPHONES-X4', 36, 134);
    ctx.fillText('WARRANTY: 12 MONTHS', 36, 160);
    ctx.fillStyle = '#09090b';
    ctx.font = 'bold 20px monospace';
    ctx.fillText('TOTAL: $249.00', 36, 230);
    ctx.font = '12px monospace';
    ctx.fillStyle = '#71717a';
    ctx.fillText('FICTIONAL SAMPLE RECEIPT • LOCAL VAULT', 36, 540);
    imageDataUrl = canvas.toDataURL('image/jpeg', 0.8);
  }
  return {
    id: `rcpt-sample-${Date.now()}`,
    merchant: 'Nordic Electronics (Sample)',
    purchaseDate: today,
    total: 249,
    currency: 'USD',
    category: 'Electronics',
    paymentMethod: 'Card',
    warrantyMonths: 12,
    expiryDate: addMonthsLocalIso(today, 12),
    serialModel: 'ANC-X4-009182',
    notes: 'Fictional sample entry for testing warranty tracking',
    fileName: 'nordic-electronics-sample.jpg',
    imageDataUrl,
    imageWidth: 480,
    imageHeight: 600,
    updatedAt: new Date().toISOString(),
  };
}
