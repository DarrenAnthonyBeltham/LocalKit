import { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  ArrowRight,
  CalendarPlus,
  Check,
  Copy,
  Download,
  FileSpreadsheet,
  Lock,
  Plus,
  Save,
  Trash2,
  UserPlus,
  X,
} from 'lucide-react';
import { InspectorSection, SegmentedControl } from '../../components/ui/StudioControls';
import { GLOBAL_CURRENCY_CODES, formatCurrencyAmount } from '../../lib/currencies';
import { downloadIcs } from '../../lib/ics';
import { getProStatus, openProModal } from '../../lib/license';
import { deleteRecord, listRecords, saveRecord, type SavedRecord } from '../../lib/storage';
import {
  buildRentCsv,
  computeRentSplit,
  createDefaultHousehold,
  exportRentSummaryPng,
  getDefaultDueDate,
  normalizeHousehold,
  type HouseholdMember,
  type HouseholdPeriod,
  type RentSplitMode,
  type UtilityBill,
  type UtilitySplitMode,
} from './types';

const RENT_MODES: readonly { value: RentSplitMode; label: string }[] = [
  { value: 'equal', label: 'Equal' },
  { value: 'area', label: 'Area' },
  { value: 'income', label: 'Income' },
  { value: 'weight', label: 'Weight' },
  { value: 'exact', label: 'Exact' },
];

