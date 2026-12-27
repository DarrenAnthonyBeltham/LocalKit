import { useEffect, useMemo, useState } from 'react';
import { Copy, Plus, RotateCcw, Trash2, X } from 'lucide-react';
import {
  InspectorSection,
  SegmentedControl,
  SliderField,
} from '../../components/ui/StudioControls';
import { getProStatus, openProModal } from '../../lib/license';
import { exportSummaryCardPng } from '../../lib/summaryCard';
import { buildComparisonCsvBlob, buildSingleOfferCsvBlob } from './csvExport';
import PayBreakdownStage from './PayBreakdownStage';
import {
  CURRENCY_SYMBOLS,
  PAY_CURRENCIES,
  PAY_PRESETS,
  calculatePayBreakdown,
  createDefaultOfferA,
  createDefaultOfferB,
  formatMoney,
  normalizePayProfile,
  type OvertimeMultiplier,
  type PayBasis,
  type PayCurrency,
  type PayPreset,
  type PayProfile,
  type PreTaxMode,
} from './types';

const STORAGE_KEY = 'localkit_pay_calculator_v1';

interface PersistedPayState {
  offerA: PayProfile;
  offerB: PayProfile;
  compareMode: boolean;
  activeOfferSlot: 'A' | 'B';
}

interface CurrencyAmountInputProps {
  value: number;
  currency: PayCurrency;
  ariaLabel: string;
  onChange: (next: number) => void;
  className?: string;
}

function CurrencyAmountInput({
  value,
  currency,
  ariaLabel,
  onChange,
  className = '',
}: CurrencyAmountInputProps) {
  const [draft, setDraft] = useState(String(value));
  const [editing, setEditing] = useState(false);

  useEffect(() => {
    if (!editing) {
      setDraft(String(value));
    }
  }, [value, editing]);

  function commit(raw: string) {
    const cleaned = raw.replace(/,/g, '').trim();
    const parsed = Number(cleaned);
    if (Number.isFinite(parsed) && cleaned !== '') {
      const safe = Math.max(0, parsed);
      onChange(safe);
      setDraft(String(safe));
    } else {
      setDraft(String(value));
    }
    setEditing(false);
  }

  return (
    <div className={`relative flex items-center ${className}`}>
      <span className="pointer-events-none absolute left-2.5 font-mono text-xs text-zinc-500 dark:text-zinc-400">
        {CURRENCY_SYMBOLS[currency].trim()}
      </span>
      <input
        type="text"
        inputMode="decimal"
        aria-label={ariaLabel}
        value={draft}
        onFocus={(e) => {
          setEditing(true);
          e.currentTarget.select();
        }}
        onChange={(e) => {
          const nextRaw = e.target.value;
          setDraft(nextRaw);
          const cleaned = nextRaw.replace(/,/g, '').trim();
          const parsed = Number(cleaned);
          if (Number.isFinite(parsed) && cleaned !== '') {
            onChange(Math.max(0, parsed));
          }
        }}
        onBlur={() => commit(draft)}
        onKeyDown={(e) => {
          if (e.key === 'Enter') {
            commit(draft);
            e.currentTarget.blur();
          } else if (e.key === 'Escape') {
            setDraft(String(value));
            setEditing(false);
            e.currentTarget.blur();
          }
        }}
        className="w-full rounded-md border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#09090B] py-1.5 pl-9 pr-2.5 text-right font-mono text-xs tabular-readout text-zinc-950 dark:text-zinc-100 outline-none focus:border-zinc-400 dark:focus:border-zinc-600"
      />
    </div>
  );
}

