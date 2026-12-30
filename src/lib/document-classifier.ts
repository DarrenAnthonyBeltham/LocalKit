import {
  extractInvoiceMetadata,
  extractReceiptDate,
  parseMoneyToken,
  parseReceiptText,
} from '../tools/split-bills/receiptParser';
import type { CurrencyCode, ParsedReceiptData } from '../tools/split-bills/types';

export type TokenSemanticType =
  | 'currency_amount'
  | 'percentage'
  | 'email'
  | 'phone'
  | 'url'
  | 'date'
  | 'number_id'
  | 'checkbox_symbol'
  | 'symbol'
  | 'person_name'
  | 'company_name'
  | 'text';

export interface ClassifiedToken {
  raw: string;
  type: TokenSemanticType;
  numericValue?: number;
  checked?: boolean;
}

export type DocumentKind = 'invoice' | 'receipt' | 'form' | 'contract' | 'document';

export interface DocumentClassification {
  kind: DocumentKind;
  confidence: number;
  signals: string[];
}

export type FormFieldSemantic =
  | 'full_name'
  | 'first_name'
  | 'last_name'
  | 'email'
  | 'phone'
  | 'date'
  | 'dob'
  | 'address'
  | 'city'
  | 'postal_code'
  | 'country'
  | 'company'
  | 'job_title'
  | 'website'
  | 'id_number'
  | 'tax_id'
  | 'salary_amount'
  | 'signature'
  | 'photo'
  | 'checkbox'
  | 'notes'
  | 'text';

export interface InvoicePartyInfo {
  name: string;
  email: string;
  address: string;
}

export interface StructuredInvoiceData {
  documentKind: DocumentKind;
  invoiceNumber: string | null;
  issueDate: string | null;
  dueDate: string | null;
  currency: CurrencyCode;
  from: InvoicePartyInfo;
  to: InvoicePartyInfo;
  items: Array<{ description: string; qty: number; rate: number; total: number }>;
  subtotal: number | null;
  taxPercent: number | null;
  taxAmount: number;
  discountPercent: number | null;
  discountAmount: number;
  serviceAmount: number;
  total: number | null;
  notes: string;
  parsedReceipt: ParsedReceiptData;
}

const COMPANY_SUFFIX_PATTERN =
  /\b(?:inc\.?|llc|ltd\.?|limited|corp\.?|corporation|co\.?,?\s*ltd\.?|gmbh|ag|s\.?a\.?|s\.?r\.?l\.?|b\.?v\.?|n\.?v\.?|pty\.?\s*ltd\.?|pte\.?\s*ltd\.?|sdn\.?\s*bhd\.?|cv\.?|pt\.?|studio|studios|agency|labs?|technologies|solutions|consulting|digital|group|partners|enterprise|ventures|services|holdings|bank|hotel|cafe|restaurant|bakery|mart|store|shop)\b/i;

