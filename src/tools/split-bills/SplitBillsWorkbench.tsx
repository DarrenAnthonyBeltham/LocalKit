import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  Camera,
  Check,
  Copy,
  Download,
  FileText,
  ImagePlus,
  Loader2,
  Plus,
  Printer,
  RotateCw,
  Save,
  ScanText,
  Sparkles,
  Trash2,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import OcrLanguageSelect from '../../components/ui/OcrLanguageSelect';
import {
  DropOverlay,
  EmptyWorkbench,
  InspectorSection,
  SegmentedControl,
} from '../../components/ui/StudioControls';
import { GLOBAL_CURRENCY_CODES } from '../../lib/currencies';
import { deleteRecord, listRecords, saveRecord, type SavedRecord } from '../../lib/storage';
import {
  generateSampleReceiptPngFile,
  preprocessReceiptForOcr,
  releaseOcrWorker,
  scanReceiptSmart,
} from './receiptOcr';
import LedgerWorkbench from './LedgerWorkbench';
import { formatCurrency, parseReceiptText } from './receiptParser';
import { buildTextSummary, computeSettlements, exportSplitSummaryPng } from './splitMath';
import type {
  BillItem,
  BillSession,
  CurrencyCode,
  ExtraSplitMode,
  SplitParticipant,
} from './types';

const CURRENCIES: readonly CurrencyCode[] = GLOBAL_CURRENCY_CODES;

const QUICK_GROUP_COUNTS: readonly number[] = [2, 3, 4, 5, 10];

const EXTRA_MODE_OPTIONS: readonly { value: ExtraSplitMode; label: string }[] = [
  { value: 'proportional', label: 'Proportional' },
  { value: 'equal', label: 'Equal' },
];

