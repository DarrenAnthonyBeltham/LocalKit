import { useEffect, useMemo, useState } from 'react';
import { ArrowLeftRight, Check, Copy, Star } from 'lucide-react';
import {
  UNIT_CATEGORIES,
  convertUnitValue,
  formatUnitOutput,
  normalizeNumericInput,
  type UnitCategoryId,
} from './units';

const FAVORITES_KEY = 'localkit_unit_favorites';

interface FavoritePair {
  id: string;
  category: UnitCategoryId;
  from: string;
  to: string;
}

function readFavorites(): FavoritePair[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = localStorage.getItem(FAVORITES_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (item): item is FavoritePair =>
        Boolean(item) &&
        typeof item === 'object' &&
        typeof (item as FavoritePair).id === 'string' &&
        typeof (item as FavoritePair).category === 'string' &&
        typeof (item as FavoritePair).from === 'string' &&
        typeof (item as FavoritePair).to === 'string'
    );
  } catch {
    return [];
  }
}

export default function UnitConverterWorkbench() {
  const [categoryId, setCategoryId] = useState<UnitCategoryId>('length');
  const [fromUnitId, setFromUnitId] = useState('m');
  const [toUnitId, setToUnitId] = useState('ft');
  const [rawInput, setRawInput] = useState('1');
  const [precision, setPrecision] = useState(4);
  const [favorites, setFavorites] = useState<FavoritePair[]>([]);
  const [copiedKey, setCopiedKey] = useState('');

  useEffect(() => {
    setFavorites(readFavorites());
  }, []);

  const category = useMemo(
    () => UNIT_CATEGORIES.find((c) => c.id === categoryId) ?? UNIT_CATEGORIES[0],
    [categoryId]
  );

  function selectCategory(nextId: UnitCategoryId) {
    setCategoryId(nextId);
    const spec = UNIT_CATEGORIES.find((c) => c.id === nextId);
    if (spec && spec.units.length >= 2) {
      setFromUnitId(spec.units[0].id);
      setToUnitId(spec.units[1].id);
    }
  }

  const numericValue = useMemo(() => normalizeNumericInput(rawInput), [rawInput]);
  const primaryOutput = useMemo(
    () => convertUnitValue(categoryId, numericValue, fromUnitId, toUnitId),
    [categoryId, numericValue, fromUnitId, toUnitId]
  );

  const fromUnit = category.units.find((u) => u.id === fromUnitId) ?? category.units[0];
  const toUnit = category.units.find((u) => u.id === toUnitId) ?? category.units[0];

  const boardResults = useMemo(
    () =>
      category.units.map((unit) => ({
        unit,
        value: convertUnitValue(categoryId, numericValue, fromUnitId, unit.id),
      })),
    [category, categoryId, numericValue, fromUnitId]
  );

  const pairId = `${categoryId}:${fromUnitId}->${toUnitId}`;
  const isFavorited = favorites.some((f) => f.id === pairId);

  function toggleFavorite() {
    const next = isFavorited
      ? favorites.filter((f) => f.id !== pairId)
      : [...favorites, { id: pairId, category: categoryId, from: fromUnitId, to: toUnitId }].slice(0, 16);
    setFavorites(next);
    try {
      localStorage.setItem(FAVORITES_KEY, JSON.stringify(next));
    } catch {}
  }

  function handleSwap() {
    setFromUnitId(toUnitId);
    setToUnitId(fromUnitId);
  }

  async function copyValue(key: string, text: string) {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      window.setTimeout(() => setCopiedKey(''), 1400);
    } catch {}
  }

  const inputInvalid = rawInput.trim().length > 0 && !Number.isFinite(numericValue);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-1.5">
        {UNIT_CATEGORIES.map((cat) => (
          <button
            key={cat.id}
            type="button"
            onClick={() => selectCategory(cat.id)}
            className={`rounded-md border px-2.5 py-1 text-xs font-medium transition-colors ${
              cat.id === categoryId
                ? 'border-zinc-950 bg-zinc-950 text-white dark:border-white dark:bg-white dark:text-zinc-950'
                : 'border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#111113] text-zinc-600 hover:text-zinc-950 dark:text-zinc-400 dark:hover:text-white'
            }`}
          >
            {cat.label}
          </button>
        ))}
      </div>

      {category.note && (
        <p className="rounded-lg border border-zinc-200/80 dark:border-zinc-800/80 bg-zinc-50 dark:bg-[#111113] px-3 py-2 text-xs text-zinc-600 dark:text-zinc-400">
          {category.note}
        </p>
      )}

      <div className="grid gap-4 lg:grid-cols-[380px_1fr]">
        <section className="rounded-xl border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#111113] p-4 space-y-4 self-start">
          <div className="flex items-center justify-between">
            <h2 className="text-xs font-semibold uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
              {category.label} Converter
            </h2>
            <button
              type="button"
              onClick={toggleFavorite}
              className={`inline-flex items-center gap-1 rounded border px-2 py-0.5 text-[11px] font-medium ${
                isFavorited
                  ? 'border-amber-400 bg-amber-50 text-amber-700 dark:border-amber-700 dark:bg-amber-950/30 dark:text-amber-300'
                  : 'border-zinc-200/80 dark:border-zinc-800/80 text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-200'
              }`}
            >
              <Star className="h-3 w-3" />
              {isFavorited ? 'Saved' : 'Pin'}
            </button>
          </div>

          <label className="block space-y-1">
            <span className="text-[11px] font-medium text-zinc-600 dark:text-zinc-400">
              Value (supports comma decimals)
            </span>
            <input
              type="text"
              inputMode="decimal"
              value={rawInput}
              onChange={(e) => setRawInput(e.target.value)}
              placeholder="Enter a number"
              className="w-full rounded-md border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#09090B] px-3 py-2 font-mono text-base tabular-readout text-zinc-950 dark:text-white outline-none focus:border-zinc-500"
            />
          </label>

          {inputInvalid && (
            <p className="rounded border border-red-300 dark:border-red-900 bg-red-50 dark:bg-red-950/30 px-2.5 py-1.5 text-xs text-red-700 dark:text-red-300">
              Enter a valid finite number.
            </p>
          )}

          <div className="grid grid-cols-[1fr_auto_1fr] items-end gap-2">
            <label className="block space-y-1 min-w-0">
              <span className="text-[11px] font-medium text-zinc-600 dark:text-zinc-400">From</span>
              <select
                value={fromUnitId}
                onChange={(e) => setFromUnitId(e.target.value)}
                className="w-full rounded-md border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#09090B] px-2 py-2 text-xs text-zinc-950 dark:text-zinc-100"
              >
                {category.units.map((u) => (
                  <option key={u.id} value={u.id}>
                    {u.label} ({u.symbol})
                  </option>
                ))}
              </select>
            </label>
            <button
              type="button"
              onClick={handleSwap}
              aria-label="Swap units"
              className="flex h-8 w-8 items-center justify-center rounded-md border border-zinc-200/80 dark:border-zinc-800/80 bg-zinc-50 dark:bg-[#09090B] text-zinc-700 hover:text-zinc-950 dark:text-zinc-300 dark:hover:text-white"
            >
              <ArrowLeftRight className="h-3.5 w-3.5" />
            </button>
            <label className="block space-y-1 min-w-0">
              <span className="text-[11px] font-medium text-zinc-600 dark:text-zinc-400">To</span>
              <select
                value={toUnitId}
                onChange={(e) => setToUnitId(e.target.value)}
                className="w-full rounded-md border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#09090B] px-2 py-2 text-xs text-zinc-950 dark:text-zinc-100"
              >
                {category.units.map((u) => (
                  <option key={u.id} value={u.id}>
                    {u.label} ({u.symbol})
                  </option>
                ))}
              </select>
            </label>
          </div>

          <div className="rounded-lg border border-zinc-200/80 dark:border-zinc-800/80 bg-zinc-50 dark:bg-[#09090B] p-3">
            <p className="font-mono text-[10px] uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
              Result
            </p>
            <div className="mt-1 flex items-center justify-between gap-2">
              <p className="break-all font-mono text-2xl font-semibold tabular-readout text-zinc-950 dark:text-white">
                {formatUnitOutput(primaryOutput, precision)}
                <span className="ml-1.5 text-sm font-normal text-zinc-500 dark:text-zinc-400">
                  {toUnit.symbol}
                </span>
              </p>
              <button
                type="button"
                onClick={() =>
                  void copyValue(
                    'primary',
                    `${formatUnitOutput(primaryOutput, precision)} ${toUnit.symbol}`
                  )
                }
                disabled={!Number.isFinite(primaryOutput)}
                className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-md border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#111113] text-zinc-700 dark:text-zinc-200 disabled:opacity-40"
                aria-label="Copy primary result"
              >
                {copiedKey === 'primary' ? (
                  <Check className="h-3.5 w-3.5 text-emerald-600" />
                ) : (
                  <Copy className="h-3.5 w-3.5" />
                )}
              </button>
            </div>
            <p className="mt-1 font-mono text-[11px] text-zinc-500 dark:text-zinc-400">
              {Number.isFinite(numericValue) ? rawInput.trim() : '—'} {fromUnit.symbol} ={' '}
              {formatUnitOutput(primaryOutput, precision)} {toUnit.symbol}
            </p>
          </div>

          <label className="flex items-center justify-between gap-3 text-xs text-zinc-600 dark:text-zinc-400">
            <span>Decimal precision</span>
            <select
              value={precision}
              onChange={(e) => setPrecision(Number(e.target.value))}
              className="rounded-md border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#09090B] px-2 py-1 font-mono text-xs text-zinc-950 dark:text-zinc-100"
            >
              {[0, 2, 4, 6, 8, 10].map((p) => (
                <option key={p} value={p}>
                  {p} decimals
                </option>
              ))}
            </select>
          </label>

          {favorites.length > 0 && (
            <div className="border-t border-zinc-200/80 dark:border-zinc-800/80 pt-3 space-y-1.5">
              <p className="font-mono text-[10px] uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
                Pinned Conversions
              </p>
              <div className="flex flex-wrap gap-1.5">
                {favorites.map((fav) => (
                  <button
                    key={fav.id}
                    type="button"
                    onClick={() => {
                      setCategoryId(fav.category);
                      setFromUnitId(fav.from);
                      setToUnitId(fav.to);
                    }}
                    className="rounded border border-zinc-200/80 dark:border-zinc-800/80 bg-zinc-50 dark:bg-[#09090B] px-2 py-0.5 font-mono text-[11px] text-zinc-700 hover:border-zinc-400 dark:text-zinc-300"
                  >
                    {fav.from} → {fav.to}
                  </button>
                ))}
              </div>
            </div>
          )}
        </section>

        <section className="workbench-canvas rounded-xl border border-zinc-200/80 dark:border-zinc-800/80 p-4">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="text-xs font-semibold uppercase tracking-wider text-zinc-600 dark:text-zinc-400">
              Simultaneous Multi-Unit Board
            </h2>
            <span className="font-mono text-[11px] text-zinc-500 dark:text-zinc-400">
              {category.units.length} units
            </span>
          </div>
          <div className="grid gap-2 sm:grid-cols-2">
            {boardResults.map(({ unit, value }) => {
              const formatted = formatUnitOutput(value, precision);
              const isSelected = unit.id === toUnitId;
              return (
                <button
                  key={unit.id}
                  type="button"
                  onClick={() => {
                    setToUnitId(unit.id);
                    void copyValue(unit.id, `${formatted} ${unit.symbol}`);
                  }}
                  className={`flex items-center justify-between gap-2 rounded-lg border px-3 py-2.5 text-left transition-colors ${
                    isSelected
                      ? 'border-zinc-950 bg-white dark:border-white dark:bg-[#18181B]'
                      : 'border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#111113] hover:border-zinc-400 dark:hover:border-zinc-600'
                  }`}
                >
                  <div className="min-w-0">
                    <p className="truncate text-xs font-medium text-zinc-900 dark:text-zinc-100">
                      {unit.label}
                    </p>
                    <p className="font-mono text-[10px] text-zinc-500 dark:text-zinc-400">
                      {unit.symbol}
                    </p>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <span className="font-mono text-sm font-semibold tabular-readout text-zinc-950 dark:text-white">
                      {formatted}
                    </span>
                    {copiedKey === unit.id && (
                      <Check className="h-3.5 w-3.5 text-emerald-600" />
                    )}
                  </div>
                </button>
              );
            })}
          </div>
        </section>
      </div>
    </div>
  );
}
