import type { CurrencyCode, ParsedReceiptData } from './types';

const CURRENCY_META: Record<CurrencyCode, { symbol: string; decimals: number }> = {
  USD: { symbol: '$', decimals: 2 },
  IDR: { symbol: 'Rp', decimals: 0 },
  EUR: { symbol: '€', decimals: 2 },
  GBP: { symbol: '£', decimals: 2 },
  SGD: { symbol: 'S$', decimals: 2 },
  JPY: { symbol: '¥', decimals: 0 },
};

export function roundAmount(value: number, currency: CurrencyCode): number {
  const decimals = CURRENCY_META[currency].decimals;
  const factor = 10 ** decimals;
  return Math.round(value * factor) / factor;
}

export function formatCurrency(amount: number, currency: CurrencyCode): string {
  const { symbol, decimals } = CURRENCY_META[currency];
  const rounded = roundAmount(amount, currency);
  const absFormatted = Math.abs(rounded).toLocaleString('en-US', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  });
  const prefix = rounded < 0 ? '-' : '';
  return currency === 'IDR' ? `${prefix}${symbol} ${absFormatted}` : `${prefix}${symbol}${absFormatted}`;
}

function repairOcrNumericChars(token: string): string {
  return token
    .replace(/[zZ]/g, '2')
    .replace(/[Oo]/g, '0')
    .replace(/[Il|]/g, '1')
    .replace(/[d]/g, '4')
    .replace(/[sS]/g, '8')
    .replace(/[yY]/g, '9')
    .replace(/[e]/g, '8')
    .replace(/[g]/g, '8')
    .replace(/[a]/g, '4')
    .replace(/[B]/g, '8');
}

export function parseMoneyToken(raw: string, allowOcrRepair = false): number | null {
  let cleaned = raw
    .replace(/(?:^[RBKNH]?[pP](?=[A-Za-z0-9.,])|rp|idr|usd|sgd|eur|gbp|jpy|rm|s\$|[$€£¥])/gi, '')
    .replace(/\s+/g, '')
    .replace(/[.,:;|\]]+$/, '')
    .trim();

  if (allowOcrRepair) {
    cleaned = repairOcrNumericChars(cleaned);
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
    .replace(/[.,:;|\s]+$/, '')
    .replace(/^[-*•|\s]+/, '')
    .replace(/\s+/g, ' ')
    .replace(/([A-Za-z0-9])\s*[.,]\s+(\d{2,3}\b)/g, '$1.$2')
    .replace(/([RBKNH]?[pP][0-9A-Za-z]{1,3})\s+(\d\.\d{3})$/, '$1$2')
    .trim();
}

function detectCurrency(rawText: string, detectedAmounts: number[]): CurrencyCode {
  const lower = rawText.toLowerCase();
  if (/\b(?:rp|idr)\b|[rbknh]?p\d/i.test(lower)) return 'IDR';
  if (/\bs\$|\bsgd\b/i.test(lower)) return 'SGD';
  if (/€|\beur\b/i.test(lower)) return 'EUR';
  if (/£|\bgbp\b/i.test(lower)) return 'GBP';
  if (/¥|\bjpy\b/i.test(lower)) return 'JPY';
  const maxVal = detectedAmounts.length > 0 ? Math.max(...detectedAmounts) : 0;
  if (maxVal >= 5000) return 'IDR';
  return 'USD';
}

function extractTrailingAmount(line: string): { label: string; amount: number } | null {
  const match = line.match(
    /^(.*?)[\s:]+(-?\s*(?:[RBKNH]?[pP]|idr|usd|sgd|s\$|[$€£¥])?\s*\(?[0-9zZoOIl|dgyYeBa,.\s]{2,}\)?)$/i
  );
  if (!match) return null;

  const label = match[1].replace(/[:.\-\]]+$/, '').trim();
  const rawToken = match[2].trim();
  const hasCurrencyOrThousands =
    /(?:[RBKNH]?[pP]|idr|s\$|[$€£¥]|\.\d{3}|\.\d{2})/.test(rawToken);
  const amount = parseMoneyToken(rawToken, hasCurrencyOrThousands);
  if (!label || amount === null) return null;
  return { label, amount };
}

