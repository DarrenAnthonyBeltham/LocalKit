import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  Download,
  FileSpreadsheet,
  FileText,
  ImagePlus,
  Loader2,
  Lock,
  Plus,
  Receipt,
  Save,
  ScanText,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import OcrLanguageSelect from '../../components/ui/OcrLanguageSelect';
import {
  DropOverlay,
  EmptyWorkbench,
  InspectorSection,
} from '../../components/ui/StudioControls';
import { getProStatus, openProModal } from '../../lib/license';
import {
  prepareOcrCanvases,
  releaseOcrWorker,
  runSmartDualPassOcr,
} from '../../lib/ocr-engine';
import { deleteRecord, listRecords, saveRecord, type SavedRecord } from '../../lib/storage';
import { consumeHandoffPayloads, stageHandoffPayload } from '../../lib/transfer';
import { extractReceiptDate, parseReceiptText } from '../split-bills/receiptParser';
import { generateExpensePackCsvBlob } from './expenseCsv';
import {
  createSampleReceipts,
  inferMerchantFromFilename,
  processReceiptImage,
} from './imageLoader';
import {
  CURRENCIES,
  EXPENSE_CATEGORIES,
  FREE_RECEIPT_LIMIT,
  calculateCategoryTotals,
  createInitialExpensePack,
  formatCurrency,
  getTodayIso,
  normalizeExpensePack,
  type ExpenseCategory,
  type ExpensePackData,
  type ReceiptEntry,
} from './types';

const ACTIVE_DRAFT_ID = 'expense-active-draft';

function sanitizeFileSlug(raw: string): string {
  const cleaned = raw.trim().toLowerCase().replace(/[^a-z0-9_-]+/g, '-').replace(/^-+|-+$/g, '');
  return cleaned || 'expense-report-pack';
}

