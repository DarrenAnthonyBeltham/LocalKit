import { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  ArrowRight,
  Check,
  Copy,
  Download,
  FileSpreadsheet,
  Lock,
  Plus,
  Save,
  Sparkles,
  Trash2,
  UserPlus,
  X,
} from 'lucide-react';
import { InspectorSection, SegmentedControl } from '../../components/ui/StudioControls';
import { GLOBAL_CURRENCY_CODES, formatCurrencyAmount } from '../../lib/currencies';
import { getProStatus, openProModal } from '../../lib/license';
import { deleteRecord, listRecords, saveRecord, type SavedRecord } from '../../lib/storage';
import {
  buildLedgerCsv,
  buildLedgerTextSummary,
  computeLedgerSettlements,
  exportLedgerSummaryPng,
} from './ledgerMath';
import {
  LEDGER_CATEGORIES,
  createDefaultLedger,
  createSampleTripLedger,
  getTodayLocalDate,
  normalizeGroupLedger,
  type GroupLedger,
  type LedgerCategory,
  type LedgerExpense,
  type LedgerSplitMode,
  type LedgerTransfer,
} from './ledgerTypes';
import type { BillSession } from './types';

const SPLIT_MODE_OPTIONS: readonly { value: LedgerSplitMode; label: string }[] = [
  { value: 'equal', label: 'Equal' },
  { value: 'exact', label: 'Exact' },
  { value: 'percent', label: '%' },
  { value: 'shares', label: 'Shares' },
];

