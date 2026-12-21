import { GLOBAL_CURRENCY_SYMBOLS } from '../../lib/currencies';

export type InvoiceTemplate = 'minimal' | 'executive' | 'compact';

export type InvoiceStatus = 'NONE' | 'DRAFT' | 'UNPAID' | 'PAID' | 'OVERDUE';

export type PaperSize = 'A4' | 'LETTER';

export type ZoomMode = 'fit' | '75' | '100';

export interface LineItem {
  id: string;
  description: string;
  qty: number;
  rate: number;
}

export interface InvoiceData {
  invoiceNumber: string;
  date: string;
  dueDate: string;
  currency: string;
  template: InvoiceTemplate;
  status: InvoiceStatus;
  paperSize: PaperSize;
  fromName: string;
  fromDetails: string;
  toName: string;
  toDetails: string;
  taxPercent: number;
  discountPercent: number;
  amountPaid: number;
  paymentUrl: string;
  notes: string;
  logoDataUrl: string;
  signatureDataUrl: string;
  signatureName: string;
  hideBranding: boolean;
  items: LineItem[];
}

export interface ClientProfile {
  id: string;
  name: string;
  email: string;
  address: string;
  taxId: string;
  notes: string;
  updatedAt: string;
}

export interface InvoiceTotals {
  subtotal: number;
  discountAmount: number;
  taxable: number;
  taxAmount: number;
  total: number;
  amountPaid: number;
  balanceDue: number;
}

export const CURRENCIES: Record<string, string> = GLOBAL_CURRENCY_SYMBOLS;

export const TEMPLATE_OPTIONS: ReadonlyArray<{
  value: InvoiceTemplate;
  label: string;
  summary: string;
}> = [
  { value: 'minimal', label: 'Minimal', summary: 'Swiss whitespace & hairline grid' },
  { value: 'executive', label: 'Executive', summary: 'Dark architectural header & summary cards' },
  { value: 'compact', label: 'Compact', summary: 'Dense tabular grid for multi-item billing' },
];

export const STATUS_OPTIONS: ReadonlyArray<{
  value: InvoiceStatus;
  label: string;
}> = [
  { value: 'NONE', label: 'None' },
  { value: 'DRAFT', label: 'Draft' },
  { value: 'UNPAID', label: 'Unpaid' },
  { value: 'PAID', label: 'Paid' },
  { value: 'OVERDUE', label: 'Overdue' },
];

export const PAPER_SIZE_OPTIONS: ReadonlyArray<{
  value: PaperSize;
  label: string;
}> = [
  { value: 'A4', label: 'A4' },
  { value: 'LETTER', label: 'Letter' },
];

export const ZOOM_OPTIONS: ReadonlyArray<{
  value: ZoomMode;
  label: string;
}> = [
  { value: 'fit', label: 'Fit' },
  { value: '75', label: '75%' },
  { value: '100', label: '100%' },
];

function formatDateIso(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function parseDateIsoUtc(value: string): number | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value.trim());
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (!Number.isFinite(year) || !Number.isFinite(month) || !Number.isFinite(day)) {
    return null;
  }
  return Date.UTC(year, month - 1, day);
}

function addDaysToTodayIso(days: number): string {
  const now = new Date();
  const target = new Date(now.getFullYear(), now.getMonth(), now.getDate() + days);
  return formatDateIso(target);
}

export function createInitialInvoiceData(): InvoiceData {
  return {
    invoiceNumber: 'INV-001',
    date: addDaysToTodayIso(0),
    dueDate: addDaysToTodayIso(14),
    currency: 'USD',
    template: 'minimal',
    status: 'NONE',
    paperSize: 'A4',
    fromName: 'Your Studio Name',
    fromDetails: 'studio@example.com\n123 Creative Ave, Suite 400',
    toName: 'Client Company',
    toDetails: 'billing@client.com\n456 Enterprise Way',
    taxPercent: 10,
    discountPercent: 0,
    amountPaid: 0,
    paymentUrl: '',
    notes: 'Thank you for your business. Payment is due within 14 days.',
    logoDataUrl: '',
    signatureDataUrl: '',
    signatureName: 'Authorized Signature',
    hideBranding: false,
    items: [{ id: '1', description: 'Design & Development Services', qty: 1, rate: 1200 }],
  };
}