function parseQtyPriceTotalLine(
  line: string
): { quantity: number; unitPrice: number | null; totalPrice: number } | null {
  const cleaned = line
    .replace(/^[-*•#(\\/\[\s]+/, '')
    .replace(/^[C(]+(?=\d+\s*[x×*])/i, '')
    .trim();

  const twoTokensMatch = cleaned.match(
    /^(\d{1,3}|[TI1l][xX]?)\s+(?:[x×*]\s*)?((?:[RBKNH]?[pP]|idr|s\$|[$€£¥])?[^\s]+)\s+((?:[RBKNH]?[pP]|idr|s\$|[$€£¥])?[^\s]+)$/i
  );
  if (!twoTokensMatch) return null;
  if (/^[a-zA-Z]{2,}$/.test(twoTokensMatch[2]) && !/^(?:[RBKNH]?p|idr)/i.test(twoTokensMatch[2])) {
    return null;
  }

  const rawQty = twoTokensMatch[1].replace(/^[TI]/i, '1').replace(/[xX]/g, '');
  const quantity = Math.max(1, Number(rawQty) || 1);
  const unitPrice = parseMoneyToken(twoTokensMatch[2], true);
  let totalPrice = parseMoneyToken(twoTokensMatch[3], true);

  if (totalPrice === null || totalPrice <= 0) return null;
  if (unitPrice === null && !/(?:[RBKNH]?p|idr|[$€£¥]|\.\d{2,3})/i.test(twoTokensMatch[2])) {
    return null;
  }

  if (unitPrice !== null && unitPrice > 0) {
    const expected = quantity * unitPrice;
    if (expected > 0 && Math.abs(expected - totalPrice) / expected > 0.25) {
      if (quantity > 1 && Math.abs(expected - totalPrice) > unitPrice * 0.5) {
        totalPrice = expected;
      }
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
  if (
    /\b(?:pesanan|posanan|order|table|nomor|lomot|jomot|meja|mejas|nama|yma|ima|dine\s*in|take\s*away|powered)\b/i.test(
      lower
    )
  ) {
    return true;
  }
  if (
    /\b(?:tel|phone|fax|npwp|invoice|receipt|cashier|server|date|time|change|kembalian|tunai|cash|debit|credit|visa|mastercard|qris|gopay|ovo|payment|paid|balance|thank\s*you|welcome|desember|pesember|qesember|januari|februari|maret|april|mei|juni|juli|agustus|september|oktober|november)\b/i.test(
      lower
    )
  ) {
    return true;
  }
  return false;
}

function cleanDishName(raw: string): string {
  let cleaned = raw
    .replace(/\s+[A-Za-z|]{1,2}$/, '')
    .replace(/^[\[|_.\s]+/, '')
    .trim();

  if (!cleaned.includes(')')) {
    cleaned = cleaned.replace(/^\((?=[a-z]{2,})/i, 'C');
    cleaned = cleaned.replace(/\((?=[a-z]{3,})/, 'C');
  }

  return cleaned.trim().slice(0, 64);
}

function isValidDishName(name: string): boolean {
  if (!name || name.length < 3) return false;
  if (/^(?:[RBKNH]?[pP]|idr|usd|sgd|eur|gbp|jpy)\s*[\d.,zZoOIl]+$/i.test(name)) return false;
  if (parseMoneyToken(name, false) !== null) return false;
  return /[a-zA-Z]{3,}/.test(name);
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
  let pendingNameParts: string[] = [];

  for (const line of lines) {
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
      if (/\b(?:[bs]erv[i1l]ce(?:\s*charge)?|svc|srv)\b/i.test(line)) {
        sawServiceLine = true;
        inFooterSection = true;
        pendingNameParts = [];
        continue;
      }
      if (!inFooterSection && !isHeaderOrNoiseLine(line) && /[a-zA-Z]{2,}/.test(line)) {
        pendingNameParts = [line];
      }
      continue;
    }

    const { label, amount } = extracted;
    allAmounts.push(Math.abs(amount));

    if (/^sub\s*-?\s*t?[o0u]?[bt]?[o01l]t?[ae1l4]{1,2}/i.test(label) || /^subtotal/i.test(label)) {
      subtotal = Math.abs(amount);
      inFooterSection = true;
      pendingNameParts = [];
      continue;
    }
    if (
      /\b(?:grand\s*total|total\s*due|amount\s*due|net\s*total|t?[o01l]t[ae1l][1l\]]|total|otal|lola)\b/i.test(
        label
      ) &&
      !/sub/i.test(label)
    ) {
      total = Math.abs(amount);
      inFooterSection = true;
      pendingNameParts = [];
      continue;
    }
    if (/(?:^|\b)(?:[tl]?ax|lcix|pb\s*1|ppn|pajak|vat|gst|sst)\b/i.test(label)) {
      taxAmount += Math.abs(amount);
      inFooterSection = true;
      pendingNameParts = [];
      continue;
    }
    if (/\b(?:[bs]erv[i1l]ce(?:\s*charge)?|svc|srv)\b/i.test(label)) {
      sawServiceLine = true;
      serviceAmount += Math.abs(amount);
      inFooterSection = true;
      pendingNameParts = [];
      continue;
    }
    if (/\b(?:tip|gratuity)\b/i.test(label)) {
      tipAmount += Math.abs(amount);
      inFooterSection = true;
      pendingNameParts = [];
      continue;
    }
    if (/\b(?:discount|disc|voucher|promo|less)\b/i.test(label) || amount < 0) {
      discountAmount += Math.abs(amount);
      pendingNameParts = [];
      continue;
    }

    if (inFooterSection || isHeaderOrNoiseLine(label) || amount <= 0) {
      pendingNameParts = [];
      continue;
    }

    const labelPriceVal = parseMoneyToken(
      label.replace(/^(?:\d+\s*[x×*]?\s*|[x×*]\s*)/i, ''),
      true
    );
    if (labelPriceVal !== null && labelPriceVal > 0 && pendingNameParts.length > 0) {
      const qtyMatch = label.match(/^(\d{1,2})\s*[x×*]/i);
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
    const inlineQtyUnit = cleanName.match(
      /^(.+?)\s+(\d{1,2})\s*[x×*]\s*(?:rp|idr|s\$|[$€£¥])?\s*\d[\d.,]*$/i
    );
    if (inlineQtyUnit) {
      cleanName = inlineQtyUnit[1].trim();
      quantity = Math.max(1, Number(inlineQtyUnit[2]) || 1);
    } else {
      const qtyPrefix = cleanName.match(/^(\d{1,2})\s*[x×*]?\s+(.+)$/i);
      if (qtyPrefix) {
        const parsedQty = Number(qtyPrefix[1]);
        if (parsedQty >= 1 && parsedQty <= 99 && qtyPrefix[2].trim().length >= 2) {
          quantity = parsedQty;
          cleanName = qtyPrefix[2].trim();
        }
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

  const currency = detectCurrency(rawText, allAmounts);
  const filteredItems =
    currency === 'IDR' ? items.filter((item) => item.price >= 100) : items;

  const itemsSum = filteredItems.reduce((sum, item) => sum + item.price, 0);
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
