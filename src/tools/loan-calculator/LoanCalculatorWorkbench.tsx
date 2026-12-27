import { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  CalendarPlus,
  Check,
  ChevronDown,
  ChevronUp,
  Copy,
  Download,
  FileSpreadsheet,
  Lock,
  Save,
  Trash2,
  X,
} from 'lucide-react';
import { SegmentedControl } from '../../components/ui/StudioControls';
import { GLOBAL_CURRENCY_CODES, formatCurrencyAmount } from '../../lib/currencies';
import { downloadIcs } from '../../lib/ics';
import { getProStatus, openProModal } from '../../lib/license';
import { deleteRecord, listRecords, saveRecord, type SavedRecord } from '../../lib/storage';
import {
  buildAmortizationCsv,
  calculateLoan,
  createDefaultScenarios,
  exportLoanComparisonPng,
  type LoanMethod,
  type LoanScenario,
} from './loanMath';

export default function LoanCalculatorWorkbench() {
  const [isPro, setIsPro] = useState(false);
  const [currency, setCurrency] = useState('USD');
  const [scenarios, setScenarios] = useState<LoanScenario[]>(createDefaultScenarios);
  const [activeIndex, setActiveIndex] = useState(0);
  const [showSchedule, setShowSchedule] = useState(false);
  const [icsMonths, setIcsMonths] = useState(12);
  const [savedList, setSavedList] = useState<SavedRecord[]>([]);
  const [copied, setCopied] = useState(false);
  const [statusMsg, setStatusMsg] = useState('');
  const [errorMsg, setErrorMsg] = useState('');

  function flash(message: string) {
    setStatusMsg(message);
    window.setTimeout(() => {
      setStatusMsg((prev) => (prev === message ? '' : prev));
    }, 3500);
  }

  async function refreshSaved() {
    try {
      setSavedList(await listRecords('loans'));
    } catch {}
  }

  useEffect(() => {
    setIsPro(getProStatus().isPro);
    void refreshSaved();
    const onPro = () => setIsPro(getProStatus().isPro);
    window.addEventListener('pro-status-changed', onPro);
    return () => window.removeEventListener('pro-status-changed', onPro);
  }, []);

  const results = useMemo(() => scenarios.map((s) => calculateLoan(s)), [scenarios]);
  const activeScenario = scenarios[activeIndex] ?? scenarios[0];
  const activeResult = results[activeIndex] ?? results[0];

  const lowestTotal = useMemo(
    () => Math.min(...results.map((r) => r.totalRepayment)),
    [results]
  );

  function updateScenario(index: number, patch: Partial<LoanScenario>) {
    setScenarios((prev) =>
      prev.map((item, idx) => (idx === index ? { ...item, ...patch } : item))
    );
  }

  function handleExportCsv() {
    const csv = buildAmortizationCsv(activeScenario, activeResult, currency);
    const bytes = new TextEncoder().encode(csv);
    const blob = new Blob([new Uint8Array(bytes)], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${activeScenario.label.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-schedule.csv`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  function handleExportIcs() {
    const slice = activeResult.schedule.slice(0, icsMonths);
    if (slice.length === 0) {
      setErrorMsg('No scheduled payments to export.');
      return;
    }
    const events = slice.map((row) => ({
      summary: `${activeScenario.label} — Payment #${row.month} (${formatCurrencyAmount(row.payment, currency)})`,
      description: `Principal: ${formatCurrencyAmount(row.principalPaid, currency)}\nInterest: ${formatCurrencyAmount(row.interestPaid, currency)}\nBalance after payment: ${formatCurrencyAmount(row.balance, currency)}`,
      start: row.dueDate,
      allDay: true,
      alarm: { minutesBefore: 1440, description: `Loan payment #${row.month} due tomorrow` },
    }));
    downloadIcs(`loan-schedule-${slice.length}mo.ics`, events, 'LocalKit Loan Payments');
    flash(`Exported ${slice.length} payment reminder(s) (.ics).`);
  }

  async function handleCopySummary() {
    const lines = [
      `Loan / Installment Estimate (${currency})`,
      ...scenarios.map(
        (s, idx) =>
          `• ${s.label} (${s.method}, ${s.annualRatePercent}%, ${s.termMonths} mo): ${formatCurrencyAmount(results[idx].monthlyPayment, currency)}/mo | Total ${formatCurrencyAmount(results[idx].totalRepayment, currency)} | Interest ${formatCurrencyAmount(results[idx].totalInterest, currency)}`
      ),
      'Note: Educational estimate only — not financial advice.',
    ];
    try {
      await navigator.clipboard.writeText(lines.join('\n'));
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
      flash('Copied offer comparison.');
    } catch {
      setErrorMsg('Clipboard unavailable.');
    }
  }

  async function handleSaveComparison() {
    setErrorMsg('');
    if (!isPro && savedList.length >= 1) {
      setErrorMsg('Free tier saves 1 comparison. Unlock Pro for unlimited saved comparisons.');
      openProModal();
      return;
    }
    try {
      await saveRecord({
        id: `loan-${Date.now()}`,
        category: 'loans',
        name: `${activeScenario.label} (${formatCurrencyAmount(activeScenario.principal, currency)})`,
        updatedAt: new Date().toISOString(),
        payload: { currency, scenarios },
      });
      await refreshSaved();
      flash('Saved loan comparison locally.');
    } catch {
      setErrorMsg('Failed to save loan comparison.');
    }
  }

  async function handleExportPng() {
    if (!isPro) {
      openProModal();
      return;
    }
    try {
      await exportLoanComparisonPng(scenarios, results, currency);
      flash('Downloaded PNG comparison card.');
    } catch {
      setErrorMsg('Failed to render PNG card.');
    }
  }

  const inputClass =
    'h-8 w-full rounded-md border border-zinc-200/80 dark:border-zinc-800/80 bg-zinc-50 dark:bg-[#09090B] px-2.5 text-xs text-zinc-950 dark:text-zinc-100 outline-none focus:border-zinc-400';

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-amber-500/30 bg-amber-500/5 px-3.5 py-2 text-xs text-amber-800 dark:text-amber-300">
        <span>
          Educational estimate only — not financial advice. Reducing-balance uses monthly compounding. No taxes or lender rules are assumed.
        </span>
        <select
          value={currency}
          onChange={(e) => setCurrency(e.target.value)}
          aria-label="Currency"
          className="h-7 rounded border border-amber-500/30 bg-white px-2 font-mono text-xs text-zinc-900 dark:bg-[#09090B] dark:text-zinc-100"
        >
          {GLOBAL_CURRENCY_CODES.map((code) => (
            <option key={code} value={code}>
              {code}
            </option>
          ))}
        </select>
      </div>

      {errorMsg && (
        <div role="alert" className="flex items-start justify-between gap-2 rounded-lg border border-red-500/30 bg-red-500/10 px-3.5 py-2 text-xs text-red-700 dark:text-red-300">
          <span className="flex items-center gap-2">
            <AlertCircle className="h-3.5 w-3.5 shrink-0" />
            <span>{errorMsg}</span>
          </span>
          <button type="button" onClick={() => setErrorMsg('')} aria-label="Dismiss error">
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {statusMsg && (
        <div role="status" className="flex items-center justify-between gap-2 rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-3.5 py-2 text-xs font-medium text-emerald-700 dark:text-emerald-300">
          <span>{statusMsg}</span>
          <button type="button" onClick={() => setStatusMsg('')} aria-label="Dismiss status">
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      <div className="grid gap-3 lg:grid-cols-3">
        {scenarios.map((scenario, idx) => {
          const res = results[idx];
          const isBest = res.totalRepayment === lowestTotal && scenario.principal > 0;
          const isSelected = idx === activeIndex;
          return (
            <div
              key={scenario.id}
              className={`rounded-xl border bg-white dark:bg-[#111113] p-4 space-y-3 transition-colors ${
                isSelected
                  ? 'border-zinc-950 dark:border-white'
                  : 'border-zinc-200/80 dark:border-zinc-800/80'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <input
                  value={scenario.label}
                  onChange={(e) => updateScenario(idx, { label: e.target.value })}
                  className="min-w-0 flex-1 bg-transparent text-sm font-semibold outline-none"
                />
                {isBest && (
                  <span className="shrink-0 rounded bg-emerald-500/15 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-emerald-700 dark:text-emerald-300">
                    Lowest Total
                  </span>
                )}
              </div>

              <div className="rounded-lg border border-zinc-200/80 dark:border-zinc-800/80 bg-zinc-50 dark:bg-[#09090B] p-3">
                <p className="font-mono text-[10px] uppercase tracking-widest text-zinc-500">
                  Monthly Payment
                </p>
                <p className="font-mono text-2xl font-semibold tabular-readout">
                  {formatCurrencyAmount(res.monthlyPayment, currency)}
                </p>
                <p className="mt-1 font-mono text-[11px] tabular-readout text-zinc-500">
                  Total: {formatCurrencyAmount(res.totalRepayment, currency)} • Interest:{' '}
                  {formatCurrencyAmount(res.totalInterest, currency)}
                </p>
                {res.monthsSaved > 0 && (
                  <p className="mt-0.5 font-mono text-[10px] text-emerald-600 dark:text-emerald-400">
                    Finishes {res.monthsSaved} month(s) early
                  </p>
                )}
              </div>

              <SegmentedControl
                options={[
                  { value: 'reducing' as LoanMethod, label: 'Reducing Balance' },
                  { value: 'flat' as LoanMethod, label: 'Flat Rate' },
                ]}
                value={scenario.method}
                onChange={(method) => updateScenario(idx, { method })}
                ariaLabel={`${scenario.label} method`}
                className="w-full grid grid-cols-2"
              />

              <div className="grid grid-cols-2 gap-2">
                <label className="text-[11px]">
                  <span className="text-zinc-500">Principal</span>
                  <input
                    type="number"
                    min="0"
                    step="any"
                    value={scenario.principal}
                    onChange={(e) =>
                      updateScenario(idx, { principal: Math.max(0, Number(e.target.value) || 0) })
                    }
                    className={`${inputClass} mt-1 font-mono tabular-readout`}
                  />
                </label>
                <label className="text-[11px]">
                  <span className="text-zinc-500">Annual Rate %</span>
                  <input
                    type="number"
                    min="0"
                    step="0.1"
                    value={scenario.annualRatePercent}
                    onChange={(e) =>
                      updateScenario(idx, {
                        annualRatePercent: Math.max(0, Number(e.target.value) || 0),
                      })
                    }
                    className={`${inputClass} mt-1 font-mono tabular-readout`}
                  />
                </label>
                <label className="text-[11px]">
                  <span className="text-zinc-500">Term (Months)</span>
                  <input
                    type="number"
                    min="1"
                    max="600"
                    value={scenario.termMonths}
                    onChange={(e) =>
                      updateScenario(idx, {
                        termMonths: Math.max(1, Math.min(600, Math.round(Number(e.target.value) || 1))),
                      })
                    }
                    className={`${inputClass} mt-1 font-mono tabular-readout`}
                  />
                </label>
                <label className="text-[11px]">
                  <span className="text-zinc-500">Extra / Month</span>
                  <input
                    type="number"
                    min="0"
                    step="any"
                    value={scenario.extraMonthlyPayment}
                    onChange={(e) =>
                      updateScenario(idx, {
                        extraMonthlyPayment: Math.max(0, Number(e.target.value) || 0),
                      })
                    }
                    className={`${inputClass} mt-1 font-mono tabular-readout`}
                  />
                </label>
                <label className="text-[11px]">
                  <span className="text-zinc-500">Fixed Fee / BNPL</span>
                  <input
                    type="number"
                    min="0"
                    step="any"
                    value={scenario.fixedFee}
                    onChange={(e) =>
                      updateScenario(idx, { fixedFee: Math.max(0, Number(e.target.value) || 0) })
                    }
                    className={`${inputClass} mt-1 font-mono tabular-readout`}
                  />
                </label>
                <label className="text-[11px]">
                  <span className="text-zinc-500">Start Date</span>
                  <input
                    type="date"
                    value={scenario.startDate}
                    onChange={(e) => updateScenario(idx, { startDate: e.target.value })}
                    className={`${inputClass} mt-1 font-mono`}
                  />
                </label>
              </div>

              <button
                type="button"
                onClick={() => setActiveIndex(idx)}
                className={`h-8 w-full rounded-md text-xs font-medium transition-colors ${
                  isSelected
                    ? 'bg-zinc-950 text-white dark:bg-white dark:text-zinc-950'
                    : 'border border-zinc-200/80 dark:border-zinc-800/80 text-zinc-700 hover:border-zinc-400 dark:text-zinc-300'
                }`}
              >
                {isSelected ? 'Selected for Schedule & Export' : 'Inspect Schedule'}
              </button>
            </div>
          );
        })}
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#111113] p-3.5">
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setShowSchedule((prev) => !prev)}
            className="inline-flex h-8 items-center gap-1.5 rounded-md border border-zinc-200/80 dark:border-zinc-800/80 px-3 text-xs font-medium"
          >
            {showSchedule ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
            <span>
              {showSchedule ? 'Hide' : 'Show'} Amortization ({activeResult.schedule.length} mo)
            </span>
          </button>
          <select
            value={icsMonths}
            onChange={(e) => setIcsMonths(Number(e.target.value))}
            aria-label="Calendar export window"
            className="h-8 rounded-md border border-zinc-200/80 dark:border-zinc-800/80 bg-zinc-50 dark:bg-[#09090B] px-2 font-mono text-xs"
          >
            <option value={12}>Next 12 mo .ics</option>
            <option value={24}>Next 24 mo .ics</option>
            <option value={36}>Next 36 mo .ics</option>
          </select>
          <button
            type="button"
            onClick={handleExportIcs}
            className="inline-flex h-8 items-center gap-1.5 rounded-md border border-zinc-200/80 dark:border-zinc-800/80 px-2.5 text-xs font-medium"
          >
            <CalendarPlus className="h-3.5 w-3.5" /> Export .ics
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => void handleSaveComparison()}
            className="inline-flex h-8 items-center gap-1.5 rounded-md border border-zinc-200/80 dark:border-zinc-800/80 px-2.5 text-xs font-medium"
          >
            <Save className="h-3.5 w-3.5" /> Save
          </button>
          <button
            type="button"
            onClick={() => void handleCopySummary()}
            className="inline-flex h-8 items-center gap-1.5 rounded-md border border-zinc-200/80 dark:border-zinc-800/80 px-2.5 text-xs font-medium"
          >
            {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
            <span>{copied ? 'Copied' : 'Copy'}</span>
          </button>
          <button
            type="button"
            onClick={handleExportCsv}
            className="inline-flex h-8 items-center gap-1.5 rounded-md border border-zinc-200/80 dark:border-zinc-800/80 px-2.5 text-xs font-medium"
          >
            <FileSpreadsheet className="h-3.5 w-3.5" /> CSV
          </button>
          <button
            type="button"
            onClick={() => void handleExportPng()}
            className="inline-flex h-8 items-center gap-1.5 rounded-md bg-zinc-950 px-3 text-xs font-medium text-white dark:bg-white dark:text-zinc-950"
          >
            {isPro ? <Download className="h-3.5 w-3.5" /> : <Lock className="h-3.5 w-3.5" />}
            <span>PNG Card</span>
          </button>
        </div>
      </div>

      {showSchedule && (
        <div className="rounded-xl border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#111113] p-4">
          <h2 className="mb-3 text-sm font-semibold">
            Amortization Schedule — {activeScenario.label}
          </h2>
          <div
            tabIndex={0}
            role="region"
            aria-label="Loan amortization schedule"
            className="table-scroll-region max-h-96 overflow-auto"
          >
            <table className="w-full min-w-[560px] text-left text-xs font-mono tabular-readout">
              <thead className="sticky top-0 bg-white dark:bg-[#111113] border-b border-zinc-200/80 dark:border-zinc-800/80 text-[10px] uppercase tracking-wider text-zinc-500">
                <tr>
                  <th className="py-2 pr-2">#</th>
                  <th className="py-2 pr-2">Due Date</th>
                  <th className="py-2 pr-2 text-right">Payment</th>
                  <th className="py-2 pr-2 text-right">Principal</th>
                  <th className="py-2 pr-2 text-right">Interest</th>
                  <th className="py-2 pr-2 text-right">Extra</th>
                  <th className="py-2 text-right">Balance</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-200/80 dark:divide-zinc-800/80">
                {activeResult.schedule.map((row) => (
                  <tr key={row.month}>
                    <td className="py-1.5 pr-2 text-zinc-500">{row.month}</td>
                    <td className="py-1.5 pr-2">{row.dueDate}</td>
                    <td className="py-1.5 pr-2 text-right">{formatCurrencyAmount(row.payment, currency)}</td>
                    <td className="py-1.5 pr-2 text-right">{formatCurrencyAmount(row.principalPaid, currency)}</td>
                    <td className="py-1.5 pr-2 text-right">{formatCurrencyAmount(row.interestPaid, currency)}</td>
                    <td className="py-1.5 pr-2 text-right text-emerald-600 dark:text-emerald-400">
                      {row.extraPaid > 0 ? formatCurrencyAmount(row.extraPaid, currency) : '—'}
                    </td>
                    <td className="py-1.5 text-right font-semibold">{formatCurrencyAmount(row.balance, currency)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {savedList.length > 0 && (
        <div className="rounded-xl border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#111113] p-4 space-y-2">
          <h2 className="text-xs font-semibold uppercase tracking-wider font-mono text-zinc-500">
            Saved Comparisons ({savedList.length})
          </h2>
          <div className="flex flex-wrap gap-2">
            {savedList.map((rec) => (
              <div key={rec.id} className="inline-flex items-center gap-1.5 rounded-md border border-zinc-200/80 dark:border-zinc-800/80 px-2.5 py-1 text-xs">
                <button
                  type="button"
                  onClick={() => {
                    const p = rec.payload as { currency?: string; scenarios?: LoanScenario[] };
                    if (p?.currency) setCurrency(p.currency);
                    if (Array.isArray(p?.scenarios) && p.scenarios.length > 0) {
                      setScenarios(p.scenarios);
                      setActiveIndex(0);
                    }
                  }}
                  className="font-medium hover:underline"
                >
                  {rec.name}
                </button>
                <button
                  type="button"
                  onClick={async () => {
                    await deleteRecord(rec.id);
                    await refreshSaved();
                  }}
                  aria-label={`Delete ${rec.name}`}
                  className="text-zinc-400 hover:text-red-500"
                >
                  <Trash2 className="h-3 w-3" />
                </button>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
