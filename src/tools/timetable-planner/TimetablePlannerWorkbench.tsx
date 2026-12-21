import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  CalendarPlus,
  Edit3,
  Lock,
  Plus,
  Printer,
  Trash2,
  X,
} from 'lucide-react';
import { SegmentedControl } from '../../components/ui/StudioControls';
import {
  deleteRecord,
  listRecords,
  saveRecord,
  type SavedRecord,
} from '../../lib/storage';
import { downloadIcs } from '../../lib/ics';
import { getProStatus, openProModal } from '../../lib/license';
import {
  BLOCK_COLORS,
  DAY_LABELS,
  buildTimetableIcsEvents,
  computeHoursByDay,
  createSampleClassTimetable,
  createSampleShiftRoster,
  detectBlockConflicts,
  formatHours,
  getBlockDurationMinutes,
  type RotationWeek,
  type ScheduleBlock,
  type ShiftTag,
  type TimetableDoc,
  type TimetableMode,
} from './timetableEngine';

const FREE_TIMETABLE_LIMIT = 1;

function createEmptyDoc(mode: TimetableMode, stamp = true): TimetableDoc {
  return {
    id: stamp ? `tt-${Date.now()}` : 'tt-draft',
    name: mode === 'class' ? 'My Class Timetable' : 'My Shift Roster',
    mode,
    useRotation: false,
    blocks: [],
    updatedAt: stamp ? new Date().toISOString() : '',
  };
}

function getTodayIso(): string {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
}

