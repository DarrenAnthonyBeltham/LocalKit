export interface CurrencyMeta {
  code: string;
  symbol: string;
  name: string;
  decimals: number;
  minorFactor: number;
  spaceAfterSymbol: boolean;
}

export const GLOBAL_CURRENCIES: readonly CurrencyMeta[] = [
  { code: 'USD', symbol: '$', name: 'US Dollar', decimals: 2, minorFactor: 100, spaceAfterSymbol: false },
  { code: 'EUR', symbol: '€', name: 'Euro', decimals: 2, minorFactor: 100, spaceAfterSymbol: false },
  { code: 'GBP', symbol: '£', name: 'British Pound', decimals: 2, minorFactor: 100, spaceAfterSymbol: false },
  { code: 'CHF', symbol: 'CHF', name: 'Swiss Franc', decimals: 2, minorFactor: 100, spaceAfterSymbol: true },
  { code: 'JPY', symbol: '¥', name: 'Japanese Yen', decimals: 0, minorFactor: 1, spaceAfterSymbol: false },
  { code: 'CNY', symbol: 'CN¥', name: 'Chinese Yuan', decimals: 2, minorFactor: 100, spaceAfterSymbol: false },
  { code: 'KRW', symbol: '₩', name: 'South Korean Won', decimals: 0, minorFactor: 1, spaceAfterSymbol: false },
  { code: 'SGD', symbol: 'S$', name: 'Singapore Dollar', decimals: 2, minorFactor: 100, spaceAfterSymbol: false },
  { code: 'AUD', symbol: 'A$', name: 'Australian Dollar', decimals: 2, minorFactor: 100, spaceAfterSymbol: false },
  { code: 'CAD', symbol: 'CA$', name: 'Canadian Dollar', decimals: 2, minorFactor: 100, spaceAfterSymbol: false },
  { code: 'NZD', symbol: 'NZ$', name: 'New Zealand Dollar', decimals: 2, minorFactor: 100, spaceAfterSymbol: false },
  { code: 'HKD', symbol: 'HK$', name: 'Hong Kong Dollar', decimals: 2, minorFactor: 100, spaceAfterSymbol: false },
  { code: 'TWD', symbol: 'NT$', name: 'Taiwan Dollar', decimals: 0, minorFactor: 1, spaceAfterSymbol: false },
  { code: 'INR', symbol: '₹', name: 'Indian Rupee', decimals: 2, minorFactor: 100, spaceAfterSymbol: false },
  { code: 'IDR', symbol: 'Rp', name: 'Indonesian Rupiah', decimals: 0, minorFactor: 1, spaceAfterSymbol: true },
  { code: 'MYR', symbol: 'RM', name: 'Malaysian Ringgit', decimals: 2, minorFactor: 100, spaceAfterSymbol: true },
  { code: 'THB', symbol: '฿', name: 'Thai Baht', decimals: 2, minorFactor: 100, spaceAfterSymbol: false },
  { code: 'PHP', symbol: '₱', name: 'Philippine Peso', decimals: 2, minorFactor: 100, spaceAfterSymbol: false },
  { code: 'VND', symbol: '₫', name: 'Vietnamese Dong', decimals: 0, minorFactor: 1, spaceAfterSymbol: false },
  { code: 'BRL', symbol: 'R$', name: 'Brazilian Real', decimals: 2, minorFactor: 100, spaceAfterSymbol: false },
  { code: 'MXN', symbol: 'MX$', name: 'Mexican Peso', decimals: 2, minorFactor: 100, spaceAfterSymbol: false },
  { code: 'SEK', symbol: 'kr', name: 'Swedish Krona', decimals: 2, minorFactor: 100, spaceAfterSymbol: true },
  { code: 'NOK', symbol: 'kr', name: 'Norwegian Krone', decimals: 2, minorFactor: 100, spaceAfterSymbol: true },
  { code: 'DKK', symbol: 'kr', name: 'Danish Krone', decimals: 2, minorFactor: 100, spaceAfterSymbol: true },
  { code: 'PLN', symbol: 'zł', name: 'Polish Zloty', decimals: 2, minorFactor: 100, spaceAfterSymbol: true },
  { code: 'AED', symbol: 'AED', name: 'UAE Dirham', decimals: 2, minorFactor: 100, spaceAfterSymbol: true },
  { code: 'SAR', symbol: 'SAR', name: 'Saudi Riyal', decimals: 2, minorFactor: 100, spaceAfterSymbol: true },
  { code: 'ZAR', symbol: 'R', name: 'South African Rand', decimals: 2, minorFactor: 100, spaceAfterSymbol: false },
  { code: 'TRY', symbol: '₺', name: 'Turkish Lira', decimals: 2, minorFactor: 100, spaceAfterSymbol: false },
];

export const GLOBAL_CURRENCY_CODES: readonly string[] = GLOBAL_CURRENCIES.map((c) => c.code);

export const GLOBAL_CURRENCY_MAP: Record<string, CurrencyMeta> = Object.fromEntries(
  GLOBAL_CURRENCIES.map((c) => [c.code, c])
);

export const GLOBAL_CURRENCY_SYMBOLS: Record<string, string> = Object.fromEntries(
  GLOBAL_CURRENCIES.map((c) => [c.code, c.spaceAfterSymbol ? `${c.symbol} ` : c.symbol])
);

export function getCurrencyMeta(code: string): CurrencyMeta {
  return (
    GLOBAL_CURRENCY_MAP[code.toUpperCase()] ?? {
      code: code.toUpperCase() || 'USD',
      symbol: code.toUpperCase() || '$',
      name: code.toUpperCase() || 'Currency',
      decimals: 2,
      minorFactor: 100,
      spaceAfterSymbol: true,
    }
  );
}

export function roundCurrencyAmount(amount: number, code: string): number {
  const { minorFactor } = getCurrencyMeta(code);
  const safe = Number.isFinite(amount) ? amount : 0;
  return Math.round(safe * minorFactor) / minorFactor;
}

export function formatCurrencyAmount(amount: number, code: string): string {
  const meta = getCurrencyMeta(code);
  const rounded = roundCurrencyAmount(amount, code);
  const absFormatted = Math.abs(rounded).toLocaleString('en-US', {
    minimumFractionDigits: meta.decimals,
    maximumFractionDigits: meta.decimals,
  });
  const sign = rounded < 0 ? '-' : '';
  const sep = meta.spaceAfterSymbol ? ' ' : '';
  return `${sign}${meta.symbol}${sep}${absFormatted}`;
}