export default function LedgerWorkbench() {
  const [isPro, setIsPro] = useState(false);
  const [ledger, setLedger] = useState<GroupLedger>(createDefaultLedger);
  const [savedLedgers, setSavedLedgers] = useState<SavedRecord[]>([]);
  const [savedBills, setSavedBills] = useState<SavedRecord[]>([]);
  const [newMemberName, setNewMemberName] = useState('');

  const [expTitle, setExpTitle] = useState('');
  const [expAmount, setExpAmount] = useState('');
  const [expPayerId, setExpPayerId] = useState('');
  const [expCategory, setExpCategory] = useState<LedgerCategory>('Food');
  const [expDate, setExpDate] = useState(getTodayLocalDate);
  const [expNote, setExpNote] = useState('');
  const [expSplitMode, setExpSplitMode] = useState<LedgerSplitMode>('equal');
  const [expParticipants, setExpParticipants] = useState<string[]>([]);
  const [expSplitValues, setExpSplitValues] = useState<Record<string, number>>({});

  const [copied, setCopied] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [statusMsg, setStatusMsg] = useState('');

  function flash(message: string) {
    setStatusMsg(message);
    window.setTimeout(() => {
      setStatusMsg((prev) => (prev === message ? '' : prev));
    }, 3500);
  }

  async function refreshRecords() {
    try {
      const [ledgersList, billsList] = await Promise.all([
        listRecords('ledgers'),
        listRecords('bills'),
      ]);
      setSavedLedgers(ledgersList);
      setSavedBills(billsList);
    } catch {}
  }

  useEffect(() => {
    setIsPro(getProStatus().isPro);
    void refreshRecords();
    const onProChange = () => setIsPro(getProStatus().isPro);
    window.addEventListener('pro-status-changed', onProChange);
    return () => window.removeEventListener('pro-status-changed', onProChange);
  }, []);

  useEffect(() => {
    if (!ledger.members.some((m) => m.id === expPayerId) && ledger.members[0]) {
      setExpPayerId(ledger.members[0].id);
    }
    setExpParticipants((prev) => {
      const valid = prev.filter((id) => ledger.members.some((m) => m.id === id));
      return valid.length > 0 ? valid : ledger.members.map((m) => m.id);
    });
  }, [ledger.members, expPayerId]);

  const computation = useMemo(() => computeLedgerSettlements(ledger), [ledger]);
  const validationMap = useMemo(
    () => new Map(computation.validations.map((v) => [v.expenseId, v])),
    [computation.validations]
  );

  function addMember() {
    const trimmed = newMemberName.trim();
    if (!trimmed) return;
    const id = `mem-${crypto.randomUUID().slice(0, 8)}`;
    setLedger((prev) => ({
      ...prev,
      members: [...prev.members, { id, name: trimmed }],
      updatedAt: new Date().toISOString(),
    }));
    setExpParticipants((prev) => [...prev, id]);
    setNewMemberName('');
  }

  function removeMember(id: string) {
    if (ledger.members.length <= 2) {
      setErrorMsg('A group ledger needs at least 2 members.');
      return;
    }
    const used = ledger.expenses.some(
      (e) => e.payerId === id || e.participantIds.includes(id)
    );
    if (used) {
      setErrorMsg('Remove or edit expenses involving this member before deleting them.');
      return;
    }
    setErrorMsg('');
    setLedger((prev) => ({
      ...prev,
      members: prev.members.filter((m) => m.id !== id),
      updatedAt: new Date().toISOString(),
    }));
  }

  function toggleExpenseParticipant(id: string) {
    setExpParticipants((prev) =>
      prev.includes(id) ? prev.filter((p) => p !== id) : [...prev, id]
    );
  }

  function handleAddExpense() {
    setErrorMsg('');
    const title = expTitle.trim() || 'Shared Expense';
    const amount = Number(expAmount);
    if (!Number.isFinite(amount) || amount <= 0) {
      setErrorMsg('Enter a valid expense amount greater than zero.');
      return;
    }
    if (expParticipants.length === 0) {
      setErrorMsg('Select at least one participant.');
      return;
    }

    const splitValues: Record<string, number> = {};
    for (const pid of expParticipants) {
      const raw = expSplitValues[pid];
      if (expSplitMode === 'shares') {
        splitValues[pid] = Number.isFinite(raw) && raw >= 0 ? raw : 1;
      } else {
        splitValues[pid] = Number.isFinite(raw) && raw >= 0 ? raw : 0;
      }
    }

    const candidate: LedgerExpense = {
      id: `exp-${crypto.randomUUID().slice(0, 8)}`,
      title,
      amount,
      payerId: expPayerId || ledger.members[0]?.id || '',
      participantIds: [...expParticipants],
      splitMode: expSplitMode,
      splitValues,
      category: expCategory,
      date: expDate || getTodayLocalDate(),
      note: expNote.trim(),
    };

    const previewResult = computeLedgerSettlements({
      ...ledger,
      expenses: [...ledger.expenses, candidate],
    });
    const check = previewResult.validations.find((v) => v.expenseId === candidate.id);
    if (check && !check.isValid) {
      setErrorMsg(check.error);
      return;
    }

    setLedger((prev) => ({
      ...prev,
      expenses: [candidate, ...prev.expenses],
      updatedAt: new Date().toISOString(),
    }));
    setExpTitle('');
    setExpAmount('');
    setExpNote('');
    setExpSplitValues({});
    flash(`Added "${candidate.title}".`);
  }

  function handleRecordSettlement(transfer: LedgerTransfer) {
    const settlementExpense: LedgerExpense = {
      id: `settle-${crypto.randomUUID().slice(0, 8)}`,
      title: `Settlement: ${transfer.fromName} → ${transfer.toName}`,
      amount: transfer.amount,
      payerId: transfer.fromId,
      participantIds: [transfer.toId],
      splitMode: 'equal',
      splitValues: {},
      category: 'Other',
      date: getTodayLocalDate(),
      note: 'Recorded settlement transfer',
      isSettlement: true,
    };
    setLedger((prev) => ({
      ...prev,
      expenses: [settlementExpense, ...prev.expenses],
      updatedAt: new Date().toISOString(),
    }));
    flash(
      `Recorded payment ${formatCurrencyAmount(transfer.amount, ledger.currency)} from ${transfer.fromName} to ${transfer.toName}.`
    );
  }

  function handleImportSavedBill(record: SavedRecord) {
    const raw = record.payload as Partial<BillSession> | undefined;
    if (!raw || typeof raw !== 'object') return;
    const total = Array.isArray(raw.items)
      ? raw.items.reduce((sum, item) => sum + (Number(item?.price) || 0), 0) +
        (Number(raw.taxAmount) || 0) +
        (Number(raw.serviceAmount) || 0) +
        (Number(raw.tipAmount) || 0) -
        (Number(raw.discountAmount) || 0)
      : Number(raw.scannedTotal) || 0;
    if (total <= 0) {
      setErrorMsg('Selected bill session has zero total.');
      return;
    }
    const exp: LedgerExpense = {
      id: `bill-imp-${crypto.randomUUID().slice(0, 8)}`,
      title: typeof raw.title === 'string' && raw.title.trim() ? raw.title : record.name,
      amount: Math.max(0, total),
      payerId: expPayerId || ledger.members[0]?.id || '',
      participantIds: ledger.members.map((m) => m.id),
      splitMode: 'equal',
      splitValues: {},
      category: 'Food',
      date: typeof raw.date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(raw.date) ? raw.date : getTodayLocalDate(),
      note: 'Imported from saved single bill',
    };
    setLedger((prev) => ({
      ...prev,
      expenses: [exp, ...prev.expenses],
      updatedAt: new Date().toISOString(),
    }));
    flash(`Imported "${exp.title}" (${formatCurrencyAmount(exp.amount, ledger.currency)}).`);
  }

  async function handleSaveLedger() {
    setErrorMsg('');
    const alreadyExists = savedLedgers.some((r) => r.id === ledger.id);
    if (!isPro && !alreadyExists && savedLedgers.length >= 1) {
      setErrorMsg('Free tier supports 1 saved ledger. Unlock Pro for unlimited ledgers.');
      openProModal();
      return;
    }
    try {
      await saveRecord({
        id: ledger.id,
        category: 'ledgers',
        name: ledger.title.trim() || 'Group Ledger',
        updatedAt: new Date().toISOString(),
        payload: ledger,
      });
      await refreshRecords();
      flash('Ledger saved locally to IndexedDB.');
    } catch {
      setErrorMsg('Failed to save ledger to IndexedDB.');
    }
  }

  async function handleDeleteSavedLedger(id: string) {
    try {
      await deleteRecord(id);
      await refreshRecords();
    } catch {}
  }

  function handleExportCsv() {
    const csv = buildLedgerCsv(ledger, computation);
    const bytes = new TextEncoder().encode(csv);
    const blob = new Blob([new Uint8Array(bytes)], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${ledger.title.toLowerCase().replace(/[^a-z0-9]+/g, '-') || 'ledger'}.csv`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  async function handleCopySummary() {
    const text = buildLedgerTextSummary(ledger, computation);
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
      flash('Copied settlement summary.');
    } catch {
      setErrorMsg('Clipboard unavailable.');
    }
  }

  async function handleExportPng() {
    try {
      await exportLedgerSummaryPng(ledger, computation);
      flash('PNG settlement card downloaded.');
    } catch {
      setErrorMsg('Failed to render PNG settlement card.');
    }
  }

  const inputClass =
    'h-8 w-full rounded-md border border-zinc-200/80 dark:border-zinc-800/80 bg-zinc-50 dark:bg-[#09090B] px-2.5 text-xs text-zinc-950 dark:text-zinc-100 outline-none focus:border-zinc-400';

  const memberNameMap = new Map(ledger.members.map((m) => [m.id, m.name]));

  return (
    <div className="space-y-4">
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
          <InspectorSection title="Ledger Settings" defaultOpen>
            <div className="space-y-2.5">
              <div>
                <label className="text-[11px] font-medium text-zinc-500 dark:text-zinc-400">
                  Ledger Name
                </label>
                <input
                  value={ledger.title}
                  onChange={(e) => setLedger((prev) => ({ ...prev, title: e.target.value }))}
                  className={`${inputClass} mt-1`}
                />
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="text-[11px] font-medium text-zinc-500 dark:text-zinc-400">
                    Currency
                  </label>
                  <select
                    value={ledger.currency}
                    onChange={(e) => setLedger((prev) => ({ ...prev, currency: e.target.value }))}
                    className={`${inputClass} mt-1 font-mono`}
                  >
                    {GLOBAL_CURRENCY_CODES.map((code) => (
                      <option key={code} value={code}>
                        {code}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="flex items-end">
                  <button
                    type="button"
                    onClick={() => {
                      const sample = createSampleTripLedger();
                      setLedger(sample);
                      setExpPayerId(sample.members[0].id);
                      setExpParticipants(sample.members.map((m) => m.id));
                      flash('Loaded fictional demo trip ledger.');
                    }}
                    className="inline-flex h-8 w-full items-center justify-center gap-1 rounded-md border border-zinc-200/80 dark:border-zinc-800/80 px-2 text-xs font-medium text-zinc-700 hover:border-zinc-400 dark:text-zinc-300"
                  >
                    <Sparkles className="h-3 w-3" /> Demo Trip
                  </button>
                </div>
              </div>

              <div className="flex gap-1.5">
                <button
                  type="button"
                  onClick={() => void handleSaveLedger()}
                  className="inline-flex h-8 flex-1 items-center justify-center gap-1.5 rounded-md bg-zinc-950 px-3 text-xs font-medium text-white hover:bg-zinc-800 dark:bg-white dark:text-zinc-950 dark:hover:bg-zinc-200"
                >
                  <Save className="h-3.5 w-3.5" /> Save Ledger
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const fresh = createDefaultLedger();
                    setLedger(fresh);
                    setExpPayerId(fresh.members[0].id);
                    setExpParticipants(fresh.members.map((m) => m.id));
                  }}
                  className="inline-flex h-8 items-center rounded-md border border-zinc-200/80 dark:border-zinc-800/80 px-2.5 text-xs font-medium text-zinc-600 hover:text-zinc-950 dark:text-zinc-400 dark:hover:text-white"
                >
                  New
                </button>
              </div>
            </div>
          </InspectorSection>

          <InspectorSection title="Members" badge={String(ledger.members.length)} defaultOpen>
            <div className="space-y-2">
              <div className="flex gap-1.5">
                <input
                  value={newMemberName}
                  onChange={(e) => setNewMemberName(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      addMember();
                    }
                  }}
                  placeholder="Add member name..."
                  className={inputClass}
                />
                <button
                  type="button"
                  onClick={addMember}
                  className="inline-flex h-8 shrink-0 items-center gap-1 rounded-md border border-zinc-200/80 dark:border-zinc-800/80 px-2.5 text-xs font-medium text-zinc-800 hover:border-zinc-400 dark:text-zinc-200"
                >
                  <UserPlus className="h-3.5 w-3.5" /> Add
                </button>
              </div>

              <div className="flex flex-wrap gap-1.5">
                {ledger.members.map((member) => (
                  <span
                    key={member.id}
                    className="inline-flex items-center gap-1 rounded-md border border-zinc-200/80 dark:border-zinc-800/80 bg-zinc-50 dark:bg-[#09090B] px-2 py-1 text-xs font-medium text-zinc-800 dark:text-zinc-200"
                  >
                    <span>{member.name}</span>
                    <button
                      type="button"
                      onClick={() => removeMember(member.id)}
                      aria-label={`Remove ${member.name}`}
                      className="text-zinc-400 hover:text-red-500"
                    >
                      <X className="h-3 w-3" />
                    </button>
                  </span>
                ))}
              </div>
            </div>
          </InspectorSection>

          <InspectorSection title="Saved Ledgers" badge={String(savedLedgers.length)} defaultOpen={false}>
            <div className="space-y-1.5">
              {savedLedgers.length === 0 ? (
                <p className="font-mono text-[11px] text-zinc-500">
                  No saved ledgers yet. {!isPro && '(Free: 1 saved ledger)'}
                </p>
              ) : (
                savedLedgers.map((rec) => (
                  <div
                    key={rec.id}
                    className="flex items-center justify-between gap-2 rounded-md border border-zinc-200/80 dark:border-zinc-800/80 px-2 py-1.5 text-xs"
                  >
                    <button
                      type="button"
                      onClick={() => setLedger(normalizeGroupLedger(rec.payload))}
                      className="min-w-0 flex-1 truncate text-left font-medium hover:underline"
                    >
                      {rec.name}
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleDeleteSavedLedger(rec.id)}
                      aria-label={`Delete ${rec.name}`}
                      className="text-zinc-400 hover:text-red-500"
                    >
                      <Trash2 className="h-3 w-3" />
                    </button>
                  </div>
                ))
              )}
              {!isPro && savedLedgers.length >= 1 && (
                <button
                  type="button"
                  onClick={openProModal}
                  className="inline-flex h-7 w-full items-center justify-center gap-1 rounded-md border border-zinc-200/80 dark:border-zinc-800/80 font-mono text-[10px] text-zinc-600 dark:text-zinc-400"
                >
                  <Lock className="h-3 w-3" /> Unlock Unlimited Ledgers (Pro)
                </button>
              )}
            </div>
          </InspectorSection>

          {savedBills.length > 0 && (
            <InspectorSection title="Import Saved Bill" badge={String(savedBills.length)} defaultOpen={false}>
              <div className="space-y-1.5">
                {savedBills.slice(0, 8).map((rec) => (
                  <button
                    key={rec.id}
                    type="button"
                    onClick={() => handleImportSavedBill(rec)}
                    className="flex w-full items-center justify-between gap-2 rounded-md border border-zinc-200/80 dark:border-zinc-800/80 px-2.5 py-1.5 text-left text-xs hover:border-zinc-400"
                  >
                    <span className="truncate font-medium">{rec.name}</span>
                    <span className="font-mono text-[10px] text-zinc-500">Add →</span>
                  </button>
                ))}
              </div>
            </InspectorSection>
          )}
        </aside>

        <section className="min-w-0 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#111113] p-4">
            <div>
              <p className="font-mono text-[10px] font-semibold uppercase tracking-widest text-zinc-500 dark:text-zinc-400">
                Total Group Spend
              </p>
              <p className="mt-1 font-mono text-2xl font-semibold tabular-readout text-zinc-950 dark:text-white">
                {formatCurrencyAmount(computation.totalSpent, ledger.currency)}
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={() => void handleCopySummary()}
                className="inline-flex h-8 items-center gap-1.5 rounded-md border border-zinc-200/80 dark:border-zinc-800/80 px-2.5 text-xs font-medium text-zinc-700 hover:border-zinc-400 dark:text-zinc-300"
              >
                {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                <span>{copied ? 'Copied' : 'Copy Split'}</span>
              </button>
              <button
                type="button"
                onClick={handleExportCsv}
                className="inline-flex h-8 items-center gap-1.5 rounded-md border border-zinc-200/80 dark:border-zinc-800/80 px-2.5 text-xs font-medium text-zinc-700 hover:border-zinc-400 dark:text-zinc-300"
              >
                <FileSpreadsheet className="h-3.5 w-3.5" /> CSV
              </button>
              <button
                type="button"
                onClick={() => void handleExportPng()}
                className="inline-flex h-8 items-center gap-1.5 rounded-md bg-zinc-950 px-3 text-xs font-medium text-white hover:bg-zinc-800 dark:bg-white dark:text-zinc-950 dark:hover:bg-zinc-200"
              >
                <Download className="h-3.5 w-3.5" /> PNG Card
              </button>
            </div>
          </div>

          <div className="rounded-xl border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#111113] p-4 space-y-3">
            <h2 className="text-sm font-semibold text-zinc-950 dark:text-white">Add Expense</h2>
            <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
              <input
                value={expTitle}
                onChange={(e) => setExpTitle(e.target.value)}
                placeholder="Description (e.g. Hotel)"
                className={inputClass}
              />
              <input
                type="number"
                step="any"
                min="0"
                value={expAmount}
                onChange={(e) => setExpAmount(e.target.value)}
                placeholder={`Amount (${ledger.currency})`}
                className={`${inputClass} font-mono tabular-readout`}
              />
              <select
                value={expPayerId}
                onChange={(e) => setExpPayerId(e.target.value)}
                className={inputClass}
                aria-label="Who paid"
              >
                {ledger.members.map((m) => (
                  <option key={m.id} value={m.id}>
                    Paid by {m.name}
                  </option>
                ))}
              </select>
              <select
                value={expCategory}
                onChange={(e) => setExpCategory(e.target.value as LedgerCategory)}
                className={inputClass}
                aria-label="Category"
              >
                {LEDGER_CATEGORIES.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
              </select>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2">
              <SegmentedControl
                options={SPLIT_MODE_OPTIONS}
                value={expSplitMode}
                onChange={setExpSplitMode}
                ariaLabel="Split mode"
              />
              <input
                type="date"
                value={expDate}
                onChange={(e) => setExpDate(e.target.value)}
                className="h-8 rounded-md border border-zinc-200/80 dark:border-zinc-800/80 bg-zinc-50 dark:bg-[#09090B] px-2 font-mono text-xs text-zinc-950 dark:text-zinc-100"
              />
            </div>

            <div className="flex flex-wrap gap-2">
              {ledger.members.map((m) => {
                const active = expParticipants.includes(m.id);
                return (
                  <div
                    key={m.id}
                    className={`flex items-center gap-1.5 rounded-md border px-2 py-1 text-xs ${
                      active
                        ? 'border-zinc-950 bg-zinc-950/5 dark:border-white dark:bg-white/10'
                        : 'border-zinc-200/80 opacity-60 dark:border-zinc-800/80'
                    }`}
                  >
                    <input
                      type="checkbox"
                      checked={active}
                      onChange={() => toggleExpenseParticipant(m.id)}
                      className="h-3.5 w-3.5 accent-zinc-950 dark:accent-white"
                    />
                    <span className="font-medium">{m.name}</span>
                    {active && expSplitMode !== 'equal' && (
                      <input
                        type="number"
                        min="0"
                        step="any"
                        value={expSplitValues[m.id] ?? (expSplitMode === 'shares' ? 1 : 0)}
                        onChange={(e) =>
                          setExpSplitValues((prev) => ({
                            ...prev,
                            [m.id]: Number(e.target.value) || 0,
                          }))
                        }
                        aria-label={`${m.name} ${expSplitMode}`}
                        className="h-6 w-16 rounded border border-zinc-300 bg-white px-1 text-right font-mono text-[11px] tabular-readout dark:border-zinc-700 dark:bg-zinc-900"
                      />
                    )}
                  </div>
                );
              })}
            </div>

            <div className="flex flex-wrap gap-2">
              <input
                value={expNote}
                onChange={(e) => setExpNote(e.target.value)}
                placeholder="Optional note..."
                className={`${inputClass} flex-1 min-w-[160px]`}
              />
              <button
                type="button"
                onClick={handleAddExpense}
                className="inline-flex h-8 items-center gap-1.5 rounded-md bg-zinc-950 px-3.5 text-xs font-medium text-white hover:bg-zinc-800 dark:bg-white dark:text-zinc-950 dark:hover:bg-zinc-200"
              >
                <Plus className="h-3.5 w-3.5" /> Add Expense
              </button>
            </div>
          </div>

          <div className="grid gap-4 xl:grid-cols-2">
            <div className="rounded-xl border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#111113] p-4 space-y-2.5">
              <div>
                <h2 className="text-sm font-semibold text-zinc-950 dark:text-white">
                  Settle-Up Transfers
                </h2>
                <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
                  Greedy largest-debtor to largest-creditor transfers reconciling to exact minor units.
                </p>
              </div>
              {computation.transfers.length === 0 ? (
                <p className="rounded-lg border border-dashed border-zinc-200 dark:border-zinc-800 p-4 text-center font-mono text-xs text-zinc-500">
                  Everyone is settled up.
                </p>
              ) : (
                <div className="space-y-2">
                  {computation.transfers.map((t, idx) => (
                    <div
                      key={`${t.fromId}-${t.toId}-${idx}`}
                      className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-zinc-200/80 dark:border-zinc-800/80 bg-zinc-50 dark:bg-[#09090B] px-3 py-2 text-xs"
                    >
                      <span className="flex items-center gap-1.5 font-medium">
                        <span>{t.fromName}</span>
                        <ArrowRight className="h-3 w-3 text-zinc-400" />
                        <span>{t.toName}</span>
                      </span>
                      <div className="flex items-center gap-2">
                        <span className="font-mono font-semibold tabular-readout text-emerald-600 dark:text-emerald-400">
                          {formatCurrencyAmount(t.amount, ledger.currency)}
                        </span>
                        <button
                          type="button"
                          onClick={() => handleRecordSettlement(t)}
                          className="rounded border border-zinc-200/80 dark:border-zinc-700 bg-white dark:bg-[#111113] px-2 py-0.5 text-[11px] font-medium hover:border-zinc-400"
                        >
                          Mark Paid
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="rounded-xl border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#111113] p-4 space-y-2.5">
              <h2 className="text-sm font-semibold text-zinc-950 dark:text-white">Net Balances</h2>
              <div className="space-y-1.5">
                {computation.balances.map((b) => (
                  <div
                    key={b.member.id}
                    className="flex items-center justify-between gap-2 rounded-lg border border-zinc-200/80 dark:border-zinc-800/80 px-3 py-2 text-xs"
                  >
                    <div>
                      <p className="font-medium text-zinc-950 dark:text-white">{b.member.name}</p>
                      <p className="font-mono text-[10px] tabular-readout text-zinc-500">
                        Paid {formatCurrencyAmount(b.paid, ledger.currency)} • Share{' '}
                        {formatCurrencyAmount(b.owed, ledger.currency)}
                      </p>
                    </div>
                    <span
                      className={`font-mono font-semibold tabular-readout ${
                        b.netMinor > 0
                          ? 'text-emerald-600 dark:text-emerald-400'
                          : b.netMinor < 0
                            ? 'text-red-600 dark:text-red-400'
                            : 'text-zinc-500'
                      }`}
                    >
                      {b.netMinor > 0 ? '+' : ''}
                      {formatCurrencyAmount(b.net, ledger.currency)}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </div>

          <div className="rounded-xl border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#111113] p-4 space-y-2.5">
            <h2 className="text-sm font-semibold text-zinc-950 dark:text-white">
              Expenses ({ledger.expenses.length})
            </h2>
            {ledger.expenses.length === 0 ? (
              <p className="rounded-lg border border-dashed border-zinc-200 dark:border-zinc-800 p-6 text-center font-mono text-xs text-zinc-500">
                No expenses yet. Add one above or click Demo Trip.
              </p>
            ) : (
              <div className="divide-y divide-zinc-200/80 dark:divide-zinc-800/80">
                {ledger.expenses.map((exp) => {
                  const val = validationMap.get(exp.id);
                  return (
                    <div
                      key={exp.id}
                      className="flex flex-wrap items-center justify-between gap-2 py-2.5 text-xs"
                    >
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="font-medium text-zinc-950 dark:text-white">
                            {exp.title}
                          </span>
                          <span className="rounded border border-zinc-200/80 dark:border-zinc-800/80 px-1.5 py-0.5 font-mono text-[10px] text-zinc-500">
                            {exp.isSettlement ? 'Settlement' : exp.category}
                          </span>
                          <span className="font-mono text-[10px] uppercase text-zinc-400">
                            {exp.splitMode}
                          </span>
                        </div>
                        <p className="font-mono text-[11px] text-zinc-500">
                          {exp.date} • Paid by {memberNameMap.get(exp.payerId) ?? '—'} •{' '}
                          {exp.participantIds.length} member(s)
                          {exp.note ? ` • ${exp.note}` : ''}
                        </p>
                        {val && !val.isValid && (
                          <p className="text-[11px] text-red-600 dark:text-red-400">{val.error}</p>
                        )}
                      </div>
                      <div className="flex items-center gap-2">
                        <span className="font-mono font-semibold tabular-readout text-zinc-950 dark:text-white">
                          {formatCurrencyAmount(exp.amount, ledger.currency)}
                        </span>
                        <button
                          type="button"
                          onClick={() =>
                            setLedger((prev) => ({
                              ...prev,
                              expenses: prev.expenses.filter((item) => item.id !== exp.id),
                              updatedAt: new Date().toISOString(),
                            }))
                          }
                          aria-label={`Delete ${exp.title}`}
                          className="rounded p-1 text-zinc-400 hover:bg-red-500/10 hover:text-red-500"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </section>
      </div>
    </div>
  );
}