export function createSampleInvoiceData(): InvoiceData {
  return {
    invoiceNumber: 'INV-2026-042',
    date: addDaysToTodayIso(0),
    dueDate: addDaysToTodayIso(14),
    currency: 'USD',
    template: 'minimal',
    status: 'UNPAID',
    paperSize: 'A4',
    fromName: 'Helvetia Industrial Design GmbH',
    fromDetails: 'billing@helvetia-design.ch\nLimmatquai 94, 8001 Zurich, Switzerland\nUID: CHE-418.209.314',
    toName: 'Nordic Systems AG',
    toDetails: 'accounts@nordicsystems.io\nBahnhofstrasse 42, 8001 Zurich\nVAT: CHE-204.991.870',
    taxPercent: 8.1,
    discountPercent: 5,
    amountPaid: 2500,
    paymentUrl: 'https://pay.helvetia-design.ch/inv/INV-2026-042',
    notes:
      'Wire transfer (IBAN: CH93 0076 2011 6238 5295 7) or scan the payment QR code.\nRetainer deposit has been credited against this statement. Balance due within 14 days.',
    logoDataUrl: '',
    signatureDataUrl: '',
    signatureName: 'Lukas Meyer, Principal',
    hideBranding: false,
    items: [
      {
        id: 'sample-1',
        description: 'Design System Architecture & Token Specification',
        qty: 1,
        rate: 3200,
      },
      {
        id: 'sample-2',
        description: 'Interactive Prototyping & Usability Audit (Hours)',
        qty: 18,
        rate: 165,
      },
      {
        id: 'sample-3',
        description: 'Production Component Engineering & QA (Hours)',
        qty: 24,
        rate: 180,
      },
      {
        id: 'sample-4',
        description: 'Print & Accessibility Compliance Verification',
        qty: 6,
        rate: 140,
      },
    ],
  };
}

export function incrementInvoiceNumber(current: string): string {
  const trimmed = current.trim();
  if (!trimmed) {
    return 'INV-002';
  }
  const match = /^(.*?)(\d+)$/.exec(trimmed);
  if (!match) {
    return `${trimmed}-2`;
  }
  const prefix = match[1];
  const digits = match[2];
  const incremented = String(Number(digits) + 1).padStart(digits.length, '0');
  return `${prefix}${incremented}`;
}

export function duplicateInvoiceData(prev: InvoiceData): InvoiceData {
  const issueUtc = parseDateIsoUtc(prev.date);
  const dueUtc = parseDateIsoUtc(prev.dueDate);
  const deltaDays =
    issueUtc !== null && dueUtc !== null
      ? Math.max(0, Math.round((dueUtc - issueUtc) / 86400000))
      : 14;

  const nextNumber = incrementInvoiceNumber(prev.invoiceNumber);

  return {
    ...prev,
    invoiceNumber: nextNumber,
    date: addDaysToTodayIso(0),
    dueDate: addDaysToTodayIso(deltaDays),
    amountPaid: 0,
    status: 'NONE',
    items: prev.items.map((item, idx) => ({
      ...item,
      id: typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
        ? crypto.randomUUID()
        : `dup-${Date.now()}-${idx}`,
    })),
  };
}

function isValidStatus(value: unknown): value is InvoiceStatus {
  return (
    value === 'NONE' ||
    value === 'DRAFT' ||
    value === 'UNPAID' ||
    value === 'PAID' ||
    value === 'OVERDUE'
  );
}

