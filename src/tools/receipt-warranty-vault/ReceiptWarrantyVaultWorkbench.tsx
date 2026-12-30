import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Archive,
  CalendarPlus,
  Camera,
  Download,
  Lock,
  Plus,
  ScanText,
  Search,
  Send,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import OcrLanguageSelect from '../../components/ui/OcrLanguageSelect';
import { DropOverlay } from '../../components/ui/StudioControls';
import { GLOBAL_CURRENCIES, formatCurrencyAmount } from '../../lib/currencies';
import { downloadIcs } from '../../lib/ics';
import { getProStatus, openProModal } from '../../lib/license';
import {
  prepareOcrCanvases,
  releaseOcrWorker,
  runSmartDualPassOcr,
} from '../../lib/ocr-engine';
import {
  deleteRecord,
  listRecords,
  saveRecord,
  type SavedRecord,
} from '../../lib/storage';
import { stageHandoffPayload } from '../../lib/transfer';
import { processReceiptImage } from '../expense-pack/imageLoader';
import { extractReceiptDate, parseReceiptText } from '../split-bills/receiptParser';
import {
  VAULT_CATEGORIES,
  addMonthsLocalIso,
  buildReceiptImagesZip,
  buildReceiptsCsv,
  buildWarrantyIcsEvents,
  createSampleVaultReceipt,
  getTodayLocalIso,
  getWarrantyStatus,
  type ReceiptVaultCategory,
  type VaultReceiptRecord,
} from './vaultEngine';

const FREE_RECEIPT_LIMIT = 5;

function downloadBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export default function ReceiptWarrantyVaultWorkbench() {
  const [records, setRecords] = useState<VaultReceiptRecord[]>([]);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [query, setQuery] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<'all' | ReceiptVaultCategory>('all');
  const [isPro, setIsPro] = useState(false);
  const [todayIso] = useState(() => getTodayLocalIso());
  const [previewItem, setPreviewItem] = useState<VaultReceiptRecord | null>(null);

  const [merchant, setMerchant] = useState('');
  const [purchaseDate, setPurchaseDate] = useState(() => getTodayLocalIso());
  const [total, setTotal] = useState('');
  const [currency, setCurrency] = useState('USD');
  const [category, setCategory] = useState<ReceiptVaultCategory>('Electronics');
  const [paymentMethod, setPaymentMethod] = useState('');
  const [warrantyMonths, setWarrantyMonths] = useState('12');
  const [expiryDate, setExpiryDate] = useState(() => addMonthsLocalIso(getTodayLocalIso(), 12));
  const [serialModel, setSerialModel] = useState('');
  const [notes, setNotes] = useState('');
  const [imageDataUrl, setImageDataUrl] = useState('');
  const [imageWidth, setImageWidth] = useState(0);
  const [imageHeight, setImageHeight] = useState(0);
  const [fileName, setFileName] = useState('');

  const [ocrEngine, setOcrEngine] = useState('');
  const [ocrConfidence, setOcrConfidence] = useState<number | null>(null);
  const [ocrPass, setOcrPass] = useState('');
  const [ocrBusy, setOcrBusy] = useState(false);
  const [rescanningId, setRescanningId] = useState<string | null>(null);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const loadAll = useCallback(async () => {
    try {
      const saved = await listRecords('receipts');
      const items = saved
        .map((r) => r.payload as VaultReceiptRecord)
        .filter((x) => x && typeof x.id === 'string' && typeof x.merchant === 'string');
      setRecords(items);
    } catch {
      setError('Could not read saved receipts from local IndexedDB.');
    }
  }, []);

  useEffect(() => {
    setIsPro(getProStatus().isPro);
    void loadAll();
    const onPro = () => setIsPro(getProStatus().isPro);
    window.addEventListener('pro-status-changed', onPro);
    return () => {
      window.removeEventListener('pro-status-changed', onPro);
      void releaseOcrWorker();
    };
  }, [loadAll]);

  function handleDateOrWarrantyChange(nextDate: string, nextMonths: string) {
    setPurchaseDate(nextDate);
    setWarrantyMonths(nextMonths);
    const m = Math.max(0, Math.trunc(Number(nextMonths) || 0));
    setExpiryDate(m > 0 ? addMonthsLocalIso(nextDate, m) : '');
  }

  async function ingestPhoto(file: File, runOcr: boolean) {
    setError('');
    setNotice('');
    try {
      const processed = await processReceiptImage(file);
      setImageDataUrl(processed.imageDataUrl);
      setImageWidth(processed.imageWidth);
      setImageHeight(processed.imageHeight);
      setFileName(file.name);
      if (!merchant.trim()) {
        setMerchant(file.name.replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' ').slice(0, 40));
      }

      if (runOcr) {
        setOcrBusy(true);
        let colorCanvas: HTMLCanvasElement | null = null;
        let flatCanvas: HTMLCanvasElement | null = null;
        let sauvolaCanvas: HTMLCanvasElement | null = null;
        let previewUrl = '';
        let ocrPreviewUrl = '';
        try {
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
          const detectedDate = extractReceiptDate(ocrResult.text);
          const itemsSum = parsed.items.reduce((sum, item) => sum + item.price, 0);
          const detectedAmount = parsed.total ?? parsed.subtotal ?? (itemsSum > 0 ? itemsSum : null);

          if (parsed.title && parsed.title !== 'Scanned Receipt') {
            setMerchant(parsed.title);
          }
          if (detectedAmount !== null && detectedAmount > 0) {
            setTotal(String(detectedAmount));
          }
          if (parsed.currency) setCurrency(parsed.currency);
          if (detectedDate) {
            setPurchaseDate(detectedDate);
            const m = Math.max(0, Math.trunc(Number(warrantyMonths) || 0));
            if (m > 0) setExpiryDate(addMonthsLocalIso(detectedDate, m));
          }
          setOcrEngine(ocrResult.engine ?? 'tesseract');
          setOcrConfidence(Math.round(ocrResult.confidence));
          setOcrPass(ocrResult.usedPass);
          setNotice(
            `OCR auto-filled detected fields (${Math.round(ocrResult.confidence)}% confidence, ${ocrResult.engine ?? 'tesseract'}/${ocrResult.usedPass}) — review before saving.`
          );
        } catch {
          setNotice('Photo attached. Local OCR could not parse text; fill fields manually.');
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
          setOcrBusy(false);
        }
      } else {
        setNotice(`Attached compressed photo (${processed.imageWidth}×${processed.imageHeight} px).`);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not decode receipt image.');
    }
  }

  async function handleSaveReceipt() {
    if (!merchant.trim()) {
      setError('Enter a merchant name before saving.');
      return;
    }
    if (!isPro && records.length >= FREE_RECEIPT_LIMIT) {
      openProModal();
      return;
    }
    setError('');
    const item: VaultReceiptRecord = {
      id: `rcpt-${Date.now()}`,
      merchant: merchant.trim(),
      purchaseDate,
      total: Math.max(0, Number(total) || 0),
      currency,
      category,
      paymentMethod: paymentMethod.trim(),
      warrantyMonths: Math.max(0, Math.trunc(Number(warrantyMonths) || 0)),
      expiryDate,
      serialModel: serialModel.trim(),
      notes: notes.trim(),
      fileName: fileName || 'receipt.jpg',
      imageDataUrl,
      imageWidth,
      imageHeight,
      ocrEngine: ocrEngine || undefined,
      ocrConfidence: ocrConfidence ?? undefined,
      ocrPass: ocrPass || undefined,
      updatedAt: new Date().toISOString(),
    };
    const saved: SavedRecord = {
      id: item.id,
      category: 'receipts',
      name: item.merchant,
      updatedAt: item.updatedAt,
      payload: item,
    };
    try {
      await saveRecord(saved);
      setRecords((prev) => [item, ...prev]);
      setMerchant('');
      setTotal('');
      setPaymentMethod('');
      setSerialModel('');
      setNotes('');
      setImageDataUrl('');
      setImageWidth(0);
      setImageHeight(0);
      setFileName('');
      setNotice('Receipt saved locally to IndexedDB.');
      window.setTimeout(() => setNotice(''), 2500);
    } catch {
      setError('Failed to save receipt. Your browser storage quota may be full.');
    }
  }

  async function handleLoadSample() {
    if (!isPro && records.length >= FREE_RECEIPT_LIMIT) {
      openProModal();
      return;
    }
    const sample = createSampleVaultReceipt();
    try {
      await saveRecord({
        id: sample.id,
        category: 'receipts',
        name: sample.merchant,
        updatedAt: sample.updatedAt,
        payload: sample,
      });
      setRecords((prev) => [sample, ...prev]);
      setNotice('Added fictional sample receipt.');
      window.setTimeout(() => setNotice(''), 2500);
    } catch {
      setError('Failed to save sample receipt.');
    }
  }

  async function handleRescanRecord(item: VaultReceiptRecord) {
    if (!item.imageDataUrl) {
      setError('No receipt image attached to re-scan.');
      return;
    }
    setError('');
    setNotice('');
    setRescanningId(item.id);
    let colorCanvas: HTMLCanvasElement | null = null;
    let flatCanvas: HTMLCanvasElement | null = null;
    let sauvolaCanvas: HTMLCanvasElement | null = null;
    let previewUrl = '';
    let ocrPreviewUrl = '';
    try {
      const res = await fetch(item.imageDataUrl);
      const blob = await res.blob();
      const file = new File([blob], item.fileName || 'receipt.jpg', {
        type: blob.type || 'image/jpeg',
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
      const detectedDate = extractReceiptDate(ocrResult.text);
      const itemsSum = parsed.items.reduce((sum, entry) => sum + entry.price, 0);
      const detectedAmount = parsed.total ?? parsed.subtotal ?? (itemsSum > 0 ? itemsSum : null);

      const updated: VaultReceiptRecord = {
        ...item,
        merchant:
          parsed.title && parsed.title !== 'Scanned Receipt' ? parsed.title : item.merchant,
        total: detectedAmount !== null && detectedAmount > 0 ? detectedAmount : item.total,
        currency: parsed.currency || item.currency,
        purchaseDate: detectedDate || item.purchaseDate,
        expiryDate:
          detectedDate && item.warrantyMonths > 0
            ? addMonthsLocalIso(detectedDate, item.warrantyMonths)
            : item.expiryDate,
        ocrEngine: ocrResult.engine ?? 'tesseract',
        ocrConfidence: Math.round(ocrResult.confidence),
        ocrPass: ocrResult.usedPass,
        updatedAt: new Date().toISOString(),
      };

      await saveRecord({
        id: updated.id,
        category: 'receipts',
        name: updated.merchant,
        updatedAt: updated.updatedAt,
        payload: updated,
      });
      setRecords((prev) => prev.map((r) => (r.id === updated.id ? updated : r)));
      if (previewItem?.id === updated.id) setPreviewItem(updated);
      setNotice(
        `Re-scanned ${updated.merchant} (${Math.round(ocrResult.confidence)}% confidence, ${updated.ocrEngine}/${updated.ocrPass}).`
      );
    } catch {
      setError('Failed to re-scan receipt image locally.');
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
      setRescanningId(null);
    }
  }

  async function handleDelete(id: string) {
    await deleteRecord(id);
    setRecords((prev) => prev.filter((r) => r.id !== id));
    setSelectedIds((prev) => {
      const next = new Set(prev);
      next.delete(id);
      return next;
    });
    if (previewItem?.id === id) setPreviewItem(null);
  }

  function handleExportCsv() {
    if (records.length === 0) return;
    const bytes = new TextEncoder().encode(buildReceiptsCsv(records));
    downloadBlob(new Blob([new Uint8Array(bytes)], { type: 'text/csv;charset=utf-8' }), `localkit-receipts-${todayIso}.csv`);
  }

  async function handleExportZip() {
    if (!isPro) {
      openProModal();
      return;
    }
    if (records.length === 0) return;
    try {
      const zipBytes = await buildReceiptImagesZip(records);
      downloadBlob(new Blob([new Uint8Array(zipBytes)], { type: 'application/zip' }), `localkit-receipts-${todayIso}.zip`);
    } catch {
      setError('Failed to build receipt ZIP archive.');
    }
  }

  function handleExportAllIcs() {
    if (!isPro) {
      openProModal();
      return;
    }
    const events = buildWarrantyIcsEvents(records);
    if (events.length === 0) {
      setError('No receipts with warranty expiry dates to export.');
      return;
    }
    downloadIcs('localkit-warranties.ics', events, 'Warranty Expiries');
  }

  async function handleSendToExpensePack() {
    const picked = records.filter((r) => selectedIds.has(r.id));
    if (picked.length === 0) {
      setError('Select at least one receipt checkbox to send to Expense Pack.');
      return;
    }
    try {
      await stageHandoffPayload(
        'receipt-to-expense',
        'expense-pack',
        {
          items: picked.map((r) => ({
            merchant: r.merchant,
            date: r.purchaseDate,
            amount: r.total,
            currency: r.currency,
            category: r.category === 'Meals' || r.category === 'Software' || r.category === 'Travel' ? (r.category === 'Travel' ? 'Transport' : r.category) : 'Other',
            notes: [r.serialModel ? `Serial: ${r.serialModel}` : '', r.notes].filter(Boolean).join(' • '),
            fileName: r.fileName,
            imageDataUrl: r.imageDataUrl,
            imageWidth: r.imageWidth,
            imageHeight: r.imageHeight,
          })),
        },
        'receipt-warranty-vault'
      );
      window.location.href = '/tools/expense-pack';
    } catch {
      setError('Could not stage receipt handoff payload.');
    }
  }

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return records.filter((r) => {
      if (categoryFilter !== 'all' && r.category !== categoryFilter) return false;
      if (!q) return true;
      return (
        r.merchant.toLowerCase().includes(q) ||
        r.serialModel.toLowerCase().includes(q) ||
        r.notes.toLowerCase().includes(q)
      );
    });
  }, [records, query, categoryFilter]);

  const expiringSoonCount = useMemo(
    () => records.filter((r) => getWarrantyStatus(r.expiryDate, todayIso).kind === 'expiring-soon').length,
    [records, todayIso]
  );

  return (
    <div className="space-y-4">
      <DropOverlay
        onDropFiles={(files) => {
          if (files[0]) void ingestPhoto(files[0], true);
        }}
        title="Drop receipt photo to compress & scan locally"
        subtitle="Optional client-side OCR fills merchant, total, and date"
      />

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => void handleLoadSample()}
            className="inline-flex h-8 items-center gap-1.5 rounded-md border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#111113] px-2.5 text-xs font-medium"
          >
            <Sparkles className="h-3.5 w-3.5" /> Load Sample Receipt
          </button>
          <span className="font-mono text-xs text-zinc-500">
            {records.length}{isPro ? '' : `/${FREE_RECEIPT_LIMIT}`} saved
            {expiringSoonCount > 0 ? ` • ${expiringSoonCount} expiring soon` : ''}
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <OcrLanguageSelect />
          <button
            type="button"
            onClick={() => void handleSendToExpensePack()}
            disabled={selectedIds.size === 0}
            className="inline-flex h-8 items-center gap-1 rounded-md border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#111113] px-2.5 text-xs font-medium disabled:opacity-40"
          >
            <Send className="h-3.5 w-3.5" /> Send to Expense ({selectedIds.size})
          </button>
          <button
            type="button"
            onClick={handleExportCsv}
            disabled={records.length === 0}
            className="inline-flex h-8 items-center gap-1 rounded-md border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#111113] px-2.5 text-xs font-medium disabled:opacity-40"
          >
            <Download className="h-3.5 w-3.5" /> CSV
          </button>
          <button
            type="button"
            onClick={handleExportAllIcs}
            disabled={records.length === 0}
            className="inline-flex h-8 items-center gap-1 rounded-md border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#111113] px-2.5 text-xs font-medium disabled:opacity-40"
          >
            {isPro ? <CalendarPlus className="h-3.5 w-3.5" /> : <Lock className="h-3.5 w-3.5" />}
            All .ics
          </button>
          <button
            type="button"
            onClick={handleExportZip}
            disabled={records.length === 0}
            className="inline-flex h-8 items-center gap-1 rounded-md bg-zinc-950 px-3 text-xs font-medium text-white disabled:opacity-40 dark:bg-white dark:text-zinc-950"
          >
            {isPro ? <Archive className="h-3.5 w-3.5" /> : <Lock className="h-3.5 w-3.5" />}
            ZIP Pack
          </button>
        </div>
      </div>

      {error && (
        <div className="rounded-lg border border-red-300 dark:border-red-900 bg-red-50 dark:bg-red-950/30 px-3 py-2 text-xs text-red-700 dark:text-red-300">
          {error}
        </div>
      )}
      {notice && (
        <div className="rounded-lg border border-emerald-300 dark:border-emerald-900 bg-emerald-50 dark:bg-emerald-950/30 px-3 py-2 text-xs text-emerald-800 dark:text-emerald-300">
          {notice}
        </div>
      )}

      <div className="grid gap-4 lg:grid-cols-[360px_1fr]">
        <aside className="rounded-xl border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#111113] p-4 space-y-3 self-start">
          <h2 className="text-xs font-semibold uppercase tracking-wider text-zinc-500">
            Add Receipt / Warranty
          </h2>

          <input
            ref={fileInputRef}
            type="file"
            accept="image/*"
            capture="environment"
            className="hidden"
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (file) void ingestPhoto(file, true);
              e.target.value = '';
            }}
          />

          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            disabled={ocrBusy}
            className="inline-flex h-9 w-full items-center justify-center gap-2 rounded-md border border-dashed border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-[#09090B] text-xs font-medium text-zinc-800 dark:text-zinc-200"
          >
            {ocrBusy ? <ScanText className="h-4 w-4 animate-pulse" /> : <Camera className="h-4 w-4" />}
            {ocrBusy ? 'Running Local OCR...' : imageDataUrl ? 'Replace Photo & Scan OCR' : 'Attach Photo + OCR Auto-Fill'}
          </button>

          {imageDataUrl && (
            <div className="flex items-center justify-between gap-2 rounded border border-zinc-200/80 dark:border-zinc-800/80 p-1.5">
              <img src={imageDataUrl} alt="Receipt preview" className="h-12 w-12 rounded object-cover" />
              <span className="truncate font-mono text-[10px] text-zinc-500 flex-1">{fileName}</span>
              <button
                type="button"
                onClick={() => {
                  setImageDataUrl('');
                  setFileName('');
                }}
                aria-label="Remove attached photo"
              >
                <X className="h-3.5 w-3.5 text-zinc-400" />
              </button>
            </div>
          )}

          <input type="text" value={merchant} onChange={(e) => setMerchant(e.target.value)} placeholder="Merchant / Store *" className="w-full rounded-md border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#09090B] px-2.5 py-1.5 text-xs text-zinc-950 dark:text-white" />

          <div className="grid grid-cols-2 gap-2">
            <label className="block space-y-1">
              <span className="text-[11px] text-zinc-500">Purchase Date</span>
              <input type="date" value={purchaseDate} onChange={(e) => handleDateOrWarrantyChange(e.target.value, warrantyMonths)} className="w-full rounded-md border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#09090B] px-2 py-1.5 font-mono text-xs text-zinc-950 dark:text-white" />
            </label>
            <label className="block space-y-1">
              <span className="text-[11px] text-zinc-500">Total</span>
              <input type="number" min="0" step="any" value={total} onChange={(e) => setTotal(e.target.value)} placeholder="0.00" className="w-full rounded-md border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#09090B] px-2 py-1.5 font-mono text-xs text-zinc-950 dark:text-white" />
            </label>
          </div>

          <div className="grid grid-cols-2 gap-2">
            <label className="block space-y-1">
              <span className="text-[11px] text-zinc-500">Currency</span>
              <select value={currency} onChange={(e) => setCurrency(e.target.value)} className="w-full rounded-md border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#09090B] px-2 py-1.5 font-mono text-xs text-zinc-950 dark:text-white">
                {GLOBAL_CURRENCIES.map((c) => (
                  <option key={c.code} value={c.code}>{c.code}</option>
                ))}
              </select>
            </label>
            <label className="block space-y-1">
              <span className="text-[11px] text-zinc-500">Category</span>
              <select value={category} onChange={(e) => setCategory(e.target.value as ReceiptVaultCategory)} className="w-full rounded-md border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#09090B] px-2 py-1.5 text-xs text-zinc-950 dark:text-white">
                {VAULT_CATEGORIES.map((c) => (
                  <option key={c} value={c}>{c}</option>
                ))}
              </select>
            </label>
          </div>

          <div className="grid grid-cols-2 gap-2">
            <label className="block space-y-1">
              <span className="text-[11px] text-zinc-500">Warranty (months)</span>
              <input type="number" min="0" value={warrantyMonths} onChange={(e) => handleDateOrWarrantyChange(purchaseDate, e.target.value)} className="w-full rounded-md border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#09090B] px-2 py-1.5 font-mono text-xs text-zinc-950 dark:text-white" />
            </label>
            <label className="block space-y-1">
              <span className="text-[11px] text-zinc-500">Expiry Date</span>
              <input type="date" value={expiryDate} onChange={(e) => setExpiryDate(e.target.value)} className="w-full rounded-md border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#09090B] px-2 py-1.5 font-mono text-xs text-zinc-950 dark:text-white" />
            </label>
          </div>

          <div className="grid grid-cols-2 gap-2">
            <input type="text" value={serialModel} onChange={(e) => setSerialModel(e.target.value)} placeholder="Serial / Model" className="rounded-md border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#09090B] px-2.5 py-1.5 text-xs text-zinc-950 dark:text-white" />
            <input type="text" value={paymentMethod} onChange={(e) => setPaymentMethod(e.target.value)} placeholder="Payment (optional)" className="rounded-md border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#09090B] px-2.5 py-1.5 text-xs text-zinc-950 dark:text-white" />
          </div>

          <input type="text" value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Notes (optional)" className="w-full rounded-md border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#09090B] px-2.5 py-1.5 text-xs text-zinc-950 dark:text-white" />

          <button
            type="button"
            onClick={() => void handleSaveReceipt()}
            className="inline-flex h-9 w-full items-center justify-center gap-1.5 rounded-md bg-zinc-950 text-xs font-medium text-white dark:bg-white dark:text-zinc-950"
          >
            {!isPro && records.length >= FREE_RECEIPT_LIMIT ? (
              <Lock className="h-3.5 w-3.5" />
            ) : (
              <Plus className="h-3.5 w-3.5" />
            )}
            Save Receipt to Vault
          </button>
        </aside>

        <section className="space-y-3">
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative flex-1 min-w-[180px]">
              <Search className="absolute left-2.5 top-2 h-3.5 w-3.5 text-zinc-400" />
              <input
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search merchant, serial, notes..."
                className="w-full rounded-md border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#111113] pl-8 pr-3 py-1.5 text-xs text-zinc-950 dark:text-white"
              />
            </div>
            <select
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value as 'all' | ReceiptVaultCategory)}
              className="h-8 rounded-md border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#111113] px-2 text-xs text-zinc-950 dark:text-white"
            >
              <option value="all">All categories</option>
              {VAULT_CATEGORIES.map((c) => (
                <option key={c} value={c}>{c}</option>
              ))}
            </select>
          </div>

          {filtered.length === 0 ? (
            <div className="workbench-canvas rounded-xl border border-dashed border-zinc-300 dark:border-zinc-700 py-14 text-center text-xs text-zinc-500">
              No receipts stored yet. Drop a receipt photo, enter details manually, or click Load Sample Receipt.
            </div>
          ) : (
            <div className="grid gap-3 sm:grid-cols-2">
              {filtered.map((item) => {
                const status = getWarrantyStatus(item.expiryDate, todayIso);
                const checked = selectedIds.has(item.id);
                return (
                  <article
                    key={item.id}
                    className="rounded-xl border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#111113] p-3.5 space-y-2.5"
                  >
                    <div className="flex items-start gap-2.5">
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() =>
                          setSelectedIds((prev) => {
                            const next = new Set(prev);
                            if (next.has(item.id)) next.delete(item.id);
                            else next.add(item.id);
                            return next;
                          })
                        }
                        aria-label={`Select ${item.merchant}`}
                        className="mt-1"
                      />
                      {item.imageDataUrl && (
                        <button
                          type="button"
                          onClick={() => setPreviewItem(item)}
                          className="shrink-0 overflow-hidden rounded border border-zinc-200 dark:border-zinc-800"
                        >
                          <img src={item.imageDataUrl} alt={item.merchant} className="h-14 w-12 object-cover" />
                        </button>
                      )}
                      <div className="min-w-0 flex-1">
                        <div className="flex items-start justify-between gap-2">
                          <h3 className="truncate text-sm font-semibold text-zinc-950 dark:text-white">
                            {item.merchant}
                          </h3>
                          <span className="shrink-0 font-mono text-xs font-semibold tabular-readout text-zinc-950 dark:text-white">
                            {formatCurrencyAmount(item.total, item.currency)}
                          </span>
                        </div>
                        <p className="font-mono text-[10px] text-zinc-500">
                          {item.purchaseDate} • {item.category}
                          {item.serialModel ? ` • ${item.serialModel}` : ''}
                          {item.ocrEngine ? ` • ${item.ocrEngine}` : ''}
                          {typeof item.ocrConfidence === 'number' ? ` ${item.ocrConfidence}%` : ''}
                        </p>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-zinc-200/60 dark:border-zinc-800/60">
                      <span
                        className={`inline-flex items-center gap-1 rounded border px-1.5 py-0.5 font-mono text-[10px] ${
                          status.kind === 'active'
                            ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300'
                            : status.kind === 'expiring-soon'
                              ? 'border-amber-500/35 bg-amber-500/10 text-amber-800 dark:text-amber-300'
                              : status.kind === 'expired'
                                ? 'border-red-500/30 bg-red-500/10 text-red-700 dark:text-red-300'
                                : 'border-zinc-200 dark:border-zinc-800 text-zinc-500'
                        }`}
                      >
                        {status.kind === 'active' ? (
                          <ShieldCheck className="h-3 w-3" />
                        ) : status.kind !== 'none' ? (
                          <ShieldAlert className="h-3 w-3" />
                        ) : null}
                        {status.label}
                      </span>

                      <div className="flex items-center gap-1.5">
                        {item.imageDataUrl && (
                          <button
                            type="button"
                            disabled={rescanningId === item.id}
                            onClick={() => void handleRescanRecord(item)}
                            aria-label={`Re-scan ${item.merchant}`}
                            className="flex h-7 items-center gap-1 rounded border border-zinc-200/80 dark:border-zinc-800/80 px-2 font-mono text-[10px] text-zinc-600 dark:text-zinc-300 disabled:opacity-40"
                          >
                            <ScanText className={`h-3.5 w-3.5 ${rescanningId === item.id ? 'animate-pulse' : ''}`} />
                            {rescanningId === item.id ? 'Scanning' : 'Re-scan'}
                          </button>
                        )}
                        {item.expiryDate && (
                          <button
                            type="button"
                            onClick={() =>
                              downloadIcs(
                                `warranty-${item.merchant.toLowerCase().replace(/[^a-z0-9]+/g, '-')}.ics`,
                                buildWarrantyIcsEvents([item]),
                                'Warranty Expiry'
                              )
                            }
                            aria-label={`Export warranty reminder for ${item.merchant}`}
                            className="flex h-7 w-7 items-center justify-center rounded border border-zinc-200/80 dark:border-zinc-800/80 text-zinc-500"
                          >
                            <CalendarPlus className="h-3.5 w-3.5" />
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => void handleDelete(item.id)}
                          aria-label={`Delete ${item.merchant}`}
                          className="flex h-7 w-7 items-center justify-center rounded border border-zinc-200/80 dark:border-zinc-800/80 text-zinc-400 hover:text-red-500"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </section>
      </div>

      {previewItem && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4" onClick={() => setPreviewItem(null)}>
          <div className="max-w-lg w-full rounded-xl border border-zinc-700 bg-white dark:bg-[#111113] p-4 space-y-2" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between">
              <span className="text-sm font-semibold text-zinc-950 dark:text-white">{previewItem.merchant}</span>
              <button type="button" onClick={() => setPreviewItem(null)} aria-label="Close preview">
                <X className="h-4 w-4 text-zinc-500" />
              </button>
            </div>
            <img src={previewItem.imageDataUrl} alt={previewItem.merchant} className="max-h-[70vh] w-full object-contain rounded border border-zinc-200 dark:border-zinc-800" />
          </div>
        </div>
      )}
    </div>
  );
}
