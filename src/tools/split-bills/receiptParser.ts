import {
  formatCurrencyAmount,
  roundCurrencyAmount,
} from '../../lib/currencies';
import type { CurrencyCode, ParsedReceiptData } from './types';

const CURRENCY_TOKEN_PATTERN =
  /(?:[RBKNH]?[pP](?=[0-9zZoOIl|SBgqYD.,])|\brp\b|\bidr\b|\bchf\b|\bfr\.?\b|\busd\b|\bsgd\b|\baud\b|\bcad\b|\beur\b|\bgbp\b|\bjpy\b|\brm\b|s\$|a\$|ca\$|[$€£¥])/gi;

const CONVERSION_LINE_PATTERN =
  /\b(?:entspricht|equivalent|approx\.?|converted\s+to|in\s+euro|in\s+eur|in\s+usd|wechselkurs|exchange\s+rate)\b/i;

const TAX_INCLUSIVE_PATTERN =
  /\b(?:incl\.?|inkl\.?|included|includes|including|ttc|termasuk|gst\s*incl|vat\s*incl|tax\s*incl)\b/i;

const SUMMARY_TOTAL_PATTERN =
  /\b(?:grand\s*total|total\s*due|amount\s*due|balance\s*due|net\s*total|total\s*bayar|total|lotal|fotal|lot\s*al|fatal|tota1|summe|gesamt(?:betrag)?|zu\s*zahlen|montant|totale|jumlah|tagihan)\b/i;

const SUMMARY_SUBTOTAL_PATTERN =
  /(?:sub|sui|svb)\s*-?\s*t[o0]ta[l1|]|\b(?:zwischensumme|sous\s*-?\s*total|subtotale)\b/i;

const SUMMARY_TAX_PATTERN =
  /\b(?:tax|1ax|lax|sales\s*tax|pb\s*1|ppn|pajak|vat|gst|hst|pst|sst|mwst|must|tva|iva|btw|mva)\b/i;

const SUMMARY_SERVICE_PATTERN =
  /\b(?:service(?:\s*charge)?|svc|srv|bedienung|coperto|layanan)\b/i;

const SUMMARY_TIP_PATTERN = /\b(?:tip|gratuity|trinkgeld|pourboire)\b/i;

const SUMMARY_DISCOUNT_PATTERN =
  /\b(?:discount|disc|voucher|promo|coupon|rabatt|remise|diskon|less)\b/i;

export function roundAmount(value: number, currency: CurrencyCode): number {
  return roundCurrencyAmount(value, currency);
}

export function formatCurrency(amount: number, currency: CurrencyCode): string {
  return formatCurrencyAmount(amount, currency);
}

function repairNumericChars(token: string): string {
  return token
    .replace(/^([B])(?=\d)/, '')
    .replace(/[OoD]/g, '0')
    .replace(/[Il|]/g, '1')
    .replace(/[zZ]/g, '2')
    .replace(/[S]/g, '5')
    .replace(/[B]/g, '8')
    .replace(/[gqY]/g, '9');
}

