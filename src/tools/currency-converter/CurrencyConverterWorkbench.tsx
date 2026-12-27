import { useEffect, useMemo, useState } from 'react';
import { ArrowLeftRight, Check, Copy, RefreshCw, Trash2 } from 'lucide-react';
import {
  GLOBAL_CURRENCIES,
  formatCurrencyAmount,
  getCurrencyMeta,
} from '../../lib/currencies';

const FX_STORAGE_KEY = 'localkit_manual_fx_v1';

interface ManualRateEntry {
  ratePerBase: number;
  updatedAt: string;
}

interface StoredFxState {
  baseCurrency: string;
  rates: Record<string, ManualRateEntry>;
}

const EXAMPLE_RATES_USD: Record<string, number> = {
  USD: 1,
  EUR: 0.92,
  GBP: 0.79,
  CHF: 0.88,
  JPY: 150,
  CNY: 7.2,
  KRW: 1350,
  SGD: 1.34,
  AUD: 1.52,
  CAD: 1.36,
  NZD: 1.65,
  HKD: 7.8,
  TWD: 32,
  INR: 83.5,
  IDR: 15800,
  MYR: 4.7,
  THB: 36,
  PHP: 56,
  VND: 24500,
  BRL: 5.0,
  MXN: 17.2,
  SEK: 10.5,
  NOK: 10.8,
  DKK: 6.85,
  PLN: 4.0,
  AED: 3.67,
  SAR: 3.75,
  ZAR: 18.7,
  TRY: 32,
};

function createEmptyState(): StoredFxState {
  return {
    baseCurrency: 'USD',
    rates: {
      USD: { ratePerBase: 1, updatedAt: new Date().toISOString() },
    },
  };
}

function loadStoredFx(): StoredFxState {
  if (typeof window === 'undefined') return createEmptyState();
  try {
    const raw = localStorage.getItem(FX_STORAGE_KEY);
    if (!raw) return createEmptyState();
    const rawParsed: unknown = JSON.parse(raw);
    if (!rawParsed || typeof rawParsed !== 'object' || Array.isArray(rawParsed)) {
      return createEmptyState();
    }
    const parsed = rawParsed as Partial<StoredFxState>;
    const baseCurrency =
      typeof parsed.baseCurrency === 'string' && parsed.baseCurrency.length === 3
        ? parsed.baseCurrency
        : 'USD';
    const rates: Record<string, ManualRateEntry> = {};
    if (parsed.rates && typeof parsed.rates === 'object') {
      for (const [code, entry] of Object.entries(parsed.rates)) {
        if (
          entry &&
          typeof entry.ratePerBase === 'number' &&
          Number.isFinite(entry.ratePerBase) &&
          entry.ratePerBase > 0
        ) {
          rates[code] = {
            ratePerBase: entry.ratePerBase,
            updatedAt: typeof entry.updatedAt === 'string' ? entry.updatedAt : '',
          };
        }
      }
    }
    rates[baseCurrency] = { ratePerBase: 1, updatedAt: rates[baseCurrency]?.updatedAt ?? '' };
    return { baseCurrency, rates };
  } catch {
    return createEmptyState();
  }
}