export default function PayCalculatorWorkbench() {
  const [isPro, setIsPro] = useState(false);
  const [hydrated, setHydrated] = useState(false);
  const [offerA, setOfferA] = useState<PayProfile>(createDefaultOfferA);
  const [offerB, setOfferB] = useState<PayProfile>(createDefaultOfferB);
  const [compareMode, setCompareMode] = useState(false);
  const [activeOfferSlot, setActiveOfferSlot] = useState<'A' | 'B'>('A');
  const [statusMessage, setStatusMessage] = useState('');

  function flashStatus(message: string) {
    setStatusMessage(message);
    window.setTimeout(() => {
      setStatusMessage((prev) => (prev === message ? '' : prev));
    }, 4000);
  }

  useEffect(() => {
    const proNow = getProStatus().isPro;
    setIsPro(proNow);

    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const rawParsed: unknown = JSON.parse(raw);
        if (rawParsed && typeof rawParsed === 'object' && !Array.isArray(rawParsed)) {
          const parsed = rawParsed as Partial<PersistedPayState>;
          const nextA = normalizePayProfile(parsed.offerA, createDefaultOfferA());
          const nextB = normalizePayProfile(parsed.offerB, createDefaultOfferB());
          setOfferA(nextA);
          setOfferB(nextB);
          if (proNow && parsed.compareMode) {
            setCompareMode(true);
          }
          if (parsed.activeOfferSlot === 'B' && proNow && parsed.compareMode) {
            setActiveOfferSlot('B');
          }
        }
      }
    } catch {}

    setHydrated(true);

    const handleProChange = () => {
      const updated = getProStatus().isPro;
      setIsPro(updated);
      if (!updated) {
        setCompareMode(false);
        setActiveOfferSlot('A');
      }
    };

    window.addEventListener('pro-status-changed', handleProChange);
    return () => window.removeEventListener('pro-status-changed', handleProChange);
  }, []);

  useEffect(() => {
    if (!hydrated) return;
    try {
      const payload: PersistedPayState = {
        offerA,
        offerB,
        compareMode,
        activeOfferSlot,
      };
      localStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
    } catch {}
  }, [offerA, offerB, compareMode, activeOfferSlot, hydrated]);

  const editingSlot: 'A' | 'B' = compareMode && isPro ? activeOfferSlot : 'A';
  const activeProfile = editingSlot === 'B' ? offerB : offerA;

  const activeCalculation = useMemo(
    () => calculatePayBreakdown(activeProfile),
    [activeProfile]
  );

  function updateActiveProfile(patch: Partial<PayProfile>) {
    if (editingSlot === 'B') {
      setOfferB((prev) => ({ ...prev, ...patch }));
    } else {
      setOfferA((prev) => ({ ...prev, ...patch }));
    }
  }

  function handleApplyPreset(preset: PayPreset) {
    updateActiveProfile({
      ...preset.profile,
      postTaxItems: preset.profile.postTaxItems.map((item) => ({
        ...item,
        id: crypto.randomUUID(),
      })),
    });
    flashStatus(`Applied "${preset.label}" preset to Offer ${editingSlot}.`);
  }

  function handleAddPostTaxItem() {
    const nextItem = {
      id: crypto.randomUUID(),
      label: 'Fixed Deduction',
      monthlyAmount: activeProfile.currency === 'IDR' ? 250000 : 50,
    };
    updateActiveProfile({
      postTaxItems: [...activeProfile.postTaxItems, nextItem],
    });
  }

  function handleUpdatePostTaxItem(
    id: string,
    patch: Partial<{ label: string; monthlyAmount: number }>
  ) {
    updateActiveProfile({
      postTaxItems: activeProfile.postTaxItems.map((item) =>
        item.id === id ? { ...item, ...patch } : item
      ),
    });
  }

  function handleRemovePostTaxItem(id: string) {
    updateActiveProfile({
      postTaxItems: activeProfile.postTaxItems.filter((item) => item.id !== id),
    });
  }

  function handleCloneAToB() {
    setOfferB({
      ...offerA,
      label: 'Offer B — Variant',
      postTaxItems: offerA.postTaxItems.map((item) => ({
        ...item,
        id: crypto.randomUUID(),
      })),
    });
    setActiveOfferSlot('B');
    flashStatus('Cloned Offer A inputs into Offer B.');
  }

  function handleResetActive() {
    if (editingSlot === 'B') {
      setOfferB(createDefaultOfferB());
      flashStatus('Reset Offer B to defaults.');
    } else {
      setOfferA(createDefaultOfferA());
      flashStatus('Reset Offer A to defaults.');
    }
  }

  async function handleExportPng() {
    if (!isPro) {
      openProModal();
      return;
    }
    const calcA = calculatePayBreakdown(offerA);
    const calcB = calculatePayBreakdown(offerB);
    if (compareMode) {
      const sameCurr = offerA.currency === offerB.currency;
      await exportSummaryCardPng({
        title: 'Offer A vs. Offer B Comparison',
        subtitle: sameCurr ? `Currency: ${offerA.currency} • Estimate` : `${offerA.currency} vs. ${offerB.currency} • Estimate`,
        metrics: [
          { label: 'Offer A Net/yr', value: formatMoney(calcA.annualNet, offerA.currency) },
          { label: 'Offer B Net/yr', value: formatMoney(calcB.annualNet, offerB.currency) },
          ...(sameCurr
            ? [
                {
                  label: 'Annual Delta',
                  value: formatMoney(calcB.annualNet - calcA.annualNet, offerA.currency),
                  accent: calcB.annualNet >= calcA.annualNet ? ('positive' as const) : ('negative' as const),
                },
              ]
            : []),
        ],
        rows: [
          { left: 'Gross Annual', middle: formatMoney(calcA.annualGross, offerA.currency), right: formatMoney(calcB.annualGross, offerB.currency) },
          { left: 'Estimated Tax', middle: formatMoney(calcA.annualTax, offerA.currency), right: formatMoney(calcB.annualTax, offerB.currency) },
          { left: 'Monthly Net', middle: formatMoney(calcA.monthlyNet, offerA.currency), right: formatMoney(calcB.monthlyNet, offerB.currency) },
          { left: 'Eff. Net Hourly', middle: formatMoney(calcA.effectiveNetHourly, offerA.currency), right: formatMoney(calcB.effectiveNetHourly, offerB.currency) },
        ],
        filename: 'localkit-pay-comparison.png',
      });
    } else {
      await exportSummaryCardPng({
        title: 'Take-Home Pay Estimate',
        subtitle: `${activeProfile.currency} • ${activeProfile.taxRatePercent}% effective tax • ${activeProfile.basis}`,
        badge: `${activeCalculation.netSharePercent.toFixed(1)}% NET`,
        metrics: [
          { label: 'Annual Gross', value: formatMoney(activeCalculation.annualGross, activeProfile.currency) },
          { label: 'Annual Net', value: formatMoney(activeCalculation.annualNet, activeProfile.currency), accent: 'positive' },
          { label: 'Monthly Net', value: formatMoney(activeCalculation.monthlyNet, activeProfile.currency) },
          { label: 'Eff. Hourly', value: formatMoney(activeCalculation.effectiveNetHourly, activeProfile.currency) },
        ],
        rows: [
          { left: 'Base Pay (Annual)', right: formatMoney(activeCalculation.annualBasePay, activeProfile.currency) },
          { left: 'Overtime (Annual)', right: formatMoney(activeCalculation.annualOvertimePay, activeProfile.currency) },
          { left: 'Pre-Tax Deductions', right: `-${formatMoney(activeCalculation.annualPreTax, activeProfile.currency)}`, highlight: 'negative' },
          { left: 'Estimated Tax', right: `-${formatMoney(activeCalculation.annualTax, activeProfile.currency)}`, highlight: 'negative' },
          { left: 'Post-Tax Deductions', right: `-${formatMoney(activeCalculation.annualPostTax, activeProfile.currency)}`, highlight: 'negative' },
        ],
        filename: `localkit-pay-${activeProfile.currency.toLowerCase()}.png`,
      });
    }
    flashStatus('Exported PNG summary card.');
  }

  function handleExportCsv() {
    if (!isPro) {
      openProModal();
      return;
    }

    const blob = compareMode
      ? buildComparisonCsvBlob(
          offerA,
          calculatePayBreakdown(offerA),
          offerB,
          calculatePayBreakdown(offerB)
        )
      : buildSingleOfferCsvBlob(activeProfile, activeCalculation);

    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = compareMode
      ? 'localkit-pay-comparison.csv'
      : `localkit-pay-breakdown-${activeProfile.currency.toLowerCase()}.csv`;
    document.body.appendChild(anchor);
    anchor.click();
    document.body.removeChild(anchor);
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    flashStatus(
      compareMode ? 'Exported Offer A vs B comparison CSV.' : 'Exported pay breakdown CSV.'
    );
  }

  const inputClass =
    'w-full rounded-md border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#09090B] px-2.5 py-1.5 text-xs text-zinc-950 dark:text-zinc-100 outline-none focus:border-zinc-400 dark:focus:border-zinc-600';

  const monthlyPostTaxTotal = activeProfile.postTaxItems.reduce(
    (sum, item) => sum + Math.max(0, item.monthlyAmount),
    0
  );

  return (
    <div className="flex flex-col gap-4 lg:flex-row lg:items-start">
      <aside className="w-full shrink-0 overflow-hidden rounded-xl border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#111113] lg:sticky lg:top-16 lg:max-h-[calc(100dvh-5.5rem)] lg:w-[380px] lg:overflow-y-auto xl:w-[400px]">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-zinc-200/80 dark:border-zinc-800/80 bg-zinc-50/80 dark:bg-zinc-900/50 px-4 py-2.5">
          <div className="flex items-center gap-2">
            <span className="font-mono text-[11px] font-semibold uppercase tracking-wider text-zinc-600 dark:text-zinc-400">
              Pay Inspector
            </span>
            <span className="rounded border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#09090B] px-1.5 py-0.5 font-mono text-[10px] tabular-readout text-zinc-600 dark:text-zinc-400">
              {compareMode && isPro ? `Offer ${editingSlot}` : activeProfile.currency}
            </span>
          </div>

          <button
            type="button"
            onClick={handleResetActive}
            className="inline-flex h-7 items-center gap-1 rounded-md border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#111113] px-2 text-[11px] font-medium text-zinc-700 transition-colors hover:border-zinc-300 hover:text-zinc-950 dark:text-zinc-300 dark:hover:border-zinc-700 dark:hover:text-white"
          >
            <RotateCcw className="h-3 w-3" />
            <span>Reset</span>
          </button>
        </div>

        {compareMode && isPro && (
          <div className="flex items-center justify-between gap-2 border-b border-zinc-200/80 dark:border-zinc-800/80 bg-zinc-50/50 dark:bg-zinc-900/30 px-4 py-2.5">
            <SegmentedControl<'A' | 'B'>
              ariaLabel="Select offer slot to edit"
              options={[
                { value: 'A', label: 'Edit Offer A' },
                { value: 'B', label: 'Edit Offer B' },
              ]}
              value={activeOfferSlot}
              onChange={setActiveOfferSlot}
              className="flex-1 [&>button]:flex-1"
            />
            <button
              type="button"
              onClick={handleCloneAToB}
              title="Copy Offer A into Offer B"
              className="inline-flex h-8 shrink-0 items-center gap-1 rounded-md border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#09090B] px-2 text-[11px] font-medium text-zinc-700 transition-colors hover:border-zinc-300 hover:text-zinc-950 dark:text-zinc-300 dark:hover:border-zinc-700 dark:hover:text-white"
            >
              <Copy className="h-3 w-3" />
              <span>A → B</span>
            </button>
          </div>
        )}

        {statusMessage && (
          <div className="border-b border-zinc-200/80 dark:border-zinc-800/80 px-4 py-2.5">
            <div
              role="status"
              className="flex items-center justify-between gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-medium text-emerald-800 dark:border-emerald-900/60 dark:bg-emerald-950/40 dark:text-emerald-300"
            >
              <span>{statusMessage}</span>
              <button
                type="button"
                onClick={() => setStatusMessage('')}
                aria-label="Dismiss status"
                className="text-emerald-600 hover:text-emerald-900 dark:text-emerald-400 dark:hover:text-emerald-200"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        )}

        <InspectorSection title="Compensation & Currency" defaultOpen>
          <div className="space-y-3">
            {compareMode && isPro && (
              <div>
                <label className="text-[11px] font-medium text-zinc-500 dark:text-zinc-400">
                  Offer Label
                </label>
                <input
                  type="text"
                  value={activeProfile.label}
                  onChange={(e) => updateActiveProfile({ label: e.target.value })}
                  placeholder={`Offer ${editingSlot}`}
                  className={`${inputClass} mt-1`}
                />
              </div>
            )}

            <div className="space-y-1.5">
              <label className="text-[11px] font-medium text-zinc-500 dark:text-zinc-400">
                Input Basis
              </label>
              <SegmentedControl<PayBasis>
                ariaLabel="Compensation input basis"
                options={[
                  { value: 'annual', label: 'Annual' },
                  { value: 'monthly', label: 'Monthly' },
                  { value: 'hourly', label: 'Hourly' },
                ]}
                value={activeProfile.basis}
                onChange={(basis) => updateActiveProfile({ basis })}
                className="w-full [&>button]:flex-1"
              />
            </div>

            <div className="space-y-1.5">
              <label className="text-[11px] font-medium text-zinc-500 dark:text-zinc-400">
                Currency
              </label>
              <SegmentedControl<PayCurrency>
                ariaLabel="Currency"
                options={PAY_CURRENCIES.map((c) => ({
                  value: c.code,
                  label: c.label,
                }))}
                value={activeProfile.currency}
                onChange={(currency) => updateActiveProfile({ currency })}
                className="w-full [&>button]:flex-1 [&>button]:px-1.5"
              />
            </div>

            <div>
              <div className="flex items-center justify-between gap-2">
                <label className="text-[11px] font-medium text-zinc-500 dark:text-zinc-400">
                  {activeProfile.basis === 'annual'
                    ? 'Base Annual Salary'
                    : activeProfile.basis === 'monthly'
                      ? 'Base Monthly Salary'
                      : 'Base Hourly Rate'}
                </label>
                <span className="font-mono text-[10px] tabular-readout text-zinc-500 dark:text-zinc-400">
                  {formatMoney(activeProfile.basePay, activeProfile.currency)}
                </span>
              </div>
              <CurrencyAmountInput
                ariaLabel="Base pay amount"
                value={activeProfile.basePay}
                currency={activeProfile.currency}
                onChange={(basePay) => updateActiveProfile({ basePay })}
                className="mt-1"
              />
            </div>

            <div className="space-y-1.5 pt-0.5">
              <span className="block text-[11px] font-medium text-zinc-500 dark:text-zinc-400">
                Quick Presets
              </span>
              <div className="flex flex-wrap gap-1.5">
                {PAY_PRESETS.map((preset) => (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() => handleApplyPreset(preset)}
                    className="rounded border border-zinc-200/80 dark:border-zinc-800/80 bg-zinc-50 dark:bg-[#09090B] px-2 py-1 font-mono text-[10px] text-zinc-700 transition-colors hover:border-zinc-400 hover:text-zinc-950 dark:text-zinc-300 dark:hover:border-zinc-600 dark:hover:text-white"
                  >
                    {preset.label}
                  </button>
                ))}
              </div>
            </div>
          </div>
        </InspectorSection>

        <InspectorSection title="Schedule & Overtime" defaultOpen>
          <div className="space-y-3.5">
            <SliderField
              label="Hours / Week"
              value={activeProfile.hoursPerWeek}
              min={1}
              max={80}
              step={0.5}
              unit="h"
              onChange={(hoursPerWeek) => updateActiveProfile({ hoursPerWeek })}
            />

            <SliderField
              label="Working Weeks / Year"
              value={activeProfile.weeksPerYear}
              min={1}
              max={52}
              step={1}
              unit="wk"
              onChange={(weeksPerYear) => updateActiveProfile({ weeksPerYear })}
            />

            <SliderField
              label="Overtime Hours / Month"
              value={activeProfile.overtimeHoursPerMonth}
              min={0}
              max={120}
              step={1}
              unit="h"
              onChange={(overtimeHoursPerMonth) => updateActiveProfile({ overtimeHoursPerMonth })}
              hint={
                activeProfile.overtimeHoursPerMonth > 0
                  ? `+${formatMoney(activeCalculation.annualOvertimePay, activeProfile.currency)}/yr overtime`
                  : 'No monthly overtime applied'
              }
            />

            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <label className="text-xs font-medium text-zinc-700 dark:text-zinc-300">
                  Overtime Multiplier
                </label>
                <span className="font-mono text-[11px] tabular-readout text-zinc-500 dark:text-zinc-400">
                  {formatMoney(activeCalculation.overtimeHourlyRate, activeProfile.currency)}/hr
                </span>
              </div>
              <SegmentedControl<string>
                ariaLabel="Overtime multiplier"
                options={[
                  { value: '1.5', label: '1.5x Standard' },
                  { value: '2', label: '2x Double' },
                ]}
                value={String(activeProfile.overtimeMultiplier)}
                onChange={(val) =>
                  updateActiveProfile({
                    overtimeMultiplier: (val === '2' ? 2 : 1.5) as OvertimeMultiplier,
                  })
                }
                className="w-full [&>button]:flex-1"
              />
            </div>
          </div>
        </InspectorSection>

        <InspectorSection title="Taxes & Pre-Tax" defaultOpen>
          <div className="space-y-3.5">
            <SliderField
              label="Effective Tax Rate"
              value={activeProfile.taxRatePercent}
              min={0}
              max={65}
              step={0.5}
              unit="%"
              onChange={(taxRatePercent) => updateActiveProfile({ taxRatePercent })}
              hint={`Applied after pre-tax deductions • ${formatMoney(activeCalculation.annualTax, activeProfile.currency)}/yr`}
            />

            <div className="space-y-2 border-t border-zinc-200/80 dark:border-zinc-800/80 pt-3">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-medium text-zinc-700 dark:text-zinc-300">
                  Pre-Tax (Retirement / Pension)
                </span>
                <span className="font-mono text-[11px] tabular-readout text-zinc-500 dark:text-zinc-400">
                  {formatMoney(activeCalculation.annualPreTax / 12, activeProfile.currency)}/mo
                </span>
              </div>

              <SegmentedControl<PreTaxMode>
                ariaLabel="Pre-tax deduction input mode"
                options={[
                  { value: 'percent', label: '% of Gross' },
                  { value: 'monthly', label: 'Fixed / Month' },
                ]}
                value={activeProfile.preTaxMode}
                onChange={(preTaxMode) => {
                  if (preTaxMode === activeProfile.preTaxMode) return;
                  if (preTaxMode === 'monthly') {
                    const approxMonthly = Math.round(activeCalculation.annualPreTax / 12);
                    updateActiveProfile({ preTaxMode, preTaxValue: approxMonthly });
                  } else {
                    const approxPct =
                      activeCalculation.annualGross > 0
                        ? Number(
                            (
                              ((activeProfile.preTaxValue * 12) /
                                activeCalculation.annualGross) *
                              100
                            ).toFixed(1)
                          )
                        : 6;
                    updateActiveProfile({
                      preTaxMode,
                      preTaxValue: Math.min(50, Math.max(0, approxPct)),
                    });
                  }
                }}
                className="w-full [&>button]:flex-1"
              />

              {activeProfile.preTaxMode === 'percent' ? (
                <SliderField
                  label="Contribution Rate"
                  value={Math.min(50, activeProfile.preTaxValue)}
                  min={0}
                  max={50}
                  step={0.5}
                  unit="%"
                  onChange={(preTaxValue) => updateActiveProfile({ preTaxValue })}
                  hint={`${formatMoney(activeCalculation.annualPreTax, activeProfile.currency)}/yr deducted pre-tax`}
                />
              ) : (
                <div>
                  <label className="text-[11px] font-medium text-zinc-500 dark:text-zinc-400">
                    Monthly Pre-Tax Amount
                  </label>
                  <CurrencyAmountInput
                    ariaLabel="Monthly pre-tax deduction"
                    value={activeProfile.preTaxValue}
                    currency={activeProfile.currency}
                    onChange={(preTaxValue) => updateActiveProfile({ preTaxValue })}
                    className="mt-1"
                  />
                </div>
              )}
            </div>
          </div>
        </InspectorSection>

        <InspectorSection
          title="Post-Tax Deductions"
          badge={String(activeProfile.postTaxItems.length)}
          defaultOpen
          action={
            <button
              type="button"
              onClick={handleAddPostTaxItem}
              className="inline-flex h-6 items-center gap-1 rounded border border-zinc-200/80 dark:border-zinc-800/80 bg-zinc-50 dark:bg-[#09090B] px-2 text-[11px] font-medium text-zinc-700 transition-colors hover:border-zinc-400 hover:text-zinc-950 dark:text-zinc-300 dark:hover:border-zinc-600 dark:hover:text-white"
            >
              <Plus className="h-3 w-3" />
              <span>Add</span>
            </button>
          }
        >
          <div className="space-y-2">
            {activeProfile.postTaxItems.length === 0 ? (
              <p className="text-xs text-zinc-500 dark:text-zinc-400">
                No post-tax deductions. Add insurance premiums, union dues, or fixed monthly items.
              </p>
            ) : (
              <div className="space-y-2">
                {activeProfile.postTaxItems.map((item) => (
                  <div
                    key={item.id}
                    className="grid grid-cols-[minmax(0,1fr)_110px_auto] items-center gap-1.5"
                  >
                    <input
                      type="text"
                      aria-label="Post-tax item label"
                      value={item.label}
                      placeholder="Insurance / Item"
                      onChange={(e) =>
                        handleUpdatePostTaxItem(item.id, { label: e.target.value })
                      }
                      className={inputClass}
                    />
                    <CurrencyAmountInput
                      ariaLabel={`${item.label || 'Post-tax item'} monthly amount`}
                      value={item.monthlyAmount}
                      currency={activeProfile.currency}
                      onChange={(monthlyAmount) =>
                        handleUpdatePostTaxItem(item.id, { monthlyAmount })
                      }
                    />
                    <button
                      type="button"
                      onClick={() => handleRemovePostTaxItem(item.id)}
                      aria-label={`Remove ${item.label || 'deduction'}`}
                      className="inline-flex h-7 w-7 items-center justify-center rounded-md border border-zinc-200/80 dark:border-zinc-800/80 text-zinc-400 transition-colors hover:border-red-300 hover:text-red-600 dark:hover:border-red-900 dark:hover:text-red-400"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            )}

            <div className="flex items-center justify-between border-t border-zinc-200/80 dark:border-zinc-800/80 pt-2 font-mono text-[11px] tabular-readout">
              <span className="text-zinc-500 dark:text-zinc-400">Total Post-Tax</span>
              <span className="font-semibold text-zinc-900 dark:text-zinc-100">
                {formatMoney(monthlyPostTaxTotal, activeProfile.currency)}/mo •{' '}
                {formatMoney(monthlyPostTaxTotal * 12, activeProfile.currency)}/yr
              </span>
            </div>
          </div>
        </InspectorSection>
      </aside>

      <section className="min-w-0 flex-1">
        <PayBreakdownStage
          offerA={offerA}
          offerB={offerB}
          activeOfferSlot={editingSlot}
          compareMode={compareMode && isPro}
          isPro={isPro}
          onSelectOfferSlot={setActiveOfferSlot}
          onToggleCompareMode={(nextCompare) => {
            if (nextCompare && !isPro) {
              openProModal();
              return;
            }
            setCompareMode(nextCompare);
            if (!nextCompare) {
              setActiveOfferSlot('A');
            }
          }}
          onExportCsv={handleExportCsv}
          onExportPng={() => void handleExportPng()}
          onOpenProModal={openProModal}
        />
      </section>
    </div>
  );
}
