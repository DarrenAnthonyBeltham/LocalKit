import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  CalendarPlus,
  ChevronLeft,
  ChevronRight,
  Download,
  FileSpreadsheet,
  Lock,
  Plus,
  RefreshCw,
  Save,
  Search,
  Sparkles,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { InspectorSection, SegmentedControl } from '../../components/ui/StudioControls';
import { GLOBAL_CURRENCY_CODES, formatCurrencyAmount } from '../../lib/currencies';
import { downloadIcs } from '../../lib/ics';
import { getProStatus, openProModal } from '../../lib/license';
import { deleteRecord, listRecords, saveRecord, type SavedRecord } from '../../lib/storage';
import { consumeHandoffPayloads } from '../../lib/transfer';
import {
  guessCsvMapping,
  mapCsvRowsToTransactions,
  parseCsvText,
  type CsvColumnMapping,
  type ParsedCsvTable,
} from './csvImport';
import {
  DEFAULT_BUDGET_CATEGORIES,
  buildBudgetCsv,
  computeMonthSummary,
  createDefaultBudget,
  createDemoBudget,
  dateForDayInMonth,
  exportBudgetSummaryPng,
  formatMonthLabel,
  getCurrentMonthKey,
  getTodayIsoLocal,
  normalizeBudgetDocument,
  shiftMonthKey,
  type BudgetDocument,
  type BudgetTransaction,
  type RecurringTemplate,
  type TransactionType,
} from './types';