export function parseMoneyToken(raw: string, allowOcrRepair = false): number | null {
  let cleaned = raw
    .replace(CURRENCY_TOKEN_PATTERN, '')
    .replace(/['’`]/g, '')
    .replace(/\s+/g, '')
    .replace(/[.,:;|\]]+$/, '')
    .trim();

  if (allowOcrRepair) {
    cleaned = repairNumericChars(cleaned);
  } else {
    cleaned = cleaned.replace(/(?<=\d)[Oo](?=\d|[.,])/g, '0').replace(/(?<=[.,])[Oo](?=\d)/g, '0');
  }
  cleaned = cleaned.replace(/^-?\./, '').trim();

  if (!cleaned || !/\d/.test(cleaned)) return null;

  const isNegative = cleaned.startsWith('(') || cleaned.startsWith('-');
  const unsigned = cleaned.replace(/[()-]/g, '');
  if (!/^\d[\d.,]*$/.test(unsigned)) return null;

  const decimalMatch = unsigned.match(/^([\d.,]+)[.,](\d{2})$/);
  let numeric = NaN;

  if (decimalMatch && !/\.\d{3}$/.test(unsigned)) {
    const intPart = decimalMatch[1].replace(/[.,]/g, '');
    const fracPart = decimalMatch[2];
    numeric = Number(`${intPart}.${fracPart}`);
  } else {
    numeric = Number(unsigned.replace(/[.,]/g, ''));
  }

  if (!Number.isFinite(numeric)) return null;
  return isNegative ? -numeric : numeric;
}

function normalizeReceiptLine(line: string): string {
  return line
    .replace(/[|_=~]{3,}/g, ' ')
    .replace(/[°*]+(?=\s*[x×X@])/g, '')
    .replace(/[°.,:;|\s]+$/, '')
    .replace(/^[-*•|£¥§"'“”‘’\s]+/, '')
    .replace(/\\(?=(?:[RBKNH]?[pP]|idr|chf|eur|usd|gbp|sgd|aud|cad|s\$|a\$|ca\$|[$€£¥]))/gi, '')
    .replace(/\b(\d{1,3})\s*[xX×]\s*(?=[RBKNH]?[pP]|idr|chf|eur|usd|gbp|sgd|aud|cad|s\$|a\$|ca\$|[$€£¥]|\d)/g, '$1 X ')
    .replace(/\s+/g, ' ')
    .replace(/(\d)\s*[.,]\s+(\d{2,3}\b)/g, '$1.$2')
    .replace(/((?:[RBKNH]?[pP]|idr|s\$|[$€£¥])\s*\d{1,3})\s+(\d{3})\b/gi, '$1.$2')
    .replace(
      /((?:chf|eur|usd|gbp|sgd|aud|cad|s\$|a\$|ca\$|[$€£¥]|total|summe|gesamt|montant|totale|subtotal)[:\s]+\d{1,5})\s+(\d{2})(?=\s*(?:chf|eur|usd|gbp|sgd|aud|cad|[$€£¥]|$))/gi,
      '$1.$2'
    )
    .replace(/(\b(?:[RBKNH]?[pP]|[$€£¥]|S\$)\s*\d[\d.,]*)\s+(\d\.\d{3})$/, '$1$2')
    .trim();
}

function detectCurrency(
  lines: string[],
  rawText: string,
  detectedAmounts: number[]
): CurrencyCode {
  const scores: Record<CurrencyCode, number> = {
    USD: 0,
    IDR: 0,
    EUR: 0,
    GBP: 0,
    SGD: 0,
    JPY: 0,
    CHF: 0,
    AUD: 0,
    CAD: 0,
  };

  for (const line of lines) {
    if (CONVERSION_LINE_PATTERN.test(line)) continue;
    const isTotalLine = SUMMARY_TOTAL_PATTERN.test(line) || SUMMARY_SUBTOTAL_PATTERN.test(line);
    const weight = isTotalLine ? 3 : 1;

    if (/\b(?:rp|idr)\b|rp\s*\d/i.test(line)) scores.IDR += weight;
    if (/\bchf\b|\bsfr\b/i.test(line)) scores.CHF += weight;
    if (/\bs\$|\bsgd\b/i.test(line)) scores.SGD += weight;
    if (/\ba\$|\baud\b/i.test(line)) scores.AUD += weight;
    if (/\bca\$|\bcad\b/i.test(line)) scores.CAD += weight;
    if (/€|\beur\b/i.test(line)) scores.EUR += weight;
    if (/£|\bgbp\b/i.test(line)) scores.GBP += weight;
    if (/¥|\bjpy\b/i.test(line)) scores.JPY += weight;
    if (/(?<![a-zA-Z])\$|\busd\b/i.test(line)) scores.USD += weight;
  }

  let bestCode: CurrencyCode | null = null;
  let bestScore = 0;
  for (const code of Object.keys(scores) as CurrencyCode[]) {
    if (scores[code] > bestScore) {
      bestScore = scores[code];
      bestCode = code;
    }
  }
  if (bestCode) return bestCode;

  if (/\b(?:mwst|chf)\b/i.test(rawText)) return 'CHF';
  const maxVal = detectedAmounts.length > 0 ? Math.max(...detectedAmounts) : 0;
  if (maxVal >= 5000) return 'IDR';
  return 'USD';
}

function extractTrailingAmount(
  line: string
): { label: string; amount: number; rawAmount: string } | null {
  const match = line.match(
    /^(.*?)[\s:]+(-?\s*(?:[RBKNH]?[pP]|idr|chf|eur|usd|gbp|sgd|aud|cad|s\$|a\$|ca\$|[$€£¥])?\s*\(?[\dB][\d.,'’oOIl|zZSBgqYD]*\)?)\s*(?:chf|eur|usd|gbp|sgd|aud|cad|[$€£¥])?$/i
  );
  if (!match) return null;

  const label = match[1].replace(/[:.\-\]]+$/, '').trim();
  const rawToken = match[2].trim();
  const hasCurrencyOrDecimal =
    /(?:[RBKNH]?[pP]|idr|chf|eur|usd|gbp|sgd|aud|cad|s\$|a\$|ca\$|[$€£¥]|[.,]\d{2,3})/i.test(
      rawToken
    );
  const amount = parseMoneyToken(rawToken, hasCurrencyOrDecimal);
  if (!label || amount === null) return null;
  return { label, amount, rawAmount: rawToken };
}

function parseQtyPriceTotalLine(
  line: string
): { quantity: number; unitPrice: number | null; totalPrice: number } | null {
  const cleaned = line
    .replace(/^[-*•#(\\/\[\s]+/, '')
    .replace(/^[C(]+(?=\d+\s*[x×*])/i, '')
    .trim();

  const strictMatch = cleaned.match(
    /^(?:\d{1,2}\s+)?(\d{1,3}|[TI1l][xX]?)\s+(?:[x×*@]\s*)?((?:[RBKNH]?[pP]|idr|chf|eur|usd|gbp|sgd|aud|cad|s\$|a\$|ca\$|[$€£¥])?[^\s]+)\s+((?:[RBKNH]?[pP]|idr|chf|eur|usd|gbp|sgd|aud|cad|s\$|a\$|ca\$|[$€£¥])?[^\s]+)$/i
  );

  let rawQtyStr: string | null = null;
  let unitToken: string | null = null;
  let totalToken: string | null = null;

  if (
    strictMatch &&
    !(/^[a-zA-Z]{2,}$/.test(strictMatch[2]) && !/^(?:[RBKNH]?p|idr|chf|eur|usd|gbp|sgd|aud|cad)/i.test(strictMatch[2]))
  ) {
    rawQtyStr = strictMatch[1];
    unitToken = strictMatch[2];
    totalToken = strictMatch[3];
  } else {
    const twoCurrencyMatch = cleaned.match(
      /^(.{0,16}?)\s+((?:[RBKNH]?[pP]|idr|chf|eur|usd|gbp|sgd|aud|cad|s\$|a\$|ca\$|[$€£¥])[\d.,'’oOIl|zZSBgqYD]+)\s+((?:[RBKNH]?[pP]|idr|chf|eur|usd|gbp|sgd|aud|cad|s\$|a\$|ca\$|[$€£¥])[\d.,'’oOIl|zZSBgqYD]+)$/i
    );
    if (twoCurrencyMatch) {
      const prefixQty = twoCurrencyMatch[1].match(/(\d{1,2})\s*[xX×*@]?\s*$/);
      rawQtyStr = prefixQty ? prefixQty[1] : null;
      unitToken = twoCurrencyMatch[2];
      totalToken = twoCurrencyMatch[3];
    }
  }

  if (!unitToken || !totalToken) return null;

  const unitPrice = parseMoneyToken(unitToken, true);
  let totalPrice = parseMoneyToken(totalToken, true);

  if (totalPrice === null || totalPrice <= 0) return null;
  if (
    unitPrice === null &&
    !/(?:[RBKNH]?[pP]|idr|chf|eur|usd|gbp|sgd|aud|cad|[$€£¥]|[.,]\d{2,3})/i.test(unitToken)
  ) {
    return null;
  }

  let quantity = rawQtyStr
    ? Math.max(1, Number(rawQtyStr.replace(/^[TI]/i, '1').replace(/[xX]/g, '')) || 1)
    : 1;

  if (unitPrice !== null && unitPrice > 0) {
    if (totalPrice >= unitPrice) {
      const ratio = totalPrice / unitPrice;
      const nearestInt = Math.round(ratio);
      if (nearestInt >= 1 && nearestInt <= 99 && Math.abs(ratio - nearestInt) <= 0.06) {
        quantity = nearestInt;
        if (
          Math.abs(nearestInt * unitPrice - totalPrice) > 0 &&
          unitPrice % 100 === 0 &&
          totalPrice % 100 !== 0
        ) {
          totalPrice = nearestInt * unitPrice;
        }
      }
    } else if (
      quantity > 1 &&
      Math.abs(quantity * unitPrice - totalPrice) / Math.max(1, quantity * unitPrice) > 0.25
    ) {
      totalPrice = quantity * unitPrice;
    }
  }

  return { quantity, unitPrice, totalPrice };
}

function isHeaderOrNoiseLine(line: string): boolean {
  const lower = line.toLowerCase();
  if (line.length < 2) return true;
  if (/^\[[*xX ]\]/.test(line)) return true;
  if (/^\d{4,}$/.test(line.replace(/[\s/-]/g, ''))) return true;
  if (/\b\d{1,2}:\d{2}(?::\d{2})?\b/.test(lower)) return true;
  if (/\b\d{1,2}[./-]\d{1,2}[./-]\d{2,4}\b/.test(lower)) return true;
  if (
    /\b(?:order|table|tisch|rech\.?\s*nr|invoice|receipt|cashier|server|served\s*by|bediente|date|time|change|cash|debit|credit|visa|mastercard|amex|payment|paid|balance|thank\s*you|welcome|powered\s*by|tel\.?|phone|fax\.?|e-?mail|www\.|http|street|st\.|ave\.|suite|subtotal\s*items|qty|unit\s*price|meja|nomor|pesanan|nama|dine\s*in|take\s*away|qris|tunai|kembalian|mwst\.?\s*nr|steuer|vat\s*no|uid|npwp|abn|familie)\b/i.test(
      lower
    )
  ) {
    return true;
  }
  return false;
}

function stripTrailingUnitPriceAndCurrency(
  raw: string
): { cleaned: string; unitPrice: number | null } {
  const withoutTrailingCurrency = raw
    .replace(/\s+(?:chf|eur|usd|gbp|sgd|aud|cad|idr|rp|jpy|s\$|a\$|ca\$|[$€£¥])$/i, '')
    .trim();

  const unitMatch = withoutTrailingCurrency.match(
    /^(.*?)\s+(?:[àaáä@&x×]|ea(?:ch)?)\s*(?:chf|eur|usd|gbp|sgd|aud|cad|idr|rp|s\$|a\$|ca\$|[$€£¥])?\s*(\d[\d.,'’]*)(?:\s+(?:chf|eur|usd|gbp|sgd|aud|cad|idr|rp|[$€£¥]))?$/i
  );
  if (unitMatch && unitMatch[1].trim().length >= 2) {
    return {
      cleaned: unitMatch[1].trim(),
      unitPrice: parseMoneyToken(unitMatch[2], false),
    };
  }

  const inlineCurrencyUnit = withoutTrailingCurrency.match(
    /^(.*?)\s+(?:chf|eur|usd|gbp|sgd|aud|cad|idr|rp|s\$|a\$|ca\$|[$€£¥])\s*(\d[\d.,'’]*)$/i
  );
  if (inlineCurrencyUnit && inlineCurrencyUnit[1].trim().length >= 2) {
    return {
      cleaned: inlineCurrencyUnit[1].trim(),
      unitPrice: parseMoneyToken(inlineCurrencyUnit[2], false),
    };
  }

  return { cleaned: withoutTrailingCurrency, unitPrice: null };
}

function cleanDishName(raw: string): string {
  let cleaned = raw
    .replace(/^(?:[0-9]{1,2}|[£¥§|©°®•*+~:;,.]{1,2})\s+(?=[A-Za-z])/, '')
    .replace(/\s+(?:chf|eur|usd|gbp|sgd|aud|cad|idr|rp|jpy)$/i, '')
    .replace(/\s+[A-Za-z|]{1,2}$/, '')
    .replace(/^[\[|_.\s]+/, '')
    .trim();

  if (!cleaned.includes(')')) {
    cleaned = cleaned.replace(/^\((?=[a-z]{2,})/i, 'C');
  }

  return cleaned.trim().slice(0, 64);
}

function isValidDishName(name: string): boolean {
  if (!name || name.length < 3) return false;
  if (/^(?:[RBKNH]?[pP]|idr|usd|sgd|eur|gbp|jpy|chf|aud|cad)\s*[\d.,oOIl]+$/i.test(name)) {
    return false;
  }
  if (parseMoneyToken(name, false) !== null) return false;
  return /[a-zA-Z]{3,}/.test(name);
}

const MONTH_MAP: Record<string, number> = {
  jan: 1,
  january: 1,
  feb: 2,
  february: 2,
  mar: 3,
  march: 3,
  apr: 4,
  april: 4,
  may: 5,
  mei: 5,
  jun: 6,
  june: 6,
  jul: 7,
  july: 7,
  aug: 8,
  august: 8,
  agustus: 8,
  sep: 9,
  sept: 9,
  september: 9,
  oct: 10,
  october: 10,
  okt: 10,
  oktober: 10,
  nov: 11,
  november: 11,
  dec: 12,
  december: 12,
  des: 12,
  desember: 12,
};

export function extractReceiptDate(rawText: string): string | null {
  const isoMatch = rawText.match(/\b(20\d{2})[./-](\d{1,2})[./-](\d{1,2})\b/);
  if (isoMatch) {
    const [, y, m, d] = isoMatch;
    return `${y}-${m.padStart(2, '0')}-${d.padStart(2, '0')}`;
  }
  const dmyMatch = rawText.match(/\b(\d{1,2})[./-](\d{1,2})[./-](20\d{2})\b/);
  if (dmyMatch) {
    const [, a, b, y] = dmyMatch;
    const first = Number(a);
    const second = Number(b);
    if (first >= 1 && first <= 31 && second >= 1 && second <= 12) {
      return `${y}-${String(second).padStart(2, '0')}-${String(first).padStart(2, '0')}`;
    }
  }
  const dMonY = rawText.match(/\b(\d{1,2})\s+([A-Za-z]{3,9}),?\s+(20\d{2})\b/);
  if (dMonY) {
    const month = MONTH_MAP[dMonY[2].toLowerCase()];
    const day = Number(dMonY[1]);
    if (month && day >= 1 && day <= 31) {
      return `${dMonY[3]}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
    }
  }
  const monDY = rawText.match(/\b([A-Za-z]{3,9})\s+(\d{1,2}),?\s+(20\d{2})\b/);
  if (monDY) {
    const month = MONTH_MAP[monDY[1].toLowerCase()];
    const day = Number(monDY[2]);
    if (month && day >= 1 && day <= 31) {
      return `${monDY[3]}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
    }
  }
  return null;
}

export function parseReceiptText(rawText: string): ParsedReceiptData {
  const lines = rawText
    .split(/\r?\n/)
    .map(normalizeReceiptLine)
    .filter(Boolean);

  let title = 'Scanned Receipt';
  for (const line of lines.slice(0, 6)) {
    if (
      line.length >= 3 &&
      line.length <= 42 &&
      /[a-zA-Z]{3,}/.test(line) &&
      !isHeaderOrNoiseLine(line) &&
      !/\d{3,}/.test(line)
    ) {
      title = line;
      break;
    }
  }

  const items: Array<{ name: string; quantity: number; price: number }> = [];
  const allAmounts: number[] = [];
  let subtotal: number | null = null;
  let taxAmount = 0;
  let serviceAmount = 0;
  let tipAmount = 0;
  let discountAmount = 0;
  let total: number | null = null;
  let sawServiceLine = false;
  let inFooterSection = false;
  let pendingFooterKind: 'subtotal' | 'service' | 'tax' | 'total' | null = null;
  let pendingNameParts: string[] = [];

  for (const line of lines) {
    if (CONVERSION_LINE_PATTERN.test(line)) {
      inFooterSection = true;
      pendingFooterKind = null;
      pendingNameParts = [];
      continue;
    }

    if (pendingFooterKind) {
      const standaloneMoney = parseMoneyToken(line, true);
      if (standaloneMoney !== null && standaloneMoney > 0) {
        allAmounts.push(standaloneMoney);
        if (pendingFooterKind === 'subtotal') subtotal = standaloneMoney;
        if (pendingFooterKind === 'service') serviceAmount += standaloneMoney;
        if (pendingFooterKind === 'tax') taxAmount += standaloneMoney;
        if (pendingFooterKind === 'total') total = standaloneMoney;
        pendingFooterKind = null;
        continue;
      }
    }

    if (!inFooterSection) {
      const qtyPriceRow = parseQtyPriceTotalLine(line);
      if (qtyPriceRow) {
        allAmounts.push(qtyPriceRow.totalPrice);
        const rawName = pendingNameParts.join(' ').trim();
        const candidateName = cleanDishName(rawName);
        const itemName = isValidDishName(candidateName)
          ? candidateName
          : `Item ${items.length + 1}`;
        pendingNameParts = [];
        items.push({
          name: itemName,
          quantity: qtyPriceRow.quantity,
          price: qtyPriceRow.totalPrice,
        });
        continue;
      }
    }

    const extracted = extractTrailingAmount(line);
    if (!extracted) {
      if (isHeaderOrNoiseLine(line)) {
        pendingFooterKind = null;
        pendingNameParts = [];
        continue;
      }
      if (SUMMARY_SUBTOTAL_PATTERN.test(line)) {
        pendingFooterKind = 'subtotal';
        inFooterSection = true;
        pendingNameParts = [];
        continue;
      }
      if (SUMMARY_SERVICE_PATTERN.test(line)) {
        sawServiceLine = true;
        pendingFooterKind = 'service';
        inFooterSection = true;
        pendingNameParts = [];
        continue;
      }
      if (SUMMARY_TAX_PATTERN.test(line)) {
        if (!TAX_INCLUSIVE_PATTERN.test(line)) {
          pendingFooterKind = 'tax';
        }
        inFooterSection = true;
        pendingNameParts = [];
        continue;
      }
      if (SUMMARY_TOTAL_PATTERN.test(line)) {
        pendingFooterKind = 'total';
        inFooterSection = true;
        pendingNameParts = [];
        continue;
      }
      if (!inFooterSection && /[a-zA-Z]{2,}/.test(line)) {
        pendingNameParts = [line];
      }
      continue;
    }

    pendingFooterKind = null;
    const { label, amount } = extracted;
    if (isHeaderOrNoiseLine(label)) {
      pendingNameParts = [];
      continue;
    }
    allAmounts.push(Math.abs(amount));

    if (SUMMARY_SUBTOTAL_PATTERN.test(label)) {
      subtotal = Math.abs(amount);
      inFooterSection = true;
      pendingNameParts = [];
      continue;
    }
    if (
      (SUMMARY_TOTAL_PATTERN.test(label) || /^[\[\]|l1|f\s]*otal$/i.test(label)) &&
      !/sub|sui|svb/i.test(label) &&
      !CONVERSION_LINE_PATTERN.test(label)
    ) {
      total = Math.abs(amount);
      inFooterSection = true;
      pendingNameParts = [];
      continue;
    }
    if (SUMMARY_TAX_PATTERN.test(label) || (inFooterSection && /^ax$/i.test(label))) {
      if (!TAX_INCLUSIVE_PATTERN.test(label)) {
        taxAmount += Math.abs(amount);
      }
      inFooterSection = true;
      pendingNameParts = [];
      continue;
    }
    if (
      SUMMARY_SERVICE_PATTERN.test(label) ||
      (inFooterSection && /^(?:charge|rge|marge)$/i.test(label))
    ) {
      sawServiceLine = true;
      serviceAmount += Math.abs(amount);
      inFooterSection = true;
      pendingNameParts = [];
      continue;
    }
    if (SUMMARY_TIP_PATTERN.test(label)) {
      tipAmount += Math.abs(amount);
      inFooterSection = true;
      pendingNameParts = [];
      continue;
    }
    if (SUMMARY_DISCOUNT_PATTERN.test(label) || amount < 0) {
      discountAmount += Math.abs(amount);
      pendingNameParts = [];
      continue;
    }

    if (inFooterSection || isHeaderOrNoiseLine(label) || amount <= 0) {
      pendingNameParts = [];
      continue;
    }

    const labelPriceVal = parseMoneyToken(
      label.replace(/^(?:\d+\s*[x×*@]?\s*|[x×*@]\s*)/i, ''),
      true
    );
    if (labelPriceVal !== null && labelPriceVal > 0 && pendingNameParts.length > 0) {
      const qtyMatch = label.match(/^(\d{1,2})\s*[x×*@]/i);
      const inferredQty = qtyMatch
        ? Math.max(1, Number(qtyMatch[1]) || 1)
        : Math.max(1, Math.round(Math.abs(amount) / labelPriceVal));
      const candidateName = cleanDishName(pendingNameParts.join(' ').trim());
      pendingNameParts = [];
      if (isValidDishName(candidateName)) {
        items.push({
          name: candidateName,
          quantity: inferredQty,
          price: Math.abs(amount),
        });
      }
      continue;
    }

    let cleanName = label;
    let quantity = 1;

    const unitStripped = stripTrailingUnitPriceAndCurrency(cleanName);
    cleanName = unitStripped.cleaned;
    const inlineUnitPrice = unitStripped.unitPrice;

    const joinedQtyPrefix = cleanName.match(/^(\d{1,2})\s*[x×*@]\s*([A-Za-z].+)$/i);
    if (joinedQtyPrefix) {
      const parsedQty = Number(joinedQtyPrefix[1]);
      if (parsedQty >= 1 && parsedQty <= 99 && joinedQtyPrefix[2].trim().length >= 2) {
        quantity = parsedQty;
        cleanName = joinedQtyPrefix[2].trim();
      }
    } else {
      const spacedQtyPrefix = cleanName.match(/^(\d{1,2})\s+([A-Za-z].+)$/);
      if (spacedQtyPrefix) {
        const parsedQty = Number(spacedQtyPrefix[1]);
        if (parsedQty >= 1 && parsedQty <= 99 && spacedQtyPrefix[2].trim().length >= 2) {
          quantity = parsedQty;
          cleanName = spacedQtyPrefix[2].trim();
        }
      }
    }

    if (inlineUnitPrice !== null && inlineUnitPrice > 0 && Math.abs(amount) >= inlineUnitPrice) {
      const ratio = Math.abs(amount) / inlineUnitPrice;
      const nearestInt = Math.round(ratio);
      if (nearestInt >= 1 && nearestInt <= 99 && Math.abs(ratio - nearestInt) <= 0.05) {
        quantity = nearestInt;
      }
    }

    pendingNameParts = [];
    const dishName = cleanDishName(cleanName);
    if (isValidDishName(dishName)) {
      items.push({
        name: dishName,
        quantity,
        price: Math.abs(amount),
      });
    }
  }

  const currency = detectCurrency(lines, rawText, allAmounts);
  const filteredItems =
    currency === 'IDR' ? items.filter((item) => item.price >= 100) : items;

  const itemsSum = filteredItems.reduce((sum, item) => sum + item.price, 0);
  const baseTotal = subtotal ?? itemsSum;

  if (total !== null && baseTotal > 0 && total < baseTotal * 0.4) {
    total = null;
  }
  if (currency === 'IDR' && baseTotal >= 10000) {
    if (serviceAmount > 0 && serviceAmount < baseTotal * 0.005) {
      serviceAmount = 0;
    }
    if (taxAmount > 0 && taxAmount < baseTotal * 0.005) {
      taxAmount = 0;
    }
  }

  if (sawServiceLine && serviceAmount === 0 && total !== null && itemsSum > 0) {
    const gap = roundAmount(
      total - itemsSum - taxAmount - tipAmount + discountAmount,
      currency
    );
    if (gap > 0 && gap <= itemsSum * 0.25) {
      serviceAmount = gap;
    }
  }

  return {
    title,
    currency,
    items: filteredItems,
    subtotal,
    taxAmount: roundAmount(taxAmount, currency),
    serviceAmount: roundAmount(serviceAmount, currency),
    tipAmount: roundAmount(tipAmount, currency),
    discountAmount: roundAmount(discountAmount, currency),
    total: total !== null ? roundAmount(total, currency) : null,
    rawText,
  };
}