export default function RentSplitterWorkbench() {
  const [isPro, setIsPro] = useState(false);
  const [household, setHousehold] = useState<HouseholdPeriod>(createDefaultHousehold);
  const [savedList, setSavedList] = useState<SavedRecord[]>([]);
  const [newMemberName, setNewMemberName] = useState('');
  const [copied, setCopied] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [statusMsg, setStatusMsg] = useState('');

  function flash(message: string) {
    setStatusMsg(message);
    window.setTimeout(() => {
      setStatusMsg((prev) => (prev === message ? '' : prev));
    }, 3500);
  }

  async function refreshSaved() {
    try {
      setSavedList(await listRecords('households'));
    } catch {}
  }

  useEffect(() => {
    setIsPro(getProStatus().isPro);
    listRecords('households')
      .then((records) => {
        setSavedList(records);
        if (records[0]) {
          setHousehold(normalizeHousehold(records[0].payload));
        }
      })
      .catch(() => {});

    const onPro = () => setIsPro(getProStatus().isPro);
    window.addEventListener('pro-status-changed', onPro);
    return () => window.removeEventListener('pro-status-changed', onPro);
  }, []);

  const result = useMemo(() => computeRentSplit(household), [household]);

  function addMember() {
    const name = newMemberName.trim();
    if (!name) return;
    const member: HouseholdMember = {
      id: `rm-${crypto.randomUUID().slice(0, 6)}`,
      name,
      roomArea: 12,
      monthlyIncome: 3000,
      customWeight: 1,
      customExact: 0,
      moveInDay: 1,
      moveOutDay: result.daysInMonth,
    };
    setHousehold((prev) => ({ ...prev, members: [...prev.members, member] }));
    setNewMemberName('');
  }

  function updateMember(id: string, patch: Partial<HouseholdMember>) {
    setHousehold((prev) => ({
      ...prev,
      members: prev.members.map((m) => (m.id === id ? { ...m, ...patch } : m)),
    }));
  }

  function removeMember(id: string) {
    if (household.members.length <= 2) {
      setErrorMsg('Keep at least 2 roommates to split rent.');
      return;
    }
    setHousehold((prev) => {
      const nextMembers = prev.members.filter((m) => m.id !== id);
      const fallbackId = nextMembers[0]?.id ?? '';
      return {
        ...prev,
        members: nextMembers,
        rentPayerId: prev.rentPayerId === id ? fallbackId : prev.rentPayerId,
        utilities: prev.utilities.map((u) => ({
          ...u,
          payerId: u.payerId === id ? fallbackId : u.payerId,
          assignedMemberId: u.assignedMemberId === id ? fallbackId : u.assignedMemberId,
        })),
      };
    });
  }

  function addUtility() {
    const next: UtilityBill = {
      id: `ut-${crypto.randomUUID().slice(0, 6)}`,
      name: 'Gas / Other',
      amount: 0,
      splitMode: 'equal',
      assignedMemberId: household.members[0]?.id ?? '',
      payerId: household.members[0]?.id ?? '',
    };
    setHousehold((prev) => ({ ...prev, utilities: [...prev.utilities, next] }));
  }

  function updateUtility(id: string, patch: Partial<UtilityBill>) {
    setHousehold((prev) => ({
      ...prev,
      utilities: prev.utilities.map((u) => (u.id === id ? { ...u, ...patch } : u)),
    }));
  }

  async function handleSave() {
    setErrorMsg('');
    const exists = savedList.some((r) => r.id === household.id);
    if (!isPro && !exists && savedList.length >= 1) {
      setErrorMsg('Free tier supports 1 saved household. Unlock Pro for unlimited households.');
      openProModal();
      return;
    }
    try {
      await saveRecord({
        id: household.id,
        category: 'households',
        name: `${household.name} (${household.periodMonth})`,
        updatedAt: new Date().toISOString(),
        payload: household,
      });
      await refreshSaved();
      flash('Household saved locally.');
    } catch {
      setErrorMsg('Failed to save household.');
    }
  }

  function handleExportCsv() {
    const csv = buildRentCsv(household, result);
    const bytes = new TextEncoder().encode(csv);
    const blob = new Blob([new Uint8Array(bytes)], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `rent-split-${household.periodMonth}.csv`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  function handleExportIcs() {
    downloadIcs(
      `rent-due-${household.periodMonth}.ics`,
      {
        summary: `Rent & Utilities Due — ${household.name} (${formatCurrencyAmount(result.grandTotal, household.currency)})`,
        description: result.rows
          .map(
            (r) =>
              `${r.member.name}: ${formatCurrencyAmount(r.totalOwed, household.currency)} (Rent ${formatCurrencyAmount(r.rentShare, household.currency)} + Utilities ${formatCurrencyAmount(r.utilitiesShare, household.currency)})`
          )
          .join('\n'),
        start: household.dueDate || getDefaultDueDate(household.periodMonth),
        allDay: true,
        alarm: { minutesBefore: 1440, description: `Rent due tomorrow: ${household.name}` },
      },
      'LocalKit Rent Splitter'
    );
    flash('Exported rent due-date reminder (.ics).');
  }

  async function handleCopySummary() {
    const lines = [
      `${household.name} — ${household.periodMonth}`,
      `Total: ${formatCurrencyAmount(result.grandTotal, household.currency)} (Rent ${formatCurrencyAmount(result.totalRent, household.currency)} + Utilities ${formatCurrencyAmount(result.totalUtilities, household.currency)})`,
      '',
      ...result.rows.map(
        (r) =>
          `• ${r.member.name} (${r.daysInHouse}d): ${formatCurrencyAmount(r.totalOwed, household.currency)}`
      ),
    ];
    if (result.transfers.length > 0) {
      lines.push('', 'Settle-Up:');
      result.transfers.forEach((t) =>
        lines.push(`• ${t.fromName} -> ${t.toName}: ${formatCurrencyAmount(t.amount, household.currency)}`)
      );
    }
    try {
      await navigator.clipboard.writeText(lines.join('\n'));
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
      flash('Copied rent breakdown.');
    } catch {
      setErrorMsg('Clipboard unavailable.');
    }
  }

  async function handleExportPng() {
    if (!isPro) {
      openProModal();
      return;
    }
    try {
      await exportRentSummaryPng(household, result);
      flash('Downloaded PNG summary card.');
    } catch {
      setErrorMsg('Failed to render PNG card.');
    }
  }

  const inputClass =
    'h-8 w-full rounded-md border border-zinc-200/80 dark:border-zinc-800/80 bg-zinc-50 dark:bg-[#09090B] px-2.5 text-xs text-zinc-950 dark:text-zinc-100 outline-none focus:border-zinc-400';

  return (
    <div className="space-y-4">
      {(errorMsg || result.error) && (
        <div
          role="alert"
          className="flex items-start justify-between gap-2 rounded-lg border border-red-500/30 bg-red-500/10 px-3.5 py-2.5 text-xs text-red-700 dark:text-red-300"
        >
          <span className="flex items-start gap-2">
            <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
            <span>{errorMsg || result.error}</span>
          </span>
          {errorMsg && (
            <button type="button" onClick={() => setErrorMsg('')} aria-label="Dismiss error">
              <X className="h-3.5 w-3.5" />
            </button>
          )}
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
          <InspectorSection title="Household & Period" defaultOpen>
            <div className="space-y-2.5">
              <input
                value={household.name}
                onChange={(e) => setHousehold((prev) => ({ ...prev, name: e.target.value }))}
                aria-label="Household name"
                className={inputClass}
              />
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="text-[11px] font-medium text-zinc-500">Billing Month</label>
                  <input
                    type="month"
                    value={household.periodMonth}
                    onChange={(e) =>
                      setHousehold((prev) => ({
                        ...prev,
                        periodMonth: e.target.value,
                        dueDate: getDefaultDueDate(e.target.value),
                      }))
                    }
                    className={`${inputClass} mt-1 font-mono`}
                  />
                </div>
                <div>
                  <label className="text-[11px] font-medium text-zinc-500">Due Date</label>
                  <input
                    type="date"
                    value={household.dueDate}
                    onChange={(e) => setHousehold((prev) => ({ ...prev, dueDate: e.target.value }))}
                    className={`${inputClass} mt-1 font-mono`}
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="text-[11px] font-medium text-zinc-500">Total Rent</label>
                  <input
                    type="number"
                    min="0"
                    step="any"
                    value={household.totalRent}
                    onChange={(e) =>
                      setHousehold((prev) => ({
                        ...prev,
                        totalRent: Math.max(0, Number(e.target.value) || 0),
                      }))
                    }
                    className={`${inputClass} mt-1 font-mono tabular-readout`}
                  />
                </div>
                <div>
                  <label className="text-[11px] font-medium text-zinc-500">Currency</label>
                  <select
                    value={household.currency}
                    onChange={(e) => setHousehold((prev) => ({ ...prev, currency: e.target.value }))}
                    className={`${inputClass} mt-1 font-mono`}
                  >
                    {GLOBAL_CURRENCY_CODES.map((code) => (
                      <option key={code} value={code}>
                        {code}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="text-[11px] font-medium text-zinc-500">Paid Rent Upfront</label>
                <select
                  value={household.rentPayerId}
                  onChange={(e) => setHousehold((prev) => ({ ...prev, rentPayerId: e.target.value }))}
                  className={`${inputClass} mt-1`}
                >
                  {household.members.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.name}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <span className="mb-1 block text-[11px] font-medium text-zinc-500">
                  Rent Split Method
                </span>
                <SegmentedControl
                  options={RENT_MODES}
                  value={household.rentSplitMode}
                  onChange={(rentSplitMode) => setHousehold((prev) => ({ ...prev, rentSplitMode }))}
                  ariaLabel="Rent split mode"
                  className="w-full flex-wrap"
                />
              </div>

              {household.rentSplitMode !== 'exact' && (
                <label className="flex cursor-pointer items-center justify-between gap-2 rounded-md border border-zinc-200/80 dark:border-zinc-800/80 bg-zinc-50 dark:bg-[#09090B] px-2.5 py-2 text-xs">
                  <span className="font-medium">Prorate by move-in/out days</span>
                  <input
                    type="checkbox"
                    checked={household.prorateRentByDays}
                    onChange={(e) =>
                      setHousehold((prev) => ({ ...prev, prorateRentByDays: e.target.checked }))
                    }
                    className="h-3.5 w-3.5 accent-zinc-950 dark:accent-white"
                  />
                </label>
              )}

              <button
                type="button"
                onClick={() => void handleSave()}
                className="inline-flex h-8 w-full items-center justify-center gap-1.5 rounded-md bg-zinc-950 px-3 text-xs font-medium text-white hover:bg-zinc-800 dark:bg-white dark:text-zinc-950"
              >
                <Save className="h-3.5 w-3.5" /> Save Household
              </button>
            </div>
          </InspectorSection>

          <InspectorSection title="Saved Households" badge={String(savedList.length)} defaultOpen={false}>
            <div className="space-y-1.5">
              {savedList.length === 0 ? (
                <p className="font-mono text-[11px] text-zinc-500">
                  None saved yet. {!isPro && '(Free: 1 household)'}
                </p>
              ) : (
                savedList.map((rec) => (
                  <div key={rec.id} className="flex items-center justify-between gap-2 rounded-md border border-zinc-200/80 dark:border-zinc-800/80 px-2 py-1.5 text-xs">
                    <button
                      type="button"
                      onClick={() => setHousehold(normalizeHousehold(rec.payload))}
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
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#111113] p-4">
            <div className="flex flex-wrap gap-6">
              <div>
                <p className="font-mono text-[10px] uppercase tracking-widest text-zinc-500">Grand Total</p>
                <p className="font-mono text-2xl font-semibold tabular-readout">
                  {formatCurrencyAmount(result.grandTotal, household.currency)}
                </p>
              </div>
              <div>
                <p className="font-mono text-[10px] uppercase tracking-widest text-zinc-500">Rent / Utilities</p>
                <p className="font-mono text-sm font-medium tabular-readout text-zinc-600 dark:text-zinc-400 mt-1.5">
                  {formatCurrencyAmount(result.totalRent, household.currency)} +{' '}
                  {formatCurrencyAmount(result.totalUtilities, household.currency)}
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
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
                onClick={handleExportIcs}
                className="inline-flex h-8 items-center gap-1.5 rounded-md border border-zinc-200/80 dark:border-zinc-800/80 px-2.5 text-xs font-medium"
              >
                <CalendarPlus className="h-3.5 w-3.5" /> .ics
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

          <div className="rounded-xl border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#111113] p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-sm font-semibold">
                Roommates ({household.members.length}) • {result.daysInMonth} days in {household.periodMonth}
              </h2>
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
                  placeholder="Add roommate..."
                  className="h-8 w-40 rounded-md border border-zinc-200/80 dark:border-zinc-800/80 bg-zinc-50 dark:bg-[#09090B] px-2.5 text-xs"
                />
                <button
                  type="button"
                  onClick={addMember}
                  className="inline-flex h-8 items-center gap-1 rounded-md border border-zinc-200/80 dark:border-zinc-800/80 px-2.5 text-xs font-medium"
                >
                  <UserPlus className="h-3.5 w-3.5" /> Add
                </button>
              </div>
            </div>

            <div
              tabIndex={0}
              role="region"
              aria-label="Roommate rent and utilities split"
              className="table-scroll-region overflow-x-auto"
            >
              <table className="w-full min-w-[620px] text-left text-xs">
                <thead className="border-b border-zinc-200/80 dark:border-zinc-800/80 font-mono text-[10px] uppercase tracking-wider text-zinc-500">
                  <tr>
                    <th className="py-2 pr-2">Name</th>
                    {household.rentSplitMode === 'area' && <th className="py-2 pr-2">Area (m²/ft²)</th>}
                    {household.rentSplitMode === 'income' && <th className="py-2 pr-2">Monthly Income</th>}
                    {household.rentSplitMode === 'weight' && <th className="py-2 pr-2">Weight</th>}
                    {household.rentSplitMode === 'exact' && <th className="py-2 pr-2">Exact Rent</th>}
                    <th className="py-2 pr-2">Move-In</th>
                    <th className="py-2 pr-2">Move-Out</th>
                    <th className="py-2 pr-2 text-right">Rent</th>
                    <th className="py-2 pr-2 text-right">Utilities</th>
                    <th className="py-2 text-right">Total Owed</th>
                    <th className="py-2 pl-2"></th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-zinc-200/80 dark:divide-zinc-800/80">
                  {result.rows.map((r) => (
                    <tr key={r.member.id}>
                      <td className="py-2 pr-2">
                        <input
                          value={r.member.name}
                          onChange={(e) => updateMember(r.member.id, { name: e.target.value })}
                          className="h-7 w-28 rounded border border-zinc-200/80 dark:border-zinc-800/80 bg-zinc-50 dark:bg-[#09090B] px-2 text-xs font-medium"
                        />
                      </td>
                      {household.rentSplitMode === 'area' && (
                        <td className="py-2 pr-2">
                          <input
                            type="number"
                            min="0"
                            step="any"
                            value={r.member.roomArea}
                            onChange={(e) =>
                              updateMember(r.member.id, { roomArea: Math.max(0, Number(e.target.value) || 0) })
                            }
                            className="h-7 w-20 rounded border border-zinc-200/80 dark:border-zinc-800/80 bg-zinc-50 dark:bg-[#09090B] px-2 text-right font-mono tabular-readout"
                          />
                        </td>
                      )}
                      {household.rentSplitMode === 'income' && (
                        <td className="py-2 pr-2">
                          <input
                            type="number"
                            min="0"
                            step="any"
                            value={r.member.monthlyIncome}
                            onChange={(e) =>
                              updateMember(r.member.id, { monthlyIncome: Math.max(0, Number(e.target.value) || 0) })
                            }
                            className="h-7 w-24 rounded border border-zinc-200/80 dark:border-zinc-800/80 bg-zinc-50 dark:bg-[#09090B] px-2 text-right font-mono tabular-readout"
                          />
                        </td>
                      )}
                      {household.rentSplitMode === 'weight' && (
                        <td className="py-2 pr-2">
                          <input
                            type="number"
                            min="0"
                            step="any"
                            value={r.member.customWeight}
                            onChange={(e) =>
                              updateMember(r.member.id, { customWeight: Math.max(0, Number(e.target.value) || 0) })
                            }
                            className="h-7 w-20 rounded border border-zinc-200/80 dark:border-zinc-800/80 bg-zinc-50 dark:bg-[#09090B] px-2 text-right font-mono tabular-readout"
                          />
                        </td>
                      )}
                      {household.rentSplitMode === 'exact' && (
                        <td className="py-2 pr-2">
                          <input
                            type="number"
                            min="0"
                            step="any"
                            value={r.member.customExact}
                            onChange={(e) =>
                              updateMember(r.member.id, { customExact: Math.max(0, Number(e.target.value) || 0) })
                            }
                            className="h-7 w-24 rounded border border-zinc-200/80 dark:border-zinc-800/80 bg-zinc-50 dark:bg-[#09090B] px-2 text-right font-mono tabular-readout"
                          />
                        </td>
                      )}
                      <td className="py-2 pr-2">
                        <input
                          type="number"
                          min="1"
                          max={result.daysInMonth}
                          value={r.member.moveInDay}
                          onChange={(e) =>
                            updateMember(r.member.id, {
                              moveInDay: Math.max(1, Math.min(result.daysInMonth, Number(e.target.value) || 1)),
                            })
                          }
                          aria-label={`${r.member.name} move-in day`}
                          className="h-7 w-14 rounded border border-zinc-200/80 dark:border-zinc-800/80 bg-zinc-50 dark:bg-[#09090B] px-1.5 text-center font-mono"
                        />
                      </td>
                      <td className="py-2 pr-2">
                        <input
                          type="number"
                          min="1"
                          max={result.daysInMonth}
                          value={r.member.moveOutDay}
                          onChange={(e) =>
                            updateMember(r.member.id, {
                              moveOutDay: Math.max(1, Math.min(result.daysInMonth, Number(e.target.value) || result.daysInMonth)),
                            })
                          }
                          aria-label={`${r.member.name} move-out day`}
                          className="h-7 w-14 rounded border border-zinc-200/80 dark:border-zinc-800/80 bg-zinc-50 dark:bg-[#09090B] px-1.5 text-center font-mono"
                        />
                      </td>
                      <td className="py-2 pr-2 text-right font-mono tabular-readout">
                        {formatCurrencyAmount(r.rentShare, household.currency)}
                      </td>
                      <td className="py-2 pr-2 text-right font-mono tabular-readout">
                        {formatCurrencyAmount(r.utilitiesShare, household.currency)}
                      </td>
                      <td className="py-2 text-right font-mono font-semibold tabular-readout">
                        {formatCurrencyAmount(r.totalOwed, household.currency)}
                      </td>
                      <td className="py-2 pl-2 text-right">
                        <button
                          type="button"
                          onClick={() => removeMember(r.member.id)}
                          aria-label={`Remove ${r.member.name}`}
                          className="text-zinc-400 hover:text-red-500"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          <div className="grid gap-4 xl:grid-cols-2">
            <div className="rounded-xl border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#111113] p-4 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-sm font-semibold">Utilities ({household.utilities.length})</h2>
                <button
                  type="button"
                  onClick={addUtility}
                  className="inline-flex h-7 items-center gap-1 rounded-md border border-zinc-200/80 dark:border-zinc-800/80 px-2 text-xs font-medium"
                >
                  <Plus className="h-3 w-3" /> Add Bill
                </button>
              </div>
              <div className="space-y-2">
                {household.utilities.map((u) => (
                  <div
                    key={u.id}
                    className="grid gap-1.5 rounded-lg border border-zinc-200/80 dark:border-zinc-800/80 bg-zinc-50 dark:bg-[#09090B] p-2.5 sm:grid-cols-[1fr_92px_96px_auto]"
                  >
                    <input
                      value={u.name}
                      onChange={(e) => updateUtility(u.id, { name: e.target.value })}
                      className="h-7 rounded border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#111113] px-2 text-xs"
                    />
                    <input
                      type="number"
                      min="0"
                      step="any"
                      value={u.amount}
                      onChange={(e) =>
                        updateUtility(u.id, { amount: Math.max(0, Number(e.target.value) || 0) })
                      }
                      className="h-7 rounded border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#111113] px-2 text-right font-mono text-xs tabular-readout"
                    />
                    <select
                      value={u.splitMode}
                      onChange={(e) =>
                        updateUtility(u.id, { splitMode: e.target.value as UtilitySplitMode })
                      }
                      className="h-7 rounded border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#111113] px-1.5 text-[11px]"
                    >
                      <option value="equal">Equal</option>
                      <option value="prorated">Prorated</option>
                      <option value="assigned">Assigned</option>
                    </select>
                    <button
                      type="button"
                      onClick={() =>
                        setHousehold((prev) => ({
                          ...prev,
                          utilities: prev.utilities.filter((item) => item.id !== u.id),
                        }))
                      }
                      aria-label={`Delete ${u.name}`}
                      className="flex h-7 w-7 items-center justify-center text-zinc-400 hover:text-red-500"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                    <div className="flex flex-wrap items-center gap-2 text-[11px] sm:col-span-4">
                      <label className="flex items-center gap-1 text-zinc-500">
                        Paid by
                        <select
                          value={u.payerId}
                          onChange={(e) => updateUtility(u.id, { payerId: e.target.value })}
                          className="h-6 rounded border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#111113] px-1 text-[11px] text-zinc-900 dark:text-zinc-100"
                        >
                          {household.members.map((m) => (
                            <option key={m.id} value={m.id}>
                              {m.name}
                            </option>
                          ))}
                        </select>
                      </label>
                      {u.splitMode === 'assigned' && (
                        <label className="flex items-center gap-1 text-zinc-500">
                          Assigned to
                          <select
                            value={u.assignedMemberId}
                            onChange={(e) =>
                              updateUtility(u.id, { assignedMemberId: e.target.value })
                            }
                            className="h-6 rounded border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#111113] px-1 text-[11px] text-zinc-900 dark:text-zinc-100"
                          >
                            {household.members.map((m) => (
                              <option key={m.id} value={m.id}>
                                {m.name}
                              </option>
                            ))}
                          </select>
                        </label>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <div className="rounded-xl border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#111113] p-4 space-y-2.5">
              <h2 className="text-sm font-semibold">Settle-Up Summary</h2>
              {result.transfers.length === 0 ? (
                <p className="rounded-lg border border-dashed border-zinc-200 dark:border-zinc-800 p-4 text-center font-mono text-xs text-zinc-500">
                  Everyone is settled up.
                </p>
              ) : (
                <div className="space-y-2">
                  {result.transfers.map((t, i) => (
                    <div
                      key={`${t.fromName}-${t.toName}-${i}`}
                      className="flex items-center justify-between gap-2 rounded-lg border border-zinc-200/80 dark:border-zinc-800/80 bg-zinc-50 dark:bg-[#09090B] px-3 py-2 text-xs"
                    >
                      <span className="flex items-center gap-1.5 font-medium">
                        <span>{t.fromName}</span>
                        <ArrowRight className="h-3 w-3 text-zinc-400" />
                        <span>{t.toName}</span>
                      </span>
                      <span className="font-mono font-semibold tabular-readout text-emerald-600 dark:text-emerald-400">
                        {formatCurrencyAmount(t.amount, household.currency)}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </section>
      </div>
    </div>
  );
}
