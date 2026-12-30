import {
  formatCurrencyAmount,
  roundCurrencyAmount,
} from '../../lib/currencies';
import type { CurrencyCode, ParsedReceiptData } from './types';

const CURRENCY_TOKEN_PATTERN =
  /(?:[RBKNH]?[pP](?=[0-9zZoOIl|SBgqYD.,])|\brp\.?\b|\bidr\b|\bchf\b|\bsfr\.?\b|\bfr\.?\b|\busd\b|\bsgd\b|\baud\b|\bcad\b|\beur\b|\bgbp\b|\bjpy\b|\bmyr\b|\brm\b|\bthb\b|\bkrw\b|\bvnd\b|\bvnđ\b|\bphp\b|\binr\b|\brs\.?\b|\bcny\b|\brmb\b|\bhkd\b|\btwd\b|\bnzd\b|\bbrl\b|\bmxn\b|\bsek\b|\bnok\b|\bdkk\b|\bpln\b|\baed\b|\bdhs\.?\b|\bsar\b|\bzar\b|\btry\b|\bkr\.?\b|us\$|s\$|a\$|ca\$|hk\$|nt\$|nz\$|r\$|mx\$|cn¥|[$€£¥￥円원₩₫₱₹฿₺]|บาท|元|zł)/gi;

const CONVERSION_LINE_PATTERN =
  /\b(?:entspricht|equivalent|approx\.?|converted\s+to|in\s+euro|in\s+eur|in\s+usd|wechselkurs|exchange\s+rate)\b/i;

const TAX_INCLUSIVE_PATTERN =
  /(?:\b(?:incl\.?|inkl\.?|inclusive|included|includes|including|ttc|termasuk|sudah\s+termasuk|gst\s*incl|vat\s*incl|tax\s*incl|price\s+inclusive|inkl\.?\s*mwst|incl\.?\s*btw|iva\s*incl(?:uido|uso)?)\b|税込|内税|内[、,・\s]*消費税|内消費税|부가세포함|含税|รวมภาษี)/i;

const SUMMARY_TOTAL_PATTERN =
  /(?:\b(?:grand\s*t[o0a]ta[l1|]|grand\s*amount|gr[a4e]nd\s*t[o0a]t\.?|gr[a4e]nd|total\s*due|amount\s*due|balance\s*due|net\s*total|net\s*payable|to\s*pay|total\s*bayar|total\s*harga|total\s*belanja|total\s*tagihan|total\s*ttc|total\s*a\s*pagar|valor\s*total|importe\s*total|totale\s*complessivo|genel\s*toplam|total|lotal|fotal|tatal|tota1|t0tal|lot\s*al|fatal|summe|gesamt(?:betrag)?|endbetrag|zu\s*zahlen|montant(?:\s*a\s*payer|\s*à\s*payer)?|net\s*a\s*payer|totale|totaal|te\s*betalen|jumlah(?:\s*bayar)?|tagihan|toplam|razem|do\s*zaplaty|do\s*zapłaty|att\s*betala)\b|合計|お買上計|税込合計|請求金額|합계|총액|결제금액|받을금액|合计|总计|实付|应付|總計|รวมทั้งสิ้น|ยอดสุทธิ|ยอดรวม|tổng\s*cộng|thành\s*tiền|tổng\s*thanh\s*toán|итого|к\s*оплате|الإجمالي)/i;

const SUMMARY_SUBTOTAL_PATTERN =
  /(?:\b(?:sub|sui|svb)\s*-?\s*t[o0a]ta[l1|]\b|\b(?:zwischensumme|sous\s*-?\s*total|subtotale|netto|net|tạm\s*tính|tam\s*tinh|delsumma|ara\s*toplam)\b|小計|内税品計|外税品計|品計|소계|小计|รวมย่อย)/i;

const SUMMARY_TAX_PATTERN =
  /(?:\b(?:tax|1ax|lax|sales\s*tax|pb\s*1|ppn|pajak|vat|gst|cgst|sgst|igst|hst|pst|qst|sst|mwst|must|tva|iva|btw|mva|moms|kdv|ptu|thuế\s*gtgt)\b|消費税|消费税|부가세|ภาษีมูลค่าเพิ่ม|ндс|ضريبة)/i;

const SUMMARY_SERVICE_PATTERN =
  /(?:\b(?:service(?:\s*charge)?|svc(?:\s*chg)?|s\.?c\.?\s*\d{1,2}%|srv|bedienung|coperto|layanan|biaya\s*layanan|phí\s*phục\s*vụ)\b|サービス料|봉사료|服务费|ค่าบริการ)/i;

const SUMMARY_TIP_PATTERN =
  /(?:\b(?:tip|gratuity|trinkgeld|pourboire|propina|mancia|fooi|gorjeta|dricks)\b|チップ|팁|小费)/i;

const SUMMARY_DISCOUNT_PATTERN =
  /(?:\b(?:discount(?:\s*total)?|total\s*discount|line\s*discount|transaction\s*discount|price\s*override|manager\s*override|disc\.?|voucher|promo|coupon|rabatt|remise|descuento|desconto|sconto|korting|diskon|potongan|less|hemat|savings?|senior\s*citizen|pwd\s*disc)\b|割引|値引|할인|折扣|优惠|ส่วนลด|giảm\s*giá)/i;

const EXPLICIT_DISCOUNT_TOTAL_PATTERN =
  /\b(?:discount\s*total|total\s*discount|total\s*savings?)\b/i;

const SUMMARY_ROUNDING_PATTERN =
  /\b(?:rounding|round(?:ed)?|pembulatan|rundung|arrondi|avrundning)\b/i;