export default function CurrencyConverterWorkbench() {
  const [state, setState] = useState<StoredFxState>(createEmptyState);
  const [amountRaw, setAmountRaw] = useState('100');
  const [fromCode, setFromCode] = useState('USD');
  const [toCode, setToCode] = useState('EUR');
  const [filterText, setFilterText] = useState('');
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    setState(loadStoredFx());
  }, []);

  function persist(next: StoredFxState) {
    setState(next);
    try {
      localStorage.setItem(FX_STORAGE_KEY, JSON.stringify(next));
    } catch {}
  }

  function loadEditableExamples() {
    const now = new Date().toISOString();
    const rates: Record<string, ManualRateEntry> = {};
    for (const c of GLOBAL_CURRENCIES) {
      const example = EXAMPLE_RATES_USD[c.code];
      if (example) {
        rates[c.code] = { ratePerBase: example, updatedAt: now };
      }
    }
    persist({ baseCurrency: 'USD', rates });
    setFromCode('USD');
    setToCode('EUR');
  }

  function clearAllRates() {
    const next: StoredFxState = {
      baseCurrency: state.baseCurrency,
      rates: {
        [state.baseCurrency]: { ratePerBase: 1, updatedAt: new Date().toISOString() },
      },
    };
    persist(next);
  }

  function setRate(code: string, raw: string) {
    if (code === state.baseCurrency) return;
    const trimmed = raw.trim();
    const nextRates = { ...state.rates };
    if (!trimmed) {
      delete nextRates[code];
      persist({ ...state, rates: nextRates });
      return;
    }
    const parsed = Number(trimmed);
    if (!Number.isFinite(parsed) || parsed <= 0) return;
    nextRates[code] = { ratePerBase: parsed, updatedAt: new Date().toISOString() };
    persist({ ...state, rates: nextRates });
  }

  function changeBaseCurrency(nextBase: string) {
    const oldEntry = state.rates[nextBase];
    const nextRates: Record<string, ManualRateEntry> = {};
    if (oldEntry && oldEntry.ratePerBase > 0) {
      const divisor = oldEntry.ratePerBase;
      const now = new Date().toISOString();
      for (const [code, entry] of Object.entries(state.rates)) {
        nextRates[code] = {
          ratePerBase: Number((entry.ratePerBase / divisor).toPrecision(8)),
          updatedAt: now,
        };
      }
    }
    nextRates[nextBase] = { ratePerBase: 1, updatedAt: new Date().toISOString() };
    persist({ baseCurrency: nextBase, rates: nextRates });
  }

  const amount = useMemo(() => {
    const n = Number(amountRaw);
    return Number.isFinite(n) && n >= 0 ? n : NaN;
  }, [amountRaw]);

  const fromRate = state.rates[fromCode]?.ratePerBase ?? null;
  const toRate = state.rates[toCode]?.ratePerBase ?? null;

  const converted = useMemo(() => {
    if (!Number.isFinite(amount) || !fromRate || !toRate) return null;
    const inBase = amount / fromRate;
    return inBase * toRate;
  }, [amount, fromRate, toRate]);

  const directRate = fromRate && toRate ? toRate / fromRate : null;
  const inverseRate = directRate && directRate > 0 ? 1 / directRate : null;

  const filteredCurrencies = useMemo(() => {
    const q = filterText.trim().toLowerCase();
    if (!q) return GLOBAL_CURRENCIES;
    return GLOBAL_CURRENCIES.filter(
      (c) => c.code.toLowerCase().includes(q) || c.name.toLowerCase().includes(q)
    );
  }, [filterText]);

  const configuredCount = Object.keys(state.rates).length;

  async function copyResult() {
    if (converted === null) return;
    try {
      await navigator.clipboard.writeText(formatCurrencyAmount(converted, toCode));
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1500);
    } catch {}
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-amber-300 dark:border-amber-900/70 bg-amber-50 dark:bg-amber-950/30 px-3 py-2 text-xs text-amber-900 dark:text-amber-200">
        <span>
          Rates are entered manually and stored on your device — not live market rates.
        </span>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={loadEditableExamples}
            className="inline-flex h-7 items-center gap-1 rounded border border-amber-400 dark:border-amber-700 bg-white/80 dark:bg-zinc-900 px-2.5 text-[11px] font-medium text-amber-900 dark:text-amber-200 hover:bg-white"
          >
            <RefreshCw className="h-3 w-3" />
            Load Example Rates
          </button>
          <button
            type="button"
            onClick={clearAllRates}
            className="inline-flex h-7 items-center gap-1 rounded border border-zinc-300 dark:border-zinc-700 bg-white/80 dark:bg-zinc-900 px-2 text-[11px] text-zinc-700 dark:text-zinc-300"
          >
            <Trash2 className="h-3 w-3" />
            Reset
          </button>
        </div>
      </div>

      <div className="grid gap-4 lg:grid-cols-[380px_1fr]">
        <section className="rounded-xl border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#111113] p-4 space-y-4 self-start">
          <div className="flex items-center justify-between">
            <h2 className="text-xs font-semibold uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
              Cross-Conversion
            </h2>
            <span className="font-mono text-[11px] text-zinc-500 dark:text-zinc-400">
              {configuredCount}/{GLOBAL_CURRENCIES.length} rates set
            </span>
          </div>

          <label className="block space-y-1">
            <span className="text-[11px] font-medium text-zinc-600 dark:text-zinc-400">Amount</span>
            <input
              type="number"
              min="0"
              step="any"
              value={amountRaw}
              onChange={(e) => setAmountRaw(e.target.value)}
              className="w-full rounded-md border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#09090B] px-3 py-2 font-mono text-base tabular-readout text-zinc-950 dark:text-white outline-none focus:border-zinc-500"
            />
          </label>

          <div className="grid grid-cols-[1fr_auto_1fr] items-end gap-2">
            <label className="block space-y-1 min-w-0">
              <span className="text-[11px] font-medium text-zinc-600 dark:text-zinc-400">From</span>
              <select
                value={fromCode}
                onChange={(e) => setFromCode(e.target.value)}
                className="w-full rounded-md border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#09090B] px-2 py-2 text-xs font-mono text-zinc-950 dark:text-zinc-100"
              >
                {GLOBAL_CURRENCIES.map((c) => (
                  <option key={c.code} value={c.code}>
                    {c.code} — {c.name}
                  </option>
                ))}
              </select>
            </label>
            <button
              type="button"
              onClick={() => {
                setFromCode(toCode);
                setToCode(fromCode);
              }}
              aria-label="Swap currencies"
              className="flex h-8 w-8 items-center justify-center rounded-md border border-zinc-200/80 dark:border-zinc-800/80 bg-zinc-50 dark:bg-[#09090B] text-zinc-700 dark:text-zinc-300"
            >
              <ArrowLeftRight className="h-3.5 w-3.5" />
            </button>
            <label className="block space-y-1 min-w-0">
              <span className="text-[11px] font-medium text-zinc-600 dark:text-zinc-400">To</span>
              <select
                value={toCode}
                onChange={(e) => setToCode(e.target.value)}
                className="w-full rounded-md border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#09090B] px-2 py-2 text-xs font-mono text-zinc-950 dark:text-zinc-100"
              >
                {GLOBAL_CURRENCIES.map((c) => (
                  <option key={c.code} value={c.code}>
                    {c.code} — {c.name}
                  </option>
                ))}
              </select>
            </label>
          </div>

          <div className="rounded-lg border border-zinc-200/80 dark:border-zinc-800/80 bg-zinc-50 dark:bg-[#09090B] p-3 space-y-1">
            <p className="font-mono text-[10px] uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
              Converted Amount (Manual Rate)
            </p>
            {converted !== null ? (
              <>
                <div className="flex items-center justify-between gap-2">
                  <p className="break-all font-mono text-2xl font-semibold tabular-readout text-zinc-950 dark:text-white">
                    {formatCurrencyAmount(converted, toCode)}
                  </p>
                  <button
                    type="button"
                    onClick={() => void copyResult()}
                    className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-md border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#111113] text-zinc-700 dark:text-zinc-200"
                    aria-label="Copy converted amount"
                  >
                    {copied ? <Check className="h-3.5 w-3.5 text-emerald-600" /> : <Copy className="h-3.5 w-3.5" />}
                  </button>
                </div>
                {directRate !== null && inverseRate !== null && (
                  <div className="pt-1 font-mono text-[11px] text-zinc-500 dark:text-zinc-400 space-y-0.5">
                    <p>1 {fromCode} = {directRate.toPrecision(6)} {toCode}</p>
                    <p>1 {toCode} = {inverseRate.toPrecision(6)} {fromCode}</p>
                  </div>
                )}
              </>
            ) : (
              <p className="text-xs text-zinc-500 dark:text-zinc-400">
                Enter manual rates for {fromCode} and {toCode} in the table (or load example rates) to compute a conversion.
              </p>
            )}
          </div>

          <label className="block space-y-1 border-t border-zinc-200/80 dark:border-zinc-800/80 pt-3">
            <span className="text-[11px] font-medium text-zinc-600 dark:text-zinc-400">
              Base currency (rate table anchor = 1)
            </span>
            <select
              value={state.baseCurrency}
              onChange={(e) => changeBaseCurrency(e.target.value)}
              className="w-full rounded-md border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#09090B] px-2 py-1.5 text-xs font-mono text-zinc-950 dark:text-zinc-100"
            >
              {GLOBAL_CURRENCIES.map((c) => (
                <option key={c.code} value={c.code}>
                  {c.code} ({getCurrencyMeta(c.code).symbol}) — {c.name}
                </option>
              ))}
            </select>
          </label>

          {fromRate && Number.isFinite(amount) && configuredCount > 1 && (
            <div className="border-t border-zinc-200/80 dark:border-zinc-800/80 pt-3 space-y-1.5">
              <p className="font-mono text-[10px] uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
                Quick Multi-Currency View
              </p>
              <div className="grid grid-cols-2 gap-1.5">
                {Object.entries(state.rates)
                  .filter(([code]) => code !== fromCode)
                  .slice(0, 8)
                  .map(([code, entry]) => (
                    <div
                      key={code}
                      className="rounded border border-zinc-200/80 dark:border-zinc-800/80 px-2 py-1 font-mono text-[11px]"
                    >
                      <span className="text-zinc-500 dark:text-zinc-400">{code} </span>
                      <span className="tabular-readout font-medium text-zinc-900 dark:text-zinc-100">
                        {formatCurrencyAmount((amount / fromRate) * entry.ratePerBase, code)}
                      </span>
                    </div>
                  ))}
              </div>
            </div>
          )}
        </section>

        <section className="rounded-xl border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#111113] p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-xs font-semibold uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
              Manual Rate Table (1 {state.baseCurrency} equals...)
            </h2>
            <input
              type="text"
              value={filterText}
              onChange={(e) => setFilterText(e.target.value)}
              placeholder="Filter currency..."
              className="w-full sm:w-44 rounded-md border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#09090B] px-2.5 py-1 text-xs text-zinc-950 dark:text-zinc-100"
            />
          </div>

          <div
            tabIndex={0}
            role="region"
            aria-label="Currency exchange rates table"
            className="table-scroll-region max-h-[520px] overflow-auto rounded-lg border border-zinc-200/80 dark:border-zinc-800/80"
          >
            <table className="w-full text-xs">
              <thead className="sticky top-0 bg-zinc-50 dark:bg-[#09090B] border-b border-zinc-200/80 dark:border-zinc-800/80">
                <tr className="text-left font-mono text-[10px] uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
                  <th className="px-3 py-2">Currency</th>
                  <th className="px-3 py-2">Rate per 1 {state.baseCurrency}</th>
                  <th className="px-3 py-2 hidden sm:table-cell">Updated</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-200/60 dark:divide-zinc-800/60">
                {filteredCurrencies.map((c) => {
                  const entry = state.rates[c.code];
                  const isBase = c.code === state.baseCurrency;
                  return (
                    <tr key={c.code} className="hover:bg-zinc-50/70 dark:hover:bg-zinc-900/40">
                      <td className="px-3 py-2">
                        <span className="font-mono font-semibold text-zinc-950 dark:text-white">{c.code}</span>
                        <span className="ml-2 text-zinc-500 dark:text-zinc-400">{c.name}</span>
                      </td>
                      <td className="px-3 py-1.5">
                        {isBase ? (
                          <span className="font-mono text-zinc-500 dark:text-zinc-400">1 (base)</span>
                        ) : (
                          <input
                            type="number"
                            min="0"
                            step="any"
                            value={entry ? String(entry.ratePerBase) : ''}
                            onChange={(e) => setRate(c.code, e.target.value)}
                            placeholder="Enter rate"
                            className="w-32 rounded border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#09090B] px-2 py-1 font-mono tabular-readout text-zinc-950 dark:text-zinc-100"
                          />
                        )}
                      </td>
                      <td className="px-3 py-2 hidden sm:table-cell font-mono text-[10px] text-zinc-500 dark:text-zinc-400">
                        {entry?.updatedAt
                          ? new Date(entry.updatedAt).toLocaleDateString()
                          : '—'}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>
      </div>
    </div>
  );
}