const EMAIL_PATTERN = /\b[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}\b/i;
const URL_PATTERN = /\b(?:https?:\/\/|www\.)[^\s,;<>()]+/i;
const PHONE_PATTERN = /^(?:\+?\d[\d\s().-]{6,18}\d)$/;
const PERCENT_PATTERN = /^(-?\d+(?:[.,]\d+)?)\s*%$/;
const CHECKBOX_UNCHECKED_PATTERN = /^(?:[☐□⬜◯○]|\[\s*\]|\(\s*\))$/;
const CHECKBOX_CHECKED_PATTERN = /^(?:[☑☒✓✔✗✘■●]|\[[xX✓✔]\]|\([xX✓✔]\))$/;
const SYMBOL_ONLY_PATTERN = /^[$€£¥￥₹฿₩₫₱₺%@#&*+×÷=:/\\\-_|~^•·.,;!?()[\]{}<>«»]+$/;
const DATE_TOKEN_PATTERN =
  /^(?:20\d{2}[./-]\d{1,2}[./-]\d{1,2}|\d{1,2}[./-]\d{1,2}[./-](?:19|20)?\d{2})$/;

export function classifyToken(raw: string): ClassifiedToken {
  const trimmed = raw.trim();
  if (!trimmed) return { raw, type: 'text' };

  if (CHECKBOX_CHECKED_PATTERN.test(trimmed)) {
    return { raw: trimmed, type: 'checkbox_symbol', checked: true };
  }
  if (CHECKBOX_UNCHECKED_PATTERN.test(trimmed)) {
    return { raw: trimmed, type: 'checkbox_symbol', checked: false };
  }
  if (SYMBOL_ONLY_PATTERN.test(trimmed)) {
    return { raw: trimmed, type: 'symbol' };
  }
  if (EMAIL_PATTERN.test(trimmed) && !/\s/.test(trimmed)) {
    return { raw: trimmed, type: 'email' };
  }
  if (URL_PATTERN.test(trimmed) && !/\s/.test(trimmed)) {
    return { raw: trimmed, type: 'url' };
  }
  if (DATE_TOKEN_PATTERN.test(trimmed)) {
    return { raw: trimmed, type: 'date' };
  }

  const pctMatch = PERCENT_PATTERN.exec(trimmed);
  if (pctMatch) {
    const val = Number(pctMatch[1].replace(',', '.'));
    return { raw: trimmed, type: 'percentage', numericValue: Number.isFinite(val) ? val : undefined };
  }

  const moneyVal = parseMoneyToken(trimmed, false);
  const looksCurrency =
    /[$€£¥￥₹฿₩₫₱₺]|\b(?:usd|eur|gbp|idr|rp|sgd|chf|aud|cad|jpy|myr|rm|thb|krw|vnd|php|inr|cny|hkd|twd|aed|sar|brl|mxn|pln)\b|[.,]\d{2}\b/i.test(
      trimmed
    );
  if (moneyVal !== null && looksCurrency) {
    return { raw: trimmed, type: 'currency_amount', numericValue: moneyVal };
  }

  if (PHONE_PATTERN.test(trimmed) && (trimmed.match(/\d/g) ?? []).length >= 7) {
    return { raw: trimmed, type: 'phone' };
  }

  if (/^(?:#|no\.?\s*)?[A-Z]{0,5}[-/]?\d{2,}[A-Z0-9/-]*$/i.test(trimmed) && /\d/.test(trimmed)) {
    return { raw: trimmed, type: 'number_id' };
  }

  if (COMPANY_SUFFIX_PATTERN.test(trimmed)) {
    return { raw: trimmed, type: 'company_name' };
  }

  if (
    /^[\p{Lu}][\p{Ll}'-]+(?:\s+[\p{Lu}][\p{Ll}.'-]+){1,3}$/u.test(trimmed) &&
    trimmed.length <= 42 &&
    !/\b(?:invoice|receipt|subtotal|total|balance|payment|street|avenue|road|summary|section|application|form|agreement)\b/i.test(
      trimmed
    )
  ) {
    return { raw: trimmed, type: 'person_name' };
  }

  return { raw: trimmed, type: 'text' };
}

export function classifyDocumentKind(rawText: string): DocumentClassification {
  const text = rawText.trim();
  if (!text) return { kind: 'document', confidence: 0, signals: [] };

  const scores: Record<DocumentKind, number> = {
    invoice: 0,
    receipt: 0,
    form: 0,
    contract: 0,
    document: 5,
  };
  const signals: string[] = [];

  if (/\b(?:invoice(?:\s*#|(?:\s*no\.?)|\s*number)?|bill\s*to|billed\s*to|invoice\s*to|due\s*date|payment\s*terms|net\s*\d{1,2}|iban|swift|faktur|rechnung|facture)\b/i.test(text)) {
    scores.invoice += 35;
    signals.push('invoice-headers');
  }
  if (/\b(?:unit\s*price|rate|qty|quantity|amount\s*due|balance\s*due)\b/i.test(text)) {
    scores.invoice += 18;
    scores.receipt += 8;
  }

  if (/\b(?:cashier|kasir|table|meja|tisch|dine\s*in|take\s*away|qris|change|kembalian|thank\s*you|receipt|struk|pos|terminal|merchant\s*copy)\b/i.test(text)) {
    scores.receipt += 35;
    signals.push('pos-receipt-markers');
  }
  if (/\b(?:sub\s*total|grand\s*total|service\s*charge|tip|gratuity|pb\s*1|ppn|tax)\b/i.test(text)) {
    scores.receipt += 16;
    scores.invoice += 12;
  }

  const formBlankHits = (text.match(/_{4,}|\.{5,}|-{5,}|[☐□☑]|\[[ xX]?\]/g) ?? []).length;
  if (formBlankHits >= 2) {
    scores.form += Math.min(45, 18 + formBlankHits * 5);
    signals.push('form-blanks-or-checkboxes');
  }
  if (/\b(?:application\s*form|applicant|date\s*of\s*birth|signature|sign\s*here|please\s*print|check\s*all\s*that\s*apply|full\s*name\s*:|first\s*name\s*:|emergency\s*contact|passport\s*photo)\b/i.test(text)) {
    scores.form += 32;
    signals.push('form-field-labels');
  }

  if (/\b(?:hereby|whereas|indemnif(?:y|ication)|confidential(?:ity)?|non-?compete|governing\s*law|arbitration|termination|intellectual\s*property|lessor|lessee|landlord|tenant|security\s*deposit)\b/i.test(text)) {
    scores.contract += 40;
    signals.push('legal-clause-language');
  }

  let bestKind: DocumentKind = 'document';
  let bestScore = scores.document;
  for (const kind of ['invoice', 'receipt', 'form', 'contract'] as const) {
    if (scores[kind] > bestScore) {
      bestScore = scores[kind];
      bestKind = kind;
    }
  }

  return {
    kind: bestKind,
    confidence: Math.min(100, Math.round(bestScore * 1.4)),
    signals,
  };
}

export function classifyFormFieldSemantic(rawLabel: string): FormFieldSemantic {
  const q = rawLabel
    .toLowerCase()
    .replace(/[_*:#()[\]]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  if (!q) return 'text';

  if (/\b(?:photo|picture|portrait|headshot|passport\s*photo|pas\s*foto|3\s*[x×]\s*4|4\s*[x×]\s*6|2\s*[x×]\s*2)\b/.test(q)) {
    return 'photo';
  }
  if (/\b(?:signature|sign\s*here|signed\s*by|authorized\s*sign|applicant\s*sign|tanda\s*tangan)\b/.test(q)) {
    return 'signature';
  }
  if (/\b(?:e-?mail|email\s*address)\b/.test(q)) {
    return 'email';
  }
  if (/\b(?:phone|mobile|cell|telephone|tel\.?|whatsapp|contact\s*no|contact\s*number|fax)\b/.test(q)) {
    return 'phone';
  }
  if (/\b(?:date\s*of\s*birth|birth\s*date|birthday|dob|born\s*on)\b/.test(q)) {
    return 'dob';
  }
  if (/\b(?:first\s*name|given\s*name|forename)\b/.test(q)) {
    return 'first_name';
  }
  if (/\b(?:last\s*name|surname|family\s*name)\b/.test(q)) {
    return 'last_name';
  }
  if (
    /\b(?:full\s*name|applicant\s*name|candidate\s*name|employee\s*name|print\s*name|printed\s*name|your\s*name|legal\s*name|contact\s*name)\b/.test(
      q
    ) ||
    q === 'name'
  ) {
    return 'full_name';
  }
  if (/\b(?:portfolio|linkedin|github|website|web\s*site|homepage|url|personal\s*site)\b/.test(q)) {
    return 'website';
  }
  if (/\b(?:zip|postal|postcode|post\s*code)\b/.test(q)) {
    return 'postal_code';
  }
  if (/\b(?:country|nationality|citizenship)\b/.test(q)) {
    return 'country';
  }
  if (/\b(?:city|town|state|province|municipality)\b/.test(q)) {
    return 'city';
  }
  if (/\b(?:address|street|residence|location|domicile|mailing\s*address)\b/.test(q)) {
    return 'address';
  }
  if (/\b(?:company|employer|organization|organisation|business\s*name|firm|institution|school|university)\b/.test(q)) {
    return 'company';
  }
  if (/\b(?:position|role|job\s*title|title|occupation|designation|applying\s*for|department)\b/.test(q)) {
    return 'job_title';
  }
  if (/\b(?:tax\s*id|tin|ssn|ein|vat\s*no|npwp|abn|gstin|nik)\b/.test(q)) {
    return 'tax_id';
  }
  if (/\b(?:passport\s*no|passport\s*number|id\s*no|id\s*number|license\s*no|driver|student\s*id|employee\s*id|national\s*id)\b/.test(q)) {
    return 'id_number';
  }
  if (/\b(?:salary|compensation|expected\s*pay|hourly\s*rate|wage|income|amount)\b/.test(q)) {
    return 'salary_amount';
  }
  if (/\b(?:date|signed\s*date|today|start\s*date|available\s*date|effective\s*date)\b/.test(q)) {
    return 'date';
  }
  if (/\b(?:notes|comments|remarks|summary|bio|cover|description|reason|explain|additional\s*info)\b/.test(q)) {
    return 'notes';
  }

  return 'text';
}

function addDaysToIso(isoDate: string, days: number): string | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(isoDate);
  if (!m) return null;
  const d = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]) + days);
  if (!Number.isFinite(d.getTime())) return null;
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function isPartyStopLine(line: string): boolean {
  const t = line.trim();
  if (!t) return true;
  if (
    /^(?:description|item|service|qty|quantity|rate|unit\s*price|price|amount|subtotal|sub\s*total|tax|vat|gst|ppn|discount|total|grand\s*total|balance\s*due|notes?|terms?|payment\s*instructions?|bank\s*details?)\b/i.test(
      t
    )
  ) {
    return true;
  }
  if (/^(?:invoice|inv\.?)\s*(?:no\.?|number|#|date)\b/i.test(t)) return true;
  if (/^(?:due\s*date|issue\s*date|payment\s*terms|po\s*number)\b/i.test(t)) return true;
  return false;
}

function parsePartyBlock(lines: string[]): InvoicePartyInfo {
  let name = '';
  let email = '';
  const addressLines: string[] = [];

  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line) continue;

    const emailMatch = EMAIL_PATTERN.exec(line);
    if (emailMatch) {
      if (!email) email = emailMatch[0];
      const remainder = line
        .replace(emailMatch[0], '')
        .replace(/\b(?:email|e-mail)\s*[:|-]?/i, '')
        .replace(/^[\s•|,/-]+|[\s•|,/-]+$/g, '')
        .trim();
      if (!remainder) continue;
      if (!name) {
        name = remainder;
      } else {
        addressLines.push(remainder);
      }
      continue;
    }

    if (!name && !/^\d{3,}/.test(line) && !PHONE_PATTERN.test(line)) {
      name = line.replace(/^(?:attn|attention|c\/o)\s*[:.-]?\s*/i, '').trim();
    } else {
      addressLines.push(line);
    }
  }

  return {
    name: name.slice(0, 80),
    email: email.slice(0, 80),
    address: addressLines.slice(0, 4).join('\n').slice(0, 220),
  };
}

function splitRowColumns(line: string): string[] {
  return line
    .split(/\s{3,}|\t+/)
    .map((part) => part.trim())
    .filter(Boolean);
}

export function parseStructuredInvoice(rawText: string): StructuredInvoiceData {
  const docClass = classifyDocumentKind(rawText);
  const parsedReceipt = parseReceiptText(rawText);
  const meta = extractInvoiceMetadata(rawText);

  const rawLines = rawText
    .split(/\r?\n/)
    .map((line) => line.replace(/\s+$/, ''))
    .filter((line) => line.trim().length > 0);

  const fromLines: string[] = [];
  const toLines: string[] = [];
  const noteLines: string[] = [];

  const FROM_ANCHOR = /^(?:from|bill\s*from|billed\s*from|issued\s*by|seller|vendor|supplier|provider)\s*[:.-]?\s*(.*)$/i;
  const TO_ANCHOR = /^(?:bill\s*to|billed\s*to|invoice\s*to|sold\s*to|ship\s*to|client|customer|recipient|for|to)\s*[:.-]?\s*(.*)$/i;
  const NOTE_ANCHOR = /^(?:notes?|payment\s*(?:details|info|instructions?|terms?)|bank(?:\s*details|\s*transfer)?|wire\s*details|remit\s*to|iban|swift|bic|account\s*(?:no|number|name)|terms?\s*(?:&|and)\s*conditions?)\s*[:.-]?\s*(.*)$/i;

  let activeSection: 'none' | 'from' | 'to' | 'dual' | 'notes' = 'none';
  let dualLeftIsFrom = true;

  for (let i = 0; i < rawLines.length; i += 1) {
    const line = rawLines[i];
    const trimmed = line.trim();
    const cols = splitRowColumns(line);

    if (cols.length >= 2) {
      const leftFrom = FROM_ANCHOR.exec(cols[0]);
      const rightTo = TO_ANCHOR.exec(cols[1]);
      const leftTo = TO_ANCHOR.exec(cols[0]);
      const rightFrom = FROM_ANCHOR.exec(cols[1]);
      if (leftFrom && rightTo) {
        activeSection = 'dual';
        dualLeftIsFrom = true;
        if (leftFrom[1].trim()) fromLines.push(leftFrom[1].trim());
        if (rightTo[1].trim()) toLines.push(rightTo[1].trim());
        continue;
      }
      if (leftTo && rightFrom) {
        activeSection = 'dual';
        dualLeftIsFrom = false;
        if (leftTo[1].trim()) toLines.push(leftTo[1].trim());
        if (rightFrom[1].trim()) fromLines.push(rightFrom[1].trim());
        continue;
      }
    }

    const fromMatch = FROM_ANCHOR.exec(trimmed);
    if (fromMatch && !/\b(?:from\s+\d|date\s+from)\b/i.test(trimmed)) {
      activeSection = 'from';
      if (fromMatch[1].trim()) fromLines.push(fromMatch[1].trim());
      continue;
    }

    const toMatch = TO_ANCHOR.exec(trimmed);
    if (toMatch && !/^to\s+pay\b/i.test(trimmed) && !/^for\s+\d/i.test(trimmed)) {
      activeSection = 'to';
      if (toMatch[1].trim()) toLines.push(toMatch[1].trim());
      continue;
    }

    const noteMatch = NOTE_ANCHOR.exec(trimmed);
    if (noteMatch) {
      activeSection = 'notes';
      if (noteMatch[1].trim()) {
        noteLines.push(trimmed);
      }
      continue;
    }

    if (activeSection === 'dual') {
      if (isPartyStopLine(trimmed) || (fromLines.length >= 5 && toLines.length >= 5)) {
        activeSection = 'none';
      } else if (cols.length >= 2) {
        const left = cols[0];
        const right = cols[1];
        if (!isPartyStopLine(left)) {
          (dualLeftIsFrom ? fromLines : toLines).push(left);
        }
        if (!isPartyStopLine(right)) {
          (dualLeftIsFrom ? toLines : fromLines).push(right);
        }
        continue;
      } else if (cols.length === 1 && !isPartyStopLine(cols[0])) {
        if (fromLines.length <= toLines.length) {
          fromLines.push(cols[0]);
        } else {
          toLines.push(cols[0]);
        }
        continue;
      }
    } else if (activeSection === 'from') {
      if (isPartyStopLine(trimmed) || fromLines.length >= 5) {
        activeSection = 'none';
      } else {
        fromLines.push(cols[0] ?? trimmed);
        continue;
      }
    } else if (activeSection === 'to') {
      if (isPartyStopLine(trimmed) || toLines.length >= 5) {
        activeSection = 'none';
      } else {
        toLines.push(cols[0] ?? trimmed);
        continue;
      }
    } else if (activeSection === 'notes') {
      if (noteLines.length < 6 && !/^(?:page\s+\d+\s+of\s+\d+)$/i.test(trimmed)) {
        noteLines.push(trimmed);
      }
    }
  }

  const fromParty = parsePartyBlock(fromLines);
  const toParty = parsePartyBlock(toLines);

  if (!fromParty.name && parsedReceipt.title && parsedReceipt.title !== 'Scanned Receipt') {
    if (docClass.kind === 'invoice' || toParty.name) {
      fromParty.name = parsedReceipt.title;
    } else {
      toParty.name = parsedReceipt.title;
    }
  }

  if (!fromParty.email) {
    for (const line of rawLines.slice(0, 10)) {
      const m = EMAIL_PATTERN.exec(line);
      if (m && m[0].toLowerCase() !== toParty.email.toLowerCase()) {
        fromParty.email = m[0];
        break;
      }
    }
  }

  const issueDate = meta.issueDate || extractReceiptDate(rawText);
  let dueDate = meta.dueDate;
  if (!dueDate && issueDate) {
    const netMatch = rawText.match(/\b(?:net\s*-?\s*(\d{1,3})|due\s*(?:in|within)\s*(\d{1,3})\s*days?)\b/i);
    const netDays = netMatch ? Number(netMatch[1] || netMatch[2]) : 0;
    if (netDays > 0 && netDays <= 180) {
      dueDate = addDaysToIso(issueDate, netDays);
    }
  }

  let explicitTaxPercent: number | null = null;
  const taxPctMatch = rawText.match(
    /(?:\b(?:tax|vat|gst|ppn|mwst|tva|iva|sst|hst|sales\s*tax)\b|消費税|부가세)[^%\n]{0,20}?(\d{1,2}(?:[.,]\d{1,2})?)\s*%/i
  );
  if (taxPctMatch) {
    const val = Number(taxPctMatch[1].replace(',', '.'));
    if (Number.isFinite(val) && val > 0 && val <= 45) {
      explicitTaxPercent = val;
    }
  }

  let explicitDiscountPercent: number | null = null;
  const discPctMatch = rawText.match(
    /\b(?:discount|disc\.?|rabatt|remise|diskon)\b[^%\n]{0,16}?(\d{1,2}(?:[.,]\d{1,2})?)\s*%/i
  );
  if (discPctMatch) {
    const val = Number(discPctMatch[1].replace(',', '.'));
    if (Number.isFinite(val) && val > 0 && val <= 90) {
      explicitDiscountPercent = val;
    }
  }

  const items = parsedReceipt.items.map((item) => {
    const qty = Math.max(1, item.quantity || 1);
    const rate = Math.round((item.price / qty) * 100) / 100;
    return {
      description: item.name,
      qty,
      rate,
      total: item.price,
    };
  });

  const itemsSubtotal = items.reduce((sum, item) => sum + item.total, 0);
  const taxPercent =
    explicitTaxPercent !== null
      ? explicitTaxPercent
      : parsedReceipt.taxAmount > 0 && itemsSubtotal > 0
        ? Math.round((parsedReceipt.taxAmount / itemsSubtotal) * 1000) / 10
        : null;
  const discountPercent =
    explicitDiscountPercent !== null
      ? explicitDiscountPercent
      : parsedReceipt.discountAmount > 0 && itemsSubtotal > 0
        ? Math.round((parsedReceipt.discountAmount / itemsSubtotal) * 1000) / 10
        : null;

  const extraNotes: string[] = [...noteLines];
  if (parsedReceipt.serviceAmount > 0) {
    extraNotes.push(`Service charge from scan: ${parsedReceipt.serviceAmount}`);
  }

  return {
    documentKind: docClass.kind,
    invoiceNumber: meta.invoiceNumber,
    issueDate,
    dueDate,
    currency: parsedReceipt.currency,
    from: fromParty,
    to: toParty,
    items,
    subtotal: parsedReceipt.subtotal,
    taxPercent,
    taxAmount: parsedReceipt.taxAmount,
    discountPercent,
    discountAmount: parsedReceipt.discountAmount,
    serviceAmount: parsedReceipt.serviceAmount,
    total: parsedReceipt.total,
    notes: extraNotes.join('\n').trim(),
    parsedReceipt,
  };
}
