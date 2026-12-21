import { useEffect, useMemo, useState } from 'react';
import { Check, Copy, Image as ImageIcon, Lock, Plus, Trash2 } from 'lucide-react';
import { GLOBAL_CURRENCIES, formatCurrencyAmount } from '../../lib/currencies';
import { exportSummaryCardPng } from '../../lib/summaryCard';
import { getProStatus, openProModal } from '../../lib/license';
import { SegmentedControl } from '../../components/ui/StudioControls';
import {
  computeDiscount,
  computeMarkupAndMargin,
  computePercentChange,
  computePercentOf,
  computeReverseDiscount,
  computeTaxAddRemove,
  computeTipSplit,
  computeWhatPercent,
} from './percentMath';

type CalcMode = 'basic' | 'discount' | 'tip' | 'tax' | 'markup';

export default function PercentCalculatorWorkbench() {
  const [mode, setMode] = useState<CalcMode>('basic');
  const [currency, setCurrency] = useState('USD');
  const [isPro, setIsPro] = useState(false);
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState('');

  const [pctX, setPctX] = useState('15');
  const [totalY, setTotalY] = useState('240');
  const [partA, setPartA] = useState('45');
  const [wholeB, setWholeB] = useState('180');
  const [changeFrom, setChangeFrom] = useState('80');
  const [changeTo, setChangeTo] = useState('100');

  const [origPrice, setOrigPrice] = useState('120');
  const [discounts, setDiscounts] = useState<string[]>(['20', '10']);
  const [salePrice, setSalePrice] = useState('80');
  const [revPct, setRevPct] = useState('20');

  const [billAmt, setBillAmt] = useState('96');
  const [tipPct, setTipPct] = useState('15');
  const [people, setPeople] = useState('3');
  const [rounding, setRounding] = useState<'exact' | 'up' | 'down'>('exact');

  const [taxBase, setTaxBase] = useState('100');
  const [taxPct, setTaxPct] = useState('10');

  const [costPrice, setCostPrice] = useState('60');
  const [sellPrice, setSellPrice] = useState('100');

  useEffect(() => {
    setIsPro(getProStatus().isPro);
    const onPro = () => setIsPro(getProStatus().isPro);
    window.addEventListener('pro-status-changed', onPro);
    return () => window.removeEventListener('pro-status-changed', onPro);
  }, []);

  const basicOf = useMemo(
    () => computePercentOf(Number(pctX) || 0, Number(totalY) || 0),
    [pctX, totalY]
  );
  const basicWhat = useMemo(
    () => computeWhatPercent(Number(partA) || 0, Number(wholeB) || 0),
    [partA, wholeB]
  );
  const basicChange = useMemo(
    () => computePercentChange(Number(changeFrom) || 0, Number(changeTo) || 0),
    [changeFrom, changeTo]
  );

  const discountRes = useMemo(
    () =>
      computeDiscount(
        Number(origPrice) || 0,
        discounts.map((d) => Number(d) || 0),
        currency
      ),
    [origPrice, discounts, currency]
  );
  const reverseRes = useMemo(
    () => computeReverseDiscount(Number(salePrice) || 0, Number(revPct) || 0, currency),
    [salePrice, revPct, currency]
  );

  const tipRes = useMemo(
    () =>
      computeTipSplit(
        Number(billAmt) || 0,
        Number(tipPct) || 0,
        Number(people) || 1,
        rounding,
        currency
      ),
    [billAmt, tipPct, people, rounding, currency]
  );

  const taxRes = useMemo(
    () => computeTaxAddRemove(Number(taxBase) || 0, Number(taxPct) || 0, currency),
    [taxBase, taxPct, currency]
  );

  const markupRes = useMemo(
    () => computeMarkupAndMargin(Number(costPrice) || 0, Number(sellPrice) || 0),
    [costPrice, sellPrice]
  );

  function buildSummaryText(): string {
    if (mode === 'basic') {
      return `${pctX}% of ${totalY} = ${basicOf.toFixed(4)}\n${partA} is ${basicWhat.toFixed(2)}% of ${wholeB}\nChange ${changeFrom} -> ${changeTo}: ${basicChange.toFixed(2)}%`;
    }
    if (mode === 'discount') {
      return `Original: ${formatCurrencyAmount(Number(origPrice) || 0, currency)}\nStacked discounts: ${discounts.join('% + ')}%\nEffective discount: ${discountRes.effectivePercent.toFixed(2)}%\nFinal price: ${formatCurrencyAmount(discountRes.finalPrice, currency)}\nSaved: ${formatCurrencyAmount(discountRes.totalSaved, currency)}`;
    }
    if (mode === 'tip') {
      return `Bill: ${formatCurrencyAmount(Number(billAmt) || 0, currency)}\nTip (${tipPct}%): ${formatCurrencyAmount(tipRes.tipAmount, currency)}\nTotal: ${formatCurrencyAmount(tipRes.total, currency)}\nPer person (${people}): ${formatCurrencyAmount(tipRes.perPerson, currency)}`;
    }
    if (mode === 'tax') {
      return `Amount: ${formatCurrencyAmount(Number(taxBase) || 0, currency)} | Tax rate: ${taxPct}%\nIf tax-exclusive -> Total: ${formatCurrencyAmount(taxRes.exclusiveGross, currency)} (Tax: ${formatCurrencyAmount(taxRes.exclusiveTax, currency)})\nIf tax-inclusive -> Net: ${formatCurrencyAmount(taxRes.inclusiveNet, currency)} (Tax: ${formatCurrencyAmount(taxRes.inclusiveTax, currency)})`;
    }
    return `Cost: ${formatCurrencyAmount(Number(costPrice) || 0, currency)}\nSelling price: ${formatCurrencyAmount(Number(sellPrice) || 0, currency)}\nProfit: ${formatCurrencyAmount(markupRes.profit, currency)}\nMarkup: ${markupRes.markupPercent.toFixed(2)}%\nMargin: ${markupRes.marginPercent.toFixed(2)}%`;
  }

  async function handleCopy() {
    try {
      await navigator.clipboard.writeText(buildSummaryText());
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1500);
    } catch {
      setError('Clipboard permission denied.');
    }
  }

  async function handleExportPng() {
    if (!isPro) {
      openProModal();
      return;
    }
    setError('');
    try {
      if (mode === 'discount') {
        await exportSummaryCardPng({
          title: 'Discount Breakdown',
          subtitle: `Stacked ${discounts.join('% + ')}% • ${currency}`,
          badge: `${discountRes.effectivePercent.toFixed(1)}% OFF`,
          metrics: [
            { label: 'Original', value: formatCurrencyAmount(Number(origPrice) || 0, currency) },
            { label: 'Saved', value: formatCurrencyAmount(discountRes.totalSaved, currency), accent: 'positive' },
            { label: 'Final', value: formatCurrencyAmount(discountRes.finalPrice, currency) },
          ],
          rows: reverseRes
            ? [
                {
                  left: `Reverse check (${revPct}% off ${formatCurrencyAmount(Number(salePrice) || 0, currency)})`,
                  right: formatCurrencyAmount(reverseRes.originalPrice, currency),
                },
              ]
            : [],
          filename: 'localkit-discount-summary.png',
        });
      } else if (mode === 'tip') {
        await exportSummaryCardPng({
          title: 'Tip & Split Summary',
          subtitle: `${people} people • rounding: ${rounding}`,
          badge: `${tipPct}% TIP`,
          metrics: [
            { label: 'Bill', value: formatCurrencyAmount(Number(billAmt) || 0, currency) },
            { label: 'Tip', value: formatCurrencyAmount(tipRes.tipAmount, currency) },
            { label: 'Total', value: formatCurrencyAmount(tipRes.total, currency) },
            { label: 'Per Person', value: formatCurrencyAmount(tipRes.perPerson, currency), accent: 'positive' },
          ],
          filename: 'localkit-tip-summary.png',
        });
      } else if (mode === 'markup') {
        await exportSummaryCardPng({
          title: 'Markup vs. Margin',
          subtitle: `Cost ${formatCurrencyAmount(Number(costPrice) || 0, currency)} → Price ${formatCurrencyAmount(Number(sellPrice) || 0, currency)}`,
          metrics: [
            { label: 'Profit', value: formatCurrencyAmount(markupRes.profit, currency), accent: markupRes.profit >= 0 ? 'positive' : 'negative' },
            { label: 'Markup %', value: `${markupRes.markupPercent.toFixed(2)}%` },
            { label: 'Margin %', value: `${markupRes.marginPercent.toFixed(2)}%` },
          ],
          filename: 'localkit-markup-margin.png',
        });
      } else if (mode === 'tax') {
        await exportSummaryCardPng({
          title: 'Tax Add / Remove',
          subtitle: `User-entered rate: ${taxPct}% • ${currency}`,
          metrics: [
            { label: 'Add Tax Total', value: formatCurrencyAmount(taxRes.exclusiveGross, currency) },
            { label: 'Tax Added', value: formatCurrencyAmount(taxRes.exclusiveTax, currency) },
            { label: 'Excl. Tax Net', value: formatCurrencyAmount(taxRes.inclusiveNet, currency) },
          ],
          filename: 'localkit-tax-summary.png',
        });
      } else {
        await exportSummaryCardPng({
          title: 'Percentage Summary',
          subtitle: 'LocalKit Percentage Calculator',
          rows: [
            { left: `${pctX}% of ${totalY}`, right: basicOf.toFixed(4) },
            { left: `${partA} of ${wholeB}`, right: `${basicWhat.toFixed(2)}%` },
            { left: `Change ${changeFrom} → ${changeTo}`, right: `${basicChange.toFixed(2)}%` },
          ],
          filename: 'localkit-percent-summary.png',
        });
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to export PNG summary.');
    }
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="overflow-x-auto max-w-full">
          <SegmentedControl<CalcMode>
            value={mode}
            onChange={setMode}
            ariaLabel="Percentage calculator mode"
            options={[
              { value: 'basic', label: 'Basics' },
              { value: 'discount', label: 'Discount' },
              { value: 'tip', label: 'Tip Split' },
              { value: 'tax', label: 'Tax' },
              { value: 'markup', label: 'Markup / Margin' },
            ]}
          />
        </div>
        <div className="flex items-center gap-2">
          <select
            value={currency}
            onChange={(e) => setCurrency(e.target.value)}
            aria-label="Currency"
            className="h-8 rounded-md border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#111113] px-2 font-mono text-xs text-zinc-950 dark:text-zinc-100"
          >
            {GLOBAL_CURRENCIES.map((c) => (
              <option key={c.code} value={c.code}>
                {c.code} ({c.symbol})
              </option>
            ))}
          </select>
          <button
            type="button"
            onClick={() => void handleCopy()}
            className="inline-flex h-8 items-center gap-1.5 rounded-md border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#111113] px-2.5 text-xs font-medium text-zinc-800 dark:text-zinc-200"
          >
            {copied ? <Check className="h-3.5 w-3.5 text-emerald-600" /> : <Copy className="h-3.5 w-3.5" />}
            {copied ? 'Copied' : 'Copy'}
          </button>
          <button
            type="button"
            onClick={() => void handleExportPng()}
            className="inline-flex h-8 items-center gap-1.5 rounded-md bg-zinc-950 px-3 text-xs font-medium text-white hover:bg-zinc-800 dark:bg-white dark:text-zinc-950 dark:hover:bg-zinc-200"
          >
            {isPro ? <ImageIcon className="h-3.5 w-3.5" /> : <Lock className="h-3.5 w-3.5" />}
            PNG Card
          </button>
        </div>
      </div>

      {error && (
        <div className="rounded-lg border border-red-300 dark:border-red-900 bg-red-50 dark:bg-red-950/30 px-3 py-2 text-xs text-red-700 dark:text-red-300">
          {error}
        </div>
      )}

      {mode === 'basic' && (
        <div className="grid gap-4 md:grid-cols-3">
          <div className="rounded-xl border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#111113] p-4 space-y-3">
            <h2 className="text-xs font-semibold uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
              X% of Y
            </h2>
            <div className="grid grid-cols-2 gap-2">
              <input type="number" step="any" value={pctX} onChange={(e) => setPctX(e.target.value)} className="rounded-md border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#09090B] px-2.5 py-1.5 font-mono text-xs text-zinc-950 dark:text-white" placeholder="%" />
              <input type="number" step="any" value={totalY} onChange={(e) => setTotalY(e.target.value)} className="rounded-md border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#09090B] px-2.5 py-1.5 font-mono text-xs text-zinc-950 dark:text-white" placeholder="Total" />
            </div>
            <p className="font-mono text-2xl font-semibold tabular-readout text-zinc-950 dark:text-white">
              {Number(basicOf.toFixed(6)).toString()}
            </p>
          </div>

          <div className="rounded-xl border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#111113] p-4 space-y-3">
            <h2 className="text-xs font-semibold uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
              X is what % of Y
            </h2>
            <div className="grid grid-cols-2 gap-2">
              <input type="number" step="any" value={partA} onChange={(e) => setPartA(e.target.value)} className="rounded-md border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#09090B] px-2.5 py-1.5 font-mono text-xs text-zinc-950 dark:text-white" placeholder="Part" />
              <input type="number" step="any" value={wholeB} onChange={(e) => setWholeB(e.target.value)} className="rounded-md border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#09090B] px-2.5 py-1.5 font-mono text-xs text-zinc-950 dark:text-white" placeholder="Whole" />
            </div>
            <p className="font-mono text-2xl font-semibold tabular-readout text-zinc-950 dark:text-white">
              {Number(wholeB) === 0 ? '—' : `${basicWhat.toFixed(2)}%`}
            </p>
          </div>

          <div className="rounded-xl border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#111113] p-4 space-y-3">
            <h2 className="text-xs font-semibold uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
              % Change
            </h2>
            <div className="grid grid-cols-2 gap-2">
              <input type="number" step="any" value={changeFrom} onChange={(e) => setChangeFrom(e.target.value)} className="rounded-md border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#09090B] px-2.5 py-1.5 font-mono text-xs text-zinc-950 dark:text-white" placeholder="From" />
              <input type="number" step="any" value={changeTo} onChange={(e) => setChangeTo(e.target.value)} className="rounded-md border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#09090B] px-2.5 py-1.5 font-mono text-xs text-zinc-950 dark:text-white" placeholder="To" />
            </div>
            <p className={`font-mono text-2xl font-semibold tabular-readout ${basicChange >= 0 ? 'text-emerald-600 dark:text-emerald-400' : 'text-red-600 dark:text-red-400'}`}>
              {Number(changeFrom) === 0 ? '—' : `${basicChange >= 0 ? '+' : ''}${basicChange.toFixed(2)}%`}
            </p>
          </div>
        </div>
      )}

      {mode === 'discount' && (
        <div className="grid gap-4 lg:grid-cols-2">
          <div className="rounded-xl border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#111113] p-4 space-y-3">
            <h2 className="text-xs font-semibold uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
              Stacked Discount Calculator
            </h2>
            <label className="block space-y-1">
              <span className="text-[11px] font-medium text-zinc-600 dark:text-zinc-400">Original price</span>
              <input type="number" min="0" step="any" value={origPrice} onChange={(e) => setOrigPrice(e.target.value)} className="w-full rounded-md border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#09090B] px-3 py-2 font-mono text-sm text-zinc-950 dark:text-white" />
            </label>
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-medium text-zinc-600 dark:text-zinc-400">Discounts (%)</span>
                <button
                  type="button"
                  onClick={() => setDiscounts((prev) => [...prev, '5'])}
                  className="inline-flex items-center gap-1 rounded border border-zinc-200/80 dark:border-zinc-800/80 px-2 py-0.5 text-[11px] text-zinc-700 dark:text-zinc-300"
                >
                  <Plus className="h-3 w-3" /> Add layer
                </button>
              </div>
              {discounts.map((d, idx) => (
                <div key={idx} className="flex items-center gap-2">
                  <input
                    type="number"
                    min="0"
                    max="100"
                    step="any"
                    value={d}
                    onChange={(e) =>
                      setDiscounts((prev) => prev.map((v, i) => (i === idx ? e.target.value : v)))
                    }
                    className="flex-1 rounded-md border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#09090B] px-2.5 py-1.5 font-mono text-xs text-zinc-950 dark:text-white"
                  />
                  {discounts.length > 1 && (
                    <button
                      type="button"
                      onClick={() => setDiscounts((prev) => prev.filter((_, i) => i !== idx))}
                      className="text-zinc-400 hover:text-red-600"
                      aria-label="Remove discount layer"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>
              ))}
            </div>
            <div className="grid grid-cols-3 gap-2 rounded-lg border border-zinc-200/80 dark:border-zinc-800/80 bg-zinc-50 dark:bg-[#09090B] p-3">
              <div>
                <p className="font-mono text-[10px] uppercase text-zinc-500">Final</p>
                <p className="font-mono text-sm font-semibold tabular-readout text-zinc-950 dark:text-white">
                  {formatCurrencyAmount(discountRes.finalPrice, currency)}
                </p>
              </div>
              <div>
                <p className="font-mono text-[10px] uppercase text-zinc-500">Saved</p>
                <p className="font-mono text-sm font-semibold tabular-readout text-emerald-600 dark:text-emerald-400">
                  {formatCurrencyAmount(discountRes.totalSaved, currency)}
                </p>
              </div>
              <div>
                <p className="font-mono text-[10px] uppercase text-zinc-500">Effective %</p>
                <p className="font-mono text-sm font-semibold tabular-readout text-zinc-950 dark:text-white">
                  {discountRes.effectivePercent.toFixed(2)}%
                </p>
              </div>
            </div>
          </div>

          <div className="rounded-xl border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#111113] p-4 space-y-3 self-start">
            <h2 className="text-xs font-semibold uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
              Reverse Discount (Find Original Price)
            </h2>
            <div className="grid grid-cols-2 gap-2">
              <label className="block space-y-1">
                <span className="text-[11px] font-medium text-zinc-600 dark:text-zinc-400">Sale price</span>
                <input type="number" min="0" step="any" value={salePrice} onChange={(e) => setSalePrice(e.target.value)} className="w-full rounded-md border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#09090B] px-2.5 py-1.5 font-mono text-xs text-zinc-950 dark:text-white" />
              </label>
              <label className="block space-y-1">
                <span className="text-[11px] font-medium text-zinc-600 dark:text-zinc-400">Discount (%)</span>
                <input type="number" min="0" max="99.99" step="any" value={revPct} onChange={(e) => setRevPct(e.target.value)} className="w-full rounded-md border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#09090B] px-2.5 py-1.5 font-mono text-xs text-zinc-950 dark:text-white" />
              </label>
            </div>
            {reverseRes ? (
              <div className="rounded-lg border border-zinc-200/80 dark:border-zinc-800/80 bg-zinc-50 dark:bg-[#09090B] p-3">
                <p className="font-mono text-[10px] uppercase text-zinc-500">Original Price Before Discount</p>
                <p className="font-mono text-2xl font-semibold tabular-readout text-zinc-950 dark:text-white">
                  {formatCurrencyAmount(reverseRes.originalPrice, currency)}
                </p>
                <p className="font-mono text-[11px] text-emerald-600 dark:text-emerald-400">
                  Discount amount: {formatCurrencyAmount(reverseRes.saved, currency)}
                </p>
              </div>
            ) : (
              <p className="text-xs text-red-600 dark:text-red-400">
                Discount percentage must be between 0% and less than 100%.
              </p>
            )}
          </div>
        </div>
      )}

      {mode === 'tip' && (
        <div className="grid gap-4 lg:grid-cols-[380px_1fr]">
          <div className="rounded-xl border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#111113] p-4 space-y-3">
            <label className="block space-y-1">
              <span className="text-[11px] font-medium text-zinc-600 dark:text-zinc-400">Bill amount</span>
              <input type="number" min="0" step="any" value={billAmt} onChange={(e) => setBillAmt(e.target.value)} className="w-full rounded-md border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#09090B] px-3 py-2 font-mono text-sm text-zinc-950 dark:text-white" />
            </label>
            <div className="grid grid-cols-2 gap-2">
              <label className="block space-y-1">
                <span className="text-[11px] font-medium text-zinc-600 dark:text-zinc-400">Tip (%)</span>
                <input type="number" min="0" step="any" value={tipPct} onChange={(e) => setTipPct(e.target.value)} className="w-full rounded-md border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#09090B] px-2.5 py-1.5 font-mono text-xs text-zinc-950 dark:text-white" />
              </label>
              <label className="block space-y-1">
                <span className="text-[11px] font-medium text-zinc-600 dark:text-zinc-400">People</span>
                <input type="number" min="1" step="1" value={people} onChange={(e) => setPeople(e.target.value)} className="w-full rounded-md border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#09090B] px-2.5 py-1.5 font-mono text-xs text-zinc-950 dark:text-white" />
              </label>
            </div>
            <div className="space-y-1">
              <span className="text-[11px] font-medium text-zinc-600 dark:text-zinc-400">Per-person rounding</span>
              <SegmentedControl<'exact' | 'up' | 'down'>
                value={rounding}
                onChange={setRounding}
                options={[
                  { value: 'exact', label: 'Exact' },
                  { value: 'up', label: 'Round Up' },
                  { value: 'down', label: 'Round Down' },
                ]}
              />
            </div>
          </div>

          <div className="workbench-canvas rounded-xl border border-zinc-200/80 dark:border-zinc-800/80 p-5 grid gap-3 sm:grid-cols-3 self-start">
            <div className="rounded-lg border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#111113] p-4">
              <p className="font-mono text-[10px] uppercase text-zinc-500">Tip Amount</p>
              <p className="mt-1 font-mono text-xl font-semibold tabular-readout text-zinc-950 dark:text-white">
                {formatCurrencyAmount(tipRes.tipAmount, currency)}
              </p>
            </div>
            <div className="rounded-lg border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#111113] p-4">
              <p className="font-mono text-[10px] uppercase text-zinc-500">Total Bill</p>
              <p className="mt-1 font-mono text-xl font-semibold tabular-readout text-zinc-950 dark:text-white">
                {formatCurrencyAmount(tipRes.total, currency)}
              </p>
            </div>
            <div className="rounded-lg border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#111113] p-4">
              <p className="font-mono text-[10px] uppercase text-zinc-500">Per Person</p>
              <p className="mt-1 font-mono text-xl font-semibold tabular-readout text-emerald-600 dark:text-emerald-400">
                {formatCurrencyAmount(tipRes.perPerson, currency)}
              </p>
            </div>
          </div>
        </div>
      )}

      {mode === 'tax' && (
        <div className="grid gap-4 lg:grid-cols-[360px_1fr]">
          <div className="rounded-xl border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#111113] p-4 space-y-3">
            <label className="block space-y-1">
              <span className="text-[11px] font-medium text-zinc-600 dark:text-zinc-400">Amount</span>
              <input type="number" min="0" step="any" value={taxBase} onChange={(e) => setTaxBase(e.target.value)} className="w-full rounded-md border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#09090B] px-3 py-2 font-mono text-sm text-zinc-950 dark:text-white" />
            </label>
            <label className="block space-y-1">
              <span className="text-[11px] font-medium text-zinc-600 dark:text-zinc-400">Tax rate (%) — user entered</span>
              <input type="number" min="0" step="any" value={taxPct} onChange={(e) => setTaxPct(e.target.value)} className="w-full rounded-md border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#09090B] px-3 py-2 font-mono text-sm text-zinc-950 dark:text-white" />
            </label>
            <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
              Enter your local tax rate manually. No statutory tax rates are hardcoded.
            </p>
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="rounded-xl border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#111113] p-4 space-y-2">
              <h2 className="font-mono text-[10px] uppercase tracking-wider text-zinc-500">
                Add Tax (Net → Gross)
              </h2>
              <p className="font-mono text-2xl font-semibold tabular-readout text-zinc-950 dark:text-white">
                {formatCurrencyAmount(taxRes.exclusiveGross, currency)}
              </p>
              <p className="font-mono text-xs text-zinc-500">
                Tax added: {formatCurrencyAmount(taxRes.exclusiveTax, currency)}
              </p>
            </div>
            <div className="rounded-xl border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#111113] p-4 space-y-2">
              <h2 className="font-mono text-[10px] uppercase tracking-wider text-zinc-500">
                Remove Tax (Gross → Net)
              </h2>
              <p className="font-mono text-2xl font-semibold tabular-readout text-zinc-950 dark:text-white">
                {formatCurrencyAmount(taxRes.inclusiveNet, currency)}
              </p>
              <p className="font-mono text-xs text-zinc-500">
                Included tax: {formatCurrencyAmount(taxRes.inclusiveTax, currency)}
              </p>
            </div>
          </div>
        </div>
      )}

      {mode === 'markup' && (
        <div className="grid gap-4 lg:grid-cols-[360px_1fr]">
          <div className="rounded-xl border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#111113] p-4 space-y-3">
            <label className="block space-y-1">
              <span className="text-[11px] font-medium text-zinc-600 dark:text-zinc-400">Unit cost</span>
              <input type="number" min="0" step="any" value={costPrice} onChange={(e) => setCostPrice(e.target.value)} className="w-full rounded-md border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#09090B] px-3 py-2 font-mono text-sm text-zinc-950 dark:text-white" />
            </label>
            <label className="block space-y-1">
              <span className="text-[11px] font-medium text-zinc-600 dark:text-zinc-400">Selling price</span>
              <input type="number" min="0" step="any" value={sellPrice} onChange={(e) => setSellPrice(e.target.value)} className="w-full rounded-md border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#09090B] px-3 py-2 font-mono text-sm text-zinc-950 dark:text-white" />
            </label>
          </div>
          <div className="grid gap-3 sm:grid-cols-3 self-start">
            <div className="rounded-xl border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#111113] p-4 space-y-1">
              <p className="font-mono text-[10px] uppercase text-zinc-500">Profit</p>
              <p className={`font-mono text-xl font-semibold tabular-readout ${markupRes.profit >= 0 ? 'text-emerald-600 dark:text-emerald-400' : 'text-red-600 dark:text-red-400'}`}>
                {formatCurrencyAmount(markupRes.profit, currency)}
              </p>
              <p className="font-mono text-[10px] text-zinc-500">price − cost</p>
            </div>
            <div className="rounded-xl border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#111113] p-4 space-y-1">
              <p className="font-mono text-[10px] uppercase text-zinc-500">Markup %</p>
              <p className="font-mono text-xl font-semibold tabular-readout text-zinc-950 dark:text-white">
                {markupRes.markupPercent.toFixed(2)}%
              </p>
              <p className="font-mono text-[10px] text-zinc-500">(profit ÷ cost) × 100</p>
            </div>
            <div className="rounded-xl border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#111113] p-4 space-y-1">
              <p className="font-mono text-[10px] uppercase text-zinc-500">Gross Margin %</p>
              <p className="font-mono text-xl font-semibold tabular-readout text-zinc-950 dark:text-white">
                {markupRes.marginPercent.toFixed(2)}%
              </p>
              <p className="font-mono text-[10px] text-zinc-500">(profit ÷ price) × 100</p>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
