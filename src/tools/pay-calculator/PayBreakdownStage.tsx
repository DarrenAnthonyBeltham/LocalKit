import { ArrowLeftRight, Download, Lock, Sparkles } from 'lucide-react';
import {
  calculatePayBreakdown,
  formatMoney,
  formatSignedMoney,
  type PayCalculationResult,
  type PayProfile,
} from './types';

export interface PayBreakdownStageProps {
  offerA: PayProfile;
  offerB: PayProfile;
  activeOfferSlot: 'A' | 'B';
  compareMode: boolean;
  isPro: boolean;
  onSelectOfferSlot: (slot: 'A' | 'B') => void;
  onToggleCompareMode: (nextCompare: boolean) => void;
  onExportCsv: () => void;
  onExportPng: () => void;
  onOpenProModal: () => void;
}

interface ProportionalBarProps {
  result: PayCalculationResult;
  currency: PayProfile['currency'];
  compact?: boolean;
}

function ProportionalBreakdownBar({
  result,
  currency,
  compact = false,
}: ProportionalBarProps) {
  const segments = [
    {
      key: 'net',
      label: 'Net Pay',
      amount: result.annualNet,
      percent: result.netSharePercent,
      barClass: 'bg-zinc-950 dark:bg-white',
      dotClass: 'bg-zinc-950 dark:bg-white',
    },
    {
      key: 'tax',
      label: 'Tax',
      amount: result.annualTax,
      percent: result.taxSharePercent,
      barClass: 'bg-zinc-500 dark:bg-zinc-400',
      dotClass: 'bg-zinc-500 dark:bg-zinc-400',
    },
    {
      key: 'pretax',
      label: 'Pre-Tax',
      amount: result.annualPreTax,
      percent: result.preTaxSharePercent,
      barClass: 'bg-zinc-300 dark:bg-zinc-600',
      dotClass: 'bg-zinc-300 dark:bg-zinc-600',
    },
    {
      key: 'posttax',
      label: 'Post-Tax',
      amount: result.annualPostTax,
      percent: result.postTaxSharePercent,
      barClass: 'bg-zinc-200 dark:bg-zinc-700',
      dotClass: 'bg-zinc-200 dark:bg-zinc-700 border border-zinc-300 dark:border-zinc-600',
    },
  ];

  const hasGross = result.annualGross > 0;

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between gap-2">
        <span className="font-mono text-[10px] font-semibold uppercase tracking-widest text-zinc-500 dark:text-zinc-400">
          Proportional Gross Allocation
        </span>
        <span className="font-mono text-[11px] tabular-readout text-zinc-600 dark:text-zinc-400">
          {hasGross
            ? `${result.netSharePercent.toFixed(1)}% Take-Home`
            : 'Enter base pay to calculate'}
        </span>
      </div>

      <div
        role="img"
        aria-label="Proportional breakdown of gross pay into net pay, tax, pre-tax deductions, and post-tax deductions"
        className="flex h-3.5 w-full overflow-hidden rounded-md border border-zinc-200/80 dark:border-zinc-800/80 bg-zinc-100 dark:bg-zinc-900"
      >
        {hasGross ? (
          segments.map((seg) =>
            seg.percent > 0.15 ? (
              <div
                key={seg.key}
                style={{ width: `${seg.percent}%` }}
                title={`${seg.label}: ${formatMoney(seg.amount, currency)} (${seg.percent.toFixed(1)}%)`}
                className={`h-full transition-[width] duration-200 ${seg.barClass}`}
              />
            ) : null
          )
        ) : (
          <div className="h-full w-full bg-zinc-200/60 dark:bg-zinc-800/60" />
        )}
      </div>

      <div className={`grid gap-2 ${compact ? 'grid-cols-2' : 'grid-cols-2 sm:grid-cols-4'}`}>
        {segments.map((seg) => (
          <div
            key={seg.key}
            className="rounded-lg border border-zinc-200/80 dark:border-zinc-800/80 bg-zinc-50/70 dark:bg-[#09090B]/80 px-2.5 py-2"
          >
            <div className="flex items-center gap-1.5">
              <span className={`h-2 w-2 shrink-0 rounded-xs ${seg.dotClass}`} aria-hidden="true" />
              <span className="truncate text-[11px] font-medium text-zinc-600 dark:text-zinc-400">
                {seg.label}
              </span>
            </div>
            <div className="mt-1 flex items-baseline justify-between gap-1 font-mono tabular-readout">
              <span className="truncate text-xs font-semibold text-zinc-950 dark:text-white">
                {formatMoney(seg.amount, currency)}
              </span>
              <span className="shrink-0 text-[10px] text-zinc-500 dark:text-zinc-400">
                {seg.percent.toFixed(1)}%
              </span>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

export default function PayBreakdownStage({
  offerA,
  offerB,
  activeOfferSlot,
  compareMode,
  isPro,
  onSelectOfferSlot,
  onToggleCompareMode,
  onExportCsv,
  onExportPng,
  onOpenProModal,
}: PayBreakdownStageProps) {
  const resultA = calculatePayBreakdown(offerA);
  const resultB = calculatePayBreakdown(offerB);
  const activeProfile = activeOfferSlot === 'B' && compareMode ? offerB : offerA;
  const activeResult = activeOfferSlot === 'B' && compareMode ? resultB : resultA;

  const sameCurrency = offerA.currency === offerB.currency;
  const annualNetDelta = resultB.annualNet - resultA.annualNet;
  const monthlyNetDelta = resultB.monthlyNet - resultA.monthlyNet;
  const hourlyNetDelta = resultB.effectiveNetHourly - resultA.effectiveNetHourly;
  const annualDeltaPercent =
    resultA.annualNet > 0 ? (annualNetDelta / resultA.annualNet) * 100 : 0;

  const totalDeductionsAnnual =
    activeResult.annualPreTax + activeResult.annualTax + activeResult.annualPostTax;

  return (
    <div className="workbench-canvas rounded-xl border border-zinc-200/80 dark:border-zinc-800/80 p-3.5 sm:p-5">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2.5 rounded-xl border border-zinc-200/80 dark:border-zinc-800/80 bg-white/95 dark:bg-[#111113]/95 px-3.5 py-2.5 backdrop-blur-xs">
        <div className="flex flex-wrap items-center gap-2">
          <div
            role="tablist"
            aria-label="Calculator view mode"
            className="inline-flex items-center rounded-lg border border-zinc-200/80 dark:border-zinc-800/80 bg-zinc-100/80 dark:bg-zinc-900/80 p-0.5"
          >
            <button
              type="button"
              role="tab"
              aria-selected={!compareMode}
              onClick={() => onToggleCompareMode(false)}
              className={`inline-flex h-7 items-center rounded-md px-2.5 text-xs font-medium transition-colors ${
                !compareMode
                  ? 'border border-zinc-200/80 dark:border-zinc-700/80 bg-white dark:bg-[#18181B] text-zinc-950 dark:text-white shadow-xs'
                  : 'border border-transparent text-zinc-600 hover:text-zinc-950 dark:text-zinc-400 dark:hover:text-zinc-100'
              }`}
            >
              Single Breakdown
            </button>

            <button
              type="button"
              role="tab"
              aria-selected={compareMode}
              onClick={() => {
                if (!isPro) {
                  onOpenProModal();
                  return;
                }
                onToggleCompareMode(true);
              }}
              className={`inline-flex h-7 items-center gap-1.5 rounded-md px-2.5 text-xs font-medium transition-colors ${
                compareMode
                  ? 'border border-zinc-200/80 dark:border-zinc-700/80 bg-white dark:bg-[#18181B] text-zinc-950 dark:text-white shadow-xs'
                  : 'border border-transparent text-zinc-600 hover:text-zinc-950 dark:text-zinc-400 dark:hover:text-zinc-100'
              }`}
            >
              <ArrowLeftRight className="h-3 w-3" />
              <span>Compare A vs B</span>
              {!isPro && (
                <span className="inline-flex items-center gap-0.5 rounded border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-800 px-1 py-0.2 font-mono text-[9px] uppercase tracking-wider text-zinc-600 dark:text-zinc-300">
                  <Lock className="h-2.5 w-2.5" />
                  Pro
                </span>
              )}
            </button>
          </div>

          <span className="hidden sm:inline-flex items-center rounded-md border border-zinc-200/80 dark:border-zinc-800/80 bg-zinc-50 dark:bg-[#09090B] px-2 py-1 font-mono text-[11px] tabular-readout text-zinc-600 dark:text-zinc-400">
            {compareMode
              ? `${offerA.currency} vs ${offerB.currency}`
              : `${activeProfile.currency} • ${Math.round(activeResult.totalAnnualHours)} hrs/yr`}
          </span>
        </div>

        <div className="flex items-center gap-2">
          {!isPro && (
            <button
              type="button"
              onClick={onOpenProModal}
              className="hidden sm:inline-flex h-7 items-center gap-1 rounded-md border border-zinc-200/80 dark:border-zinc-800/80 bg-zinc-50 dark:bg-[#09090B] px-2.5 text-[11px] font-medium text-zinc-700 transition-colors hover:border-zinc-400 hover:text-zinc-950 dark:text-zinc-300 dark:hover:border-zinc-600 dark:hover:text-white"
            >
              <Sparkles className="h-3 w-3" />
              <span>Unlock Compare &amp; CSV</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => {
              if (!isPro) {
                onOpenProModal();
                return;
              }
              onExportPng();
            }}
            className="inline-flex h-7 items-center gap-1.5 rounded-md border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#09090B] px-2.5 text-xs font-medium text-zinc-800 dark:text-zinc-200 hover:border-zinc-400"
          >
            {!isPro && <Lock className="h-3 w-3 text-zinc-500" />}
            <span>PNG Card</span>
          </button>

          <button
            type="button"
            onClick={() => {
              if (!isPro) {
                onOpenProModal();
                return;
              }
              onExportCsv();
            }}
            className="inline-flex h-7 items-center gap-1.5 rounded-md bg-zinc-950 px-2.5 text-xs font-medium text-white transition-colors hover:bg-zinc-800 dark:bg-white dark:text-zinc-950 dark:hover:bg-zinc-200"
          >
            {isPro ? <Download className="h-3.5 w-3.5" /> : <Lock className="h-3 w-3" />}
            <span>Export CSV</span>
            {!isPro && (
              <span className="rounded bg-white/15 px-1 font-mono text-[9px] uppercase dark:bg-zinc-950/15">
                Pro
              </span>
            )}
          </button>
        </div>
      </div>

      {!compareMode ? (
        <div className="space-y-4">
          {activeResult.deductionsExceedGross && (
            <div
              role="alert"
              className="rounded-xl border border-red-200 bg-red-50 px-4 py-2.5 text-xs text-red-700 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-300"
            >
              Total taxes and deductions exceed gross pay. Review your pre-tax or post-tax deduction inputs.
            </div>
          )}

          <div className="grid gap-3 md:grid-cols-3">
            <div className="rounded-xl border border-zinc-950/20 dark:border-white/20 bg-white dark:bg-[#111113] p-4 shadow-xs">
              <div className="flex items-center justify-between gap-2">
                <span className="font-mono text-[10px] font-semibold uppercase tracking-widest text-zinc-500 dark:text-zinc-400">
                  Net Take-Home
                </span>
                <span className="rounded border border-zinc-200/80 dark:border-zinc-800/80 bg-zinc-50 dark:bg-[#09090B] px-1.5 py-0.5 font-mono text-[10px] tabular-readout text-zinc-700 dark:text-zinc-300">
                  {activeResult.netSharePercent.toFixed(1)}% of Gross
                </span>
              </div>
              <p className="mt-2 font-mono text-2xl font-bold tracking-tight tabular-readout text-zinc-950 dark:text-white xl:text-[26px]">
                {formatMoney(activeResult.annualNet, activeProfile.currency)}
              </p>
              <p className="mt-0.5 font-mono text-[11px] text-zinc-500 dark:text-zinc-400">
                Annual net compensation
              </p>
              <div className="mt-3 flex items-center justify-between border-t border-zinc-200/80 dark:border-zinc-800/80 pt-2.5 font-mono text-xs tabular-readout">
                <span className="text-zinc-500 dark:text-zinc-400">Monthly</span>
                <span className="font-semibold text-zinc-950 dark:text-white">
                  {formatMoney(activeResult.monthlyNet, activeProfile.currency)}
                </span>
              </div>
            </div>

            <div className="rounded-xl border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#111113] p-4">
              <div className="flex items-center justify-between gap-2">
                <span className="font-mono text-[10px] font-semibold uppercase tracking-widest text-zinc-500 dark:text-zinc-400">
                  Total Gross Pay
                </span>
                <span className="rounded border border-zinc-200/80 dark:border-zinc-800/80 bg-zinc-50 dark:bg-[#09090B] px-1.5 py-0.5 font-mono text-[10px] tabular-readout text-zinc-600 dark:text-zinc-400">
                  {activeProfile.basis}
                </span>
              </div>
              <p className="mt-2 font-mono text-2xl font-bold tracking-tight tabular-readout text-zinc-950 dark:text-white xl:text-[26px]">
                {formatMoney(activeResult.annualGross, activeProfile.currency)}
              </p>
              <p className="mt-0.5 font-mono text-[11px] tabular-readout text-zinc-500 dark:text-zinc-400">
                Base {formatMoney(activeResult.annualBasePay, activeProfile.currency)} + OT{' '}
                {formatMoney(activeResult.annualOvertimePay, activeProfile.currency)}
              </p>
              <div className="mt-3 flex items-center justify-between border-t border-zinc-200/80 dark:border-zinc-800/80 pt-2.5 font-mono text-xs tabular-readout">
                <span className="text-zinc-500 dark:text-zinc-400">Monthly</span>
                <span className="font-semibold text-zinc-900 dark:text-zinc-100">
                  {formatMoney(activeResult.monthlyGross, activeProfile.currency)}
                </span>
              </div>
            </div>

            <div className="rounded-xl border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#111113] p-4">
              <div className="flex items-center justify-between gap-2">
                <span className="font-mono text-[10px] font-semibold uppercase tracking-widest text-zinc-500 dark:text-zinc-400">
                  Tax &amp; Deductions
                </span>
                <span className="rounded border border-zinc-200/80 dark:border-zinc-800/80 bg-zinc-50 dark:bg-[#09090B] px-1.5 py-0.5 font-mono text-[10px] tabular-readout text-zinc-600 dark:text-zinc-400">
                  -{activeResult.effectiveTotalReductionPercent.toFixed(1)}%
                </span>
              </div>
              <p className="mt-2 font-mono text-2xl font-bold tracking-tight tabular-readout text-zinc-950 dark:text-white xl:text-[26px]">
                {formatMoney(totalDeductionsAnnual, activeProfile.currency)}
              </p>
              <p className="mt-0.5 font-mono text-[11px] tabular-readout text-zinc-500 dark:text-zinc-400">
                Tax {formatMoney(activeResult.annualTax, activeProfile.currency)} • Ded.{' '}
                {formatMoney(
                  activeResult.annualPreTax + activeResult.annualPostTax,
                  activeProfile.currency
                )}
              </p>
              <div className="mt-3 flex items-center justify-between border-t border-zinc-200/80 dark:border-zinc-800/80 pt-2.5 font-mono text-xs tabular-readout">
                <span className="text-zinc-500 dark:text-zinc-400">Effective Net / hr</span>
                <span className="font-semibold text-zinc-900 dark:text-zinc-100">
                  {formatMoney(activeResult.effectiveNetHourly, activeProfile.currency)}
                </span>
              </div>
            </div>
          </div>

          <div className="rounded-xl border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#111113] p-4">
            <ProportionalBreakdownBar result={activeResult} currency={activeProfile.currency} />
          </div>

          <div className="overflow-hidden rounded-xl border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#111113]">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-zinc-200/80 dark:border-zinc-800/80 bg-zinc-50/80 dark:bg-zinc-900/50 px-4 py-2.5">
              <span className="font-mono text-[11px] font-semibold uppercase tracking-wider text-zinc-600 dark:text-zinc-400">
                Rate Conversion Schedule
              </span>
              <span className="font-mono text-[11px] tabular-readout text-zinc-500 dark:text-zinc-400">
                Base {formatMoney(activeResult.baseHourlyRate, activeProfile.currency)}/hr • OT{' '}
                {formatMoney(activeResult.overtimeHourlyRate, activeProfile.currency)}/hr (
                {activeProfile.overtimeMultiplier}x)
              </span>
            </div>

            <div
              tabIndex={0}
              role="region"
              aria-label="Take-home pay breakdown"
              className="table-scroll-region overflow-x-auto"
            >
              <table className="w-full min-w-[600px] border-collapse text-left">
                <thead>
                  <tr className="border-b border-zinc-200/80 dark:border-zinc-800/80 text-[10px] font-mono uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
                    <th className="px-4 py-2.5 font-semibold">Period</th>
                    <th className="px-3 py-2.5 text-right font-semibold">Gross</th>
                    <th className="px-3 py-2.5 text-right font-semibold">Pre-Tax</th>
                    <th className="px-3 py-2.5 text-right font-semibold">Tax</th>
                    <th className="px-3 py-2.5 text-right font-semibold">Post-Tax</th>
                    <th className="px-4 py-2.5 text-right font-semibold text-zinc-950 dark:text-white">
                      Net Pay
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-zinc-200/70 dark:divide-zinc-800/70 text-xs">
                  {activeResult.periods.map((period) => (
                    <tr
                      key={period.key}
                      className="transition-colors hover:bg-zinc-50/80 dark:hover:bg-zinc-900/40"
                    >
                      <td className="px-4 py-2.5">
                        <div className="flex items-baseline gap-2">
                          <span className="font-medium text-zinc-900 dark:text-zinc-100">
                            {period.label}
                          </span>
                          <span className="font-mono text-[10px] tabular-readout text-zinc-400 dark:text-zinc-500">
                            {period.divisorNote}
                          </span>
                        </div>
                      </td>
                      <td className="px-3 py-2.5 text-right font-mono tabular-readout text-zinc-700 dark:text-zinc-300">
                        {formatMoney(period.gross, activeProfile.currency)}
                      </td>
                      <td className="px-3 py-2.5 text-right font-mono tabular-readout text-zinc-500 dark:text-zinc-400">
                        {formatMoney(period.preTax, activeProfile.currency)}
                      </td>
                      <td className="px-3 py-2.5 text-right font-mono tabular-readout text-zinc-500 dark:text-zinc-400">
                        {formatMoney(period.tax, activeProfile.currency)}
                      </td>
                      <td className="px-3 py-2.5 text-right font-mono tabular-readout text-zinc-500 dark:text-zinc-400">
                        {formatMoney(period.postTax, activeProfile.currency)}
                      </td>
                      <td className="px-4 py-2.5 text-right font-mono font-semibold tabular-readout text-zinc-950 dark:text-white">
                        {formatMoney(period.net, activeProfile.currency)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      ) : (
        <div className="space-y-4">
          <div className="rounded-xl border border-zinc-950/20 dark:border-white/20 bg-white dark:bg-[#111113] p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <span className="font-mono text-[10px] font-semibold uppercase tracking-widest text-zinc-500 dark:text-zinc-400">
                  Net Compensation Delta (Offer B vs Offer A)
                </span>
                <p className="mt-0.5 text-xs text-zinc-600 dark:text-zinc-400">
                  {sameCurrency
                    ? Math.abs(annualNetDelta) < 0.01
                      ? 'Both offers produce identical annual net take-home pay.'
                      : annualNetDelta > 0
                        ? `${offerB.label} yields higher net take-home pay.`
                        : `${offerA.label} yields higher net take-home pay.`
                    : `Currencies differ (${offerA.currency} vs ${offerB.currency}). Match both offers to the same currency to compute an exact net delta.`}
                </p>
              </div>
              {sameCurrency && (
                <span
                  className={`rounded-md border px-2 py-1 font-mono text-[11px] font-semibold tabular-readout ${
                    annualNetDelta > 0
                      ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-400'
                      : annualNetDelta < 0
                        ? 'border-amber-500/30 bg-amber-500/10 text-amber-700 dark:text-amber-400'
                        : 'border-zinc-200/80 dark:border-zinc-800/80 bg-zinc-50 dark:bg-zinc-900 text-zinc-700 dark:text-zinc-300'
                  }`}
                >
                  {annualNetDelta >= 0 ? 'B Leads' : 'A Leads'} ({annualDeltaPercent >= 0 ? '+' : ''}
                  {annualDeltaPercent.toFixed(1)}%)
                </span>
              )}
            </div>

            {sameCurrency && (
              <div className="mt-3 grid gap-2.5 sm:grid-cols-3">
                <div className="rounded-lg border border-zinc-200/80 dark:border-zinc-800/80 bg-zinc-50/70 dark:bg-[#09090B]/80 p-3">
                  <span className="font-mono text-[10px] uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
                    Annual Net Delta
                  </span>
                  <p className="mt-1 font-mono text-lg font-bold tabular-readout text-zinc-950 dark:text-white">
                    {formatSignedMoney(annualNetDelta, offerA.currency)}
                  </p>
                </div>
                <div className="rounded-lg border border-zinc-200/80 dark:border-zinc-800/80 bg-zinc-50/70 dark:bg-[#09090B]/80 p-3">
                  <span className="font-mono text-[10px] uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
                    Monthly Net Delta
                  </span>
                  <p className="mt-1 font-mono text-lg font-bold tabular-readout text-zinc-950 dark:text-white">
                    {formatSignedMoney(monthlyNetDelta, offerA.currency)}
                  </p>
                </div>
                <div className="rounded-lg border border-zinc-200/80 dark:border-zinc-800/80 bg-zinc-50/70 dark:bg-[#09090B]/80 p-3">
                  <span className="font-mono text-[10px] uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
                    Effective Hourly Net Delta
                  </span>
                  <p className="mt-1 font-mono text-lg font-bold tabular-readout text-zinc-950 dark:text-white">
                    {formatSignedMoney(hourlyNetDelta, offerA.currency)}
                  </p>
                </div>
              </div>
            )}
          </div>

          <div className="grid gap-3 md:grid-cols-2">
            {(
              [
                { slot: 'A' as const, profile: offerA, result: resultA },
                { slot: 'B' as const, profile: offerB, result: resultB },
              ] as const
            ).map(({ slot, profile, result }) => {
              const isEditing = activeOfferSlot === slot;
              return (
                <div
                  key={slot}
                  className={`rounded-xl border bg-white dark:bg-[#111113] p-4 transition-colors ${
                    isEditing
                      ? 'border-zinc-950 dark:border-white'
                      : 'border-zinc-200/80 dark:border-zinc-800/80'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <span className="font-mono text-[10px] uppercase tracking-widest text-zinc-500 dark:text-zinc-400">
                        Offer {slot}
                      </span>
                      <h3 className="truncate text-sm font-semibold text-zinc-950 dark:text-white">
                        {profile.label}
                      </h3>
                    </div>
                    <button
                      type="button"
                      onClick={() => onSelectOfferSlot(slot)}
                      className={`inline-flex h-7 shrink-0 items-center rounded-md border px-2.5 text-[11px] font-medium transition-colors ${
                        isEditing
                          ? 'border-zinc-950 bg-zinc-950 text-white dark:border-white dark:bg-white dark:text-zinc-950'
                          : 'border-zinc-200/80 dark:border-zinc-800/80 bg-zinc-50 dark:bg-[#09090B] text-zinc-700 hover:border-zinc-400 dark:text-zinc-300 dark:hover:border-zinc-600'
                      }`}
                    >
                      {isEditing ? 'Editing' : `Edit ${slot}`}
                    </button>
                  </div>

                  <div className="mt-3 grid grid-cols-2 gap-2 border-y border-zinc-200/80 dark:border-zinc-800/80 py-3 font-mono tabular-readout">
                    <div>
                      <span className="block text-[10px] uppercase text-zinc-500 dark:text-zinc-400">
                        Annual Net
                      </span>
                      <span className="text-base font-bold text-zinc-950 dark:text-white">
                        {formatMoney(result.annualNet, profile.currency)}
                      </span>
                    </div>
                    <div>
                      <span className="block text-[10px] uppercase text-zinc-500 dark:text-zinc-400">
                        Monthly Net
                      </span>
                      <span className="text-base font-bold text-zinc-950 dark:text-white">
                        {formatMoney(result.monthlyNet, profile.currency)}
                      </span>
                    </div>
                    <div>
                      <span className="block text-[10px] uppercase text-zinc-500 dark:text-zinc-400">
                        Annual Gross
                      </span>
                      <span className="text-xs font-medium text-zinc-700 dark:text-zinc-300">
                        {formatMoney(result.annualGross, profile.currency)}
                      </span>
                    </div>
                    <div>
                      <span className="block text-[10px] uppercase text-zinc-500 dark:text-zinc-400">
                        Effective Net/hr
                      </span>
                      <span className="text-xs font-medium text-zinc-700 dark:text-zinc-300">
                        {formatMoney(result.effectiveNetHourly, profile.currency)}
                      </span>
                    </div>
                  </div>

                  <div className="mt-3">
                    <ProportionalBreakdownBar result={result} currency={profile.currency} compact />
                  </div>
                </div>
              );
            })}
          </div>

          <div className="overflow-hidden rounded-xl border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#111113]">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-zinc-200/80 dark:border-zinc-800/80 bg-zinc-50/80 dark:bg-zinc-900/50 px-4 py-2.5">
              <span className="font-mono text-[11px] font-semibold uppercase tracking-wider text-zinc-600 dark:text-zinc-400">
                Side-by-Side Net Rate Comparison
              </span>
              <span className="font-mono text-[11px] tabular-readout text-zinc-500 dark:text-zinc-400">
                {Math.round(resultA.totalAnnualHours)}h/yr vs {Math.round(resultB.totalAnnualHours)}h/yr
              </span>
            </div>

            <div
              tabIndex={0}
              role="region"
              aria-label="Offer comparison table"
              className="table-scroll-region overflow-x-auto"
            >
              <table className="w-full min-w-[540px] border-collapse text-left">
                <thead>
                  <tr className="border-b border-zinc-200/80 dark:border-zinc-800/80 text-[10px] font-mono uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
                    <th className="px-4 py-2.5 font-semibold">Period</th>
                    <th className="px-3 py-2.5 text-right font-semibold">Offer A Net</th>
                    <th className="px-3 py-2.5 text-right font-semibold">Offer B Net</th>
                    <th className="px-4 py-2.5 text-right font-semibold text-zinc-950 dark:text-white">
                      Delta (B − A)
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-zinc-200/70 dark:divide-zinc-800/70 text-xs">
                  {resultA.periods.map((periodA, index) => {
                    const periodB = resultB.periods[index];
                    const delta = sameCurrency ? periodB.net - periodA.net : 0;
                    return (
                      <tr
                        key={periodA.key}
                        className="transition-colors hover:bg-zinc-50/80 dark:hover:bg-zinc-900/40"
                      >
                        <td className="px-4 py-2.5 font-medium text-zinc-900 dark:text-zinc-100">
                          {periodA.label}
                        </td>
                        <td className="px-3 py-2.5 text-right font-mono tabular-readout text-zinc-700 dark:text-zinc-300">
                          {formatMoney(periodA.net, offerA.currency)}
                        </td>
                        <td className="px-3 py-2.5 text-right font-mono tabular-readout text-zinc-700 dark:text-zinc-300">
                          {formatMoney(periodB.net, offerB.currency)}
                        </td>
                        <td className="px-4 py-2.5 text-right font-mono font-semibold tabular-readout text-zinc-950 dark:text-white">
                          {sameCurrency ? formatSignedMoney(delta, offerA.currency) : '—'}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