export default function BudgetTrackerWorkbench() {
  const [isPro, setIsPro] = useState(false);
  const [doc, setDoc] = useState<BudgetDocument>(() => createDefaultBudget(false));
  const [savedBudgets, setSavedBudgets] = useState<SavedRecord[]>([]);
  const [activeMonth, setActiveMonth] = useState<string>('');

  const [txDate, setTxDate] = useState<string>('');
  const [txType, setTxType] = useState<TransactionType>('expense');
  const [txCategory, setTxCategory] = useState<string>('Groceries');
  const [txAmount, setTxAmount] = useState<string>('');
  const [txNote, setTxNote] = useState<string>('');
  const [txAccount, setTxAccount] = useState<string>('');

  const [recLabel, setRecLabel] = useState('');
  const [recCategory, setRecCategory] = useState('Housing');
  const [recAmount, setRecAmount] = useState('');
  const [recDay, setRecDay] = useState('1');

  const [searchQuery, setSearchQuery] = useState('');
  const [filterCategory, setFilterCategory] = useState('ALL');

  const [csvTable, setCsvTable] = useState<ParsedCsvTable | null>(null);
  const [csvMapping, setCsvMapping] = useState<CsvColumnMapping | null>(null);
  const [csvDedupe, setCsvDedupe] = useState(true);
  const csvInputRef = useRef<HTMLInputElement | null>(null);

  const [errorMsg, setErrorMsg] = useState('');
  const [statusMsg, setStatusMsg] = useState('');
  const flashTimerRef = useRef<number | null>(null);

  function flash(message: string) {
    if (flashTimerRef.current !== null) {
      window.clearTimeout(flashTimerRef.current);
    }
    setStatusMsg(message);
    flashTimerRef.current = window.setTimeout(() => {
      setStatusMsg((prev) => (prev === message ? '' : prev));
      flashTimerRef.current = null;
    }, 3800);
  }

  async function refreshSaved() {
    try {
      const records = await listRecords('budgets');
      setSavedBudgets(records);
    } catch {}
  }

  useEffect(() => {
    setActiveMonth((prev) => prev || getCurrentMonthKey());
    setTxDate((prev) => prev || getTodayIsoLocal());
    setIsPro(getProStatus().isPro);
    listRecords('budgets')
      .then(async (records) => {
        setSavedBudgets(records);
        let initial = records[0] ? normalizeBudgetDocument(records[0].payload) : createDefaultBudget();
        try {
          const handoffs = await consumeHandoffPayloads('expense-to-budget');
          const items = handoffs.flatMap((h) => h.payload.items ?? []);
          if (items.length > 0) {
            const added: BudgetTransaction[] = items
              .filter((item) => Number.isFinite(item.amount) && item.amount > 0)
              .map((item) => ({
                id: crypto.randomUUID(),
                date: item.date || getTodayIsoLocal(),
                type: 'expense',
                category: item.category || 'Other',
                amount: item.amount,
                note: item.note || 'Imported from Expense Pack',
                account: 'Expense Pack',
              }));
            if (added.length > 0) {
              initial = {
                ...initial,
                currency: handoffs[0].payload.currency || initial.currency,
                transactions: [...added, ...initial.transactions],
              };
              flash(`Imported ${added.length} expense transaction(s) from Expense Pack.`);
            }
          }
        } catch {}
        setDoc(initial);
      })
      .catch(() => {});

    const onPro = () => setIsPro(getProStatus().isPro);
    window.addEventListener('pro-status-changed', onPro);
    return () => {
      window.removeEventListener('pro-status-changed', onPro);
      if (flashTimerRef.current !== null) {
        window.clearTimeout(flashTimerRef.current);
      }
    };
  }, []);

  const summary = useMemo(() => computeMonthSummary(doc, activeMonth), [doc, activeMonth]);

  const filteredTransactions = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return summary.transactions.filter((tx) => {
      if (filterCategory !== 'ALL' && tx.category !== filterCategory) return false;
      if (!q) return true;
      return (
        tx.note.toLowerCase().includes(q) ||
        tx.category.toLowerCase().includes(q) ||
        tx.account.toLowerCase().includes(q) ||
        tx.date.includes(q)
      );
    });
  }, [summary.transactions, searchQuery, filterCategory]);

  const csvPreview = useMemo(() => {
    if (!csvTable || !csvMapping) return null;
    return mapCsvRowsToTransactions(csvTable, csvMapping, doc.transactions, csvDedupe);
  }, [csvTable, csvMapping, doc.transactions, csvDedupe]);

  const availableCategories = useMemo(() => {
    const set = new Set<string>([
      ...DEFAULT_BUDGET_CATEGORIES,
      ...Object.keys(doc.categoryLimits),
    ]);
    return Array.from(set);
  }, [doc.categoryLimits]);

  function handleAddTransaction() {
    setErrorMsg('');
    const amount = Number(txAmount);
    if (!Number.isFinite(amount) || amount <= 0) {
      setErrorMsg('Enter an amount greater than zero.');
      return;
    }
    const next: BudgetTransaction = {
      id: `tx-${crypto.randomUUID().slice(0, 8)}`,
      date: /^\d{4}-\d{2}-\d{2}$/.test(txDate) ? txDate : getTodayIsoLocal(),
      type: txType,
      category: txCategory.trim() || 'Other',
      amount,
      note: txNote.trim(),
      account: txAccount.trim(),
    };
    setDoc((prev) => ({
      ...prev,
      transactions: [next, ...prev.transactions],
      updatedAt: new Date().toISOString(),
    }));
    setTxAmount('');
    setTxNote('');
    setActiveMonth(next.date.slice(0, 7));
    flash('Transaction added.');
  }

  function handleAddRecurring() {
    setErrorMsg('');
    const amount = Number(recAmount);
    if (!recLabel.trim() || !Number.isFinite(amount) || amount <= 0) {
      setErrorMsg('Enter a label and amount for the recurring bill.');
      return;
    }
    const item: RecurringTemplate = {
      id: `rec-${crypto.randomUUID().slice(0, 8)}`,
      label: recLabel.trim(),
      type: 'expense',
      category: recCategory,
      amount,
      dayOfMonth: Math.max(1, Math.min(31, Math.round(Number(recDay) || 1))),
      account: '',
    };
    setDoc((prev) => ({
      ...prev,
      recurringTemplates: [...prev.recurringTemplates, item],
      updatedAt: new Date().toISOString(),
    }));
    setRecLabel('');
    setRecAmount('');
    flash('Recurring template saved.');
  }

  function handleApplyRecurringToMonth() {
    if (doc.recurringTemplates.length === 0) return;
    const additions: BudgetTransaction[] = doc.recurringTemplates.map((tpl) => ({
      id: `tx-rec-${tpl.id}-${activeMonth}-${crypto.randomUUID().slice(0, 4)}`,
      date: dateForDayInMonth(activeMonth, tpl.dayOfMonth),
      type: tpl.type,
      category: tpl.category,
      amount: tpl.amount,
      note: tpl.label,
      account: tpl.account,
    }));
    setDoc((prev) => ({
      ...prev,
      transactions: [...additions, ...prev.transactions],
      updatedAt: new Date().toISOString(),
    }));
    flash(`Applied ${additions.length} recurring items to ${formatMonthLabel(activeMonth)}.`);
  }

  function handleExportRecurringIcs() {
    if (doc.recurringTemplates.length === 0) {
      setErrorMsg('Add recurring bill templates before exporting .ics reminders.');
      return;
    }
    const events = doc.recurringTemplates.map((tpl) => ({
      summary: `${tpl.label} (${formatCurrencyAmount(tpl.amount, doc.currency)})`,
      description: `Category: ${tpl.category}\nBudget: ${doc.name}`,
      start: dateForDayInMonth(activeMonth, tpl.dayOfMonth),
      allDay: true,
      alarm: { minutesBefore: 1440, description: `Bill due tomorrow: ${tpl.label}` },
    }));
    downloadIcs(`budget-bills-${activeMonth}.ics`, events, 'LocalKit Budget Bills');
    flash(`Exported ${events.length} bill due-date reminder(s) (.ics).`);
  }

  async function handleSaveBudget() {
    setErrorMsg('');
    const stampedId = doc.id === 'budget-draft' ? `budget-${Date.now()}` : doc.id;
    const stampedDoc: BudgetDocument =
      stampedId === doc.id ? doc : { ...doc, id: stampedId, updatedAt: new Date().toISOString() };
    const exists = savedBudgets.some((r) => r.id === stampedId);
    if (!isPro && !exists && savedBudgets.length >= 1) {
      setErrorMsg('Free tier supports 1 saved budget. Unlock Pro for unlimited budgets.');
      openProModal();
      return;
    }
    try {
      await saveRecord({
        id: stampedDoc.id,
        category: 'budgets',
        name: stampedDoc.name.trim() || 'Monthly Budget',
        updatedAt: new Date().toISOString(),
        payload: stampedDoc,
      });
      if (stampedDoc !== doc) {
        setDoc(stampedDoc);
      }
      await refreshSaved();
      flash('Budget saved locally.');
    } catch {
      setErrorMsg('Failed to save budget to IndexedDB.');
    }
  }

  async function handleCsvSelected(file: File | undefined) {
    if (!file) return;
    setErrorMsg('');
    try {
      const text = await file.text();
      const parsed = parseCsvText(text);
      if (parsed.headers.length === 0 || parsed.rows.length === 0) {
        setErrorMsg('CSV file appears empty.');
        return;
      }
      setCsvTable(parsed);
      setCsvMapping(guessCsvMapping(parsed.headers));
    } catch {
      setErrorMsg('Could not read CSV file.');
    }
  }

  function handleCommitCsvImport() {
    if (!csvPreview || csvPreview.valid.length === 0) {
      setErrorMsg('No valid rows to import.');
      return;
    }
    setDoc((prev) => ({
      ...prev,
      transactions: [...csvPreview.valid, ...prev.transactions],
      updatedAt: new Date().toISOString(),
    }));
    flash(
      `Imported ${csvPreview.valid.length} row(s) (${csvPreview.invalidCount} invalid, ${csvPreview.duplicateCount} duplicates skipped).`
    );
    setCsvTable(null);
    setCsvMapping(null);
  }

  function handleExportCsv() {
    const csv = buildBudgetCsv(doc, summary);
    const bytes = new TextEncoder().encode(csv);
    const blob = new Blob([new Uint8Array(bytes)], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${doc.name.toLowerCase().replace(/[^a-z0-9]+/g, '-') || 'budget'}-${activeMonth}.csv`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  async function handleExportPng() {
    if (!isPro) {
      openProModal();
      return;
    }
    try {
      await exportBudgetSummaryPng(doc, summary);
      flash('Exported monthly PNG summary card.');
    } catch {
      setErrorMsg('Failed to render PNG summary card.');
    }
  }

  const inputClass =
    'h-8 w-full rounded-md border border-zinc-200/80 dark:border-zinc-800/80 bg-zinc-50 dark:bg-[#09090B] px-2.5 text-xs text-zinc-950 dark:text-zinc-100 outline-none focus:border-zinc-400';

  const effectiveIncome = summary.income > 0 ? summary.income : doc.monthlyIncomeTarget;

  return (
    <div className="space-y-4">
      <input
        ref={csvInputRef}
        type="file"
        accept=".csv,text/csv"
        className="hidden"
        onChange={(e) => {
          void handleCsvSelected(e.target.files?.[0]);
          e.target.value = '';
        }}
      />

      {errorMsg && (
        <div
          role="alert"
          className="flex items-start justify-between gap-2 rounded-lg border border-red-500/30 bg-red-500/10 px-3.5 py-2.5 text-xs text-red-700 dark:text-red-300"
        >
          <span className="flex items-start gap-2">
            <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
            <span>{errorMsg}</span>
          </span>
          <button type="button" onClick={() => setErrorMsg('')} aria-label="Dismiss error">
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {statusMsg && (
        <div
          role="status"
          className="flex items-center justify-between gap-2 rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-3.5 py-2 text-xs font-medium text-emerald-700 dark:text-emerald-300"
        >
          <span>{statusMsg}</span>
          <button type="button" onClick={() => setStatusMsg('')} aria-label="Dismiss status">
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      <div className="grid gap-4 lg:grid-cols-[360px_minmax(0,1fr)] lg:items-start">
        <aside className="rounded-xl border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#111113] overflow-hidden">
          <InspectorSection title="Budget Settings" defaultOpen>
            <div className="space-y-2.5">
              <input
                value={doc.name}
                onChange={(e) => setDoc((prev) => ({ ...prev, name: e.target.value }))}
                aria-label="Budget name"
                className={inputClass}
              />
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="text-[11px] font-medium text-zinc-500">Currency</label>
                  <select
                    value={doc.currency}
                    onChange={(e) => setDoc((prev) => ({ ...prev, currency: e.target.value }))}
                    className={`${inputClass} mt-1 font-mono`}
                  >
                    {GLOBAL_CURRENCY_CODES.map((code) => (
                      <option key={code} value={code}>
                        {code}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="text-[11px] font-medium text-zinc-500">Income Target</label>
                  <input
                    type="number"
                    min="0"
                    step="any"
                    value={doc.monthlyIncomeTarget}
                    onChange={(e) =>
                      setDoc((prev) => ({
                        ...prev,
                        monthlyIncomeTarget: Math.max(0, Number(e.target.value) || 0),
                      }))
                    }
                    className={`${inputClass} mt-1 font-mono tabular-readout`}
                  />
                </div>
              </div>

              <label className="flex cursor-pointer items-center justify-between gap-2 rounded-md border border-zinc-200/80 dark:border-zinc-800/80 bg-zinc-50 dark:bg-[#09090B] px-2.5 py-2 text-xs">
                <span className="font-medium">Rollover unspent limits</span>
                <input
                  type="checkbox"
                  checked={doc.rolloverEnabled}
                  onChange={(e) =>
                    setDoc((prev) => ({ ...prev, rolloverEnabled: e.target.checked }))
                  }
                  className="h-3.5 w-3.5 accent-zinc-950 dark:accent-white"
                />
              </label>

              <div className="flex gap-1.5">
                <button
                  type="button"
                  onClick={() => void handleSaveBudget()}
                  className="inline-flex h-8 flex-1 items-center justify-center gap-1.5 rounded-md bg-zinc-950 px-3 text-xs font-medium text-white hover:bg-zinc-800 dark:bg-white dark:text-zinc-950"
                >
                  <Save className="h-3.5 w-3.5" /> Save Budget
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setDoc(createDemoBudget());
                    setActiveMonth(getCurrentMonthKey());
                    flash('Loaded fictional demo budget month.');
                  }}
                  className="inline-flex h-8 items-center gap-1 rounded-md border border-zinc-200/80 dark:border-zinc-800/80 px-2.5 text-xs font-medium text-zinc-700 hover:border-zinc-400 dark:text-zinc-300"
                >
                  <Sparkles className="h-3 w-3" /> Demo
                </button>
              </div>
            </div>
          </InspectorSection>

          <InspectorSection title="Category Limits" defaultOpen>
            <div className="max-h-64 space-y-1.5 overflow-y-auto pr-0.5">
              {DEFAULT_BUDGET_CATEGORIES.map((cat) => (
                <div key={cat} className="flex items-center justify-between gap-2 text-xs">
                  <span className="truncate text-zinc-700 dark:text-zinc-300">{cat}</span>
                  <input
                    type="number"
                    min="0"
                    step="any"
                    value={doc.categoryLimits[cat] ?? 0}
                    onChange={(e) =>
                      setDoc((prev) => ({
                        ...prev,
                        categoryLimits: {
                          ...prev.categoryLimits,
                          [cat]: Math.max(0, Number(e.target.value) || 0),
                        },
                      }))
                    }
                    aria-label={`${cat} monthly limit`}
                    className="h-7 w-24 rounded border border-zinc-200/80 dark:border-zinc-800/80 bg-zinc-50 dark:bg-[#09090B] px-2 text-right font-mono text-xs tabular-readout"
                  />
                </div>
              ))}
            </div>
          </InspectorSection>

          <InspectorSection title="Recurring Bills" badge={String(doc.recurringTemplates.length)} defaultOpen={false}>
            <div className="space-y-2">
              <input
                value={recLabel}
                onChange={(e) => setRecLabel(e.target.value)}
                placeholder="Label (e.g. Internet)"
                className={inputClass}
              />
              <div className="grid grid-cols-3 gap-1.5">
                <select
                  value={recCategory}
                  onChange={(e) => setRecCategory(e.target.value)}
                  className={inputClass}
                >
                  {availableCategories.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
                <input
                  type="number"
                  min="0"
                  step="any"
                  value={recAmount}
                  onChange={(e) => setRecAmount(e.target.value)}
                  placeholder="Amount"
                  className={`${inputClass} font-mono`}
                />
                <input
                  type="number"
                  min="1"
                  max="31"
                  value={recDay}
                  onChange={(e) => setRecDay(e.target.value)}
                  placeholder="Day"
                  aria-label="Day of month"
                  className={`${inputClass} font-mono`}
                />
              </div>
              <button
                type="button"
                onClick={handleAddRecurring}
                className="inline-flex h-7 w-full items-center justify-center gap-1 rounded-md border border-zinc-200/80 dark:border-zinc-800/80 text-xs font-medium hover:border-zinc-400"
              >
                <Plus className="h-3 w-3" /> Save Recurring Template
              </button>

              {doc.recurringTemplates.length > 0 && (
                <>
                  <div className="space-y-1">
                    {doc.recurringTemplates.map((tpl) => (
                      <div key={tpl.id} className="flex items-center justify-between gap-2 text-[11px]">
                        <span className="truncate">
                          Day {tpl.dayOfMonth}: {tpl.label}
                        </span>
                        <span className="flex items-center gap-1.5 font-mono tabular-readout">
                          {formatCurrencyAmount(tpl.amount, doc.currency)}
                          <button
                            type="button"
                            onClick={() =>
                              setDoc((prev) => ({
                                ...prev,
                                recurringTemplates: prev.recurringTemplates.filter((r) => r.id !== tpl.id),
                              }))
                            }
                            aria-label={`Remove ${tpl.label}`}
                            className="text-zinc-400 hover:text-red-500"
                          >
                            <Trash2 className="h-3 w-3" />
                          </button>
                        </span>
                      </div>
                    ))}
                  </div>
                  <div className="grid grid-cols-2 gap-1.5 pt-1">
                    <button
                      type="button"
                      onClick={handleApplyRecurringToMonth}
                      className="inline-flex h-7 items-center justify-center gap-1 rounded-md bg-zinc-950 px-2 text-[11px] font-medium text-white dark:bg-white dark:text-zinc-950"
                    >
                      <RefreshCw className="h-3 w-3" /> Apply Month
                    </button>
                    <button
                      type="button"
                      onClick={handleExportRecurringIcs}
                      className="inline-flex h-7 items-center justify-center gap-1 rounded-md border border-zinc-200/80 dark:border-zinc-800/80 px-2 text-[11px] font-medium"
                    >
                      <CalendarPlus className="h-3 w-3" /> Bills .ics
                    </button>
                  </div>
                </>
              )}
            </div>
          </InspectorSection>

          <InspectorSection title="Saved Budgets" badge={String(savedBudgets.length)} defaultOpen={false}>
            <div className="space-y-1.5">
              {savedBudgets.length === 0 ? (
                <p className="font-mono text-[11px] text-zinc-500">
                  No saved budgets yet. {!isPro && '(Free: 1 saved budget)'}
                </p>
              ) : (
                savedBudgets.map((rec) => (
                  <div key={rec.id} className="flex items-center justify-between gap-2 rounded-md border border-zinc-200/80 dark:border-zinc-800/80 px-2 py-1.5 text-xs">
                    <button
                      type="button"
                      onClick={() => setDoc(normalizeBudgetDocument(rec.payload))}
                      className="min-w-0 flex-1 truncate text-left font-medium hover:underline"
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
                ))
              )}
            </div>
          </InspectorSection>
        </aside>

        <section className="min-w-0 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#111113] p-3.5">
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setActiveMonth((m) => shiftMonthKey(m || getCurrentMonthKey(), -1))}
                aria-label="Previous month"
                className="inline-flex h-8 w-8 items-center justify-center rounded-md border border-zinc-200/80 dark:border-zinc-800/80 hover:border-zinc-400"
              >
                <ChevronLeft className="h-4 w-4" />
              </button>
              <span className="min-w-[140px] text-center text-sm font-semibold">
                {activeMonth ? formatMonthLabel(activeMonth) : '—'}
              </span>
              <button
                type="button"
                onClick={() => setActiveMonth((m) => shiftMonthKey(m || getCurrentMonthKey(), 1))}
                aria-label="Next month"
                className="inline-flex h-8 w-8 items-center justify-center rounded-md border border-zinc-200/80 dark:border-zinc-800/80 hover:border-zinc-400"
              >
                <ChevronRight className="h-4 w-4" />
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={() => csvInputRef.current?.click()}
                className="inline-flex h-8 items-center gap-1.5 rounded-md border border-zinc-200/80 dark:border-zinc-800/80 px-2.5 text-xs font-medium text-zinc-700 hover:border-zinc-400 dark:text-zinc-300"
              >
                <Upload className="h-3.5 w-3.5" /> Import CSV
              </button>
              <button
                type="button"
                onClick={handleExportCsv}
                className="inline-flex h-8 items-center gap-1.5 rounded-md border border-zinc-200/80 dark:border-zinc-800/80 px-2.5 text-xs font-medium text-zinc-700 hover:border-zinc-400 dark:text-zinc-300"
              >
                <FileSpreadsheet className="h-3.5 w-3.5" /> Export CSV
              </button>
              <button
                type="button"
                onClick={() => void handleExportPng()}
                className="inline-flex h-8 items-center gap-1.5 rounded-md bg-zinc-950 px-3 text-xs font-medium text-white hover:bg-zinc-800 dark:bg-white dark:text-zinc-950"
              >
                {isPro ? <Download className="h-3.5 w-3.5" /> : <Lock className="h-3.5 w-3.5" />}
                <span>PNG Card</span>
              </button>
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
            <div className="rounded-xl border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#111113] p-4">
              <p className="font-mono text-[10px] uppercase tracking-widest text-zinc-500">
                {summary.income > 0 ? 'Logged Income' : 'Income Target'}
              </p>
              <p className="mt-1 font-mono text-xl font-semibold tabular-readout">
                {formatCurrencyAmount(effectiveIncome, doc.currency)}
              </p>
            </div>
            <div className="rounded-xl border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#111113] p-4">
              <p className="font-mono text-[10px] uppercase tracking-widest text-zinc-500">Spent</p>
              <p className="mt-1 font-mono text-xl font-semibold tabular-readout">
                {formatCurrencyAmount(summary.spent, doc.currency)}
              </p>
            </div>
            <div className="rounded-xl border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#111113] p-4">
              <p className="font-mono text-[10px] uppercase tracking-widest text-zinc-500">Remaining</p>
              <p
                className={`mt-1 font-mono text-xl font-semibold tabular-readout ${
                  summary.net >= 0 ? 'text-emerald-600 dark:text-emerald-400' : 'text-red-600 dark:text-red-400'
                }`}
              >
                {formatCurrencyAmount(summary.net, doc.currency)}
              </p>
            </div>
            <div className="rounded-xl border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#111113] p-4">
              <p className="font-mono text-[10px] uppercase tracking-widest text-zinc-500">Savings Rate</p>
              <p className="mt-1 font-mono text-xl font-semibold tabular-readout">
                {summary.savingsRatePercent.toFixed(1)}%
              </p>
            </div>
          </div>

          {csvTable && csvMapping && csvPreview && (
            <div className="rounded-xl border border-zinc-950/20 dark:border-white/20 bg-zinc-50 dark:bg-[#111113] p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="text-sm font-semibold">CSV Import Preview</h2>
                  <p className="font-mono text-[11px] text-zinc-500">
                    {csvPreview.valid.length} ready • {csvPreview.invalidCount} invalid •{' '}
                    {csvPreview.duplicateCount} duplicate(s)
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setCsvTable(null);
                    setCsvMapping(null);
                  }}
                  aria-label="Cancel CSV import"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              <div className="grid gap-2 sm:grid-cols-3 lg:grid-cols-5">
                {([
                  ['dateIndex', 'Date'],
                  ['noteIndex', 'Description'],
                  ['amountIndex', 'Amount'],
                  ['debitIndex', 'Debit'],
                  ['creditIndex', 'Credit'],
                ] as const).map(([field, label]) => (
                  <label key={field} className="text-[11px]">
                    <span className="text-zinc-500">{label}</span>
                    <select
                      value={csvMapping[field]}
                      onChange={(e) =>
                        setCsvMapping((prev) =>
                          prev ? { ...prev, [field]: Number(e.target.value) } : prev
                        )
                      }
                      className={`${inputClass} mt-1`}
                    >
                      <option value={-1}>— Unused —</option>
                      {csvTable.headers.map((h, i) => (
                        <option key={`${h}-${i}`} value={i}>
                          {h || `Col ${i + 1}`}
                        </option>
                      ))}
                    </select>
                  </label>
                ))}
              </div>

              {csvPreview.errors.length > 0 && (
                <ul className="space-y-0.5 text-[11px] text-red-600 dark:text-red-400">
                  {csvPreview.errors.map((err, i) => (
                    <li key={i}>{err}</li>
                  ))}
                </ul>
              )}

              <div className="flex flex-wrap items-center justify-between gap-2">
                <label className="flex items-center gap-1.5 text-xs">
                  <input
                    type="checkbox"
                    checked={csvDedupe}
                    onChange={(e) => setCsvDedupe(e.target.checked)}
                    className="h-3.5 w-3.5 accent-zinc-950 dark:accent-white"
                  />
                  <span>Skip duplicate date + amount + description rows</span>
                </label>
                <button
                  type="button"
                  disabled={csvPreview.valid.length === 0}
                  onClick={handleCommitCsvImport}
                  className="inline-flex h-8 items-center rounded-md bg-zinc-950 px-3 text-xs font-medium text-white disabled:opacity-45 dark:bg-white dark:text-zinc-950"
                >
                  Import {csvPreview.valid.length} Rows
                </button>
              </div>
            </div>
          )}

          <div className="rounded-xl border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#111113] p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-sm font-semibold">Add Transaction</h2>
              <SegmentedControl
                options={[
                  { value: 'expense' as const, label: 'Expense' },
                  { value: 'income' as const, label: 'Income' },
                ]}
                value={txType}
                onChange={setTxType}
                ariaLabel="Transaction type"
              />
            </div>

            <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-5">
              <input
                type="date"
                value={txDate}
                onChange={(e) => setTxDate(e.target.value)}
                className={`${inputClass} font-mono`}
              />
              <select
                value={txCategory}
                onChange={(e) => setTxCategory(e.target.value)}
                className={inputClass}
                aria-label="Transaction category"
              >
                {txType === 'income' ? (
                  <>
                    <option value="Salary">Salary</option>
                    <option value="Freelance">Freelance</option>
                    <option value="Bonus">Bonus</option>
                    <option value="Other">Other</option>
                  </>
                ) : (
                  availableCategories.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))
                )}
              </select>
              <input
                type="number"
                min="0"
                step="any"
                value={txAmount}
                onChange={(e) => setTxAmount(e.target.value)}
                placeholder={`Amount (${doc.currency})`}
                className={`${inputClass} font-mono tabular-readout`}
              />
              <input
                value={txAccount}
                onChange={(e) => setTxAccount(e.target.value)}
                placeholder="Account / card"
                className={inputClass}
              />
              <button
                type="button"
                onClick={handleAddTransaction}
                className="inline-flex h-8 items-center justify-center gap-1 rounded-md bg-zinc-950 px-3 text-xs font-medium text-white hover:bg-zinc-800 dark:bg-white dark:text-zinc-950"
              >
                <Plus className="h-3.5 w-3.5" /> Add
              </button>
            </div>
            <input
              value={txNote}
              onChange={(e) => setTxNote(e.target.value)}
              placeholder="Note / merchant description..."
              className={inputClass}
            />
          </div>

          <div className="rounded-xl border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#111113] p-4 space-y-3">
            <h2 className="text-sm font-semibold">Category Progress</h2>
            <div className="space-y-2.5">
              {summary.categories.filter((c) => c.effectiveLimit > 0 || c.spent > 0).length === 0 ? (
                <p className="font-mono text-xs text-zinc-500">
                  Set category limits in the sidebar or add an expense to see progress bars.
                </p>
              ) : (
                summary.categories
                  .filter((c) => c.effectiveLimit > 0 || c.spent > 0)
                  .map((cat) => {
                    const over = cat.effectiveLimit > 0 && cat.remaining < 0;
                    const pct = Math.min(100, Math.max(0, cat.percentUsed));
                    return (
                      <div key={cat.category} className="space-y-1">
                        <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                          <span className="font-medium">
                            {cat.category}
                            {cat.rolloverFromPrev > 0 && (
                              <span className="ml-1.5 font-mono text-[10px] text-emerald-600 dark:text-emerald-400">
                                (+{formatCurrencyAmount(cat.rolloverFromPrev, doc.currency)} rollover)
                              </span>
                            )}
                          </span>
                          <span className="font-mono text-[11px] tabular-readout text-zinc-500">
                            {formatCurrencyAmount(cat.spent, doc.currency)}
                            {cat.effectiveLimit > 0
                              ? ` / ${formatCurrencyAmount(cat.effectiveLimit, doc.currency)}`
                              : ''}
                          </span>
                        </div>
                        <div className="h-2 w-full overflow-hidden rounded-full bg-zinc-100 dark:bg-zinc-800">
                          <div
                            className={`h-full rounded-full transition-all ${
                              over
                                ? 'bg-red-500'
                                : pct >= 80
                                  ? 'bg-amber-500'
                                  : 'bg-zinc-950 dark:bg-white'
                            }`}
                            style={{ width: `${pct}%` }}
                          />
                        </div>
                      </div>
                    );
                  })
              )}
            </div>
          </div>

          <div className="rounded-xl border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#111113] p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-sm font-semibold">
                Transactions ({filteredTransactions.length})
              </h2>
              <div className="flex flex-wrap items-center gap-2">
                <label className="relative">
                  <Search className="pointer-events-none absolute top-2 left-2.5 h-3.5 w-3.5 text-zinc-400" />
                  <input
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Filter..."
                    className="h-8 rounded-md border border-zinc-200/80 dark:border-zinc-800/80 bg-zinc-50 dark:bg-[#09090B] pl-8 pr-2 text-xs outline-none"
                  />
                </label>
                <select
                  value={filterCategory}
                  onChange={(e) => setFilterCategory(e.target.value)}
                  aria-label="Filter category"
                  className="h-8 rounded-md border border-zinc-200/80 dark:border-zinc-800/80 bg-zinc-50 dark:bg-[#09090B] px-2 text-xs"
                >
                  <option value="ALL">All categories</option>
                  {availableCategories.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                  <option value="Salary">Salary</option>
                </select>
              </div>
            </div>

            {filteredTransactions.length === 0 ? (
              <p className="rounded-lg border border-dashed border-zinc-200 dark:border-zinc-800 p-6 text-center font-mono text-xs text-zinc-500">
                No transactions for {formatMonthLabel(activeMonth)}. Add one or click Demo.
              </p>
            ) : (
              <div className="divide-y divide-zinc-200/80 dark:divide-zinc-800/80">
                {filteredTransactions.map((tx) => (
                  <div key={tx.id} className="flex flex-wrap items-center justify-between gap-2 py-2 text-xs">
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="font-medium text-zinc-950 dark:text-white">
                          {tx.note || tx.category}
                        </span>
                        <span className="rounded border border-zinc-200/80 dark:border-zinc-800/80 px-1.5 py-0.5 font-mono text-[10px] text-zinc-500">
                          {tx.category}
                        </span>
                      </div>
                      <p className="font-mono text-[10px] text-zinc-500">
                        {tx.date}
                        {tx.account ? ` • ${tx.account}` : ''}
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      <span
                        className={`font-mono font-semibold tabular-readout ${
                          tx.type === 'income'
                            ? 'text-emerald-600 dark:text-emerald-400'
                            : 'text-zinc-950 dark:text-white'
                        }`}
                      >
                        {tx.type === 'income' ? '+' : '-'}
                        {formatCurrencyAmount(tx.amount, doc.currency)}
                      </span>
                      <button
                        type="button"
                        onClick={() =>
                          setDoc((prev) => ({
                            ...prev,
                            transactions: prev.transactions.filter((item) => item.id !== tx.id),
                          }))
                        }
                        aria-label={`Delete ${tx.note || tx.category}`}
                        className="rounded p-1 text-zinc-400 hover:text-red-500"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </section>
      </div>
    </div>
  );
}