export default function TimetablePlannerWorkbench() {
  const [savedDocs, setSavedDocs] = useState<TimetableDoc[]>([]);
  const [doc, setDoc] = useState<TimetableDoc>(() => createEmptyDoc('class', false));
  const [activeWeek, setActiveWeek] = useState<'A' | 'B'>('A');
  const [icsStartDate, setIcsStartDate] = useState<string>('');
  const [icsWeeks, setIcsWeeks] = useState<number>(8);
  const [isPro, setIsPro] = useState(false);
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');

  const [editingBlock, setEditingBlock] = useState<ScheduleBlock | null>(null);
  const [isNewBlock, setIsNewBlock] = useState(false);

  const loadSaved = useCallback(async () => {
    try {
      const records = await listRecords('timetables');
      const docs = records
        .map((r) => r.payload as TimetableDoc)
        .filter((d) => d && typeof d.id === 'string' && Array.isArray(d.blocks));
      setSavedDocs(docs);
      if (docs.length > 0) {
        setDoc((prev) => (prev.blocks.length === 0 ? docs[0] : prev));
      }
    } catch {
      setError('Could not load saved timetables from local storage.');
    }
  }, []);

  useEffect(() => {
    setIcsStartDate(getTodayIso());
    setIsPro(getProStatus().isPro);
    void loadSaved();
    const onPro = () => setIsPro(getProStatus().isPro);
    window.addEventListener('pro-status-changed', onPro);
    return () => window.removeEventListener('pro-status-changed', onPro);
  }, [loadSaved]);

  const conflicts = useMemo(
    () => detectBlockConflicts(doc.blocks, doc.useRotation),
    [doc.blocks, doc.useRotation]
  );

  const conflictIds = useMemo(() => {
    const ids = new Set<string>();
    for (const c of conflicts) {
      ids.add(c.blockAId);
      ids.add(c.blockBId);
    }
    return ids;
  }, [conflicts]);

  const weekHours = useMemo(
    () => computeHoursByDay(doc.blocks, doc.useRotation ? activeWeek : 'A'),
    [doc.blocks, doc.useRotation, activeWeek]
  );

  const visibleBlocksByDay = useMemo(() => {
    const map: ScheduleBlock[][] = [[], [], [], [], [], [], []];
    for (const block of doc.blocks) {
      if (doc.useRotation && block.rotation !== 'ALL' && block.rotation !== activeWeek) continue;
      map[block.day]?.push(block);
    }
    for (const list of map) {
      list.sort((a, b) => a.startTime.localeCompare(b.startTime));
    }
    return map;
  }, [doc.blocks, doc.useRotation, activeWeek]);

  async function persistDoc(next: TimetableDoc) {
    const exists = savedDocs.some((d) => d.id === next.id);
    if (!exists && !isPro && savedDocs.length >= FREE_TIMETABLE_LIMIT) {
      openProModal();
      return;
    }
    const stamped: TimetableDoc = {
      ...next,
      id: next.id === 'tt-draft' ? `tt-${Date.now()}` : next.id,
      updatedAt: new Date().toISOString(),
    };
    setDoc(stamped);
    try {
      const record: SavedRecord = {
        id: stamped.id,
        category: 'timetables',
        name: stamped.name || 'Untitled Schedule',
        updatedAt: stamped.updatedAt,
        payload: stamped,
      };
      await saveRecord(record);
      const records = await listRecords('timetables');
      setSavedDocs(
        records
          .map((r) => r.payload as TimetableDoc)
          .filter((d) => d && typeof d.id === 'string' && Array.isArray(d.blocks))
      );
      setNotice('Timetable saved locally.');
      window.setTimeout(() => setNotice(''), 2000);
    } catch {
      setError('Failed to save timetable locally.');
    }
  }

  async function handleDeleteDoc(id: string) {
    try {
      await deleteRecord(id);
      const remaining = savedDocs.filter((d) => d.id !== id);
      setSavedDocs(remaining);
      if (doc.id === id) {
        setDoc(remaining[0] ?? createEmptyDoc(doc.mode));
      }
    } catch {
      setError('Failed to delete timetable.');
    }
  }

  function handleNewTimetable(mode: TimetableMode) {
    if (!isPro && savedDocs.length >= FREE_TIMETABLE_LIMIT) {
      openProModal();
      return;
    }
    setDoc(createEmptyDoc(mode));
    setActiveWeek('A');
  }

  function openNewBlockModal(day: number) {
    setIsNewBlock(true);
    setEditingBlock({
      id: `blk-${Date.now()}`,
      day,
      startTime: doc.mode === 'class' ? '09:00' : '08:00',
      endTime: doc.mode === 'class' ? '10:30' : '16:00',
      title: '',
      location: '',
      person: '',
      notes: '',
      color: BLOCK_COLORS[doc.blocks.length % BLOCK_COLORS.length],
      rotation: doc.useRotation ? activeWeek : 'ALL',
      shiftTag: doc.mode === 'shift' ? 'day' : undefined,
    });
  }

  function saveEditingBlock() {
    if (!editingBlock) return;
    if (!editingBlock.title.trim()) {
      setError('Block title is required.');
      return;
    }
    setError('');
    const nextBlocks = isNewBlock
      ? [...doc.blocks, editingBlock]
      : doc.blocks.map((b) => (b.id === editingBlock.id ? editingBlock : b));
    const nextDoc = { ...doc, blocks: nextBlocks, updatedAt: new Date().toISOString() };
    setDoc(nextDoc);
    setEditingBlock(null);
    if (savedDocs.some((d) => d.id === nextDoc.id) || savedDocs.length < FREE_TIMETABLE_LIMIT || isPro) {
      void persistDoc(nextDoc);
    }
  }

  function removeBlock(id: string) {
    const nextDoc = { ...doc, blocks: doc.blocks.filter((b) => b.id !== id), updatedAt: new Date().toISOString() };
    setDoc(nextDoc);
    if (savedDocs.some((d) => d.id === nextDoc.id)) {
      void persistDoc(nextDoc);
    }
    setEditingBlock(null);
  }

  function handleExportIcs() {
    const events = buildTimetableIcsEvents(doc, icsStartDate || getTodayIso(), icsWeeks);
    if (events.length === 0) {
      setError('Add at least one timed block before exporting .ics.');
      return;
    }
    setError('');
    downloadIcs(
      `${doc.name.toLowerCase().replace(/[^a-z0-9]+/g, '-') || 'timetable'}-${icsWeeks}w.ics`,
      events,
      doc.name
    );
    setNotice(`Exported ${events.length} events across ${icsWeeks} weeks (individual VEVENTs).`);
    window.setTimeout(() => setNotice(''), 3000);
  }

  return (
    <div className="space-y-4">
      <div className="no-print flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <SegmentedControl<TimetableMode>
            value={doc.mode}
            onChange={(nextMode) => setDoc((prev) => ({ ...prev, mode: nextMode }))}
            ariaLabel="Timetable mode"
            options={[
              { value: 'class', label: 'Class Timetable' },
              { value: 'shift', label: 'Shift Roster' },
            ]}
          />
          <button
            type="button"
            onClick={() => {
              const sample = doc.mode === 'class' ? createSampleClassTimetable() : createSampleShiftRoster();
              setDoc({ ...sample, id: doc.id });
            }}
            className="inline-flex h-8 items-center rounded-md border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#111113] px-2.5 text-xs font-medium text-zinc-700 dark:text-zinc-300"
          >
            Load Sample {doc.mode === 'class' ? 'Classes' : 'Roster'}
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => void persistDoc(doc)}
            className="inline-flex h-8 items-center gap-1 rounded-md bg-zinc-950 px-3 text-xs font-medium text-white dark:bg-white dark:text-zinc-950"
          >
            Save Schedule
          </button>
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex h-8 items-center gap-1 rounded-md border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#111113] px-2.5 text-xs font-medium text-zinc-800 dark:text-zinc-200"
          >
            <Printer className="h-3.5 w-3.5" />
            Print
          </button>
        </div>
      </div>

      {error && (
        <div className="no-print rounded-lg border border-red-300 dark:border-red-900 bg-red-50 dark:bg-red-950/30 px-3 py-2 text-xs text-red-700 dark:text-red-300">
          {error}
        </div>
      )}
      {notice && (
        <div className="no-print rounded-lg border border-emerald-300 dark:border-emerald-900 bg-emerald-50 dark:bg-emerald-950/30 px-3 py-2 text-xs text-emerald-800 dark:text-emerald-300">
          {notice}
        </div>
      )}

      {conflicts.length > 0 && (
        <div className="rounded-lg border border-amber-300 dark:border-amber-900/70 bg-amber-50 dark:bg-amber-950/30 px-3 py-2 text-xs text-amber-900 dark:text-amber-200">
          <p className="font-semibold">
            {conflicts.length} schedule conflict{conflicts.length === 1 ? '' : 's'} detected:
          </p>
          <ul className="mt-1 list-disc pl-4 space-y-0.5 font-mono text-[11px]">
            {conflicts.map((c, idx) => (
              <li key={idx}>{c.message}</li>
            ))}
          </ul>
        </div>
      )}

      <div className="no-print rounded-xl border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#111113] p-3 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2.5">
          <input
            type="text"
            value={doc.name}
            onChange={(e) => setDoc((prev) => ({ ...prev, name: e.target.value }))}
            aria-label="Timetable name"
            className="w-52 rounded-md border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#09090B] px-2.5 py-1.5 text-xs font-medium text-zinc-950 dark:text-white"
          />
          <label className="flex items-center gap-1.5 text-xs text-zinc-700 dark:text-zinc-300">
            <input
              type="checkbox"
              checked={doc.useRotation}
              onChange={(e) => setDoc((prev) => ({ ...prev, useRotation: e.target.checked }))}
            />
            A/B rotation
          </label>
          {doc.useRotation && (
            <SegmentedControl<'A' | 'B'>
              value={activeWeek}
              onChange={setActiveWeek}
              options={[
                { value: 'A', label: 'Week A' },
                { value: 'B', label: 'Week B' },
              ]}
            />
          )}
          <span className="font-mono text-xs tabular-readout text-zinc-500 dark:text-zinc-400">
            Weekly Total: <strong className="text-zinc-950 dark:text-white">{formatHours(weekHours.weeklyTotal)}</strong>
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <input
            type="date"
            value={icsStartDate}
            onChange={(e) => setIcsStartDate(e.target.value)}
            aria-label="ICS start week"
            className="h-8 rounded-md border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#09090B] px-2 font-mono text-xs text-zinc-950 dark:text-white"
          />
          <select
            value={icsWeeks}
            onChange={(e) => setIcsWeeks(Number(e.target.value))}
            aria-label="ICS expansion weeks"
            className="h-8 rounded-md border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#09090B] px-2 font-mono text-xs text-zinc-950 dark:text-white"
          >
            <option value={4}>4 weeks</option>
            <option value={8}>8 weeks</option>
            <option value={12}>12 weeks</option>
          </select>
          <button
            type="button"
            onClick={handleExportIcs}
            className="inline-flex h-8 items-center gap-1.5 rounded-md border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#09090B] px-2.5 text-xs font-medium text-zinc-800 dark:text-zinc-200"
          >
            <CalendarPlus className="h-3.5 w-3.5" />
            Export .ics
          </button>
        </div>
      </div>

      {savedDocs.length > 0 && (
        <div className="no-print flex flex-wrap items-center gap-1.5">
          {savedDocs.map((s) => (
            <div
              key={s.id}
              className={`inline-flex items-center gap-1.5 rounded-md border px-2 py-1 text-xs ${
                s.id === doc.id
                  ? 'border-zinc-950 bg-zinc-950 text-white dark:border-white dark:bg-white dark:text-zinc-950'
                  : 'border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#111113] text-zinc-700 dark:text-zinc-300'
              }`}
            >
              <button type="button" onClick={() => setDoc(s)} className="font-medium">
                {s.name}
              </button>
              <button
                type="button"
                onClick={() => void handleDeleteDoc(s.id)}
                aria-label={`Delete ${s.name}`}
                className="opacity-70 hover:opacity-100"
              >
                <Trash2 className="h-3 w-3" />
              </button>
            </div>
          ))}
          <button
            type="button"
            onClick={() => handleNewTimetable(doc.mode)}
            className="inline-flex items-center gap-1 rounded-md border border-dashed border-zinc-300 dark:border-zinc-700 px-2 py-1 text-xs text-zinc-600 dark:text-zinc-400"
          >
            {!isPro && savedDocs.length >= FREE_TIMETABLE_LIMIT ? (
              <Lock className="h-3 w-3" />
            ) : (
              <Plus className="h-3 w-3" />
            )}
            New
          </button>
        </div>
      )}

      <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-7">
        {DAY_LABELS.map((dayName, dayIdx) => {
          const blocks = visibleBlocksByDay[dayIdx];
          return (
            <div
              key={dayName}
              className="rounded-xl border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#111113] p-2.5 flex flex-col min-h-[200px]"
            >
              <div className="mb-2 flex items-center justify-between border-b border-zinc-200/70 dark:border-zinc-800/70 pb-1.5">
                <div>
                  <span className="text-xs font-semibold text-zinc-950 dark:text-white">{dayName}</span>
                  <span className="ml-1.5 font-mono text-[10px] tabular-readout text-zinc-500">
                    {formatHours(weekHours.perDay[dayIdx])}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => openNewBlockModal(dayIdx)}
                  aria-label={`Add block to ${dayName}`}
                  className="no-print flex h-6 w-6 items-center justify-center rounded border border-zinc-200/80 dark:border-zinc-800/80 text-zinc-600 hover:bg-zinc-100 dark:text-zinc-400 dark:hover:bg-zinc-800"
                >
                  <Plus className="h-3.5 w-3.5" />
                </button>
              </div>

              <div className="space-y-2 flex-1">
                {blocks.length === 0 ? (
                  <p className="py-6 text-center text-[11px] text-zinc-400">Open</p>
                ) : (
                  blocks.map((block) => {
                    const hasConflict = conflictIds.has(block.id);
                    const durationHrs = getBlockDurationMinutes(block) / 60;
                    return (
                      <button
                        key={block.id}
                        type="button"
                        onClick={() => {
                          setIsNewBlock(false);
                          setEditingBlock(block);
                        }}
                        className={`w-full rounded-lg border p-2 text-left transition-colors ${
                          hasConflict
                            ? 'border-amber-500 bg-amber-50/70 dark:bg-amber-950/30'
                            : 'border-zinc-200/80 dark:border-zinc-800/80 bg-zinc-50 dark:bg-[#09090B] hover:border-zinc-400'
                        }`}
                        style={{ borderLeftWidth: '4px', borderLeftColor: block.color }}
                      >
                        <div className="flex items-start justify-between gap-1">
                          <p className="text-xs font-semibold text-zinc-950 dark:text-white leading-tight">
                            {block.title}
                          </p>
                          <Edit3 className="no-print h-3 w-3 shrink-0 text-zinc-400" />
                        </div>
                        <p className="mt-1 font-mono text-[10px] tabular-readout text-zinc-600 dark:text-zinc-400">
                          {block.shiftTag === 'off'
                            ? 'Day Off'
                            : `${block.startTime}–${block.endTime} (${formatHours(durationHrs)})`}
                        </p>
                        {block.location && (
                          <p className="mt-0.5 truncate text-[10px] text-zinc-500">{block.location}</p>
                        )}
                        {doc.useRotation && block.rotation !== 'ALL' && (
                          <span className="mt-1 inline-block rounded border border-zinc-300 dark:border-zinc-700 px-1 font-mono text-[9px] text-zinc-600 dark:text-zinc-400">
                            Wk {block.rotation}
                          </span>
                        )}
                      </button>
                    );
                  })
                )}
              </div>
            </div>
          );
        })}
      </div>

      {editingBlock && (
        <div className="no-print fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-xs">
          <div className="w-full max-w-md rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#111113] p-5 space-y-3 shadow-2xl">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-semibold text-zinc-950 dark:text-white">
                {isNewBlock ? 'Add Block' : 'Edit Block'}
              </h2>
              <button type="button" onClick={() => setEditingBlock(null)} aria-label="Close modal">
                <X className="h-4 w-4 text-zinc-500" />
              </button>
            </div>

            <label className="block space-y-1">
              <span className="text-[11px] font-medium text-zinc-600 dark:text-zinc-400">
                {doc.mode === 'class' ? 'Course / Title' : 'Shift Label'}
              </span>
              <input
                type="text"
                value={editingBlock.title}
                onChange={(e) => setEditingBlock({ ...editingBlock, title: e.target.value })}
                placeholder={doc.mode === 'class' ? 'Algorithms Lecture' : 'Morning Shift'}
                className="w-full rounded-md border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#09090B] px-2.5 py-1.5 text-xs text-zinc-950 dark:text-white"
              />
            </label>

            <div className="grid grid-cols-2 gap-2">
              <label className="block space-y-1">
                <span className="text-[11px] font-medium text-zinc-600 dark:text-zinc-400">Day</span>
                <select
                  value={editingBlock.day}
                  onChange={(e) => setEditingBlock({ ...editingBlock, day: Number(e.target.value) })}
                  className="w-full rounded-md border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#09090B] px-2 py-1.5 text-xs text-zinc-950 dark:text-white"
                >
                  {DAY_LABELS.map((d, i) => (
                    <option key={d} value={i}>{d}</option>
                  ))}
                </select>
              </label>

              {doc.mode === 'shift' ? (
                <label className="block space-y-1">
                  <span className="text-[11px] font-medium text-zinc-600 dark:text-zinc-400">Shift Type</span>
                  <select
                    value={editingBlock.shiftTag ?? 'day'}
                    onChange={(e) => setEditingBlock({ ...editingBlock, shiftTag: e.target.value as ShiftTag })}
                    className="w-full rounded-md border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#09090B] px-2 py-1.5 text-xs text-zinc-950 dark:text-white"
                  >
                    <option value="day">Day</option>
                    <option value="evening">Evening</option>
                    <option value="night">Night (overnight OK)</option>
                    <option value="off">Day Off</option>
                    <option value="custom">Custom</option>
                  </select>
                </label>
              ) : (
                <label className="block space-y-1">
                  <span className="text-[11px] font-medium text-zinc-600 dark:text-zinc-400">Rotation</span>
                  <select
                    value={editingBlock.rotation}
                    onChange={(e) => setEditingBlock({ ...editingBlock, rotation: e.target.value as RotationWeek })}
                    className="w-full rounded-md border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#09090B] px-2 py-1.5 text-xs text-zinc-950 dark:text-white"
                  >
                    <option value="ALL">Every week</option>
                    <option value="A">Week A only</option>
                    <option value="B">Week B only</option>
                  </select>
                </label>
              )}
            </div>

            {editingBlock.shiftTag !== 'off' && (
              <div className="grid grid-cols-2 gap-2">
                <label className="block space-y-1">
                  <span className="text-[11px] font-medium text-zinc-600 dark:text-zinc-400">Start time</span>
                  <input type="time" value={editingBlock.startTime} onChange={(e) => setEditingBlock({ ...editingBlock, startTime: e.target.value })} className="w-full rounded-md border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#09090B] px-2 py-1.5 font-mono text-xs text-zinc-950 dark:text-white" />
                </label>
                <label className="block space-y-1">
                  <span className="text-[11px] font-medium text-zinc-600 dark:text-zinc-400">End time</span>
                  <input type="time" value={editingBlock.endTime} onChange={(e) => setEditingBlock({ ...editingBlock, endTime: e.target.value })} className="w-full rounded-md border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#09090B] px-2 py-1.5 font-mono text-xs text-zinc-950 dark:text-white" />
                </label>
              </div>
            )}

            {doc.mode === 'shift' && doc.useRotation && (
              <label className="block space-y-1">
                <span className="text-[11px] font-medium text-zinc-600 dark:text-zinc-400">Rotation</span>
                <select
                  value={editingBlock.rotation}
                  onChange={(e) => setEditingBlock({ ...editingBlock, rotation: e.target.value as RotationWeek })}
                  className="w-full rounded-md border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#09090B] px-2 py-1.5 text-xs text-zinc-950 dark:text-white"
                >
                  <option value="ALL">Every week</option>
                  <option value="A">Week A only</option>
                  <option value="B">Week B only</option>
                </select>
              </label>
            )}

            <div className="grid grid-cols-2 gap-2">
              <label className="block space-y-1">
                <span className="text-[11px] font-medium text-zinc-600 dark:text-zinc-400">Room / Location</span>
                <input type="text" value={editingBlock.location} onChange={(e) => setEditingBlock({ ...editingBlock, location: e.target.value })} className="w-full rounded-md border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#09090B] px-2.5 py-1.5 text-xs text-zinc-950 dark:text-white" />
              </label>
              <label className="block space-y-1">
                <span className="text-[11px] font-medium text-zinc-600 dark:text-zinc-400">
                  {doc.mode === 'class' ? 'Instructor' : 'Team / Lead'}
                </span>
                <input type="text" value={editingBlock.person} onChange={(e) => setEditingBlock({ ...editingBlock, person: e.target.value })} className="w-full rounded-md border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#09090B] px-2.5 py-1.5 text-xs text-zinc-950 dark:text-white" />
              </label>
            </div>

            <div className="flex items-center gap-1.5">
              <span className="text-[11px] text-zinc-500 mr-1">Color:</span>
              {BLOCK_COLORS.map((hex) => (
                <button
                  key={hex}
                  type="button"
                  onClick={() => setEditingBlock({ ...editingBlock, color: hex })}
                  aria-label={`Select color ${hex}`}
                  className={`h-5 w-5 rounded-full border-2 ${editingBlock.color === hex ? 'border-zinc-950 dark:border-white scale-110' : 'border-transparent'}`}
                  style={{ backgroundColor: hex }}
                />
              ))}
            </div>

            <label className="block space-y-1">
              <span className="text-[11px] font-medium text-zinc-600 dark:text-zinc-400">Notes</span>
              <input type="text" value={editingBlock.notes} onChange={(e) => setEditingBlock({ ...editingBlock, notes: e.target.value })} className="w-full rounded-md border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#09090B] px-2.5 py-1.5 text-xs text-zinc-950 dark:text-white" />
            </label>

            <div className="flex items-center justify-between pt-2">
              {!isNewBlock ? (
                <button
                  type="button"
                  onClick={() => removeBlock(editingBlock.id)}
                  className="inline-flex h-8 items-center gap-1 rounded-md border border-red-300 dark:border-red-900 px-2.5 text-xs text-red-600 dark:text-red-400"
                >
                  <Trash2 className="h-3.5 w-3.5" /> Delete
                </button>
              ) : (
                <span />
              )}
              <div className="flex gap-2">
                <button type="button" onClick={() => setEditingBlock(null)} className="h-8 rounded-md border border-zinc-200 dark:border-zinc-800 px-3 text-xs">
                  Cancel
                </button>
                <button type="button" onClick={saveEditingBlock} className="h-8 rounded-md bg-zinc-950 px-3 text-xs font-medium text-white dark:bg-white dark:text-zinc-950">
                  Save Block
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