const ITEM_COUNT_BOUNDARY_PATTERN =
  /^[#*•\s]*(?:(?:total\s+)?(?:qty|items?(?:\s+sold)?|number\s+of\s+items|no\.?\s+of\s+items|units?\s+sold|jumlah\s*(?:item|barang)|total\s*barang)\s*[:=#]?\s*\d+|\d+\s*[x×]?\s*(?:items?(?:\s+sold)?|pcs?\.?|produk|barang|menu|articles?|artikel|artikeln|unités|unidades|pezzi|品|点|개|件|รายการ))\b/i;

const PAYMENT_TENDER_PATTERN =
  /(?:\b(?:qris(?:\s+\w+)?|gopay|ovo|dana|shopeepay|linkaja|bca|mandiri|bni|bri|edc|flazz|tunai|cash(?:\s+tend(?:er(?:ed)?)?)?|debit(?:\s+tend(?:er(?:ed)?)?)?|credit(?:\s*card|\s+tend(?:er(?:ed)?)?)?|ebt(?:\s+tend(?:er(?:ed)?)?)?|visa|mastercard|maestro|amex|jcb|sepa(?:[-\s]*fast)?|contactless|eftpos|eft\s+debit|chip\s+read|pin\s+verified|paynow|nets|grabpay|touch\s*'?n\s*go|duitnow|promptpay|gcash|maya|upi|paytm|phonepe|pix|swish|vipps|mobilepay|octopus|twint|ec-?karte|barzahlung|carte\s*bancaire|esp[eè]ces|contanti|efectivo|dinheiro|nakit|gotówka|suica|pasmo|paypay|kakaopay|naverpay|wechat(?:\s*pay)?|alipay|apple\s*pay|google\s*pay|payment(?:\s*method|\s*approved)?|tender(?:ed)?(?:\s*total)?|amount\s+tendered|verified\s+by\s+device|merchant\s+receipt|paid|change(?:\s+due)?|kembalian|kembali|r[uü]ckgeld|rendu|vuelto|troco|resto|wisselgeld|balance|bayar)\b|お釣り|お預かり|お預り|現金計|現金|クレジット|거스름돈|현금|카드|找零|实收|微信支付|支付宝|เงินทอน|tiền\s*thừa)/i;

const RETAIL_META_LINE_PATTERN =
  /(?:^(?:st|op|te|tr|tc)\s*#|(?:\b(?:st|op|te|tr|tc|reg|seq|chk|trans|term|till|pos|store|lane|mgr|clerk|cashier|auth|appr|approval|ref|acct|account|terminal|trace|batch|receipt|member|loyalty|rewards|points|card|mid|tid)\s*#)|\b(?:aid|tvr|tsi|arc|iad|atc|cvm|emv|pan)\s*[:=#]\s*[0-9a-f]{4,}|\*{3,}\s*(?:\*{3,}|\d{3,4}|customer\s+copy|merchant\s+copy)|^\d{4}(?:\s+\d{4}){2,}$|\b(?:get\s+free\b|holiday\s+savings|thank\s+you\s+for\s+shopping|customer\s+copy|merchant\s+copy|come\s+again|visit\s+us\s+at|keep\s+your\s+receipt|return\s+policy|survey\s+code|tell\s+us\s+how\s+we\s+did)\b)/i;

const PHONE_LINE_PATTERN =
  /(?:^|[\s:(])(?:\+?\d{1,3}[\s.-]?)?\(?\d{3}\)?[\s.-]+\d{3}[\s.-]+\d{4}\b/;

const STANDALONE_BARCODE_LINE_PATTERN = /^#?\d{6,14}(?:\s+[A-Z])?$/;

const GENERIC_HEADER_STAMP_PATTERN =
  /^(?:tax\s+invoice|invoice|commercial\s+invoice|proforma\s+invoice|receipt|official\s+receipt|sales\s+receipt|electronic\s+receipt|merchant\s+receipt|customer\s+copy|merchant\s+copy|transaction\s+information|struk|nota|bon|kwitansi|faktur|rechnung|quittung|beleg|facture|ticket\s+de\s+caisse|recibo|factura|cupom\s+fiscal|scontrino|kassabon|paragon\s+fiskalny|kvitto|領収書|領収証|レシート|영수증|发票|統一發票|小票|ใบเสร็จ|hóa\s+đơn)$/i;

const TABLE_HEADER_PATTERN =
  /(?:(?:article\s*(?:id|name)|item(?:\s*name|\s*des\w*)?|name|description|nama\s*barang|bezeichnung|d[eé]signation|descripci[oó]n|product|menu|품명|品名|商品名|รายการ|tên\s*hàng).*(?:qty|quantity|price|rate|total|amount|harga|menge|preis|montant|importe|단가|금액|数量|金額|ราคา|đơn\s*giá)|(?:qty|quantity|수량|数量|จำนวน).*(?:price|rate|total|amount|금액|金額|ราคา))/i;

const ADDRESS_LINE_PATTERN =
  /(?:\b(?:jl\.?|jalan|street|st\.|avenue|ave\.?|road|rd\.?|blvd\.?|boulevard|suite|ste\.?|floor|fl\.?|lt\.?|lantai|blok|block|no\.\s*\d+|kav\.?|kec\.?|kel\.?|kota|jakarta|bandung|surabaya|bali|singapore|kuala\s+lumpur|bangkok|seoul|tokyo|sydney|melbourne|toronto|london|new\s+york|dubai|rue|calle|via|rua|postcode|zip)\b|^\d{1,6}\s+[\p{L}0-9\s.'-]+\b(?:st|ave|rd|blvd|dr|drive|ln|lane|ct|court|pl|place|pkwy|parkway|hwy|highway|way|cir|trl)\b|,\s*(?:AL|AK|AZ|AR|CA|CO|CT|DE|FL|GA|HI|ID|IL|IN|IA|KS|KY|LA|ME|MD|MA|MI|MN|MS|MO|MT|NE|NV|NH|NJ|NM|NY|NC|ND|OH|OK|OR|PA|RI|SC|SD|TN|TX|UT|VT|VA|WA|WV|WI|WY|DC)\s+\d{5}(?:-\d{4})?\b|\b[A-Z]{1,2}\d[A-Z\d]?\s*\d[A-Z]{2}\b|\b[A-Z]\d[A-Z]\s*\d[A-Z]\d\b|(?:straße|strasse|str\.|gasse|allee|platz|straat|plein)\b|^\d{4,5}\s+\p{L}|\b\d{5}(?:-\d{4})?\b|[都道府県].*[市区町村])/iu;

const US_STATE_ZIP_PATTERN =
  /,\s*(?:AL|AK|AZ|AR|CA|CO|CT|DE|FL|GA|HI|ID|IL|IN|IA|KS|KY|LA|ME|MD|MA|MI|MN|MS|MO|MT|NE|NV|NH|NJ|NM|NY|NC|ND|OH|OK|OR|PA|RI|SC|SD|TN|TX|UT|VT|VA|WA|WV|WI|WY|DC)\s+\d{5}(?:-\d{4})?\b/;

const FORBIDDEN_ITEM_NAME_PATTERN =
  /^(?:grand(?:\s*total)?|total|subtotal|sub\s*total|net|netto|tax|vat|gst|cgst|sgst|igst|sst|pb\s*1|ppn|service|tip|discount|rounding|pembulatan|cash|tunai|change|kembalian|qris|maestro|visa|mastercard|payment|paid|balance|due|amount|qty|item|items|store|workstation|operator|transaction|summe|gesamt|montant|totale|totaal|bayar|jumlah|toplam|razem|合計|小計|합계|소계|合计|总计|รวมทั้งสิ้น|tổng\s*cộng)$/i;

export interface ParsedInvoiceMetadata {
  invoiceNumber: string | null;
  issueDate: string | null;
  dueDate: string | null;
}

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
  const hadCurrencySymbol = CURRENCY_TOKEN_PATTERN.test(raw);
  CURRENCY_TOKEN_PATTERN.lastIndex = 0;

  const trimmedRaw = raw.trim();
  const hasNegativeMarker =
    trimmedRaw.startsWith('-') ||
    trimmedRaw.endsWith('-') ||
    /^\(.*\)$/.test(trimmedRaw) ||
    /(?:[$€£¥￥₩₫₱₹฿₺]|rp|idr|usd|eur|gbp|chf|sgd|aud|cad|myr|rm|thb|krw|vnd|php|inr|cny|hkd|twd|nzd|brl|mxn|pln|aed|sar|try)\s*-/i.test(
      trimmedRaw
    );

  let cleaned = trimmedRaw
    .replace(CURRENCY_TOKEN_PATTERN, '')
    .replace(/['’`]/g, '')
    .replace(/(\d)\s+(?=\d{3}(?:\b|[.,]))/g, '$1')
    .replace(/\s+/g, '')
    .replace(/[.,:;|\]]+$/, '')
    .replace(/-+$/, '')
    .trim();

  if (allowOcrRepair) {
    cleaned = repairNumericChars(cleaned);
  } else {
    cleaned = cleaned
      .replace(/(?<=\d)[Oo](?=\d|[.,])/g, '0')
      .replace(/(?<=[.,])[Oo](?=\d)/g, '0');
  }
  cleaned = cleaned.replace(/^-?\./, '').trim();

  if (!cleaned || !/\d/.test(cleaned)) return null;

  const isNegative = hasNegativeMarker || cleaned.startsWith('(') || cleaned.startsWith('-');
  const unsigned = cleaned.replace(/[()-]/g, '');
  if (!/^\d[\d.,]*$/.test(unsigned)) return null;
  if (/^0\d{2,}$/.test(unsigned)) return null;

  const hasDot = unsigned.includes('.');
  const hasComma = unsigned.includes(',');
  const digitsOnly = unsigned.replace(/[.,]/g, '');
  if (!hasDot && !hasComma && !hadCurrencySymbol && digitsOnly.length >= 8) return null;
  if (digitsOnly.length >= 10) return null;

  let numeric = NaN;

  if (hasDot && hasComma) {
    const lastDot = unsigned.lastIndexOf('.');
    const lastComma = unsigned.lastIndexOf(',');
    if (lastComma > lastDot) {
      const intPart = unsigned.slice(0, lastComma).replace(/[.,]/g, '');
      const fracPart = unsigned.slice(lastComma + 1);
      numeric = fracPart.length <= 2 ? Number(`${intPart}.${fracPart}`) : Number(unsigned.replace(/[.,]/g, ''));
    } else {
      const intPart = unsigned.slice(0, lastDot).replace(/[.,]/g, '');
      const fracPart = unsigned.slice(lastDot + 1);
      numeric = fracPart.length <= 2 ? Number(`${intPart}.${fracPart}`) : Number(unsigned.replace(/[.,]/g, ''));
    }
  } else if (hasComma) {
    const commaParts = unsigned.split(',');
    if (commaParts.length === 2 && commaParts[1].length <= 2) {
      numeric = Number(`${commaParts[0].replace(/\./g, '')}.${commaParts[1]}`);
    } else if (/^\d{1,3}(?:,\d{3})+$/.test(unsigned)) {
      numeric = Number(unsigned.replace(/,/g, ''));
    } else {
      numeric = Number(unsigned.replace(/,/g, ''));
    }
  } else {
    const decimalMatch = unsigned.match(/^([\d.]+)\.(\d{1,2})$/);
    const thousandsOnly = /^\d{1,3}(?:\.\d{3})+$/.test(unsigned);
    if (decimalMatch && !thousandsOnly) {
      const intPart = decimalMatch[1].replace(/\./g, '');
      const fracPart = decimalMatch[2];
      numeric = Number(`${intPart}.${fracPart}`);
    } else {
      numeric = Number(unsigned.replace(/\./g, ''));
    }
  }

  if (!Number.isFinite(numeric) || Math.abs(numeric) >= 1_000_000_000) return null;
  return isNegative ? -numeric : numeric;
}

function stripTrailingTaxCode(line: string): string {
  return line
    .replace(
      /(\d[.,]\d{2})\s+(?:[0-9O]|[A-Z*]|TX|NT|TF|AX|NX|FX|EX)[.,]?\s*$/i,
      '$1'
    )
    .replace(
      /(\d[.,]\d{2})(?:[ABCEFHKMNORTXZ*]|TX|NT|TF)[.,]?\s*$/i,
      '$1'
    )
    .replace(
      /(\d[.,]\d{3})\s+(?:[0-9O]|[ABCTNFEX*]|TX)\s*$/i,
      '$1'
    );
}

function normalizeReceiptLine(line: string): string {
  return stripTrailingTaxCode(
    line
      .replace(/[|_=~-]{4,}/g, ' ')
      .replace(/\s+\|\s+/g, ' ')
      .replace(/[°*]+(?=\s*[x×X@])/g, '')
      .replace(/[°.,:;|\s]+$/, '')
      .replace(/^[-*•|£¥§"'“”‘’\s]+/, '')
      .replace(/\\(?=(?:[RBKNH]?[pP]|idr|chf|eur|usd|gbp|sgd|aud|cad|s\$|a\$|ca\$|[$€£¥]))/gi, '')
      .replace(/\b(\d{1,3})\s*[xX×]\s*(?=[RBKNH]?[pP]|idr|chf|eur|usd|gbp|sgd|aud|cad|s\$|a\$|ca\$|[$€£¥@]|\d)/g, '$1 X ')
      .replace(/\s+/g, ' ')
      .replace(/(\d)\s*[.,]\s+(\d{2,3}\b)/g, '$1.$2')
      .replace(/(\d)\s+[.,](\d{2}\b)/g, '$1.$2')
      .replace(/((?:[RBKNH]?[pP]|idr|s\$|[$€£¥])\s*\d{1,3})\s+(\d{3})\b/gi, '$1.$2')
      .replace(
        /((?:chf|eur|usd|gbp|sgd|aud|cad|s\$|a\$|ca\$|[$€£¥]|total|summe|gesamt|montant|totale|subtotal)[:\s]+\d{1,5})\s+(\d{2})(?=\s*(?:chf|eur|usd|gbp|sgd|aud|cad|[$€£¥]|$))/gi,
        '$1.$2'
      )
      .replace(/(\b(?:[RBKNH]?[pP]|[$€£¥]|S\$)\s*\d[\d.,]*)\s+(\d\.\d{3})$/, '$1$2')
      .trim()
  );
}

function detectCurrency(
  lines: string[],
  rawText: string,
  detectedAmounts: number[],
  detectedPriceTokens: string[]
): CurrencyCode {
  const scores: Record<string, number> = {
    USD: 0,
    IDR: 0,
    EUR: 0,
    GBP: 0,
    SGD: 0,
    JPY: 0,
    CHF: 0,
    AUD: 0,
    CAD: 0,
    MYR: 0,
    THB: 0,
    KRW: 0,
    VND: 0,
    PHP: 0,
    INR: 0,
    CNY: 0,
    HKD: 0,
    TWD: 0,
    NZD: 0,
    BRL: 0,
    MXN: 0,
    SEK: 0,
    NOK: 0,
    DKK: 0,
    PLN: 0,
    AED: 0,
    SAR: 0,
    ZAR: 0,
    TRY: 0,
  };

  const hasEuroMark =
    /€|\beur\b|\bgmbh\b|\bust(?:-?id)?\b|\bkassenbon\b|\bec-?karte\b|\bbarzahlung\b|straße/i.test(
      rawText
    );
  const hasSwissMark =
    /\b(?:chf|sfr|twint|schweiz|suisse|svizzera|z[uü]rich|basel|bern|gen[eè]ve|che-\d)\b/i.test(
      rawText
    );

  for (const line of lines) {
    if (CONVERSION_LINE_PATTERN.test(line)) continue;
    const isTotalLine = SUMMARY_TOTAL_PATTERN.test(line) || SUMMARY_SUBTOTAL_PATTERN.test(line);
    const weight = isTotalLine ? 3 : 1;

    if (/\b(?:rp|idr|pb\s*1|ppn|qris|gopay|ovo|dana|tunai|kembalian)\b|rp\s*\d/i.test(line)) {
      scores.IDR += weight;
    }
    if (
      /\b(?:chf|sfr|twint)\b/i.test(line) ||
      (!hasEuroMark && hasSwissMark && /\bmwst\b/i.test(line)) ||
      (!hasEuroMark && /\bmwst\b/i.test(line))
    ) {
      scores.CHF += weight;
    }
    if (/\bs\$|\bsgd\b|\bpaynow\b|\bnets\b|\bpte\.?\s*ltd\b|\bs\d{6}\b/i.test(line)) {
      scores.SGD += weight;
    }
    if (/\brm\s*\d|\bmyr\b|\bsdn\.?\s*bhd\b|\bsst\b|\bduitnow\b|\btouch\s*'?n\s*go\b/i.test(line)) {
      scores.MYR += weight;
    }
    if (/฿|\bthb\b|บาท|\bpromptpay\b|ภาษีมูลค่าเพิ่ม|รวมทั้งสิ้น/i.test(line)) {
      scores.THB += weight;
    }
    if (/₩|\bkrw\b|원|부가세|합계|결제금액|영수증|거스름돈/i.test(line)) {
      scores.KRW += weight;
    }
    if (/₫|\bvnd\b|\bvnđ\b|tổng\s*cộng|thành\s*tiền|thuế\s*gtgt/i.test(line)) {
      scores.VND += weight;
    }
    if (/₱|\bphp\b|\bgcash\b|\bvatable\b/i.test(line)) {
      scores.PHP += weight;
    }
    if (/₹|\binr\b|\brs\.?\s*\d|\bcgst\b|\bsgst\b|\bigst\b|\bgstin\b|\bupi\b/i.test(line)) {
      scores.INR += weight;
    }
    if (/cn¥|\bcny\b|\brmb\b|元|合计|实付|发票|微信支付|支付宝/i.test(line)) {
      scores.CNY += weight;
    }
    if (/\bhk\$|\bhkd\b|\boctopus\b/i.test(line)) {
      scores.HKD += weight;
    }
    if (/\bnt\$|\btwd\b|統一發票|發票/i.test(line)) {
      scores.TWD += weight;
    }
    if (/\bnz\$|\bnzd\b/i.test(line)) {
      scores.NZD += weight;
    }
    if (/\ba\$|\baud\b|\babn\b|\beftpos\b/i.test(line)) scores.AUD += weight;
    if (/\bca\$|\bcad\b|\bhst\b|\bqst\b|\b[A-Z]\d[A-Z]\s*\d[A-Z]\d\b/i.test(line)) {
      scores.CAD += weight;
    }
    if (/€|\beur\b|\btva\b|\biva\b|\bbtw\b|\bgmbh\b|\bust-?id\b|\bkassenbon\b/i.test(line)) {
      scores.EUR += weight;
    }
    if (/£|\bgbp\b|\b[A-Z]{1,2}\d[A-Z\d]?\s*\d[A-Z]{2}\b/i.test(line)) {
      scores.GBP += weight;
    }
    if (
      /[¥￥円]|\bjpy\b|合計|消費税|お釣り|お預り|お預かり|現金計|領収証|領収書|[\p{Script=Hiragana}\p{Script=Katakana}]/u.test(
        line
      )
    ) {
      scores.JPY += weight;
    }
    if (/\br\$|\bbrl\b|\bcnpj\b|\bnfc?-?e\b|\bpix\b/i.test(line)) scores.BRL += weight;
    if (/\bmx\$|\bmxn\b|\bcfdi\b/i.test(line)) scores.MXN += weight;
    if (/\bsek\b|\bmoms\b|\bswish\b|\borg\.?\s*nr\b/i.test(line)) scores.SEK += weight;
    if (/\bnok\b|\bmva\b|\bvipps\b/i.test(line)) scores.NOK += weight;
    if (/\bdkk\b|\bcvr\b|\bmobilepay\b/i.test(line)) scores.DKK += weight;
    if (/zł|\bpln\b|\bptu\b|\bparagon\b|\brazem\b/i.test(line)) scores.PLN += weight;
    if (/\baed\b|\bdhs\.?\s*\d|\btrn\b|\bdubai\b|\babu\s+dhabi\b/i.test(line)) scores.AED += weight;
    if (/\bsar\b|\bzatca\b|\briyadh\b/i.test(line)) scores.SAR += weight;
    if (/\bzar\b/i.test(line)) scores.ZAR += weight;
    if (/₺|\btry\b|\bkdv\b|\bgenel\s+toplam\b|\btoplam\b/i.test(line)) scores.TRY += weight;
    if (
      /(?<![a-zA-Z])\$(?!\s*0?\.00\b)|\busd\b|\bsales\s*tax\b|\bstate\s*tax\b/i.test(line) &&
      !/\b(?:s|a|ca|hk|nt|nz|r|mx)\$/i.test(line)
    ) {
      scores.USD += weight;
    }
    if (
      US_STATE_ZIP_PATTERN.test(line) ||
      /\b(?:credit|debit|cash|ebt)\s+tend(?:er(?:ed)?)?\b|\bchange\s+due\b|\bst#\s*\d+.*\bop#\s*\d+|\b(?:wal-?mart|wall-?mart|target|costco|kroger|safeway|publix|walgreens|trader\s+joe|whole\s+foods|home\s+depot|best\s+buy)\b/i.test(
        line
      )
    ) {
      scores.USD += 2;
    }
  }

  let bestCode: CurrencyCode | null = null;
  let bestScore = 0;
  for (const code of Object.keys(scores)) {
    if (scores[code] > bestScore) {
      bestScore = scores[code];
      bestCode = code;
    }
  }
  if (bestCode) return bestCode;

  if (/\b(?:mwst|chf)\b/i.test(rawText)) return hasEuroMark && !hasSwissMark ? 'EUR' : 'CHF';

  let decimalCentCount = 0;
  let dotThousandsIntCount = 0;
  for (const tok of detectedPriceTokens) {
    const cleanedTok = tok.trim();
    if (/[.,]\d{2}(?:\s*[^\d.,\s]{1,3})?$/.test(cleanedTok)) {
      decimalCentCount += 1;
    }
    if (/^\D*\d{1,3}(?:\.\d{3})+(?!\d|[.,]\d)/.test(cleanedTok)) {
      dotThousandsIntCount += 1;
    }
  }

  const hasFractionalValue = detectedAmounts.some(
    (val) => Math.abs(val - Math.round(val)) >= 0.005
  );
  const hasDecimalCentPrices =
    hasFractionalValue ||
    decimalCentCount >= 2 ||
    (detectedPriceTokens.length > 0 && decimalCentCount / detectedPriceTokens.length >= 0.4);

  if (hasDecimalCentPrices) {
    return 'USD';
  }

  const maxVal = detectedAmounts.length > 0 ? Math.max(...detectedAmounts) : 0;
  if (maxVal >= 10000 || (dotThousandsIntCount >= 1 && maxVal >= 5000)) {
    return 'IDR';
  }
  return 'USD';
}

function extractTrailingAmount(
  line: string
): { label: string; amount: number; rawAmount: string } | null {
  const match = line.match(
    /^(.*?)[\s:]+(-?\s*(?:[RBKNH]?[pP]|idr|chf|sfr|fr\.?|eur|usd|gbp|sgd|aud|cad|jpy|myr|rm|thb|krw|vnd|vnđ|php|inr|rs\.?|cny|rmb|hkd|twd|nzd|brl|mxn|sek|nok|dkk|pln|aed|dhs\.?|sar|zar|try|us\$|s\$|a\$|ca\$|hk\$|nt\$|nz\$|r\$|mx\$|cn¥|[$€£¥￥₩₫₱₹฿₺])?\s*-?\s*\(?[\dB][\d.,'’oOIl|zZSBgqYD]*\)?-?)\s*(?:chf|eur|usd|gbp|sgd|aud|cad|idr|rp|jpy|myr|rm|thb|krw|vnd|vnđ|php|inr|cny|rmb|hkd|twd|nzd|brl|mxn|sek|nok|dkk|pln|aed|sar|zar|try|kr|[$€£¥￥円원₩₫₱₹฿₺]|บาท|元|zł)?$/i
  );
  if (!match) return null;

  const label = match[1].replace(/[:.\-\]]+$/, '').trim();
  const rawToken = match[2].trim();
  const hasCurrencyOrDecimal =
    /(?:[RBKNH]?[pP]|idr|chf|eur|usd|gbp|sgd|aud|cad|jpy|myr|rm|thb|krw|vnd|php|inr|rs\.?|cny|rmb|hkd|twd|nzd|brl|mxn|pln|aed|sar|try|[$€£¥￥円원₩₫₱₹฿₺]|บาท|元|zł|[.,]\d{2,3})/i.test(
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

  const weightedMatch = cleaned.match(
    /^(\d+(?:[.,]\d{1,3})?)\s*(?:lbs?|kg|oz|g)\s*@\s*(?:[$€£¥￥]|usd|eur|gbp|cad|aud)?\s*(\d[\d.,]*)(?:\s*\/\s*(?:lbs?|kg|oz|g))?\s+(?:[$€£¥￥]|usd|eur|gbp|cad|aud)?\s*(\d[\d.,]*)$/i
  );
  if (weightedMatch) {
    const unitPrice = parseMoneyToken(weightedMatch[2], true);
    const totalPrice = parseMoneyToken(weightedMatch[3], true);
    if (totalPrice !== null && totalPrice > 0) {
      return { quantity: 1, unitPrice, totalPrice };
    }
  }

  const retailAtMatch = cleaned.match(
    /^(\d{1,3})\s+(?:at|@)\s+(?:1\s+for\s+)?((?:[$€£¥￥]|usd|eur|gbp|cad|aud|sgd|chf)?\s*\d[\d.,]*)\s+((?:[$€£¥￥]|usd|eur|gbp|cad|aud|sgd|chf)?\s*\d[\d.,]*)$/i
  );
  if (retailAtMatch) {
    const qty = Number(retailAtMatch[1]);
    const unitPrice = parseMoneyToken(retailAtMatch[2], true);
    const totalPrice = parseMoneyToken(retailAtMatch[3], true);
    if (
      Number.isFinite(qty) &&
      qty >= 1 &&
      qty <= 99 &&
      unitPrice !== null &&
      unitPrice > 0 &&
      totalPrice !== null &&
      totalPrice > 0
    ) {
      return { quantity: qty, unitPrice, totalPrice };
    }
  }

  const atUnitFirstMatch = cleaned.match(
    /^@\s*((?:[RBKNH]?[pP]|idr|chf|eur|usd|gbp|sgd|aud|cad|jpy|myr|rm|thb|krw|vnd|php|inr|cny|[$€£¥￥₩₫₱₹฿₺])?\s*\d[\d.,'’]*)\s*(?:[x×*]\s*)?(\d{1,2}(?:[.,]0{1,2})?)\s*(?:点|個|皿|枚|本|杯|pcs?)?\s+((?:[RBKNH]?[pP]|idr|chf|eur|usd|gbp|sgd|aud|cad|jpy|myr|rm|thb|krw|vnd|php|inr|cny|[$€£¥￥₩₫₱₹฿₺])?\s*\d[\d.,'’]*)\s*(?:円|원|元)?$/i
  );
  if (atUnitFirstMatch) {
    const unitPrice = parseMoneyToken(atUnitFirstMatch[1], true);
    const qty = Math.round(Number(atUnitFirstMatch[2].replace(',', '.')));
    const totalPrice = parseMoneyToken(atUnitFirstMatch[3], true);
    if (
      unitPrice !== null &&
      unitPrice > 0 &&
      totalPrice !== null &&
      totalPrice > 0 &&
      Number.isFinite(qty) &&
      qty >= 1 &&
      qty <= 99
    ) {
      const expected = unitPrice * qty;
      if (Math.abs(expected - totalPrice) / Math.max(1, totalPrice) <= 0.05) {
        return { quantity: qty, unitPrice, totalPrice };
      }
    }
  }

  const strictMatch = cleaned.match(
    /^(?:\d{1,2}\s+)?(\d{1,3}(?:[.,]0{1,2})?|[TI1l][xX]?)\s+(?:[x×*@]\s*)*(?:@\s*)?((?:[RBKNH]?[pP]|idr|chf|eur|usd|gbp|sgd|aud|cad|jpy|rm|s\$|a\$|ca\$|[$€£¥￥₩₫₱₹฿])?[^\s]+)\s+((?:[RBKNH]?[pP]|idr|chf|eur|usd|gbp|sgd|aud|cad|jpy|rm|s\$|a\$|ca\$|[$€£¥￥₩₫₱₹฿])?[^\s]+)$/i
  );

  let rawQtyStr: string | null = null;
  let unitToken: string | null = null;
  let totalToken: string | null = null;

  if (
    strictMatch &&
    !(
      /^\p{L}{2,}$/u.test(strictMatch[2]) &&
      !/^(?:[RBKNH]?p|idr|chf|eur|usd|gbp|sgd|aud|cad|jpy|rm)/i.test(strictMatch[2])
    )
  ) {
    rawQtyStr = strictMatch[1];
    unitToken = strictMatch[2].replace(/^@+/, '');
    totalToken = strictMatch[3];
  } else {
    const twoCurrencyMatch = cleaned.match(
      /^(.{0,16}?)\s+((?:[RBKNH]?[pP]|idr|chf|eur|usd|gbp|sgd|aud|cad|jpy|rm|s\$|a\$|ca\$|[$€£¥￥₩₫₱₹฿])[\d.,'’oOIl|zZSBgqYD]+)\s+((?:[RBKNH]?[pP]|idr|chf|eur|usd|gbp|sgd|aud|cad|jpy|rm|s\$|a\$|ca\$|[$€£¥￥₩₫₱₹฿])[\d.,'’oOIl|zZSBgqYD]+)$/i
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

  if (totalPrice === null) return null;
  if (totalPrice === 0 && (unitPrice === 0 || /^@?0(?:[.,]0+)?$/.test(unitToken))) {
    return { quantity: 1, unitPrice: 0, totalPrice: 0 };
  }
  if (totalPrice <= 0) return null;

  if (
    unitPrice === null &&
    !/(?:[RBKNH]?[pP]|idr|chf|eur|usd|gbp|sgd|aud|cad|jpy|rm|[$€£¥￥₩₫₱₹฿]|[.,]\d{2,3})/i.test(
      unitToken
    )
  ) {
    return null;
  }

  let quantity = rawQtyStr
    ? Math.max(
        1,
        Math.round(Number(rawQtyStr.replace(/^[TI]/i, '1').replace(/[xX]/g, '').replace(',', '.')) || 1)
      )
    : 1;

  if (
    rawQtyStr &&
    !/[xX]/.test(rawQtyStr) &&
    unitPrice !== null &&
    unitPrice >= 1 &&
    unitPrice <= 30 &&
    /^\d{1,2}$/.test(unitToken.trim()) &&
    quantity >= 30 &&
    quantity > unitPrice &&
    Math.abs(quantity * unitPrice - totalPrice) / Math.max(1, totalPrice) <= 0.03
  ) {
    return { quantity: Math.round(unitPrice), unitPrice: quantity, totalPrice };
  }

  if (quantity > 99) {
    if (unitPrice !== null && unitPrice > 0) {
      const expected = quantity * unitPrice;
      if (Math.abs(expected - totalPrice) / Math.max(1, totalPrice) > 0.05) {
        return null;
      }
    } else {
      return null;
    }
  }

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

function parseLeadingQtyTwoPriceRow(
  line: string
): { name: string; quantity: number; unitPrice: number; totalPrice: number } | null {
  const withoutSku = line.replace(/^\d{5,14}\s+(?=\d{1,2}\s|\p{L})/u, '');
  const match = withoutSku.match(
    /^(\d{1,3})\s*[x×*]?\s+(.{2,64}?)\s+((?:[RBKNH]?[pP]|idr|chf|sfr|fr\.?|eur|usd|gbp|sgd|aud|cad|jpy|myr|rm|thb|krw|vnd|vnđ|php|inr|rs\.?|cny|rmb|hkd|twd|nzd|brl|mxn|pln|aed|sar|try|us\$|s\$|a\$|ca\$|hk\$|nt\$|nz\$|r\$|mx\$|cn¥|[$€£¥￥₩₫₱₹฿₺])?\s*\d[\d.,'’oO]*)(?:\s*(?:chf|eur|usd|gbp|sgd|aud|cad|myr|rm|thb|krw|vnd|php|inr|cny|pln|aed|sar|try|kr|[$€£¥￥円원₩₫₱₹฿₺]|บาท|元|zł))?\s+((?:[RBKNH]?[pP]|idr|chf|sfr|fr\.?|eur|usd|gbp|sgd|aud|cad|jpy|myr|rm|thb|krw|vnd|vnđ|php|inr|rs\.?|cny|rmb|hkd|twd|nzd|brl|mxn|pln|aed|sar|try|us\$|s\$|a\$|ca\$|hk\$|nt\$|nz\$|r\$|mx\$|cn¥|[$€£¥￥₩₫₱₹฿₺])?\s*\d[\d.,'’oO]*)(?:\s*(?:chf|eur|usd|gbp|sgd|aud|cad|myr|rm|thb|krw|vnd|php|inr|cny|pln|aed|sar|try|kr|[$€£¥￥円원₩₫₱₹฿₺]|บาท|元|zł))?(?:\s+(?:[0-9O]|[ABCTNFEX*]|TX))?$/i
  );
  if (!match) return null;

  const qty = Number(match[1]);
  const rawName = match[2].trim();
  const unitPrice = parseMoneyToken(match[3], true);
  const totalPrice = parseMoneyToken(match[4], true);

  if (!Number.isFinite(qty) || qty < 1 || qty > 99) return null;
  if (unitPrice === null || unitPrice <= 0 || totalPrice === null || totalPrice <= 0) return null;
  if (/^(?:at|for|@|ea|each|lb|lbs|kg|oz)\b/i.test(rawName)) return null;
  if (isHeaderOrNoiseLine(rawName) || SUMMARY_TOTAL_PATTERN.test(rawName)) return null;

  const expected = qty * unitPrice;
  const relDiff = Math.abs(expected - totalPrice) / Math.max(1, expected);
  if (relDiff > 0.03) return null;

  const cleanedName = cleanDishName(rawName);
  if (!isValidDishName(cleanedName)) return null;

  return { name: cleanedName, quantity: qty, unitPrice, totalPrice };
}

function parseFourColumnInvoiceRow(
  line: string
): { name: string; quantity: number; unitPrice: number; totalPrice: number } | null {
  const withoutSku = line.replace(/^\d{5,14}\s+(?=\p{L})/u, '');
  const match = withoutSku.match(
    /^(.{3,64}?)\s+(\d{1,3}(?:[.,][\doO]{1,2})?)\s+(?:(?:hrs?|hours?|pcs?|ea|units?|days?|x|×)\s+)?((?:[RBKNH]?[pP]|idr|chf|sfr|fr\.?|eur|usd|gbp|sgd|aud|cad|jpy|myr|rm|thb|krw|vnd|vnđ|php|inr|rs\.?|cny|rmb|hkd|twd|nzd|brl|mxn|pln|aed|sar|try|us\$|s\$|a\$|ca\$|hk\$|nt\$|nz\$|r\$|mx\$|cn¥|[$€£¥￥₩₫₱₹฿₺])?\s*\d[\d.,'’oO]*)(?:\s*(?:chf|eur|usd|gbp|sgd|aud|cad|myr|rm|thb|krw|vnd|php|inr|cny|pln|aed|sar|try|kr|[$€£¥￥円원₩₫₱₹฿₺]|บาท|元|zł))?\s+((?:[RBKNH]?[pP]|idr|chf|sfr|fr\.?|eur|usd|gbp|sgd|aud|cad|jpy|myr|rm|thb|krw|vnd|vnđ|php|inr|rs\.?|cny|rmb|hkd|twd|nzd|brl|mxn|pln|aed|sar|try|us\$|s\$|a\$|ca\$|hk\$|nt\$|nz\$|r\$|mx\$|cn¥|[$€£¥￥₩₫₱₹฿₺])?\s*\d[\d.,'’oO]*)(?:\s*(?:chf|eur|usd|gbp|sgd|aud|cad|myr|rm|thb|krw|vnd|php|inr|cny|pln|aed|sar|try|kr|[$€£¥￥円원₩₫₱₹฿₺]|บาท|元|zł))?(?:\s+(?:[0-9O]|[ABCTNFEX*]|TX))?$/i
  );
  if (!match) return null;

  const rawName = match[1].trim();
  if (isHeaderOrNoiseLine(rawName) || SUMMARY_TOTAL_PATTERN.test(rawName)) return null;

  const qty = Number(match[2].replace(/[oO]/g, '0').replace(',', '.'));
  const unitPrice = parseMoneyToken(match[3], true);
  const totalPrice = parseMoneyToken(match[4], true);

  if (!Number.isFinite(qty) || qty <= 0 || qty > 500) return null;
  if (unitPrice === null || unitPrice <= 0 || totalPrice === null || totalPrice <= 0) return null;

  const expected = qty * unitPrice;
  const relDiff = Math.abs(expected - totalPrice) / Math.max(1, expected);
  if (relDiff > 0.03) return null;

  const cleanedName = cleanDishName(rawName);
  if (!isValidDishName(cleanedName)) return null;

  return {
    name: cleanedName,
    quantity: Math.max(1, Math.round(qty)),
    unitPrice,
    totalPrice,
  };
}

function parseNameTwoPriceRow(
  line: string
): { name: string; quantity: number; unitPrice: number; totalPrice: number } | null {
  const withoutSku = line.replace(/^\d{5,14}\s+(?=\p{L})/u, '');
  const match = withoutSku.match(
    /^(.{2,64}?)\s+((?:(?:[RBKNH]?[pP]|idr|chf|sfr|fr\.?|eur|usd|gbp|sgd|aud|cad|jpy|myr|rm|thb|krw|vnd|vnđ|php|inr|rs\.?|cny|rmb|hkd|twd|nzd|brl|mxn|sek|nok|dkk|pln|aed|sar|zar|try|us\$|s\$|a\$|ca\$|hk\$|nt\$|nz\$|r\$|mx\$|cn¥|[$€£¥￥₩₫₱₹฿₺])\s*)?\d[\d.,'’oO]*(?:\s*(?:chf|eur|usd|gbp|sgd|aud|cad|idr|rp|jpy|myr|rm|thb|krw|vnd|vnđ|php|inr|cny|rmb|hkd|twd|nzd|brl|mxn|sek|nok|dkk|pln|aed|sar|zar|try|kr|[$€£¥￥円원₩₫₱₹฿₺]|บาท|元|zł))?)\s+((?:(?:[RBKNH]?[pP]|idr|chf|sfr|fr\.?|eur|usd|gbp|sgd|aud|cad|jpy|myr|rm|thb|krw|vnd|vnđ|php|inr|rs\.?|cny|rmb|hkd|twd|nzd|brl|mxn|sek|nok|dkk|pln|aed|sar|zar|try|us\$|s\$|a\$|ca\$|hk\$|nt\$|nz\$|r\$|mx\$|cn¥|[$€£¥￥₩₫₱₹฿₺])\s*)?\d[\d.,'’oO]*(?:\s*(?:chf|eur|usd|gbp|sgd|aud|cad|idr|rp|jpy|myr|rm|thb|krw|vnd|vnđ|php|inr|cny|rmb|hkd|twd|nzd|brl|mxn|sek|nok|dkk|pln|aed|sar|zar|try|kr|[$€£¥￥円원₩₫₱₹฿₺]|บาท|元|zł))?)(?:\s+(?:[0-9O]|[ABCTNFEX*]|TX))?$/i
  );
  if (!match) return null;

  const rawName = match[1].trim();
  const unitRaw = match[2].trim();
  const totalRaw = match[3].trim();

  const tokenHasCurrency = (token: string): boolean => {
    CURRENCY_TOKEN_PATTERN.lastIndex = 0;
    return CURRENCY_TOKEN_PATTERN.test(token);
  };
  const tokenHasMoneyFormat = (token: string): boolean =>
    tokenHasCurrency(token) || /[.,]\d{2,3}\b/.test(token);

  if (!tokenHasMoneyFormat(unitRaw) || !tokenHasMoneyFormat(totalRaw)) return null;

  if (
    !tokenHasCurrency(unitRaw) &&
    tokenHasCurrency(totalRaw) &&
    /^\d{1,2}[.,]00$/.test(unitRaw)
  ) {
    return null;
  }

  if (isHeaderOrNoiseLine(rawName) || SUMMARY_TOTAL_PATTERN.test(rawName)) return null;

  const unitPrice = parseMoneyToken(unitRaw, true);
  const totalPrice = parseMoneyToken(totalRaw, true);
  if (unitPrice === null || unitPrice <= 0 || totalPrice === null || totalPrice <= 0) {
    return null;
  }
  if (totalPrice < unitPrice * 0.98) return null;

  const ratio = totalPrice / unitPrice;
  const quantity = Math.round(ratio);
  if (quantity < 1 || quantity > 99) return null;

  const expected = quantity * unitPrice;
  const relDiff = Math.abs(expected - totalPrice) / Math.max(1, totalPrice);
  if (relDiff > 0.025) return null;

  const cleanedName = cleanDishName(rawName);
  if (!isValidDishName(cleanedName)) return null;

  return { name: cleanedName, quantity, unitPrice, totalPrice };
}

function isHeaderOrNoiseLine(line: string): boolean {
  const lower = line.toLowerCase().trim();
  if (lower.length < 2) return true;
  if (/^\[[*xX ]\]/.test(line)) return true;
  if (/^\d{4,}$/.test(line.replace(/[\s/-]/g, ''))) return true;
  if (/^x{4,}\d{2,}/i.test(line.replace(/\s+/g, ''))) return true;
  if (/^\*{3,}\d{2,}/.test(line.replace(/\s+/g, ''))) return true;
  if (RETAIL_META_LINE_PATTERN.test(line)) return true;
  if (PHONE_LINE_PATTERN.test(line)) return true;
  if (/^page\s+\d+\s+of\s+\d+$/i.test(lower)) return true;
  if (/\b\d{1,2}:\d{2}(?::\d{2})?\b/.test(lower)) return true;
  if (/\d{1,2}時\d{1,2}分/.test(line)) return true;
  if (/\b\d{1,2}[./-]\d{1,2}[./-]\d{2,4}\b/.test(lower)) return true;
  if (/\b20\d{2}[./-]\d{1,2}[./-]\d{1,2}\b/.test(lower)) return true;
  if (parseDateFromSnippet(line) !== null) return true;
  if (ADDRESS_LINE_PATTERN.test(line)) return true;
  if (GENERIC_HEADER_STAMP_PATTERN.test(line.trim())) return true;
  if (TABLE_HEADER_PATTERN.test(line.trim())) return true;
  if (
    /(?:店\s*no|レジ\s*no|卓\s*no|客数|レシート\s*no|お客様\s*no|ありがとう|いらっしゃい|またお越し|毎度|\d+\s*名様)/i.test(
      line
    )
  ) {
    return true;
  }
  if (
    /^(?:no|no\.|nomor|order(?:\s*no)?|inv(?:oice)?(?:\s*no|#)?|date|datum|fecha|tanggal|tgl|time(?:\s*in|\s*out)?|jam|info|table|meja|tisch|purpose|cashier|kasir|manager|server|waiter|pelayan|customer|pelanggan|guest|pax|queue|antrian|bill(?:\s*no)?|ref|store|workstation|operator(?:\s*id)?|transaction(?:\s*number|\s*info)?|register|till|branch|clerk|terminal|approval|trace|batch|auth|merchant\s*id|mid|tid|card|status|pos|city\s*index)\s*[:#]?$/i.test(
      line.trim()
    )
  ) {
    return true;
  }
  if (
    /^(?:no|no\.|nomor|order(?:\s*no)?|inv(?:oice)?(?:\s*no|#)?|date|datum|fecha|tanggal|tgl|time(?:\s*in|\s*out)?|jam|info|table|meja|tisch|purpose|cashier|kasir|manager|server|waiter|pelayan|customer|pelanggan|guest|pax|queue|antrian|bill(?:\s*no)?|ref|store|workstation|operator(?:\s*id)?|transaction(?:\s*number|\s*id)?|register|till|branch|clerk|terminal|approval|trace|batch|auth|merchant\s*id|mid|tid|card|status|pos|city\s*index)\s*[:#\s-]/i.test(
      line.trim()
    )
  ) {
    return true;
  }
  if (
    /\b(?:order|table|tisch|rech\.?\s*nr|invoice|receipt|cashier|kasir|manager|server|served\s*by|bediente|date|datum|fecha|time\s*in|time\s*out|purpose|queue\s*number|please\s*wait|thank\s*you|terima\s*kasih|glad\s+to\s+see|welcome|selamat\s*datang|powered\s*by|shop\s*online|tel\.?|phone|fax\.?|e-?mail|www\.|http|street|st\.|ave\.|suite|subtotal\s*items|qty|unit\s*price|description|article\s*id|article\s*name|vat\s*code|meja|nomor|pesanan|nama|dine\s*in|take\s*away|delivery|mwst\.?\s*nr|steuer|vat\s*no|uid|npwp|abn|gstin|cnpj|trn|nip|cvr|org\.?\s*nr|sdn\.?\s*bhd|familie|instagram|@[\w.]+|wifi|password|workstation|operator\s*id|transaction\s*number|transaction\s*information|verified\s*by\s*device|payment\s*approved|merchant\s*receipt|city\s*index)\b/i.test(
      lower
    )
  ) {
    return true;
  }
  return false;
}

function isSummaryKeywordLine(line: string): boolean {
  const trimmed = line.trim();
  if (GENERIC_HEADER_STAMP_PATTERN.test(trimmed)) return false;
  if (RETAIL_META_LINE_PATTERN.test(trimmed)) return false;
  if (
    /\b(?:tax\s+invoice|vat\s+(?:no|number|reg|id|code)|gst\s*(?:no|reg|id)|gstin|mwst\.?\s*nr|steuer|subtotal\s*items)\b/i.test(
      trimmed
    )
  ) {
    return false;
  }
  return (
    SUMMARY_SUBTOTAL_PATTERN.test(trimmed) ||
    SUMMARY_TOTAL_PATTERN.test(trimmed) ||
    SUMMARY_TAX_PATTERN.test(trimmed) ||
    SUMMARY_SERVICE_PATTERN.test(trimmed) ||
    SUMMARY_TIP_PATTERN.test(trimmed) ||
    SUMMARY_DISCOUNT_PATTERN.test(trimmed)
  );
}

function isReceiptMetadataBoundary(line: string): boolean {
  return /^(?:tel\.?|phone|cashier|kasir|manager|server|waiter|store(?:\s*#)?|st\s*#|op\s*#|te\s*#|tr\s*#|reg(?:ister)?\s*#|lane\s*#|till\s*#|clerk\s*#|trans(?:action)?\s*#|workstation|operator(?:\s*id)?|transaction(?:\s*number|\s*information)?|date|datum|time(?:\s*in)?|table|meja|purpose|invoice\s*(?:no|#)|city\s*index)\b/i.test(
    line.trim()
  );
}

function parseThreeColumnQtyPriceRow(
  line: string
): { name: string; quantity: number; price: number } | null {
  const withoutSku = line.replace(/^\d{5,14}\s+(?=\p{L})/u, '');
  if (/^\d{1,3}\s*[x×*]?\s+\p{L}/u.test(withoutSku)) return null;
  const match = withoutSku.match(
    /^(.{2,64}?)\s+(?:(\d{1,3}(?:[.,]0{1,2})?)\s*[x×]|[x×]\s*(\d{1,3})|(\d{1,3}(?:[.,]0{1,2})?))\s+((?:[RBKNH]?[pP]|idr|chf|sfr|fr\.?|eur|usd|gbp|sgd|aud|cad|jpy|myr|rm|thb|krw|vnd|vnđ|php|inr|rs\.?|cny|rmb|hkd|twd|nzd|brl|mxn|sek|nok|dkk|pln|aed|sar|zar|try|us\$|s\$|a\$|ca\$|hk\$|nt\$|nz\$|r\$|mx\$|cn¥|[$€£¥￥₩₫₱₹฿₺])?\s*\d[\d.,'’]*)(?:\s*(?:chf|eur|usd|gbp|sgd|aud|cad|idr|rp|jpy|myr|rm|thb|krw|vnd|vnđ|php|inr|cny|rmb|hkd|twd|nzd|brl|mxn|sek|nok|dkk|pln|aed|sar|zar|try|kr|[$€£¥￥円원₩₫₱₹฿₺]|บาท|元|zł))?$/i
  );
  if (!match) return null;

  const rawName = match[1].trim();
  const rawQty = (match[2] ?? match[3] ?? match[4] ?? '').trim();
  const qtyNum = Number(rawQty.replace(',', '.'));
  const rawPrice = match[5].trim();
  const hasPriceFormat =
    /(?:[RBKNH]?[pP]|idr|chf|eur|usd|gbp|sgd|aud|cad|jpy|myr|rm|thb|krw|vnd|php|inr|rs\.?|cny|rmb|hkd|twd|nzd|brl|mxn|pln|aed|sar|try|[$€£¥￥円원₩₫₱₹฿₺]|บาท|元|zł|[.,]\d{2,3})/i.test(
      rawPrice
    );

  if (!hasPriceFormat || !Number.isFinite(qtyNum) || qtyNum < 1 || qtyNum > 99) return null;
  if (isHeaderOrNoiseLine(rawName) || SUMMARY_TOTAL_PATTERN.test(rawName)) return null;

  const price = parseMoneyToken(rawPrice, false);
  if (price === null || price <= 0) return null;
  if (/[.,]00$/.test(rawQty) && Math.abs(qtyNum - price) < 0.01 && qtyNum >= 3) return null;

  const cleanedName = cleanDishName(rawName);
  if (!isValidDishName(cleanedName)) return null;

  return { name: cleanedName, quantity: Math.round(qtyNum), price };
}

function stripTrailingUnitPriceAndCurrency(
  raw: string,
  lineTotal?: number
): { cleaned: string; unitPrice: number | null } {
  const withoutTrailingCurrency = raw
    .replace(
      /\s+(?:chf|eur|usd|gbp|sgd|aud|cad|idr|rp|jpy|myr|rm|thb|krw|vnd|vnđ|php|inr|rs\.?|cny|rmb|hkd|twd|nzd|brl|mxn|sek|nok|dkk|pln|aed|sar|zar|try|kr|us\$|s\$|a\$|ca\$|hk\$|nt\$|nz\$|r\$|mx\$|cn¥|[$€£¥￥円원₩₫₱₹฿₺]|บาท|元|zł)$/i,
      ''
    )
    .trim();

  const unitMatch = withoutTrailingCurrency.match(
    /^(.*?)\s+(?:[àaáä@&x×]|ea(?:ch)?)\s*(?:chf|eur|usd|gbp|sgd|aud|cad|idr|rp|jpy|myr|rm|thb|krw|vnd|php|inr|rs\.?|cny|rmb|us\$|s\$|a\$|ca\$|[$€£¥￥₩₫₱₹฿₺])?\s*(\d[\d.,'’]*)(?:\s+(?:chf|eur|usd|gbp|sgd|aud|cad|idr|rp|myr|rm|thb|krw|vnd|[$€£¥￥円원₩₫₱₹฿₺]))?$/i
  );
  if (unitMatch && unitMatch[1].trim().length >= 2) {
    return {
      cleaned: unitMatch[1].trim(),
      unitPrice: parseMoneyToken(unitMatch[2], false),
    };
  }

  const inlineCurrencyUnit = withoutTrailingCurrency.match(
    /^(.*?)\s+(?:chf|eur|usd|gbp|sgd|aud|cad|idr|rp|jpy|myr|rm|thb|krw|vnd|php|inr|rs\.?|cny|rmb|us\$|s\$|a\$|ca\$|[$€£¥￥₩₫₱₹฿₺])\s*(\d[\d.,'’]*)$/i
  );
  if (inlineCurrencyUnit && inlineCurrencyUnit[1].trim().length >= 2) {
    return {
      cleaned: inlineCurrencyUnit[1].trim(),
      unitPrice: parseMoneyToken(inlineCurrencyUnit[2], false),
    };
  }

  if (lineTotal !== undefined && lineTotal > 0) {
    const bareDecimalUnit = withoutTrailingCurrency.match(/^(.*?)\s+(\d[\d.,'’]*[.,]\d{2,3})$/);
    if (bareDecimalUnit && bareDecimalUnit[1].trim().length >= 2) {
      const candidateUnit = parseMoneyToken(bareDecimalUnit[2], false);
      if (candidateUnit !== null && candidateUnit > 0 && lineTotal >= candidateUnit * 0.98) {
        const ratio = lineTotal / candidateUnit;
        const nearest = Math.round(ratio);
        if (
          nearest >= 1 &&
          nearest <= 99 &&
          Math.abs(nearest * candidateUnit - lineTotal) / Math.max(1, lineTotal) <= 0.025
        ) {
          return {
            cleaned: bareDecimalUnit[1].trim(),
            unitPrice: candidateUnit,
          };
        }
      }
    }
  }

  return { cleaned: withoutTrailingCurrency, unitPrice: null };
}

function repairOcrWordChars(text: string): string {
  return text
    .split(/(\s+)/)
    .map((token) => {
      if (!token || /^\s+$/.test(token)) return token;
      const letters = (token.match(/[a-zA-Z]/g) ?? []).length;
      if (letters < 3) return token;
      if (/\d+(?:ml|cl|dl|l|g|kg|mg|oz|lb|cm|mm|in|x|pcs|pack|in1)\b/i.test(token)) {
        return token;
      }
      if (/^[a-zA-Z]{1,2}\d{1,3}$/.test(token)) return token;
      return token
        .replace(/(?<=[a-z])1(?=[a-z])/g, 'l')
        .replace(/(?<=[a-z]{2})11\b/g, 'll')
        .replace(/(?<=[a-z]{2})1\b/g, 'l')
        .replace(/(?<=[a-z])0(?=[a-z])/g, 'o');
    })
    .join('');
}

function stripInlineBarcodes(raw: string): string {
  return raw
    .replace(/^(?:[A-Z]\s+)?#?\d{5,14}\s+(?=\p{L})/u, '')
    .replace(/\s+\d{5,6}\s+\d{5,6}(?:\s+[A-Z])?\s*$/u, '')
    .replace(/\s+#?\(?0?\d{6,14}\)?(?:\s+[A-Z])?\s*$/u, '')
    .replace(/\s+#?\d{8,14}(?=\s)/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function cleanDishName(raw: string): string {
  let cleaned = stripInlineBarcodes(raw)
    .replace(
      /^(?:0\d{2,3}|\d{3,4}(?=\s+[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Hangul}]))\s+/u,
      ''
    )
    .replace(/^(?:[0-9]{1,2}|[£¥§|©°®•*+~:;,.]{1,2})\s+(?=\p{L})/u, '')
    .replace(/\s+(?:chf|eur|usd|gbp|sgd|aud|cad|idr|rp|jpy|myr|rm|thb|krw|vnd)$/i, '')
    .replace(/\s+[A-Za-z|]{1,2}$/, '')
    .replace(/^[\[|_.\s]+/, '')
    .trim();

  if (!cleaned.includes(')')) {
    cleaned = cleaned.replace(/^\((?=\p{L}{2,})/u, 'C');
  }

  return repairOcrWordChars(cleaned).trim().slice(0, 72);
}

function isValidDishName(name: string): boolean {
  const trimmed = name.trim();
  if (!trimmed || trimmed.length < 2) return false;
  if (FORBIDDEN_ITEM_NAME_PATTERN.test(trimmed)) return false;
  if (SUMMARY_TOTAL_PATTERN.test(trimmed) || SUMMARY_SUBTOTAL_PATTERN.test(trimmed)) return false;
  if (PAYMENT_TENDER_PATTERN.test(trimmed) || SUMMARY_ROUNDING_PATTERN.test(trimmed)) return false;
  if (ITEM_COUNT_BOUNDARY_PATTERN.test(trimmed)) return false;
  if (
    /^(?:[RBKNH]?[pP]|idr|usd|sgd|eur|gbp|jpy|chf|aud|cad|myr|rm|thb|krw|vnd)\s*[\d.,oOIl]+$/i.test(
      trimmed
    )
  ) {
    return false;
  }
  if (parseMoneyToken(trimmed, false) !== null) return false;

  const hasCjkOrThaiOrArabic = /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Hangul}\p{Script=Thai}\p{Script=Arabic}]/u.test(
    trimmed
  );
  if (hasCjkOrThaiOrArabic) {
    return /[\p{L}]{2,}/u.test(trimmed);
  }
  return /\p{L}{3,}/u.test(trimmed);
}

function extractDocumentTitle(lines: readonly string[]): string {
  let bestTitle = 'Scanned Receipt';
  let bestScore = -1;

  const maxHeaderLines = Math.min(10, lines.length);
  for (let i = 0; i < maxHeaderLines; i += 1) {
    const line = lines[i].trim();
    if (!line) continue;
    if (
      i >= 2 &&
      (isHeaderOrNoiseLine(line) ||
        parseQtyPriceTotalLine(line) !== null ||
        extractTrailingAmount(line) !== null)
    ) {
      if (bestScore > 0) break;
      continue;
    }

    if (line.length < 3 || line.length > 48) continue;
    if (isHeaderOrNoiseLine(line)) continue;
    if (ADDRESS_LINE_PATTERN.test(line)) continue;
    if (PAYMENT_TENDER_PATTERN.test(line) || SUMMARY_TOTAL_PATTERN.test(line)) continue;
    if (/\d{3,}/.test(line)) continue;

    const letters = (line.match(/\p{L}/gu) ?? []).length;
    const symbols = (line.match(/[^\p{L}\p{N}\s&'.-]/gu) ?? []).length;
    if (letters < 3 || letters / line.length < 0.55 || symbols > 2) continue;

    let score = 20 - i * 1.5;
    if (line.length >= 5 && line.length <= 32) score += 8;
    const hasMixedCase = /\p{Lu}/u.test(line) && /\p{Ll}/u.test(line);
    if (hasMixedCase) score += 6;
    if (symbols === 0) score += 4;

    if (score > bestScore) {
      bestScore = score;
      bestTitle = line;
    }
  }

  return bestTitle;
}

const MONTH_MAP: Record<string, number> = {
  jan: 1,
  january: 1,
  januari: 1,
  januar: 1,
  janvier: 1,
  enero: 1,
  ene: 1,
  feb: 2,
  february: 2,
  februari: 2,
  februar: 2,
  fev: 2,
  fév: 2,
  février: 2,
  febrero: 2,
  mar: 3,
  march: 3,
  maret: 3,
  märz: 3,
  marz: 3,
  mars: 3,
  marzo: 3,
  apr: 4,
  april: 4,
  avr: 4,
  avril: 4,
  abr: 4,
  abril: 4,
  may: 5,
  mei: 5,
  mai: 5,
  mayo: 5,
  jun: 6,
  june: 6,
  juni: 6,
  juin: 6,
  junio: 6,
  jul: 7,
  july: 7,
  juli: 7,
  juil: 7,
  juillet: 7,
  julio: 7,
  aug: 8,
  august: 8,
  agu: 8,
  agustus: 8,
  aout: 8,
  août: 8,
  ago: 8,
  agosto: 8,
  sep: 9,
  sept: 9,
  september: 9,
  septembre: 9,
  septiembre: 9,
  oct: 10,
  october: 10,
  okt: 10,
  oktober: 10,
  octobre: 10,
  octubre: 10,
  nov: 11,
  november: 11,
  novembre: 11,
  noviembre: 11,
  dec: 12,
  december: 12,
  des: 12,
  desember: 12,
  dez: 12,
  dezember: 12,
  déc: 12,
  décembre: 12,
  dic: 12,
  diciembre: 12,
};

function parseDateFromSnippet(text: string): string | null {
  const cjkMatch = text.match(/(20\d{2})\s*[年년]\s*(\d{1,2})\s*[月월]\s*(\d{1,2})\s*[日일]?/);
  if (cjkMatch) {
    const [, y, m, d] = cjkMatch;
    return `${y}-${m.padStart(2, '0')}-${d.padStart(2, '0')}`;
  }
  const isoMatch = text.match(/\b(20\d{2})[./-](\d{1,2})[./-](\d{1,2})\b/);
  if (isoMatch) {
    const [, y, m, d] = isoMatch;
    return `${y}-${m.padStart(2, '0')}-${d.padStart(2, '0')}`;
  }
  const dmyMatch = text.match(/\b(\d{1,2})[./-](\d{1,2})[./-](20\d{2})\b/);
  if (dmyMatch) {
    const [, a, b, y] = dmyMatch;
    const first = Number(a);
    const second = Number(b);
    if (first >= 1 && first <= 31 && second >= 1 && second <= 12) {
      return `${y}-${String(second).padStart(2, '0')}-${String(first).padStart(2, '0')}`;
    }
    if (first >= 1 && first <= 12 && second >= 13 && second <= 31) {
      return `${y}-${String(first).padStart(2, '0')}-${String(second).padStart(2, '0')}`;
    }
  }
  const dMonY = text.match(/\b(\d{1,2})\.?\s+([\p{L}]{3,10}),?\s+(20\d{2})\b/u);
  if (dMonY) {
    const month = MONTH_MAP[dMonY[2].toLowerCase()];
    const day = Number(dMonY[1]);
    if (month && day >= 1 && day <= 31) {
      return `${dMonY[3]}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
    }
  }
  const monDY = text.match(/\b([\p{L}]{3,10})\s+(\d{1,2}),?\s+(20\d{2})\b/u);
  if (monDY) {
    const month = MONTH_MAP[monDY[1].toLowerCase()];
    const day = Number(monDY[2]);
    if (month && day >= 1 && day <= 31) {
      return `${monDY[3]}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
    }
  }
  return null;
}

export function extractReceiptDate(rawText: string): string | null {
  return parseDateFromSnippet(rawText);
}

export function extractInvoiceMetadata(rawText: string): ParsedInvoiceMetadata {
  const lines = rawText
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);

  let invoiceNumber: string | null = null;
  let issueDate: string | null = null;
  let dueDate: string | null = null;

  for (const line of lines) {
    if (!invoiceNumber) {
      const invMatch = line.match(
        /(?:invoice\s*(?:no\.?|number|#)|inv\.?\s*(?:no\.?|#)|rechnung(?:s?nr\.?)?|facture\s*n[°o]?|faktur\s*no\.?|bill\s*no\.?|^no\.?)\s*[:#-]?\s*([A-Z0-9][A-Z0-9/-]{3,28})\b/i
      );
      if (invMatch && /\d/.test(invMatch[1])) {
        invoiceNumber = invMatch[1].trim();
      }
    }

    if (
      !dueDate &&
      /\b(?:due\s*date|payment\s*due|jatuh\s*tempo|f[aä]llig(?:keit)?|[eé]ch[eé]ance|vencimiento)\b/i.test(
        line
      )
    ) {
      dueDate = parseDateFromSnippet(line);
      continue;
    }

    if (
      !issueDate &&
      /\b(?:date|invoice\s*date|issue\s*date|tanggal|tgl|datum)\b/i.test(line)
    ) {
      issueDate = parseDateFromSnippet(line);
    }
  }

  if (!issueDate) {
    issueDate = extractReceiptDate(rawText);
  }

  return { invoiceNumber, issueDate, dueDate };
}

export function parseReceiptText(rawText: string): ParsedReceiptData {
  const lines = rawText
    .split(/\r?\n/)
    .map(normalizeReceiptLine)
    .filter(Boolean);

  const title = extractDocumentTitle(lines);

  const items: Array<{ name: string; quantity: number; price: number }> = [];
  const allAmounts: number[] = [];
  const allPriceTokens: string[] = [];
  let subtotal: number | null = null;
  let taxAmount = 0;
  let serviceAmount = 0;
  let tipAmount = 0;
  let inlineDiscountTotal = 0;
  let footerDiscountSum = 0;
  let explicitDiscountTotal: number | null = null;
  let total: number | null = null;
  let sawServiceLine = false;
  let inFooterSection = false;
  let pendingFooterKind: 'subtotal' | 'service' | 'tax' | 'total' | null = null;
  let pendingNameParts: string[] = [];

  let seenTableHeader = false;

  for (let lineIdx = 0; lineIdx < lines.length; lineIdx += 1) {
    const line = lines[lineIdx];

    if (!inFooterSection && TABLE_HEADER_PATTERN.test(line)) {
      seenTableHeader = true;
      items.length = 0;
      allAmounts.length = 0;
      allPriceTokens.length = 0;
      pendingNameParts = [];
      continue;
    }

    if (!inFooterSection && !seenTableHeader && items.length <= 2 && isReceiptMetadataBoundary(line)) {
      items.length = 0;
      allAmounts.length = 0;
      allPriceTokens.length = 0;
      pendingNameParts = [];
      continue;
    }

    if (CONVERSION_LINE_PATTERN.test(line)) {
      if (items.length > 0) inFooterSection = true;
      pendingFooterKind = null;
      pendingNameParts = [];
      continue;
    }

    if (ITEM_COUNT_BOUNDARY_PATTERN.test(line) || /\bnumber\s+of\s+items\b/i.test(line)) {
      if (items.length > 0) inFooterSection = true;
      pendingFooterKind = null;
      pendingNameParts = [];
      continue;
    }

    if (PAYMENT_TENDER_PATTERN.test(line)) {
      if (items.length > 0) inFooterSection = true;
      pendingFooterKind = null;
      pendingNameParts = [];
      const embeddedTotal = line.match(
        /\b(?:grand\s*total|total)\s*[:=]?\s*(?:[RBKNH]?[pP]|idr|chf|eur|usd|gbp|sgd|aud|cad|jpy|[$€£¥])?\s*(\d[\d.,'’]*)\b/i
      );
      if (total === null && embeddedTotal && !/\btender(?:ed)?\s+total\b/i.test(line)) {
        const parsedTotal = parseMoneyToken(embeddedTotal[1], false);
        if (parsedTotal !== null && parsedTotal > 0) {
          total = parsedTotal;
          allAmounts.push(parsedTotal);
        }
      }
      continue;
    }

    if (SUMMARY_ROUNDING_PATTERN.test(line)) {
      if (items.length > 0) inFooterSection = true;
      pendingFooterKind = null;
      pendingNameParts = [];
      continue;
    }

    if (pendingFooterKind) {
      const standaloneMoney = parseMoneyToken(line, true);
      if (standaloneMoney !== null && standaloneMoney > 0) {
        allAmounts.push(standaloneMoney);
        allPriceTokens.push(line);
        if (pendingFooterKind === 'subtotal') subtotal = standaloneMoney;
        if (pendingFooterKind === 'service') serviceAmount += standaloneMoney;
        if (pendingFooterKind === 'tax') taxAmount += standaloneMoney;
        if (pendingFooterKind === 'total') total = standaloneMoney;
        pendingFooterKind = null;
        continue;
      }
    }

    if (!inFooterSection && pendingNameParts.length > 0 && STANDALONE_BARCODE_LINE_PATTERN.test(line)) {
      continue;
    }

    if (!isSummaryKeywordLine(line) && isHeaderOrNoiseLine(line)) {
      pendingFooterKind = null;
      pendingNameParts = [];
      continue;
    }

    if (!inFooterSection) {
      const qtyPriceRow = parseQtyPriceTotalLine(line);
      if (qtyPriceRow) {
        if (qtyPriceRow.totalPrice <= 0) {
          pendingNameParts = [];
          continue;
        }
        allAmounts.push(qtyPriceRow.totalPrice);
        allPriceTokens.push(line);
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

      const leadingQtyRow = parseLeadingQtyTwoPriceRow(line);
      if (leadingQtyRow) {
        allAmounts.push(leadingQtyRow.totalPrice);
        allPriceTokens.push(line);
        pendingNameParts = [];
        items.push({
          name: leadingQtyRow.name,
          quantity: leadingQtyRow.quantity,
          price: leadingQtyRow.totalPrice,
        });
        continue;
      }

      const fourColRow = parseFourColumnInvoiceRow(line);
      if (fourColRow) {
        allAmounts.push(fourColRow.totalPrice);
        allPriceTokens.push(line);
        pendingNameParts = [];
        items.push({
          name: fourColRow.name,
          quantity: fourColRow.quantity,
          price: fourColRow.totalPrice,
        });
        continue;
      }

      const nameTwoPriceRow = parseNameTwoPriceRow(line);
      if (nameTwoPriceRow) {
        allAmounts.push(nameTwoPriceRow.totalPrice);
        allPriceTokens.push(line);
        pendingNameParts = [];
        items.push({
          name: nameTwoPriceRow.name,
          quantity: nameTwoPriceRow.quantity,
          price: nameTwoPriceRow.totalPrice,
        });
        continue;
      }

      const threeColRow = parseThreeColumnQtyPriceRow(line);
      if (threeColRow) {
        allAmounts.push(threeColRow.price);
        allPriceTokens.push(line);
        pendingNameParts = [];
        items.push(threeColRow);
        continue;
      }

      if (pendingNameParts.length > 0) {
        const hasStandalonePriceFormat =
          CURRENCY_TOKEN_PATTERN.test(line) || /[.,]\d{2,3}\s*$/.test(line);
        CURRENCY_TOKEN_PATTERN.lastIndex = 0;
        if (hasStandalonePriceFormat && !/\p{L}{4,}/u.test(line)) {
          const standalonePrice = parseMoneyToken(line, true);
          if (standalonePrice !== null && standalonePrice > 0) {
            const candidateName = cleanDishName(pendingNameParts.join(' ').trim());
            pendingNameParts = [];
            if (isValidDishName(candidateName)) {
              allAmounts.push(standalonePrice);
              allPriceTokens.push(line);
              items.push({
                name: candidateName,
                quantity: 1,
                price: standalonePrice,
              });
              continue;
            }
          }
        }
      }
    }

    const extracted = extractTrailingAmount(line);
    if (!extracted) {
      if (isHeaderOrNoiseLine(line)) {
        pendingFooterKind = null;
        pendingNameParts = [];
        continue;
      }
      if (items.length > 0 && SUMMARY_SUBTOTAL_PATTERN.test(line)) {
        pendingFooterKind = 'subtotal';
        inFooterSection = true;
        pendingNameParts = [];
        continue;
      }
      if (items.length > 0 && SUMMARY_SERVICE_PATTERN.test(line)) {
        sawServiceLine = true;
        pendingFooterKind = 'service';
        inFooterSection = true;
        pendingNameParts = [];
        continue;
      }
      if (items.length > 0 && SUMMARY_TAX_PATTERN.test(line)) {
        if (!TAX_INCLUSIVE_PATTERN.test(line)) {
          pendingFooterKind = 'tax';
        }
        inFooterSection = true;
        pendingNameParts = [];
        continue;
      }
      if (items.length > 0 && SUMMARY_TOTAL_PATTERN.test(line)) {
        pendingFooterKind = 'total';
        inFooterSection = true;
        pendingNameParts = [];
        continue;
      }
      if (
        !inFooterSection &&
        /\p{L}{2,}/u.test(line) &&
        !SUMMARY_TOTAL_PATTERN.test(line) &&
        !SUMMARY_SUBTOTAL_PATTERN.test(line) &&
        !SUMMARY_TAX_PATTERN.test(line)
      ) {
        pendingNameParts = [line];
      }
      continue;
    }

    pendingFooterKind = null;
    const { label, amount, rawAmount } = extracted;

    if (PAYMENT_TENDER_PATTERN.test(label) || SUMMARY_ROUNDING_PATTERN.test(label)) {
      if (items.length > 0) inFooterSection = true;
      pendingNameParts = [];
      continue;
    }

    if (EXPLICIT_DISCOUNT_TOTAL_PATTERN.test(label)) {
      explicitDiscountTotal = Math.abs(amount);
      if (items.length > 0) inFooterSection = true;
      pendingNameParts = [];
      continue;
    }
    if (SUMMARY_DISCOUNT_PATTERN.test(label) || amount < 0) {
      if (inFooterSection) {
        footerDiscountSum += Math.abs(amount);
      } else {
        inlineDiscountTotal += Math.abs(amount);
      }
      pendingNameParts = [];
      continue;
    }

    if (!isSummaryKeywordLine(label) && isHeaderOrNoiseLine(label)) {
      pendingNameParts = [];
      continue;
    }

    if (amount > 0) {
      allAmounts.push(Math.abs(amount));
      allPriceTokens.push(rawAmount);
    }

    if (SUMMARY_SUBTOTAL_PATTERN.test(label)) {
      subtotal = Math.abs(amount);
      if (items.length > 0) inFooterSection = true;
      pendingNameParts = [];
      continue;
    }
    if (
      (SUMMARY_TOTAL_PATTERN.test(label) || /^[\[\]|l1|f\s]*otal$/i.test(label)) &&
      !/sub|sui|svb/i.test(label) &&
      !CONVERSION_LINE_PATTERN.test(label)
    ) {
      total = Math.abs(amount);
      if (items.length > 0) inFooterSection = true;
      pendingNameParts = [];
      continue;
    }
    if (SUMMARY_TAX_PATTERN.test(label) || (inFooterSection && /^ax$/i.test(label))) {
      if (!TAX_INCLUSIVE_PATTERN.test(label)) {
        taxAmount += Math.abs(amount);
      }
      if (items.length > 0) inFooterSection = true;
      pendingNameParts = [];
      continue;
    }
    if (
      SUMMARY_SERVICE_PATTERN.test(label) ||
      (inFooterSection && /^(?:charge|rge|marge)$/i.test(label))
    ) {
      sawServiceLine = true;
      serviceAmount += Math.abs(amount);
      if (items.length > 0) inFooterSection = true;
      pendingNameParts = [];
      continue;
    }
    if (SUMMARY_TIP_PATTERN.test(label)) {
      tipAmount += Math.abs(amount);
      if (items.length > 0) inFooterSection = true;
      pendingNameParts = [];
      continue;
    }

    if (inFooterSection || amount <= 0) {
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

    const unitStripped = stripTrailingUnitPriceAndCurrency(cleanName, Math.abs(amount));
    cleanName = unitStripped.cleaned;
    const inlineUnitPrice = unitStripped.unitPrice;

    const joinedQtyPrefix = cleanName.match(/^(\d{1,2})\s*[x×*@]\s*(\p{L}.+)$/iu);
    if (joinedQtyPrefix) {
      const parsedQty = Number(joinedQtyPrefix[1]);
      if (parsedQty >= 1 && parsedQty <= 99 && joinedQtyPrefix[2].trim().length >= 2) {
        quantity = parsedQty;
        cleanName = joinedQtyPrefix[2].trim();
      }
    } else {
      const spacedQtyPrefix = cleanName.match(/^(\d{1,2})\s+(\p{L}.+)$/u);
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

  const currency = detectCurrency(lines, rawText, allAmounts, allPriceTokens);
  const hasHighMagnitudeValues =
    items.some((item) => item.price >= 1000) ||
    (total !== null && total >= 1000) ||
    (subtotal !== null && subtotal >= 1000);
  let filteredItems =
    (currency === 'IDR' || currency === 'KRW') && hasHighMagnitudeValues
      ? items.filter((item) => item.price >= 100)
      : currency === 'VND' && hasHighMagnitudeValues
        ? items.filter((item) => item.price >= 1000)
        : items;

  const anchorTarget = subtotal ?? total;
  if (anchorTarget !== null && anchorTarget > 0 && filteredItems.length >= 2) {
    while (filteredItems.length >= 2) {
      const restSum = filteredItems
        .slice(1)
        .reduce((sum, item) => sum + item.price, 0);
      if (Math.abs(restSum - anchorTarget) <= Math.max(0.05, anchorTarget * 0.01)) {
        filteredItems = filteredItems.slice(1);
      } else {
        break;
      }
    }
  }

  if (filteredItems.length >= 2) {
    const last = filteredItems[filteredItems.length - 1];
    const precedingSum = filteredItems
      .slice(0, -1)
      .reduce((sum, item) => sum + item.price, 0);
    const matchesTotal =
      total !== null &&
      Math.abs(last.price - total) <= Math.max(0.05, total * 0.01) &&
      Math.abs(precedingSum - total) <= Math.max(0.05, total * 0.01);
    const looksLikeSummaryLeak =
      last.name.split(/\s+/).length === 1 &&
      last.name.length <= 8 &&
      Math.abs(last.price - precedingSum) <= Math.max(0.05, precedingSum * 0.01) &&
      total === null;

    if (matchesTotal || looksLikeSummaryLeak) {
      if (total === null) {
        total = last.price;
      }
      filteredItems = filteredItems.slice(0, -1);
    }
  }

  let discountAmount =
    explicitDiscountTotal !== null
      ? explicitDiscountTotal
      : footerDiscountSum > 0
        ? footerDiscountSum
        : inlineDiscountTotal;

  const itemsSum = filteredItems.reduce((sum, item) => sum + item.price, 0);
  const baseTotal = subtotal ?? itemsSum;
  const maxSaneExtra = baseTotal > 0 ? Math.max(baseTotal * 0.55, 500) : 100000;

  if (taxAmount > maxSaneExtra || taxAmount >= 1_000_000_000) taxAmount = 0;
  if (serviceAmount > maxSaneExtra || serviceAmount >= 1_000_000_000) serviceAmount = 0;
  if (tipAmount > maxSaneExtra || tipAmount >= 1_000_000_000) tipAmount = 0;
  if (discountAmount > Math.max(baseTotal, 500) || discountAmount >= 1_000_000_000) {
    discountAmount = 0;
  }

  if (
    total !== null &&
    itemsSum > 0 &&
    taxAmount > 0 &&
    Math.abs(itemsSum - total) <= Math.max(0.05, total * 0.01)
  ) {
    taxAmount = 0;
  }

  if (total !== null && itemsSum > 0 && total < itemsSum) {
    const impliedDiscount = roundAmount(
      itemsSum + taxAmount + serviceAmount + tipAmount - total,
      currency
    );
    if (
      impliedDiscount > 0 &&
      impliedDiscount < itemsSum &&
      discountAmount > 0 &&
      Math.abs(discountAmount - impliedDiscount) > 0.05
    ) {
      discountAmount = impliedDiscount;
    }
  }

  if (total !== null && baseTotal > 0 && total < baseTotal * 0.35 && discountAmount === 0) {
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