function todayDate(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function createInitialSession(): BillSession {
  const selfParticipant: SplitParticipant = { id: 'p-1', name: 'Me' };

  return {
    id: crypto.randomUUID(),
    title: 'Dinner Receipt',
    date: todayDate(),
    currency: 'USD',
    payerId: selfParticipant.id,
    participants: [selfParticipant],
    items: [],
    taxAmount: 0,
    serviceAmount: 0,
    tipAmount: 0,
    discountAmount: 0,
    scannedTotal: null,
    extraSplitMode: 'proportional',
  };
}

export default function SplitBillsWorkbench() {
  const [workbenchMode, setWorkbenchMode] = useState<'receipt' | 'ledger'>('receipt');
  const [session, setSession] = useState<BillSession>(createInitialSession);
  const [hasStarted, setHasStarted] = useState<boolean>(false);
  const [receiptFile, setReceiptFile] = useState<File | null>(null);
  const [receiptPreviewUrl, setReceiptPreviewUrl] = useState<string>('');
  const [ocrPreviewUrl, setOcrPreviewUrl] = useState<string>('');
  const [showOcrPreview, setShowOcrPreview] = useState<boolean>(true);
  const [autoCropPaper, setAutoCropPaper] = useState<boolean>(true);
  const [rotationDeg, setRotationDeg] = useState<0 | 90 | 180 | 270>(0);
  const [rawOcrText, setRawOcrText] = useState<string>('');
  const [scanning, setScanning] = useState<boolean>(false);
  const [scanProgress, setScanProgress] = useState<number>(0);
  const [scanStage, setScanStage] = useState<string>('');
  const [ocrMeta, setOcrMeta] = useState<{ confidence: number; pass: string; deskewDeg: number } | null>(null);
  const [newPersonName, setNewPersonName] = useState<string>('');
  const [customGroupSize, setCustomGroupSize] = useState<string>('2');
  const [savedBills, setSavedBills] = useState<SavedRecord[]>([]);
  const [copiedSummary, setCopiedSummary] = useState<boolean>(false);
  const [statusNotice, setStatusNotice] = useState<string>('');
  const [errorBanner, setErrorBanner] = useState<string>('');

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const previewUrlRef = useRef<string>('');
  const ocrPreviewUrlRef = useRef<string>('');

  const refreshSavedBills = useCallback(async () => {
    try {
      const records = await listRecords('bills');
      setSavedBills(records);
    } catch {}
  }, []);

  useEffect(() => {
    void refreshSavedBills();
    return () => {
      if (previewUrlRef.current) {
        URL.revokeObjectURL(previewUrlRef.current);
      }
      if (ocrPreviewUrlRef.current) {
        URL.revokeObjectURL(ocrPreviewUrlRef.current);
      }
      void releaseOcrWorker();
    };
  }, [refreshSavedBills]);

  function replacePreviewUrls(nextPreviewUrl: string, nextOcrPreviewUrl: string) {
    if (previewUrlRef.current) {
      URL.revokeObjectURL(previewUrlRef.current);
    }
    if (ocrPreviewUrlRef.current) {
      URL.revokeObjectURL(ocrPreviewUrlRef.current);
    }
    previewUrlRef.current = nextPreviewUrl;
    ocrPreviewUrlRef.current = nextOcrPreviewUrl;
    setReceiptPreviewUrl(nextPreviewUrl);
    setOcrPreviewUrl(nextOcrPreviewUrl);
  }

  function flashStatus(msg: string) {
    setStatusNotice(msg);
    window.setTimeout(() => {
      setStatusNotice((prev) => (prev === msg ? '' : prev));
    }, 3200);
  }

  const applyParsedReceipt = useCallback(
    (text: string) => {
      const parsed = parseReceiptText(text);
      setSession((prev) => {
        const allIds = prev.participants.map((p) => p.id);
        const mappedItems: BillItem[] = parsed.items.map((item) => ({
          id: crypto.randomUUID(),
          name: item.name,
          quantity: item.quantity,
          price: item.price,
          assignedIds: allIds,
        }));

        return {
          ...prev,
          title: parsed.title || prev.title,
          currency: parsed.currency,
          items: mappedItems,
          taxAmount: parsed.taxAmount,
          serviceAmount: parsed.serviceAmount,
          tipAmount: parsed.tipAmount,
          discountAmount: parsed.discountAmount,
          scannedTotal: parsed.total,
        };
      });
      return parsed;
    },
    []
  );

  const runReceiptScan = useCallback(
    async (file: File, rot: 0 | 90 | 180 | 270, cropPaper = autoCropPaper) => {
      setErrorBanner('');
      setScanning(true);
      setScanProgress(5);
      setScanStage('Cropping, deskewing & removing shadows...');
      setOcrMeta(null);
      setHasStarted(true);
      setReceiptFile(file);
      setRotationDeg(rot);

      let colorCanvas: HTMLCanvasElement | null = null;
      let flatCanvas: HTMLCanvasElement | null = null;
      let sauvolaCanvas: HTMLCanvasElement | null = null;
      try {
        const prepped = await preprocessReceiptForOcr(file, rot, cropPaper);
        colorCanvas = prepped.colorCanvas;
        flatCanvas = prepped.flatCanvas;
        sauvolaCanvas = prepped.sauvolaCanvas;
        replacePreviewUrls(prepped.previewUrl, prepped.ocrPreviewUrl);

        const smartResult = await scanReceiptSmart(
          flatCanvas,
          sauvolaCanvas,
          prepped.deskewDeg,
          (pct, stage) => {
            setScanProgress(pct);
            setScanStage(stage);
          },
          colorCanvas
        );

        setOcrMeta({
          confidence: smartResult.confidence,
          pass: smartResult.usedPass,
          deskewDeg: smartResult.deskewDeg,
        });
        setRawOcrText(smartResult.text);
        const parsed = applyParsedReceipt(smartResult.text);
        if (parsed.items.length > 0) {
          flashStatus(
            `Scanned ${parsed.items.length} items (${smartResult.confidence}% conf • ${smartResult.usedPass}).`
          );
        } else {
          flashStatus(
            `Scan finished (${smartResult.confidence}% conf) — toggle Auto-Crop or edit Raw Receipt Text.`
          );
        }
      } catch (err) {
        setErrorBanner(
          err instanceof Error
            ? err.message
            : 'Receipt OCR could not complete. Check your connection for language data or add items manually.'
        );
      } finally {
        if (colorCanvas) {
          colorCanvas.width = 0;
          colorCanvas.height = 0;
        }
        if (flatCanvas) {
          flatCanvas.width = 0;
          flatCanvas.height = 0;
        }
        if (sauvolaCanvas) {
          sauvolaCanvas.width = 0;
          sauvolaCanvas.height = 0;
        }
        setScanning(false);
        setScanProgress(0);
        setScanStage('');
      }
    },
    [applyParsedReceipt, autoCropPaper]
  );

  useEffect(() => {
    const onPaste = (event: ClipboardEvent) => {
      const files = Array.from(event.clipboardData?.files ?? []);
      const img = files.find((f) => f.type.startsWith('image/'));
      if (img) {
        event.preventDefault();
        void runReceiptScan(img, 0);
      }
    };
    window.addEventListener('paste', onPaste);
    return () => window.removeEventListener('paste', onPaste);
  }, [runReceiptScan]);

  async function handleIncomingFiles(files: File[]) {
    const img = files.find(
      (f) =>
        f.type.startsWith('image/') ||
        f.type === 'application/pdf' ||
        /\.(png|jpe?g|webp|bmp|gif|avif|pdf)$/i.test(f.name)
    );
    if (!img) {
      setErrorBanner('Please upload or drop a receipt photo or PDF (JPG, PNG, WebP, or PDF).');
      return;
    }
    await runReceiptScan(img, 0);
  }

  async function handleLoadSampleReceipt() {
    setErrorBanner('');
    try {
      const sampleFile = await generateSampleReceiptPngFile();
      await runReceiptScan(sampleFile, 0);
    } catch {
      handleStartBlankWithSampleData();
    }
  }

  function handleStartBlankWithSampleData() {
    const p1: SplitParticipant = { id: 'p-1', name: 'Me' };
    const p2: SplitParticipant = { id: 'p-2', name: 'Person 2' };
    const p3: SplitParticipant = { id: 'p-3', name: 'Person 3' };
    const allIds = [p1.id, p2.id, p3.id];
    setSession({
      ...createInitialSession(),
      title: 'Core Bistro & Coffee',
      currency: 'USD',
      payerId: p1.id,
      participants: [p1, p2, p3],
      items: [
        { id: crypto.randomUUID(), name: 'Truffle Mushroom Pasta', quantity: 2, price: 36, assignedIds: allIds },
        { id: crypto.randomUUID(), name: 'Grilled Atlantic Salmon', quantity: 1, price: 28, assignedIds: [p1.id] },
        { id: crypto.randomUUID(), name: 'Iced Matcha Latte', quantity: 2, price: 13, assignedIds: [p2.id, p3.id] },
        { id: crypto.randomUUID(), name: 'Rosemary Garlic Bread', quantity: 1, price: 8.5, assignedIds: allIds },
      ],
      taxAmount: 8.55,
      serviceAmount: 4.28,
      tipAmount: 5,
      scannedTotal: 103.33,
    });
    setHasStarted(true);
    flashStatus('Loaded sample bill split.');
  }

  function handleRotateAndRescan() {
    if (!receiptFile || scanning) return;
    const nextRot = (((rotationDeg + 90) % 360) as 0 | 90 | 180 | 270);
    void runReceiptScan(receiptFile, nextRot);
  }

  function handleAddPerson(e?: React.SyntheticEvent) {
    e?.preventDefault();
    const trimmed = newPersonName.trim();
    const fallbackName = `Person ${session.participants.length + 1}`;
    const person: SplitParticipant = {
      id: `p-${crypto.randomUUID().slice(0, 6)}`,
      name: (trimmed || fallbackName).slice(0, 28),
    };
    setSession((prev) => {
      const prevAllIds = prev.participants.map((p) => p.id);
      const nextParticipants = [...prev.participants, person];
      const nextAllIds = nextParticipants.map((p) => p.id);
      return {
        ...prev,
        participants: nextParticipants,
        items: prev.items.map((item) => {
          const hadAll =
            prevAllIds.length > 0 && prevAllIds.every((id) => item.assignedIds.includes(id));
          return hadAll ? { ...item, assignedIds: nextAllIds } : item;
        }),
      };
    });
    setNewPersonName('');
  }

  function handleSetGroupSize(rawCount: number) {
    const count = Math.max(1, Math.min(50, Math.round(rawCount) || 1));
    setCustomGroupSize(String(count));
    setSession((prev) => {
      const prevAllIds = prev.participants.map((p) => p.id);
      const nextParticipants: SplitParticipant[] = [];
      for (let i = 0; i < count; i += 1) {
        const existing = prev.participants[i];
        if (existing) {
          nextParticipants.push(existing);
        } else {
          nextParticipants.push({
            id: `p-${crypto.randomUUID().slice(0, 6)}`,
            name: i === 0 ? 'Me' : `Person ${i + 1}`,
          });
        }
      }
      const nextIds = new Set(nextParticipants.map((p) => p.id));
      const nextAllIds = nextParticipants.map((p) => p.id);
      const nextPayer = nextIds.has(prev.payerId) ? prev.payerId : nextParticipants[0]?.id ?? '';
      return {
        ...prev,
        payerId: nextPayer,
        participants: nextParticipants,
        items: prev.items.map((item) => {
          const hadAll =
            prevAllIds.length > 0 && prevAllIds.every((id) => item.assignedIds.includes(id));
          return {
            ...item,
            assignedIds: hadAll
              ? nextAllIds
              : item.assignedIds.filter((id) => nextIds.has(id)),
          };
        }),
      };
    });
    flashStatus(`Updated split group to ${count} ${count === 1 ? 'person' : 'people'}.`);
  }

  function handleRenamePerson(personId: string, nextName: string) {
    setSession((prev) => ({
      ...prev,
      participants: prev.participants.map((p) =>
        p.id === personId ? { ...p, name: nextName.slice(0, 28) } : p
      ),
    }));
  }

  function handleRemovePerson(personId: string) {
    if (session.participants.length <= 1) return;
    setSession((prev) => {
      const remaining = prev.participants.filter((p) => p.id !== personId);
      const nextPayer = prev.payerId === personId ? remaining[0]?.id ?? '' : prev.payerId;
      return {
        ...prev,
        payerId: nextPayer,
        participants: remaining,
        items: prev.items.map((item) => ({
          ...item,
          assignedIds: item.assignedIds.filter((id) => id !== personId),
        })),
      };
    });
  }

  function handleAddItem() {
    setHasStarted(true);
    setSession((prev) => ({
      ...prev,
      items: [
        ...prev.items,
        {
          id: crypto.randomUUID(),
          name: `Item ${prev.items.length + 1}`,
          quantity: 1,
          price: 0,
          assignedIds: prev.participants.map((p) => p.id),
        },
      ],
    }));
  }

  function handleUpdateItem(itemId: string, patch: Partial<BillItem>) {
    setSession((prev) => ({
      ...prev,
      items: prev.items.map((item) => (item.id === itemId ? { ...item, ...patch } : item)),
    }));
  }

  function handleToggleItemPerson(itemId: string, personId: string) {
    setSession((prev) => ({
      ...prev,
      items: prev.items.map((item) => {
        if (item.id !== itemId) return item;
        const exists = item.assignedIds.includes(personId);
        return {
          ...item,
          assignedIds: exists
            ? item.assignedIds.filter((id) => id !== personId)
            : [...item.assignedIds, personId],
        };
      }),
    }));
  }

  function handleToggleAllItemPeople(itemId: string) {
    setSession((prev) => {
      const allIds = prev.participants.map((p) => p.id);
      return {
        ...prev,
        items: prev.items.map((item) => {
          if (item.id !== itemId) return item;
          const allSelected = allIds.every((id) => item.assignedIds.includes(id));
          return {
            ...item,
            assignedIds: allSelected ? [] : allIds,
          };
        }),
      };
    });
  }

  function handleAssignAllItemsToAll() {
    setSession((prev) => {
      const allIds = prev.participants.map((p) => p.id);
      return {
        ...prev,
        items: prev.items.map((item) => ({ ...item, assignedIds: allIds })),
      };
    });
    flashStatus('Assigned every item across all participants.');
  }

  function handleDeleteItem(itemId: string) {
    setSession((prev) => ({
      ...prev,
      items: prev.items.filter((item) => item.id !== itemId),
    }));
  }

  const settlementResult = useMemo(() => computeSettlements(session), [session]);

  async function handleCopySummary() {
    const text = buildTextSummary(session, settlementResult);
    try {
      await navigator.clipboard.writeText(text);
      setCopiedSummary(true);
      flashStatus('Copied settlement summary to clipboard.');
      window.setTimeout(() => setCopiedSummary(false), 2000);
    } catch {
      setErrorBanner('Clipboard permission unavailable in this browser context.');
    }
  }

  async function handleExportPng() {
    try {
      await exportSplitSummaryPng(session, settlementResult);
      flashStatus('Downloaded PNG settlement card.');
    } catch {
      setErrorBanner('Failed to generate PNG summary card.');
    }
  }

  async function handleSaveToVault() {
    try {
      await saveRecord({
        id: session.id,
        category: 'bills',
        name: session.title || 'Untitled Bill Split',
        updatedAt: new Date().toISOString(),
        payload: session,
      });
      await refreshSavedBills();
      flashStatus('Saved bill split to Local Vault.');
    } catch {
      setErrorBanner('Could not save bill split locally.');
    }
  }

  function handleLoadSavedBill(record: SavedRecord) {
    const payload = record.payload as Partial<BillSession> | undefined;
    if (!payload || !Array.isArray(payload.participants) || !Array.isArray(payload.items)) {
      setErrorBanner('Saved bill record is corrupted.');
      return;
    }
    setSession({
      id: payload.id || record.id,
      title: payload.title || record.name,
      date: payload.date || todayDate(),
      currency: payload.currency || 'USD',
      payerId: payload.payerId || payload.participants[0]?.id || '',
      participants: payload.participants,
      items: payload.items,
      taxAmount: Number(payload.taxAmount) || 0,
      serviceAmount: Number(payload.serviceAmount) || 0,
      tipAmount: Number(payload.tipAmount) || 0,
      discountAmount: Number(payload.discountAmount) || 0,
      scannedTotal: typeof payload.scannedTotal === 'number' ? payload.scannedTotal : null,
      extraSplitMode: payload.extraSplitMode || 'proportional',
    });
    setHasStarted(true);
    flashStatus(`Loaded "${record.name}".`);
  }

  async function handleDeleteSavedBill(id: string) {
    try {
      await deleteRecord(id);
      await refreshSavedBills();
    } catch {}
  }

  const payer = session.participants.find((p) => p.id === session.payerId);

  return (
    <div className="space-y-4">
      <div className="no-print flex flex-wrap items-center justify-between gap-2">
        <SegmentedControl
          options={[
            { value: 'receipt' as const, label: 'Single Receipt' },
            { value: 'ledger' as const, label: 'Group Ledger' },
          ]}
          value={workbenchMode}
          onChange={setWorkbenchMode}
          ariaLabel="Split Bills workspace mode"
        />
        <span className="font-mono text-[11px] text-zinc-500 dark:text-zinc-400">
          {workbenchMode === 'receipt'
            ? 'Itemized OCR scan & tax/tip proration'
            : 'Multi-expense group ledger & settle-up transfers'}
        </span>
      </div>

      {workbenchMode === 'ledger' ? (
        <LedgerWorkbench />
      ) : (
        <>
          <DropOverlay
        onDropFiles={(dropped) => void handleIncomingFiles(dropped)}
        acceptLabel="Receipt Photos or PDF (JPG, PNG, WebP, PDF) • 100% browser OCR"
        title="Drop receipt photo or PDF to scan & split"
        subtitle="Preprocesses contrast locally and extracts line items with zero server uploads"
      />

      <input
        ref={fileInputRef}
        type="file"
        accept="image/*,.pdf,application/pdf"
        capture="environment"
        onChange={(e) => {
          const picked = e.target.files ? Array.from(e.target.files) : [];
          e.target.value = '';
          void handleIncomingFiles(picked);
        }}
        className="hidden"
      />

      {errorBanner && (
        <div
          role="alert"
          className="flex items-start justify-between gap-3 rounded-lg border border-red-500/30 bg-red-500/10 px-3.5 py-2.5 text-xs text-red-700 dark:text-red-300"
        >
          <div className="flex items-start gap-2">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
            <span>{errorBanner}</span>
          </div>
          <button
            type="button"
            onClick={() => setErrorBanner('')}
            aria-label="Dismiss error"
            className="rounded p-0.5 hover:bg-red-500/15"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {!hasStarted ? (
        <div className="space-y-4">
          <EmptyWorkbench
            icon={<Camera className="h-5 w-5" />}
            title="Scan any receipt photo to split bills"
            description="Drop a receipt image (or paste with Ctrl+V). LocalKit enhances contrast locally, extracts dishes and totals in your browser, prorates tax & tip fairly, and calculates exact who-owes-whom amounts."
            primaryActionLabel="Scan Receipt Photo"
            onPrimaryAction={() => fileInputRef.current?.click()}
            sampleActionLabel="Scan Sample Receipt"
            onLoadSample={() => void handleLoadSampleReceipt()}
            accept="image/*,.pdf,application/pdf"
            multiple={false}
            onFilesSelected={(picked) => void handleIncomingFiles(picked)}
            hint="Zero uploads • Browser WASM OCR + manual itemized editor"
          />

          <div className="flex flex-wrap items-center justify-center gap-2">
            <button
              type="button"
              onClick={handleStartBlankWithSampleData}
              className="inline-flex h-8 items-center gap-1.5 rounded-md border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#111113] px-3 text-xs font-medium text-zinc-700 transition-colors hover:border-zinc-400 hover:text-zinc-950 dark:text-zinc-300 dark:hover:border-zinc-600 dark:hover:text-white"
            >
              <Sparkles className="h-3.5 w-3.5" />
              <span>Start Manual Split Without Image</span>
            </button>
          </div>
        </div>
      ) : (
        <div className="grid gap-4 lg:grid-cols-[360px_minmax(0,1fr)] lg:items-start">
          <aside className="no-print rounded-xl border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#111113] overflow-hidden">
            <div className="border-b border-zinc-200/80 dark:border-zinc-800/80 p-3.5 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <span className="font-mono text-[10px] font-semibold uppercase tracking-widest text-zinc-500 dark:text-zinc-400">
                  Receipt Scanner
                </span>
                <div className="flex flex-wrap items-center justify-end gap-1">
                  <OcrLanguageSelect compact />
                  {receiptFile && (
                    <button
                      type="button"
                      onClick={handleRotateAndRescan}
                      disabled={scanning}
                      title="Rotate 90° and re-scan"
                      className="inline-flex h-7 items-center gap-1 rounded-md border border-zinc-200/80 dark:border-zinc-800/80 px-2 text-[11px] font-medium text-zinc-600 hover:text-zinc-950 disabled:opacity-45 dark:text-zinc-400 dark:hover:text-white"
                    >
                      <RotateCw className="h-3 w-3" />
                      <span>Rotate</span>
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    disabled={scanning}
                    className="inline-flex h-7 items-center gap-1 rounded-md bg-zinc-950 px-2.5 text-[11px] font-medium text-white hover:bg-zinc-800 disabled:opacity-50 dark:bg-white dark:text-zinc-950 dark:hover:bg-zinc-200"
                  >
                    <ImagePlus className="h-3 w-3" />
                    <span>{receiptFile ? 'New Scan' : 'Scan Photo'}</span>
                  </button>
                </div>
              </div>

              {scanning && (
                <div className="space-y-1.5 rounded-lg border border-zinc-200/80 dark:border-zinc-800/80 bg-zinc-50 dark:bg-[#09090B] p-2.5">
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="inline-flex items-center gap-1.5 font-medium text-zinc-800 dark:text-zinc-200">
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      <span className="truncate">{scanStage || 'Scanning receipt...'}</span>
                    </span>
                    <span className="font-mono text-[11px] tabular-readout text-zinc-500">
                      {scanProgress}%
                    </span>
                  </div>
                  <div className="h-1.5 w-full overflow-hidden rounded-full bg-zinc-200 dark:bg-zinc-800">
                    <div
                      className="h-full bg-zinc-950 transition-all dark:bg-white"
                      style={{ width: `${Math.max(8, scanProgress)}%` }}
                    />
                  </div>
                </div>
              )}

              {receiptPreviewUrl && (
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between gap-2 text-[10px] font-mono text-zinc-500 dark:text-zinc-400">
                    <button
                      type="button"
                      onClick={() => setShowOcrPreview((prev) => !prev)}
                      className="hover:text-zinc-950 hover:underline dark:hover:text-white"
                    >
                      {showOcrPreview ? 'Show Cropped Photo' : 'Show B&W OCR View'}
                    </button>
                    <label className="inline-flex cursor-pointer items-center gap-1">
                      <input
                        type="checkbox"
                        checked={autoCropPaper}
                        disabled={scanning}
                        onChange={(e) => {
                          const nextCrop = e.target.checked;
                          setAutoCropPaper(nextCrop);
                          if (receiptFile) {
                            void runReceiptScan(receiptFile, rotationDeg, nextCrop);
                          }
                        }}
                        className="h-3 w-3 accent-zinc-950 dark:accent-white"
                      />
                      <span>Auto-crop paper</span>
                    </label>
                  </div>
                  <div className="max-h-60 overflow-y-auto rounded-lg border border-zinc-200/80 dark:border-zinc-800/80 bg-zinc-50 dark:bg-[#09090B] p-1.5">
                    <img
                      src={showOcrPreview && ocrPreviewUrl ? ocrPreviewUrl : receiptPreviewUrl}
                      alt="Scanned receipt preview"
                      className="mx-auto w-full rounded object-contain"
                    />
                  </div>
                  {ocrMeta && (
                    <div className="flex flex-wrap items-center justify-between gap-1 font-mono text-[10px] tabular-readout text-zinc-500 dark:text-zinc-400">
                      <span>OCR Confidence: {ocrMeta.confidence}%</span>
                      <span>
                        {ocrMeta.pass}
                        {ocrMeta.deskewDeg !== 0 ? ` • deskew ${ocrMeta.deskewDeg > 0 ? '+' : ''}${ocrMeta.deskewDeg}°` : ''}
                      </span>
                    </div>
                  )}
                </div>
              )}

              {statusNotice && (
                <p role="status" className="font-mono text-[11px] text-emerald-600 dark:text-emerald-400">
                  {statusNotice}
                </p>
              )}
            </div>

            <InspectorSection title="People & Payer" badge={String(session.participants.length)}>
              <div className="space-y-3">
                <form onSubmit={handleAddPerson} className="flex gap-1.5">
                  <input
                    value={newPersonName}
                    onChange={(e) => setNewPersonName(e.target.value)}
                    placeholder="Add person name..."
                    className="flex-1 rounded-md border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#09090B] px-2.5 py-1.5 text-xs outline-none focus:border-zinc-400 dark:focus:border-zinc-600"
                  />
                  <button
                    type="submit"
                    className="inline-flex h-8 items-center gap-1 rounded-md bg-zinc-950 px-2.5 text-xs font-medium text-white hover:bg-zinc-800 dark:bg-white dark:text-zinc-950 dark:hover:bg-zinc-200"
                  >
                    <UserPlus className="h-3.5 w-3.5" />
                    <span>Add</span>
                  </button>
                </form>

                <div className="space-y-1.5">
                  <span className="block text-[11px] font-medium text-zinc-500 dark:text-zinc-400">
                    Or split quickly among N people
                  </span>
                  <div className="flex flex-wrap items-center gap-1">
                    {QUICK_GROUP_COUNTS.map((count) => (
                      <button
                        key={count}
                        type="button"
                        onClick={() => handleSetGroupSize(count)}
                        className={`rounded border px-2 py-1 font-mono text-[11px] tabular-readout transition-colors ${
                          session.participants.length === count
                            ? 'border-zinc-950 bg-zinc-950 text-white dark:border-white dark:bg-white dark:text-zinc-950'
                            : 'border-zinc-200/80 bg-zinc-50 text-zinc-700 hover:border-zinc-400 dark:border-zinc-800/80 dark:bg-[#09090B] dark:text-zinc-300'
                        }`}
                      >
                        {count}
                      </button>
                    ))}
                    <div className="ml-auto flex items-center gap-1">
                      <input
                        type="number"
                        min={1}
                        max={50}
                        value={customGroupSize}
                        onChange={(e) => setCustomGroupSize(e.target.value)}
                        aria-label="Custom number of people"
                        className="h-7 w-14 rounded border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#09090B] px-1.5 text-center font-mono text-[11px] tabular-readout outline-none"
                      />
                      <button
                        type="button"
                        onClick={() => handleSetGroupSize(Number(customGroupSize))}
                        className="inline-flex h-7 items-center rounded border border-zinc-200/80 dark:border-zinc-800/80 bg-zinc-50 dark:bg-[#09090B] px-2 font-mono text-[11px] font-medium text-zinc-700 hover:border-zinc-400 dark:text-zinc-300"
                      >
                        Set
                      </button>
                    </div>
                  </div>
                </div>

                <div>
                  <label className="block text-[11px] font-medium text-zinc-500 dark:text-zinc-400">
                    Who paid the bill upfront?
                  </label>
                  <select
                    value={session.payerId}
                    onChange={(e) => setSession((p) => ({ ...p, payerId: e.target.value }))}
                    className="mt-1 w-full rounded-md border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#09090B] px-2.5 py-1.5 text-xs text-zinc-950 dark:text-white outline-none"
                  >
                    {session.participants.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name || 'Unnamed'}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="space-y-1.5">
                  {session.participants.map((person) => (
                    <div
                      key={person.id}
                      className="flex items-center gap-1.5 rounded-md border border-zinc-200/80 dark:border-zinc-800/80 bg-zinc-50 dark:bg-[#09090B] px-2 py-1"
                    >
                      <input
                        type="text"
                        value={person.name}
                        onChange={(e) => handleRenamePerson(person.id, e.target.value)}
                        onBlur={(e) => {
                          if (!e.target.value.trim()) {
                            handleRenamePerson(person.id, person.id === 'p-1' ? 'Me' : 'Person');
                          }
                        }}
                        aria-label="Participant name"
                        className="min-w-0 flex-1 bg-transparent text-xs font-medium text-zinc-900 dark:text-zinc-100 outline-none"
                      />
                      {session.participants.length > 1 && (
                        <button
                          type="button"
                          onClick={() => handleRemovePerson(person.id)}
                          aria-label={`Remove ${person.name}`}
                          className="text-zinc-400 hover:text-red-500"
                        >
                          <X className="h-3.5 w-3.5" />
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            </InspectorSection>

            <InspectorSection title="Tax, Service, Tip & Currency">
              <div className="space-y-2.5">
                <div className="grid grid-cols-[1fr_92px] gap-1.5">
                  <input
                    value={session.title}
                    onChange={(e) => setSession((p) => ({ ...p, title: e.target.value }))}
                    placeholder="Bill Title"
                    className="rounded-md border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#09090B] px-2.5 py-1.5 text-xs outline-none"
                  />
                  <select
                    value={session.currency}
                    onChange={(e) =>
                      setSession((p) => ({ ...p, currency: e.target.value as CurrencyCode }))
                    }
                    className="rounded-md border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#09090B] px-2 py-1.5 font-mono text-xs outline-none"
                  >
                    {CURRENCIES.map((code) => (
                      <option key={code} value={code}>
                        {code}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <label className="block">
                    <span className="text-[11px] text-zinc-500 dark:text-zinc-400">Tax</span>
                    <input
                      type="number"
                      min="0"
                      step="any"
                      value={session.taxAmount}
                      onChange={(e) =>
                        setSession((p) => ({ ...p, taxAmount: Number(e.target.value) || 0 }))
                      }
                      className="mt-0.5 w-full rounded-md border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#09090B] px-2.5 py-1 font-mono text-xs tabular-readout outline-none"
                    />
                  </label>
                  <label className="block">
                    <span className="text-[11px] text-zinc-500 dark:text-zinc-400">Service Charge</span>
                    <input
                      type="number"
                      min="0"
                      step="any"
                      value={session.serviceAmount}
                      onChange={(e) =>
                        setSession((p) => ({ ...p, serviceAmount: Number(e.target.value) || 0 }))
                      }
                      className="mt-0.5 w-full rounded-md border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#09090B] px-2.5 py-1 font-mono text-xs tabular-readout outline-none"
                    />
                  </label>
                  <label className="block">
                    <span className="text-[11px] text-zinc-500 dark:text-zinc-400">Tip</span>
                    <input
                      type="number"
                      min="0"
                      step="any"
                      value={session.tipAmount}
                      onChange={(e) =>
                        setSession((p) => ({ ...p, tipAmount: Number(e.target.value) || 0 }))
                      }
                      className="mt-0.5 w-full rounded-md border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#09090B] px-2.5 py-1 font-mono text-xs tabular-readout outline-none"
                    />
                  </label>
                  <label className="block">
                    <span className="text-[11px] text-zinc-500 dark:text-zinc-400">Discount</span>
                    <input
                      type="number"
                      min="0"
                      step="any"
                      value={session.discountAmount}
                      onChange={(e) =>
                        setSession((p) => ({ ...p, discountAmount: Number(e.target.value) || 0 }))
                      }
                      className="mt-0.5 w-full rounded-md border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#09090B] px-2.5 py-1 font-mono text-xs tabular-readout outline-none"
                    />
                  </label>
                </div>

                <div className="flex items-center justify-between gap-2 pt-1">
                  <span className="text-[11px] text-zinc-500 dark:text-zinc-400">Extras split</span>
                  <SegmentedControl
                    value={session.extraSplitMode}
                    onChange={(mode) => setSession((p) => ({ ...p, extraSplitMode: mode }))}
                    size="sm"
                    ariaLabel="Tax and tip split mode"
                    options={EXTRA_MODE_OPTIONS}
                  />
                </div>
              </div>
            </InspectorSection>

            <InspectorSection title="Paste / Edit Raw Receipt Text" defaultOpen={false}>
              <div className="space-y-2">
                <textarea
                  rows={5}
                  value={rawOcrText}
                  onChange={(e) => setRawOcrText(e.target.value)}
                  placeholder="Paste receipt text lines (e.g. '2x Latte 10.00') and click Parse Text..."
                  className="w-full rounded-md border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#09090B] p-2 font-mono text-[11px] outline-none"
                />
                <button
                  type="button"
                  onClick={() => {
                    const parsed = applyParsedReceipt(rawOcrText);
                    flashStatus(`Parsed ${parsed.items.length} items from text.`);
                  }}
                  disabled={!rawOcrText.trim()}
                  className="inline-flex h-8 w-full items-center justify-center gap-1.5 rounded-md border border-zinc-200/80 dark:border-zinc-800/80 bg-zinc-50 dark:bg-[#09090B] text-xs font-medium text-zinc-800 hover:border-zinc-400 disabled:opacity-45 dark:text-zinc-200"
                >
                  <ScanText className="h-3.5 w-3.5" />
                  <span>Parse Text into Items</span>
                </button>
              </div>
            </InspectorSection>

            <InspectorSection title="Saved Bill Splits" badge={String(savedBills.length)} defaultOpen={false}>
              <div className="space-y-2">
                <button
                  type="button"
                  onClick={() => void handleSaveToVault()}
                  className="inline-flex h-8 w-full items-center justify-center gap-1.5 rounded-md bg-zinc-950 text-xs font-medium text-white hover:bg-zinc-800 dark:bg-white dark:text-zinc-950 dark:hover:bg-zinc-200"
                >
                  <Save className="h-3.5 w-3.5" />
                  <span>Save Current Split</span>
                </button>

                {savedBills.length === 0 ? (
                  <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
                    No saved splits yet. Saved bills stay strictly in IndexedDB.
                  </p>
                ) : (
                  <ul className="max-h-40 space-y-1.5 overflow-y-auto">
                    {savedBills.map((rec) => (
                      <li
                        key={rec.id}
                        className="flex items-center justify-between gap-2 rounded-md border border-zinc-200/80 dark:border-zinc-800/80 px-2.5 py-1.5 text-xs"
                      >
                        <button
                          type="button"
                          onClick={() => handleLoadSavedBill(rec)}
                          className="min-w-0 flex-1 truncate text-left font-medium text-zinc-800 hover:underline dark:text-zinc-200"
                        >
                          {rec.name}
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleDeleteSavedBill(rec.id)}
                          aria-label={`Delete ${rec.name}`}
                          className="text-zinc-400 hover:text-red-500"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </InspectorSection>
          </aside>

          <div className="space-y-4 min-w-0">
            <div className="no-print flex flex-wrap items-center justify-between gap-2 rounded-xl border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#111113] px-4 py-3">
              <div className="flex flex-wrap items-baseline gap-3">
                <div>
                  <span className="block font-mono text-[10px] uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
                    Grand Total
                  </span>
                  <span className="font-mono text-xl font-semibold tabular-readout text-zinc-950 dark:text-white">
                    {formatCurrency(settlementResult.grandTotal, session.currency)}
                  </span>
                </div>

                <span className="h-6 w-px bg-zinc-200/80 dark:bg-zinc-800/80" aria-hidden="true"></span>

                <div className="font-mono text-xs tabular-readout text-zinc-600 dark:text-zinc-400">
                  <span>Items: {formatCurrency(settlementResult.itemsTotal, session.currency)}</span>
                  <span className="mx-1.5">•</span>
                  <span>Extras: {formatCurrency(settlementResult.extrasTotal, session.currency)}</span>
                </div>

                {settlementResult.deltaFromScanned !== null && (
                  <span
                    className={`rounded-md border px-2 py-0.5 font-mono text-[11px] tabular-readout ${
                      Math.abs(settlementResult.deltaFromScanned) < 0.02
                        ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-400'
                        : 'border-amber-500/30 bg-amber-500/10 text-amber-700 dark:text-amber-300'
                    }`}
                  >
                    {Math.abs(settlementResult.deltaFromScanned) < 0.02
                      ? 'Matches Scanned Total ✓'
                      : `Diff vs Scanned: ${formatCurrency(settlementResult.deltaFromScanned, session.currency)}`}
                  </span>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => void handleCopySummary()}
                  className="inline-flex h-8 items-center gap-1.5 rounded-md bg-zinc-950 px-3 text-xs font-medium text-white hover:bg-zinc-800 dark:bg-white dark:text-zinc-950 dark:hover:bg-zinc-200"
                >
                  {copiedSummary ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                  <span>{copiedSummary ? 'Copied' : 'Copy Split'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => void handleExportPng()}
                  className="inline-flex h-8 items-center gap-1.5 rounded-md border border-zinc-200/80 dark:border-zinc-800/80 bg-zinc-50 dark:bg-[#09090B] px-2.5 text-xs font-medium text-zinc-700 hover:border-zinc-400 dark:text-zinc-300 dark:hover:border-zinc-600"
                >
                  <Download className="h-3.5 w-3.5" />
                  <span>PNG Card</span>
                </button>
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="inline-flex h-8 items-center gap-1.5 rounded-md border border-zinc-200/80 dark:border-zinc-800/80 bg-zinc-50 dark:bg-[#09090B] px-2.5 text-xs font-medium text-zinc-700 hover:border-zinc-400 dark:text-zinc-300 dark:hover:border-zinc-600"
                >
                  <Printer className="h-3.5 w-3.5" />
                  <span>Print</span>
                </button>
              </div>
            </div>

            <section className="rounded-xl border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#111113] p-4">
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="text-sm font-semibold tracking-tight text-zinc-950 dark:text-white">
                    Settlement Breakdown
                  </h2>
                  <p className="text-xs text-zinc-500 dark:text-zinc-400">
                    {payer ? `${payer.name} paid upfront — exact amounts each person owes` : 'Assign items below to compute shares'}
                  </p>
                </div>
                {settlementResult.unassignedItemsCount > 0 && (
                  <span className="rounded-md border border-amber-500/30 bg-amber-500/10 px-2.5 py-1 font-mono text-[11px] text-amber-700 dark:text-amber-300">
                    {settlementResult.unassignedItemsCount} unassigned ({formatCurrency(settlementResult.unassignedTotal, session.currency)})
                  </span>
                )}
              </div>

              <div className="grid gap-2.5 sm:grid-cols-2 xl:grid-cols-3">
                {settlementResult.settlements.map((s) => {
                  const isPayer = s.participant.id === session.payerId;
                  return (
                    <div
                      key={s.participant.id}
                      className={`rounded-lg border p-3.5 ${
                        isPayer
                          ? 'border-zinc-950/30 bg-zinc-50 dark:border-white/25 dark:bg-[#09090B]'
                          : 'border-zinc-200/80 bg-white dark:border-zinc-800/80 dark:bg-[#111113]'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <p className="text-sm font-semibold text-zinc-950 dark:text-white">
                            {s.participant.name}
                          </p>
                          <p className="font-mono text-[10px] text-zinc-500 dark:text-zinc-400">
                            {s.itemCount} {s.itemCount === 1 ? 'item' : 'items'} •{' '}
                            {formatCurrency(s.itemsSubtotal, session.currency)}
                          </p>
                        </div>
                        <span
                          className={`rounded px-1.5 py-0.5 font-mono text-[10px] font-medium ${
                            isPayer
                              ? 'bg-zinc-950 text-white dark:bg-white dark:text-zinc-950'
                              : 'border border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-400'
                          }`}
                        >
                          {isPayer ? 'Payer' : `Owes ${payer?.name || 'Payer'}`}
                        </span>
                      </div>

                      <div className="mt-3 flex items-baseline justify-between border-t border-zinc-200/80 dark:border-zinc-800/80 pt-2.5">
                        <span className="font-mono text-[10px] text-zinc-500 dark:text-zinc-400">
                          {isPayer ? 'Own Share' : 'Transfer Amount'}
                        </span>
                        <span className="font-mono text-base font-semibold tabular-readout text-zinc-950 dark:text-white">
                          {formatCurrency(isPayer ? s.netTotal : s.owesToPayer, session.currency)}
                        </span>
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>

            <section className="rounded-xl border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#111113] p-4">
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <FileText className="h-4 w-4 text-zinc-500" />
                  <h2 className="text-sm font-semibold tracking-tight text-zinc-950 dark:text-white">
                    Line Items
                  </h2>
                  <span className="rounded border border-zinc-200/80 dark:border-zinc-800/80 px-1.5 py-0.5 font-mono text-[10px] tabular-readout text-zinc-500">
                    {session.items.length}
                  </span>
                </div>

                <div className="no-print flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    onClick={handleAssignAllItemsToAll}
                    disabled={session.items.length === 0}
                    className="inline-flex h-7 items-center gap-1 rounded-md border border-zinc-200/80 dark:border-zinc-800/80 px-2.5 text-[11px] font-medium text-zinc-700 hover:border-zinc-400 disabled:opacity-45 dark:text-zinc-300"
                  >
                    <Users className="h-3 w-3" />
                    <span>Split All Equally</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleAddItem}
                    className="inline-flex h-7 items-center gap-1 rounded-md bg-zinc-950 px-2.5 text-[11px] font-medium text-white hover:bg-zinc-800 dark:bg-white dark:text-zinc-950 dark:hover:bg-zinc-200"
                  >
                    <Plus className="h-3 w-3" />
                    <span>Add Item</span>
                  </button>
                </div>
              </div>

              {session.items.length === 0 ? (
                <div className="workbench-canvas rounded-lg border border-dashed border-zinc-300 dark:border-zinc-700 p-6 text-center">
                  <p className="text-xs text-zinc-600 dark:text-zinc-400">
                    No line items yet. Click <span className="font-mono font-medium">Add Item</span> or scan a receipt photo.
                  </p>
                </div>
              ) : (
                <div className="space-y-2">
                  <div className="hidden sm:flex items-center gap-2 px-3 font-mono text-[10px] uppercase tracking-wider text-zinc-400 dark:text-zinc-500">
                    <span className="flex-1">Item</span>
                    <span className="w-14 text-center">Qty</span>
                    <span className="w-28 text-right">Line Total</span>
                    <span className="w-7" aria-hidden="true" />
                  </div>
                  {session.items.map((item) => {
                    const allIds = session.participants.map((p) => p.id);
                    const isAll = allIds.length > 0 && allIds.every((id) => item.assignedIds.includes(id));
                    const isUnassigned = item.assignedIds.length === 0;
                    const unitPrice = item.quantity > 1 && item.price > 0 ? item.price / item.quantity : null;

                    return (
                      <div
                        key={item.id}
                        className={`rounded-lg border p-3 transition-colors ${
                          isUnassigned
                            ? 'border-amber-500/40 bg-amber-500/5'
                            : 'border-zinc-200/80 bg-zinc-50/50 dark:border-zinc-800/80 dark:bg-[#09090B]/50'
                        }`}
                      >
                        <div className="flex flex-wrap items-center gap-2">
                          <input
                            type="text"
                            value={item.name}
                            onChange={(e) => handleUpdateItem(item.id, { name: e.target.value })}
                            aria-label="Item name"
                            className="min-w-[160px] flex-1 rounded-md border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#111113] px-2.5 py-1.5 text-xs font-medium text-zinc-950 dark:text-white outline-none focus:border-zinc-400"
                          />
                          <div className="flex items-center gap-1.5">
                            <input
                              type="number"
                              min="1"
                              value={item.quantity}
                              onChange={(e) =>
                                handleUpdateItem(item.id, {
                                  quantity: Math.max(1, Number(e.target.value) || 1),
                                })
                              }
                              title="Quantity"
                              aria-label="Item quantity"
                              className="w-14 rounded-md border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#111113] px-2 py-1.5 text-center font-mono text-xs tabular-readout outline-none"
                            />
                            <input
                              type="number"
                              min="0"
                              step="any"
                              value={item.price}
                              onChange={(e) =>
                                handleUpdateItem(item.id, {
                                  price: Math.max(0, Number(e.target.value) || 0),
                                })
                              }
                              title="Line total"
                              aria-label="Item line total"
                              className="w-28 rounded-md border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#111113] px-2.5 py-1.5 text-right font-mono text-xs tabular-readout outline-none"
                            />
                            <button
                              type="button"
                              onClick={() => handleDeleteItem(item.id)}
                              aria-label={`Remove ${item.name}`}
                              className="no-print inline-flex h-7 w-7 items-center justify-center rounded-md text-zinc-400 hover:bg-red-500/10 hover:text-red-600"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        </div>

                        <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
                          <span className="mr-1 font-mono text-[10px] uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
                            Split:
                          </span>
                          <button
                            type="button"
                            onClick={() => handleToggleAllItemPeople(item.id)}
                            className={`rounded border px-2 py-0.5 font-mono text-[11px] transition-colors ${
                              isAll
                                ? 'border-zinc-950 bg-zinc-950 text-white dark:border-white dark:bg-white dark:text-zinc-950'
                                : 'border-zinc-200/80 bg-white text-zinc-600 hover:border-zinc-400 dark:border-zinc-800/80 dark:bg-[#111113] dark:text-zinc-400'
                            }`}
                          >
                            All
                          </button>

                          {session.participants.map((person) => {
                            const selected = item.assignedIds.includes(person.id);
                            return (
                              <button
                                key={person.id}
                                type="button"
                                onClick={() => handleToggleItemPerson(item.id, person.id)}
                                className={`rounded border px-2 py-0.5 text-[11px] font-medium transition-colors ${
                                  selected
                                    ? 'border-zinc-950 bg-zinc-950 text-white dark:border-white dark:bg-white dark:text-zinc-950'
                                    : 'border-zinc-200/80 bg-white text-zinc-600 hover:border-zinc-400 dark:border-zinc-800/80 dark:bg-[#111113] dark:text-zinc-400'
                                }`}
                              >
                                {person.name}
                              </button>
                            );
                          })}

                          {unitPrice !== null && (
                            <span className="ml-auto font-mono text-[11px] tabular-readout text-zinc-500 dark:text-zinc-400">
                              {item.quantity} × {formatCurrency(unitPrice, session.currency)}
                            </span>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </section>
          </div>
        </div>
      )}
        </>
      )}
    </div>
  );
}