export default function ExpensePackWorkbench() {
  const [isPro, setIsPro] = useState(false);
  const [pack, setPack] = useState<ExpensePackData>(createInitialExpensePack);
  const [hydrated, setHydrated] = useState(false);
  const [savedPacks, setSavedPacks] = useState<SavedRecord[]>([]);
  const [packLabel, setPackLabel] = useState('');
  const [previewReceipt, setPreviewReceipt] = useState<ReceiptEntry | null>(null);
  const [isImporting, setIsImporting] = useState(false);
  const [isExportingPdf, setIsExportingPdf] = useState(false);
  const [scanningReceiptId, setScanningReceiptId] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState('');
  const [statusMessage, setStatusMessage] = useState('');

  const fileInputRef = useRef<HTMLInputElement | null>(null);

  function flashStatus(message: string) {
    setStatusMessage(message);
    window.setTimeout(() => {
      setStatusMessage((prev) => (prev === message ? '' : prev));
    }, 4500);
  }

  useEffect(() => {
    setIsPro(getProStatus().isPro);

    let cancelled = false;
    listRecords('expenses')
      .then(async (records) => {
        if (cancelled) return;
        const draft = records.find((rec) => rec.id === ACTIVE_DRAFT_ID);
        let initialPack = draft ? normalizeExpensePack(draft.payload) : createInitialExpensePack();
        setSavedPacks(records.filter((rec) => rec.id !== ACTIVE_DRAFT_ID));

        try {
          const handoffs = await consumeHandoffPayloads('receipt-to-expense');
          const incomingItems = handoffs.flatMap((h) => h.payload.items ?? []);
          if (!cancelled && incomingItems.length > 0) {
            const proActive = getProStatus().isPro;
            const slots = proActive
              ? incomingItems.length
              : Math.max(0, FREE_RECEIPT_LIMIT - initialPack.receipts.length);
            const accepted = incomingItems.slice(0, slots);
            if (accepted.length > 0) {
              const validCategories = new Set<string>(EXPENSE_CATEGORIES);
              const mapped: ReceiptEntry[] = accepted.map((item) => ({
                id: crypto.randomUUID(),
                date: item.date || getTodayIso(),
                merchant: item.merchant || 'Receipt',
                category: (validCategories.has(item.category) ? item.category : 'Other') as ExpenseCategory,
                amount: Number.isFinite(item.amount) ? item.amount : 0,
                notes: item.notes || '',
                fileName: item.fileName || 'receipt.jpg',
                imageDataUrl: item.imageDataUrl || '',
                imageWidth: item.imageWidth || 0,
                imageHeight: item.imageHeight || 0,
              }));
              initialPack = {
                ...initialPack,
                currency: accepted[0].currency || initialPack.currency,
                receipts: [...initialPack.receipts, ...mapped],
              };
              flashStatus(`Imported ${mapped.length} receipt(s) from Receipt & Warranty Vault.`);
            }
          }
        } catch {}

        if (!cancelled) {
          setPack(initialPack);
          setHydrated(true);
        }
      })
      .catch(() => {
        if (!cancelled) {
          setErrorMessage('Unable to read saved expense packs from IndexedDB.');
          setHydrated(true);
        }
      });

    const handleProChange = () => setIsPro(getProStatus().isPro);
    window.addEventListener('pro-status-changed', handleProChange);

    return () => {
      cancelled = true;
      window.removeEventListener('pro-status-changed', handleProChange);
      void releaseOcrWorker();
    };
  }, []);

  useEffect(() => {
    if (!hydrated) return;
    const handle = window.setTimeout(() => {
      saveRecord({
        id: ACTIVE_DRAFT_ID,
        category: 'expenses',
        name: pack.title.trim() || 'Active Expense Pack',
        updatedAt: new Date().toISOString(),
        payload: pack,
      }).catch(() => {});
    }, 250);
    return () => window.clearTimeout(handle);
  }, [pack, hydrated]);

  const totals = useMemo(() => calculateCategoryTotals(pack.receipts), [pack.receipts]);
  const atFreeLimit = !isPro && pack.receipts.length >= FREE_RECEIPT_LIMIT;

  async function handleIncomingFiles(files: File[]) {
    if (files.length === 0) return;
    setErrorMessage('');

    if (!isPro && pack.receipts.length >= FREE_RECEIPT_LIMIT) {
      setErrorMessage(
        `Free tier supports up to ${FREE_RECEIPT_LIMIT} receipts per pack. Unlock Pro for unlimited receipts.`
      );
      openProModal();
      return;
    }

    const availableSlots = isPro ? files.length : Math.max(0, FREE_RECEIPT_LIMIT - pack.receipts.length);
    const filesToProcess = files.slice(0, availableSlots);
    const truncatedByFreeTier = !isPro && files.length > availableSlots;

    setIsImporting(true);
    const added: ReceiptEntry[] = [];
    const errors: string[] = [];

    for (const file of filesToProcess) {
      try {
        const processed = await processReceiptImage(file);
        added.push({
          id: crypto.randomUUID(),
          date: getTodayIso(),
          merchant: inferMerchantFromFilename(file.name),
          category: 'Other',
          amount: 0,
          notes: '',
          fileName: file.name,
          imageDataUrl: processed.imageDataUrl,
          imageWidth: processed.imageWidth,
          imageHeight: processed.imageHeight,
        });
      } catch (err) {
        errors.push(err instanceof Error ? err.message : `Failed to process "${file.name}".`);
      }
    }

    if (added.length > 0) {
      setPack((prev) => ({
        ...prev,
        receipts: [...prev.receipts, ...added],
      }));
      flashStatus(`Added ${added.length} receipt ${added.length === 1 ? 'image' : 'images'}.`);
    }

    if (errors.length > 0) {
      setErrorMessage(errors[0]);
    } else if (truncatedByFreeTier) {
      setErrorMessage(
        `Added ${added.length} receipts up to the Free limit (${FREE_RECEIPT_LIMIT}). Unlock Pro for unlimited receipts.`
      );
      openProModal();
    }

    setIsImporting(false);
  }

  function handleAddBlankReceipt() {
    if (!isPro && pack.receipts.length >= FREE_RECEIPT_LIMIT) {
      setErrorMessage(
        `Free tier supports up to ${FREE_RECEIPT_LIMIT} receipts per pack. Unlock Pro for unlimited receipts.`
      );
      openProModal();
      return;
    }
    setErrorMessage('');
    const blank: ReceiptEntry = {
      id: crypto.randomUUID(),
      date: getTodayIso(),
      merchant: '',
      category: 'Other',
      amount: 0,
      notes: '',
      fileName: 'manual-entry',
      imageDataUrl: '',
      imageWidth: 0,
      imageHeight: 0,
    };
    setPack((prev) => ({
      ...prev,
      receipts: [...prev.receipts, blank],
    }));
  }

  function handleLoadSamplePack() {
    setErrorMessage('');
    const samples = createSampleReceipts();
    setPack({
      title: 'Q4 Zurich Client Visit',
      submitter: 'Lukas Meyer',
      currency: 'USD',
      notes: 'Rail transit, client kickoff meal, and staging infrastructure renewal.',
      receipts: samples,
    });
    flashStatus('Loaded sample expense pack with 3 generated receipt scans.');
  }

  function updateReceipt(id: string, patch: Partial<ReceiptEntry>) {
    setPack((prev) => ({
      ...prev,
      receipts: prev.receipts.map((item) => (item.id === id ? { ...item, ...patch } : item)),
    }));
  }

  async function handleScanReceiptOcr(receipt: ReceiptEntry) {
    if (!receipt.imageDataUrl || scanningReceiptId) return;
    setErrorMessage('');
    setScanningReceiptId(receipt.id);

    let colorCanvas: HTMLCanvasElement | null = null;
    let flatCanvas: HTMLCanvasElement | null = null;
    let sauvolaCanvas: HTMLCanvasElement | null = null;
    let previewUrl = '';
    let ocrPreviewUrl = '';

    try {
      const response = await fetch(receipt.imageDataUrl);
      const blob = await response.blob();
      const file = new File([blob], receipt.fileName || 'receipt.png', {
        type: blob.type || 'image/png',
      });
      const prepared = await prepareOcrCanvases(file, {
        autoCrop: true,
        autoDeskew: true,
      });
      colorCanvas = prepared.colorCanvas;
      flatCanvas = prepared.flatCanvas;
      sauvolaCanvas = prepared.sauvolaCanvas;
      previewUrl = prepared.previewUrl;
      ocrPreviewUrl = prepared.ocrPreviewUrl;

      const ocrResult = await runSmartDualPassOcr(
        prepared.flatCanvas,
        prepared.sauvolaCanvas,
        prepared.deskewDeg,
        undefined,
        prepared.colorCanvas,
        'receipt'
      );
      const parsed = parseReceiptText(ocrResult.text);
      const extractedDate = extractReceiptDate(ocrResult.text);
      const itemsSum = parsed.items.reduce((sum, item) => sum + item.price, 0);
      const detectedAmount = parsed.total ?? parsed.subtotal ?? (itemsSum > 0 ? itemsSum : null);

      const patch: Partial<ReceiptEntry> = {};
      if (parsed.title && parsed.title !== 'Scanned Receipt') {
        patch.merchant = parsed.title;
      }
      if (detectedAmount !== null && detectedAmount > 0) {
        patch.amount = detectedAmount;
      }
      if (extractedDate) {
        patch.date = extractedDate;
      }

      if (Object.keys(patch).length > 0) {
        setPack((prev) => {
          const shouldSyncCurrency =
            Boolean(parsed.currency) &&
            (prev.receipts.length <= 1 ||
              prev.receipts.every((r) => r.id === receipt.id || r.amount === 0));
          return {
            ...prev,
            currency: shouldSyncCurrency ? parsed.currency : prev.currency,
            receipts: prev.receipts.map((item) =>
              item.id === receipt.id ? { ...item, ...patch } : item
            ),
          };
        });
        flashStatus(
          `OCR extracted fields (${Math.round(ocrResult.confidence)}% confidence, ${ocrResult.usedPass}).`
        );
      } else {
        setErrorMessage(
          `OCR finished (${Math.round(ocrResult.confidence)}% confidence) but could not detect a clear merchant or total. Please edit manually.`
        );
      }
    } catch {
      setErrorMessage('Failed to run local OCR on this receipt image.');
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
      if (previewUrl) URL.revokeObjectURL(previewUrl);
      if (ocrPreviewUrl) URL.revokeObjectURL(ocrPreviewUrl);
      setScanningReceiptId(null);
    }
  }

  function removeReceipt(id: string) {
    setPack((prev) => ({
      ...prev,
      receipts: prev.receipts.filter((item) => item.id !== id),
    }));
    if (previewReceipt?.id === id) {
      setPreviewReceipt(null);
    }
  }

  async function handleSavePack() {
    setErrorMessage('');
    const name =
      packLabel.trim() ||
      `${pack.title.trim() || 'Expense Pack'} (${formatCurrency(totals.grandTotal, pack.currency)})`;
    try {
      await saveRecord({
        id: `exp-pack-${crypto.randomUUID()}`,
        category: 'expenses',
        name,
        updatedAt: new Date().toISOString(),
        payload: pack,
      });
      const records = await listRecords('expenses');
      setSavedPacks(records.filter((rec) => rec.id !== ACTIVE_DRAFT_ID));
      setPackLabel('');
      flashStatus(`Saved "${name}" to IndexedDB.`);
    } catch {
      setErrorMessage('Failed to save expense pack to IndexedDB.');
    }
  }

  async function handleDeleteSavedPack(id: string) {
    setErrorMessage('');
    try {
      await deleteRecord(id);
      const records = await listRecords('expenses');
      setSavedPacks(records.filter((rec) => rec.id !== ACTIVE_DRAFT_ID));
    } catch {
      setErrorMessage('Failed to delete saved expense pack.');
    }
  }

  async function handleExportPdf() {
    if (isExportingPdf) return;
    if (pack.receipts.length === 0) {
      setErrorMessage('Add at least one receipt before exporting a PDF pack.');
      return;
    }
    setErrorMessage('');
    setIsExportingPdf(true);
    let url = '';
    try {
      const { generateExpensePackPdfBlob } = await import('./expensePdf');
      const blob = await generateExpensePackPdfBlob(pack);
      url = URL.createObjectURL(blob);
      const anchor = document.createElement('a');
      anchor.href = url;
      anchor.download = `${sanitizeFileSlug(pack.title)}.pdf`;
      document.body.appendChild(anchor);
      anchor.click();
      document.body.removeChild(anchor);
      const toRevoke = url;
      url = '';
      window.setTimeout(() => URL.revokeObjectURL(toRevoke), 1000);
      flashStatus(`Exported combined Receipt PDF (${pack.receipts.length + 1}+ pages).`);
    } catch (err) {
      if (url) URL.revokeObjectURL(url);
      setErrorMessage(
        err instanceof Error ? `PDF export failed: ${err.message}` : 'Failed to build receipt PDF.'
      );
    } finally {
      setIsExportingPdf(false);
    }
  }

  async function handleSendToBudget() {
    if (pack.receipts.length === 0) {
      setErrorMessage('Add at least one receipt before sending to Budget Tracker.');
      return;
    }
    try {
      await stageHandoffPayload(
        'expense-to-budget',
        'budget-tracker',
        {
          currency: pack.currency,
          items: pack.receipts.map((r) => ({
            date: r.date || getTodayIso(),
            category: r.category,
            amount: r.amount,
            note: [r.merchant, r.notes].filter(Boolean).join(' — '),
          })),
        },
        'expense-pack'
      );
      window.location.href = '/tools/budget-tracker';
    } catch {
      setErrorMessage('Could not stage expense handoff to Budget Tracker.');
    }
  }

  function handleExportCsv() {
    if (pack.receipts.length === 0) {
      setErrorMessage('Add at least one receipt before exporting CSV totals.');
      return;
    }
    setErrorMessage('');
    const blob = generateExpensePackCsvBlob(pack);
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = `${sanitizeFileSlug(pack.title)}-totals.csv`;
    document.body.appendChild(anchor);
    anchor.click();
    document.body.removeChild(anchor);
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    flashStatus('Exported CSV totals sheet.');
  }

  const inputClass =
    'w-full rounded-md border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#09090B] px-2.5 py-1.5 text-xs text-zinc-950 dark:text-zinc-100 outline-none focus:border-zinc-400 dark:focus:border-zinc-600';

  return (
    <div className="flex flex-col gap-4 lg:flex-row lg:items-start">
      <DropOverlay
        onDropFiles={(files) => {
          void handleIncomingFiles(files);
        }}
        title="Drop receipt images into Expense Pack"
        subtitle="JPG, PNG, WebP, or AVIF • Decoded locally in your browser"
        acceptLabel="Local Canvas decoding • 0B uploaded"
      />

      <input
        ref={fileInputRef}
        type="file"
        accept="image/*"
        multiple
        className="hidden"
        onChange={(e) => {
          const files = e.target.files ? Array.from(e.target.files) : [];
          e.target.value = '';
          void handleIncomingFiles(files);
        }}
      />

      <aside className="w-full shrink-0 overflow-hidden rounded-xl border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#111113] lg:sticky lg:top-16 lg:max-h-[calc(100dvh-5.5rem)] lg:w-[370px] lg:overflow-y-auto xl:w-[390px]">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-zinc-200/80 dark:border-zinc-800/80 bg-zinc-50/80 dark:bg-zinc-900/50 px-4 py-2.5">
          <div className="flex items-center gap-2">
            <span className="font-mono text-[11px] font-semibold uppercase tracking-wider text-zinc-600 dark:text-zinc-400">
              Pack Summary
            </span>
            <span className="rounded border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#09090B] px-1.5 py-0.5 font-mono text-[10px] tabular-readout text-zinc-600 dark:text-zinc-400">
              {isPro
                ? `${pack.receipts.length} • Pro`
                : `${pack.receipts.length}/${FREE_RECEIPT_LIMIT} Free`}
            </span>
          </div>
          <button
            type="button"
            onClick={handleLoadSamplePack}
            className="inline-flex h-7 items-center gap-1 rounded-md border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#111113] px-2 text-[11px] font-medium text-zinc-700 transition-colors hover:border-zinc-300 hover:text-zinc-950 dark:text-zinc-300 dark:hover:border-zinc-700 dark:hover:text-white"
          >
            <Sparkles className="h-3 w-3" /> Load Sample
          </button>
        </div>

        {(errorMessage || statusMessage) && (
          <div className="space-y-2 border-b border-zinc-200/80 dark:border-zinc-800/80 px-4 py-2.5">
            {errorMessage && (
              <div
                role="alert"
                className="flex items-start justify-between gap-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-300"
              >
                <div className="flex items-start gap-2">
                  <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                  <span>{errorMessage}</span>
                </div>
                <button
                  type="button"
                  onClick={() => setErrorMessage('')}
                  aria-label="Dismiss error"
                  className="text-red-500 hover:text-red-700 dark:hover:text-red-200"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
            )}
            {statusMessage && (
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
            )}
          </div>
        )}

        <InspectorSection title="Report Metadata" defaultOpen>
          <div className="space-y-2.5">
            <div>
              <label className="text-[11px] font-medium text-zinc-500 dark:text-zinc-400">
                Report Title
              </label>
              <input
                value={pack.title}
                placeholder="e.g. Q4 Client Travel & Expenses"
                onChange={(e) => setPack((prev) => ({ ...prev, title: e.target.value }))}
                className={`${inputClass} mt-1`}
              />
            </div>

            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="text-[11px] font-medium text-zinc-500 dark:text-zinc-400">
                  Submitter
                </label>
                <input
                  value={pack.submitter}
                  placeholder="Your Name"
                  onChange={(e) => setPack((prev) => ({ ...prev, submitter: e.target.value }))}
                  className={`${inputClass} mt-1`}
                />
              </div>
              <div>
                <label className="text-[11px] font-medium text-zinc-500 dark:text-zinc-400">
                  Currency
                </label>
                <select
                  value={pack.currency}
                  onChange={(e) => setPack((prev) => ({ ...prev, currency: e.target.value }))}
                  className={`${inputClass} mt-1 font-mono`}
                >
                  {Object.keys(CURRENCIES).map((c) => (
                    <option key={c} value={c}>
                      {c} ({CURRENCIES[c].trim()})
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div>
              <label className="text-[11px] font-medium text-zinc-500 dark:text-zinc-400">
                Cover Notes
              </label>
              <textarea
                rows={2}
                value={pack.notes}
                placeholder="Project code, approval notes, reimbursement instructions..."
                onChange={(e) => setPack((prev) => ({ ...prev, notes: e.target.value }))}
                className={`${inputClass} mt-1`}
              />
            </div>
          </div>
        </InspectorSection>

        <InspectorSection
          title="Live Category Totals"
          badge={formatCurrency(totals.grandTotal, pack.currency)}
          defaultOpen
        >
          <div className="space-y-2.5">
            <div className="rounded-lg border border-zinc-200/80 dark:border-zinc-800/80 bg-zinc-50/70 dark:bg-zinc-900/50 p-3">
              <div className="flex items-center justify-between">
                <span className="font-mono text-[10px] uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
                  Grand Total
                </span>
                <span className="font-mono text-[10px] tabular-readout text-zinc-500 dark:text-zinc-400">
                  {pack.receipts.length} {pack.receipts.length === 1 ? 'receipt' : 'receipts'}
                </span>
              </div>
              <p className="mt-1 font-mono text-xl font-bold tabular-readout text-zinc-950 dark:text-white">
                {formatCurrency(totals.grandTotal, pack.currency)}
              </p>
            </div>

            {totals.rows.length === 0 ? (
              <p className="text-xs text-zinc-500 dark:text-zinc-400">
                Category totals update live as you add receipts and amounts.
              </p>
            ) : (
              <div className="space-y-2">
                {totals.rows.map((row) => (
                  <div key={row.category} className="space-y-1">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-medium text-zinc-800 dark:text-zinc-200">
                        {row.category}
                        <span className="ml-1.5 font-mono text-[10px] text-zinc-400">
                          ({row.count})
                        </span>
                      </span>
                      <span className="font-mono font-semibold tabular-readout text-zinc-950 dark:text-white">
                        {formatCurrency(row.total, pack.currency)}
                      </span>
                    </div>
                    <div className="h-1.5 w-full overflow-hidden rounded-full bg-zinc-100 dark:bg-zinc-800">
                      <div
                        style={{ width: `${Math.max(4, row.sharePercent)}%` }}
                        className="h-full rounded-full bg-zinc-950 transition-all dark:bg-white"
                      />
                    </div>
                  </div>
                ))}
              </div>
            )}

            {!isPro && (
              <div className="flex items-center justify-between gap-2 rounded-lg border border-zinc-200/80 dark:border-zinc-800/80 bg-zinc-50/70 dark:bg-zinc-900/40 px-3 py-2 text-xs">
                <span className="text-zinc-600 dark:text-zinc-400">
                  Free: up to {FREE_RECEIPT_LIMIT} receipts
                </span>
                <button
                  type="button"
                  onClick={openProModal}
                  className="inline-flex shrink-0 items-center gap-1 rounded bg-zinc-950 px-2 py-0.5 text-[11px] font-medium text-white dark:bg-white dark:text-zinc-950"
                >
                  <Lock className="h-2.5 w-2.5" /> Unlimited
                </button>
              </div>
            )}
          </div>
        </InspectorSection>

        <InspectorSection
          title="Saved Expense Packs"
          badge={String(savedPacks.length)}
          defaultOpen={savedPacks.length > 0}
        >
          <div className="space-y-2.5">
            <div className="flex gap-1.5">
              <input
                value={packLabel}
                placeholder="Pack name (optional)"
                onChange={(e) => setPackLabel(e.target.value)}
                className={inputClass}
              />
              <button
                type="button"
                onClick={handleSavePack}
                className="inline-flex h-8 shrink-0 items-center gap-1 rounded-md border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#09090B] px-2.5 text-xs font-medium text-zinc-800 transition-colors hover:border-zinc-300 hover:text-zinc-950 dark:text-zinc-200 dark:hover:border-zinc-700 dark:hover:text-white"
              >
                <Save className="h-3.5 w-3.5" /> Save
              </button>
            </div>

            {savedPacks.length === 0 ? (
              <p className="text-xs text-zinc-500 dark:text-zinc-400">
                Active pack auto-saves locally. Save named packs to IndexedDB for multi-trip filing.
              </p>
            ) : (
              <div className="space-y-1.5">
                {savedPacks.map((rec) => (
                  <div
                    key={rec.id}
                    className="flex items-center justify-between gap-2 rounded-md border border-zinc-200/80 dark:border-zinc-800/80 bg-zinc-50/70 dark:bg-zinc-900/50 px-2.5 py-1.5 text-xs"
                  >
                    <button
                      type="button"
                      onClick={() => {
                        setPack(normalizeExpensePack(rec.payload));
                        flashStatus(`Loaded "${rec.name}".`);
                      }}
                      className="truncate text-left font-medium text-zinc-900 hover:underline dark:text-zinc-100"
                    >
                      {rec.name}
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDeleteSavedPack(rec.id)}
                      aria-label={`Delete ${rec.name}`}
                      className="shrink-0 text-[11px] text-zinc-400 hover:text-red-600 dark:hover:text-red-400"
                    >
                      Delete
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </InspectorSection>
      </aside>

      <section className="min-w-0 flex-1 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2.5 rounded-xl border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#111113] px-3.5 py-2.5">
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              disabled={isImporting}
              onClick={() => {
                if (atFreeLimit) {
                  openProModal();
                  return;
                }
                fileInputRef.current?.click();
              }}
              className="inline-flex h-8 items-center gap-1.5 rounded-md border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#09090B] px-2.5 text-xs font-medium text-zinc-800 transition-colors hover:border-zinc-300 hover:text-zinc-950 disabled:opacity-50 dark:text-zinc-200 dark:hover:border-zinc-700 dark:hover:text-white"
            >
              {isImporting ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : atFreeLimit ? (
                <Lock className="h-3.5 w-3.5" />
              ) : (
                <ImagePlus className="h-3.5 w-3.5" />
              )}
              <span>Add Receipt Images</span>
            </button>

            <button
              type="button"
              onClick={handleAddBlankReceipt}
              className="inline-flex h-8 items-center gap-1.5 rounded-md border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#09090B] px-2.5 text-xs font-medium text-zinc-700 transition-colors hover:border-zinc-300 hover:text-zinc-950 dark:text-zinc-300 dark:hover:border-zinc-700 dark:hover:text-white"
            >
              {atFreeLimit ? <Lock className="h-3.5 w-3.5" /> : <Plus className="h-3.5 w-3.5" />}
              <span>Manual Row</span>
            </button>

            <OcrLanguageSelect />
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              disabled={pack.receipts.length === 0}
              onClick={() => void handleSendToBudget()}
              className="inline-flex h-8 items-center gap-1.5 rounded-md border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#111113] px-2.5 text-xs font-medium text-zinc-700 transition-colors hover:border-zinc-300 hover:text-zinc-950 disabled:opacity-45 dark:text-zinc-300 dark:hover:border-zinc-700 dark:hover:text-white"
            >
              <span>Send to Budget</span>
            </button>

            <button
              type="button"
              disabled={pack.receipts.length === 0}
              onClick={handleExportCsv}
              className="inline-flex h-8 items-center gap-1.5 rounded-md border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#111113] px-2.5 text-xs font-medium text-zinc-700 transition-colors hover:border-zinc-300 hover:text-zinc-950 disabled:opacity-45 dark:text-zinc-300 dark:hover:border-zinc-700 dark:hover:text-white"
            >
              <FileSpreadsheet className="h-3.5 w-3.5" /> CSV Totals
            </button>

            <button
              type="button"
              disabled={isExportingPdf || pack.receipts.length === 0}
              onClick={handleExportPdf}
              className="inline-flex h-8 items-center gap-1.5 rounded-md bg-zinc-950 px-3 text-xs font-medium text-white transition-colors hover:bg-zinc-800 disabled:opacity-45 dark:bg-white dark:text-zinc-950 dark:hover:bg-zinc-200"
            >
              {isExportingPdf ? (
                <>
                  <Loader2 className="h-3.5 w-3.5 animate-spin" /> Building PDF...
                </>
              ) : (
                <>
                  <Download className="h-3.5 w-3.5" /> Export Receipt PDF
                </>
              )}
            </button>
          </div>
        </div>

        {pack.receipts.length === 0 ? (
          <EmptyWorkbench
            icon={<Receipt className="h-5 w-5" />}
            title="Drop receipt photos to compile your Expense Pack"
            description="Drag & drop JPG, PNG, WebP, or AVIF receipt scans anywhere in this window. Enter merchant, date, category, and amount, then export a combined cover + receipt PDF and CSV totals sheet."
            primaryActionLabel="Upload Receipt Images"
            onPrimaryAction={() => fileInputRef.current?.click()}
            sampleActionLabel="Load Sample Pack"
            onLoadSample={handleLoadSamplePack}
            accept="image/*"
            multiple
            onFilesSelected={(files) => {
              void handleIncomingFiles(files);
            }}
            hint={`Free up to ${FREE_RECEIPT_LIMIT} receipts per pack • Pro unlocks unlimited receipts`}
          />
        ) : (
          <div className="space-y-2.5">
            {pack.receipts.map((receipt, index) => (
              <div
                key={receipt.id}
                className="flex flex-col gap-3 rounded-xl border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#111113] p-3.5 sm:flex-row sm:items-start"
              >
                <div className="flex shrink-0 items-center gap-3 sm:flex-col sm:items-start">
                  {receipt.imageDataUrl ? (
                    <button
                      type="button"
                      onClick={() => setPreviewReceipt(receipt)}
                      title="Inspect full receipt image"
                      className="group relative h-20 w-16 overflow-hidden rounded-lg border border-zinc-200/80 dark:border-zinc-800/80 bg-zinc-50 dark:bg-[#09090B]"
                    >
                      <img
                        src={receipt.imageDataUrl}
                        alt={receipt.merchant || `Receipt ${index + 1}`}
                        className="h-full w-full object-cover transition-transform group-hover:scale-105"
                      />
                    </button>
                  ) : (
                    <div className="flex h-20 w-16 flex-col items-center justify-center rounded-lg border border-dashed border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-[#09090B] text-zinc-400">
                      <FileText className="h-4 w-4" />
                      <span className="mt-1 font-mono text-[9px] uppercase">No Scan</span>
                    </div>
                  )}

                  <span className="rounded border border-zinc-200/80 dark:border-zinc-800/80 bg-zinc-50 dark:bg-[#09090B] px-1.5 py-0.5 font-mono text-[10px] tabular-readout text-zinc-500 dark:text-zinc-400">
                    #{String(index + 1).padStart(2, '0')}
                  </span>
                </div>

                <div className="min-w-0 flex-1 space-y-2.5">
                  <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
                    <div>
                      <label className="text-[11px] font-medium text-zinc-500 dark:text-zinc-400">
                        Date
                      </label>
                      <input
                        type="date"
                        value={receipt.date}
                        onChange={(e) => updateReceipt(receipt.id, { date: e.target.value })}
                        className={`${inputClass} mt-1 font-mono tabular-readout`}
                      />
                    </div>

                    <div>
                      <label className="text-[11px] font-medium text-zinc-500 dark:text-zinc-400">
                        Merchant
                      </label>
                      <input
                        value={receipt.merchant}
                        placeholder="Merchant / Vendor"
                        onChange={(e) => updateReceipt(receipt.id, { merchant: e.target.value })}
                        className={`${inputClass} mt-1`}
                      />
                    </div>

                    <div>
                      <label className="text-[11px] font-medium text-zinc-500 dark:text-zinc-400">
                        Category
                      </label>
                      <select
                        value={receipt.category}
                        onChange={(e) =>
                          updateReceipt(receipt.id, { category: e.target.value as ExpenseCategory })
                        }
                        className={`${inputClass} mt-1`}
                      >
                        {EXPENSE_CATEGORIES.map((cat) => (
                          <option key={cat} value={cat}>
                            {cat}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div>
                      <label className="text-[11px] font-medium text-zinc-500 dark:text-zinc-400">
                        Amount ({pack.currency})
                      </label>
                      <input
                        type="number"
                        min="0"
                        step="any"
                        value={receipt.amount}
                        onChange={(e) =>
                          updateReceipt(receipt.id, {
                            amount: Math.max(0, Number(e.target.value) || 0),
                          })
                        }
                        className={`${inputClass} mt-1 text-right font-mono tabular-readout`}
                      />
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <input
                      value={receipt.notes}
                      placeholder="Optional memo or business purpose..."
                      onChange={(e) => updateReceipt(receipt.id, { notes: e.target.value })}
                      className={`${inputClass} flex-1`}
                    />

                    <div className="flex items-center gap-2">
                      {receipt.imageDataUrl && (
                        <button
                          type="button"
                          disabled={scanningReceiptId !== null}
                          onClick={() => void handleScanReceiptOcr(receipt)}
                          className="inline-flex h-7 items-center gap-1 rounded-md border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#09090B] px-2 text-[11px] font-medium text-zinc-700 transition-colors hover:border-zinc-400 hover:text-zinc-950 disabled:opacity-45 dark:text-zinc-300 dark:hover:border-zinc-600 dark:hover:text-white"
                        >
                          {scanningReceiptId === receipt.id ? (
                            <>
                              <Loader2 className="h-3 w-3 animate-spin" />
                              <span>Scanning...</span>
                            </>
                          ) : (
                            <>
                              <ScanText className="h-3 w-3" />
                              <span>Scan OCR</span>
                            </>
                          )}
                        </button>
                      )}
                      <span className="font-mono text-xs font-semibold tabular-readout text-zinc-950 dark:text-white">
                        {formatCurrency(receipt.amount, pack.currency)}
                      </span>
                      <button
                        type="button"
                        onClick={() => removeReceipt(receipt.id)}
                        aria-label={`Remove receipt ${index + 1}`}
                        className="flex h-7 w-7 items-center justify-center rounded text-zinc-400 hover:bg-red-500/10 hover:text-red-600 dark:hover:text-red-400"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {previewReceipt && previewReceipt.imageDataUrl && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Receipt preview"
          onClick={() => setPreviewReceipt(null)}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-xs"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="flex max-h-[90vh] w-full max-w-2xl flex-col overflow-hidden rounded-xl border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#111113] shadow-2xl"
          >
            <div className="flex items-center justify-between border-b border-zinc-200/80 dark:border-zinc-800/80 px-4 py-2.5">
              <div className="min-w-0">
                <p className="truncate text-xs font-semibold text-zinc-950 dark:text-white">
                  {previewReceipt.merchant || previewReceipt.fileName}
                </p>
                <p className="font-mono text-[11px] tabular-readout text-zinc-500 dark:text-zinc-400">
                  {previewReceipt.date} • {previewReceipt.category} •{' '}
                  {formatCurrency(previewReceipt.amount, pack.currency)}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setPreviewReceipt(null)}
                aria-label="Close receipt preview"
                className="flex h-7 w-7 items-center justify-center rounded-md border border-zinc-200/80 dark:border-zinc-800/80 text-zinc-500 hover:text-zinc-950 dark:text-zinc-400 dark:hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="overflow-auto bg-zinc-100 p-4 text-center dark:bg-zinc-950">
              <img
                src={previewReceipt.imageDataUrl}
                alt={previewReceipt.merchant || 'Receipt scan'}
                className="mx-auto max-h-[72vh] rounded border border-zinc-200 dark:border-zinc-800 object-contain"
              />
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