export function normalizeInvoiceData(raw: unknown): InvoiceData {
  const base = createInitialInvoiceData();
  if (!raw || typeof raw !== 'object') {
    return base;
  }
  const source = raw as Partial<InvoiceData>;
  const validTemplate: InvoiceTemplate =
    source.template === 'minimal' || source.template === 'executive' || source.template === 'compact'
      ? source.template
      : base.template;

  const validPaperSize: PaperSize =
    source.paperSize === 'LETTER' || source.paperSize === 'A4' ? source.paperSize : base.paperSize;

  const items =
    Array.isArray(source.items) && source.items.length > 0
      ? source.items.map((item, idx) => ({
          id: typeof item?.id === 'string' && item.id ? item.id : `item-${idx + 1}`,
          description: typeof item?.description === 'string' ? item.description : '',
          qty: Number.isFinite(Number(item?.qty)) ? Math.max(0, Number(item?.qty)) : 1,
          rate: Number.isFinite(Number(item?.rate)) ? Math.max(0, Number(item?.rate)) : 0,
        }))
      : base.items;

  return {
    invoiceNumber: typeof source.invoiceNumber === 'string' ? source.invoiceNumber : base.invoiceNumber,
    date: typeof source.date === 'string' ? source.date : base.date,
    dueDate: typeof source.dueDate === 'string' ? source.dueDate : base.dueDate,
    currency:
      typeof source.currency === 'string' && source.currency in CURRENCIES
        ? source.currency
        : base.currency,
    template: validTemplate,
    status: isValidStatus(source.status) ? source.status : base.status,
    paperSize: validPaperSize,
    fromName: typeof source.fromName === 'string' ? source.fromName : base.fromName,
    fromDetails: typeof source.fromDetails === 'string' ? source.fromDetails : base.fromDetails,
    toName: typeof source.toName === 'string' ? source.toName : base.toName,
    toDetails: typeof source.toDetails === 'string' ? source.toDetails : base.toDetails,
    taxPercent: Number.isFinite(Number(source.taxPercent))
      ? Math.max(0, Number(source.taxPercent))
      : base.taxPercent,
    discountPercent: Number.isFinite(Number(source.discountPercent))
      ? Math.max(0, Number(source.discountPercent))
      : base.discountPercent,
    amountPaid: Number.isFinite(Number(source.amountPaid))
      ? Math.max(0, Number(source.amountPaid))
      : base.amountPaid,
    paymentUrl: typeof source.paymentUrl === 'string' ? source.paymentUrl : base.paymentUrl,
    notes: typeof source.notes === 'string' ? source.notes : base.notes,
    logoDataUrl: typeof source.logoDataUrl === 'string' ? source.logoDataUrl : '',
    signatureDataUrl: typeof source.signatureDataUrl === 'string' ? source.signatureDataUrl : '',
    signatureName: typeof source.signatureName === 'string' ? source.signatureName : base.signatureName,
    hideBranding: Boolean(source.hideBranding),
    items,
  };
}

export function calculateInvoiceTotals(data: InvoiceData): InvoiceTotals {
  const subtotal = data.items.reduce((sum, item) => {
    const qty = Number.isFinite(item.qty) ? Math.max(0, item.qty) : 0;
    const rate = Number.isFinite(item.rate) ? Math.max(0, item.rate) : 0;
    return sum + qty * rate;
  }, 0);
  const discountPct = Number.isFinite(data.discountPercent) ? Math.max(0, data.discountPercent) : 0;
  const taxPct = Number.isFinite(data.taxPercent) ? Math.max(0, data.taxPercent) : 0;
  const discountAmount = subtotal * (discountPct / 100);
  const taxable = Math.max(0, subtotal - discountAmount);
  const taxAmount = taxable * (taxPct / 100);
  const total = taxable + taxAmount;
  const amountPaid = Number.isFinite(data.amountPaid) ? Math.max(0, data.amountPaid) : 0;
  const balanceDue = Math.max(0, total - amountPaid);
  return { subtotal, discountAmount, taxable, taxAmount, total, amountPaid, balanceDue };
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

export function formatClientToDetails(client: ClientProfile): string {
  const lines: string[] = [];
  if (client.email.trim()) lines.push(client.email.trim());
  if (client.address.trim()) lines.push(client.address.trim());
  if (client.taxId.trim()) lines.push(`Tax ID: ${client.taxId.trim()}`);
  if (client.notes.trim()) lines.push(client.notes.trim());
  return lines.join('\n');
}
