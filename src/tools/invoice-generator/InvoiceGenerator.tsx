import { useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  CalendarPlus,
  Check,
  Download,
  FilePlus2,
  Link2,
  Loader2,
  Lock,
  Plus,
  Printer,
  QrCode,
  Save,
  ScanText,
  Sparkles,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import QRCode from 'qrcode';
import OcrLanguageSelect from '../../components/ui/OcrLanguageSelect';
import { InspectorSection, SegmentedControl } from '../../components/ui/StudioControls';
import { downloadIcs } from '../../lib/ics';
import { getProStatus, openProModal } from '../../lib/license';
import {
  prepareOcrCanvases,
  releaseOcrWorker,
  runSmartDualPassOcr,
} from '../../lib/ocr-engine';
import { deleteRecord, listRecords, saveRecord, type SavedRecord } from '../../lib/storage';
import { consumeHandoffPayloads, consumeTransferFiles } from '../../lib/transfer';
import {
  extractInvoiceMetadata,
  parseReceiptText,
} from '../split-bills/receiptParser';
import { deleteClient, listClients, saveClient } from './clientDb';
import ClientDirectory from './ClientDirectory';
import InvoicePreview from './InvoicePreview';
import {
  buildShareableInvoiceUrl,
  decodeShareableInvoiceToken,
  extractInvoiceHashToken,
} from './invoiceShare';
import SignaturePad from './SignaturePad';
import {
  CURRENCIES,
  PAPER_SIZE_OPTIONS,
  STATUS_OPTIONS,
  TEMPLATE_OPTIONS,
  ZOOM_OPTIONS,
  calculateInvoiceTotals,
  createInitialInvoiceData,
  createSampleInvoiceData,
  duplicateInvoiceData,
  formatClientToDetails,
  formatCurrency,
  normalizeInvoiceData,
  type ClientProfile,
  type InvoiceData,
  type InvoiceStatus,
  type InvoiceTemplate,
  type LineItem,
  type PaperSize,
  type ZoomMode,
} from './types';

const MAX_LOGO_DIMENSION = 480;

const PAPER_DIMENSIONS: Record<PaperSize, { width: number; minHeight: number; label: string }> = {
  A4: { width: 794, minHeight: 1123, label: '210 × 297 mm' },
  LETTER: { width: 816, minHeight: 1056, label: '8.5 × 11 in' },
};

function isLikelyImageFile(file: File): boolean {
  if (file.type.startsWith('image/')) return true;
  return /\.(png|jpe?g|webp|gif|svg|avif)$/i.test(file.name);
}

async function convertLogoFileToPngDataUrl(file: File): Promise<string> {
  if (!isLikelyImageFile(file)) {
    throw new Error('Please choose a valid image file (PNG, JPG, WebP, or SVG).');
  }

  if (typeof createImageBitmap === 'function' && file.type !== 'image/svg+xml') {
    const bitmap = await createImageBitmap(file);
    try {
      const scale = Math.min(1, MAX_LOGO_DIMENSION / Math.max(bitmap.width, bitmap.height, 1));
      const width = Math.max(1, Math.round(bitmap.width * scale));
      const height = Math.max(1, Math.round(bitmap.height * scale));
      const canvas = document.createElement('canvas');
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        throw new Error('Unable to initialize canvas for logo conversion.');
      }
      ctx.drawImage(bitmap, 0, 0, width, height);
      return canvas.toDataURL('image/png');
    } finally {
      bitmap.close();
    }
  }

  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const image = new window.Image();
      image.onload = () => resolve(image);
      image.onerror = () => reject(new Error('Could not decode the selected logo image.'));
      image.src = objectUrl;
    });
    const naturalW = img.naturalWidth || 240;
    const naturalH = img.naturalHeight || 80;
    const scale = Math.min(1, MAX_LOGO_DIMENSION / Math.max(naturalW, naturalH, 1));
    const width = Math.max(1, Math.round(naturalW * scale));
    const height = Math.max(1, Math.round(naturalH * scale));
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      throw new Error('Unable to initialize canvas for logo conversion.');
    }
    ctx.drawImage(img, 0, 0, width, height);
    return canvas.toDataURL('image/png');
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

function sanitizeFileName(raw: string): string {
  const cleaned = raw.trim().replace(/[^a-zA-Z0-9_-]+/g, '-').replace(/^-+|-+$/g, '');
  return cleaned || 'invoice';
}

async function copyTextToClipboard(text: string): Promise<boolean> {
  if (!navigator.clipboard || typeof navigator.clipboard.writeText !== 'function') {
    return false;
  }
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    return false;
  }
}

export default function InvoiceGenerator() {
  const [isPro, setIsPro] = useState(false);
  const [data, setData] = useState<InvoiceData>(createInitialInvoiceData);
  const [savedList, setSavedList] = useState<SavedRecord[]>([]);
  const [clients, setClients] = useState<ClientProfile[]>([]);
  const [zoomMode, setZoomMode] = useState<ZoomMode>('fit');
  const [qrDataUrl, setQrDataUrl] = useState('');
  const [isExportingPdf, setIsExportingPdf] = useState(false);
  const [isScanningOcr, setIsScanningOcr] = useState(false);
  const [shareCopied, setShareCopied] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');
  const [statusMessage, setStatusMessage] = useState('');

  const stageRef = useRef<HTMLDivElement | null>(null);
  const paperRef = useRef<HTMLDivElement | null>(null);
  const ocrInputRef = useRef<HTMLInputElement | null>(null);
  const [stageWidth, setStageWidth] = useState(860);
  const [paperHeight, setPaperHeight] = useState(PAPER_DIMENSIONS.A4.minHeight);

  const totals = calculateInvoiceTotals(data);
  const paperSpec = PAPER_DIMENSIONS[data.paperSize];
  const fitScale = Math.min(1, Math.max(0.32, (stageWidth - 40) / paperSpec.width));
  const activeScale = zoomMode === '100' ? 1 : zoomMode === '75' ? 0.75 : fitScale;
  const displayedZoomPercent = Math.round(activeScale * 100);

  function flashStatus(message: string) {
    setStatusMessage(message);
    window.setTimeout(() => {
      setStatusMessage((prev) => (prev === message ? '' : prev));
    }, 4000);
  }

  useEffect(() => {
    const proNow = getProStatus().isPro;
    setIsPro(proNow);

    listRecords('invoices')
      .then(setSavedList)
      .catch(() => setErrorMessage('Unable to read saved invoices from local storage.'));
    listClients()
      .then(setClients)
      .catch(() => setErrorMessage('Unable to read client directory from IndexedDB.'));

    const hydrateFromHash = () => {
      const token = extractInvoiceHashToken(window.location.hash);
      if (!token) return;
      try {
        const decoded = decodeShareableInvoiceToken(token);
        setData(decoded);
        setErrorMessage('');
        flashStatus(`Loaded shared invoice #${decoded.invoiceNumber}.`);
      } catch {
        setErrorMessage('Invalid or corrupted shared invoice link. Showing local workspace.');
      }
    };

    hydrateFromHash();

    let cancelled = false;
    consumeTransferFiles('invoice-logo')
      .then(async (files) => {
        if (cancelled || files.length === 0) return;
        const logoFile = files[0];
        try {
          const pngDataUrl = await convertLogoFileToPngDataUrl(logoFile);
          if (cancelled) return;
          setData((prev) => ({ ...prev, logoDataUrl: pngDataUrl }));
          const currentPro = getProStatus().isPro;
          flashStatus(
            currentPro
              ? `Attached transferred logo "${logoFile.name}" from local handoff.`
              : `Received transferred logo "${logoFile.name}" — unlock Pro to render it on the invoice.`
          );
        } catch (err) {
          if (!cancelled) {
            setErrorMessage(
              err instanceof Error ? err.message : 'Failed to decode transferred logo image.'
            );
          }
        }
      })
      .catch(() => {});

    consumeHandoffPayloads('timesheet-to-invoice')
      .then((handoffs) => {
        if (cancelled || handoffs.length === 0) return;
        if (extractInvoiceHashToken(window.location.hash)) return;
        const latest = handoffs[handoffs.length - 1].payload;
        const allItems = handoffs.flatMap((handoff) => handoff.payload.items ?? []);
        const mappedItems: LineItem[] = allItems
          .filter((item) => item && typeof item === 'object')
          .map((item, idx) => ({
            id:
              typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
                ? crypto.randomUUID()
                : `ts-item-${Date.now()}-${idx}`,
            description:
              typeof item.description === 'string' && item.description.trim()
                ? item.description.trim()
                : 'Logged time entry',
            qty: Number.isFinite(Number(item.qty)) ? Math.max(0, Number(item.qty)) : 1,
            rate: Number.isFinite(Number(item.rate)) ? Math.max(0, Number(item.rate)) : 0,
          }));

        setData((prev) => ({
          ...prev,
          toName:
            typeof latest.clientName === 'string' && latest.clientName.trim()
              ? latest.clientName.trim()
              : prev.toName,
          currency:
            typeof latest.currency === 'string' && latest.currency in CURRENCIES
              ? latest.currency
              : prev.currency,
          items: mappedItems.length > 0 ? mappedItems : prev.items,
          notes:
            typeof latest.notes === 'string' && latest.notes.trim()
              ? latest.notes.trim()
              : prev.notes,
        }));
        setErrorMessage('');
        flashStatus(
          `Imported ${mappedItems.length} ${mappedItems.length === 1 ? 'item' : 'items'} from Timesheet handoff${
            latest.clientName?.trim() ? ` for ${latest.clientName.trim()}` : ''
          }.`
        );
      })
      .catch(() => {});

    const handleProChange = () => setIsPro(getProStatus().isPro);
    window.addEventListener('pro-status-changed', handleProChange);
    window.addEventListener('hashchange', hydrateFromHash);

    return () => {
      cancelled = true;
      window.removeEventListener('pro-status-changed', handleProChange);
      window.removeEventListener('hashchange', hydrateFromHash);
      void releaseOcrWorker();
    };
  }, []);

  useEffect(() => {
    const trimmed = data.paymentUrl.trim();
    if (!trimmed) {
      setQrDataUrl('');
      return;
    }
    let cancelled = false;
    QRCode.toDataURL(trimmed, {
      margin: 1,
      width: 160,
      color: { dark: '#09090b', light: '#ffffff' },
    })
      .then((url) => {
        if (!cancelled) {
          setQrDataUrl(url);
        }
      })
      .catch(() => {
        if (!cancelled) {
          setQrDataUrl('');
        }
      });
    return () => {
      cancelled = true;
    };
  }, [data.paymentUrl]);

  useEffect(() => {
    const stageEl = stageRef.current;
    if (!stageEl || typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver((entries) => {
      const entry = entries[0];
      if (entry && entry.contentRect.width > 0) {
        setStageWidth(entry.contentRect.width);
      }
    });
    observer.observe(stageEl);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    const paperEl = paperRef.current;
    if (!paperEl || typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver((entries) => {
      const entry = entries[0];
      if (entry && entry.contentRect.height > 0) {
        setPaperHeight(Math.max(paperSpec.minHeight, Math.ceil(entry.contentRect.height)));
      }
    });
    observer.observe(paperEl);
    return () => observer.disconnect();
  }, [paperSpec.minHeight]);

  function updateItem(id: string, field: keyof LineItem, value: string | number) {
    setData((prev) => ({
      ...prev,
      items: prev.items.map((item) => (item.id === id ? { ...item, [field]: value } : item)),
    }));
  }

  function addItem() {
    setData((prev) => ({
      ...prev,
      items: [...prev.items, { id: crypto.randomUUID(), description: '', qty: 1, rate: 0 }],
    }));
  }

  function removeItem(id: string) {
    setData((prev) => ({
      ...prev,
      items: prev.items.length > 1 ? prev.items.filter((item) => item.id !== id) : prev.items,
    }));
  }

  function handleLoadSample() {
    setErrorMessage('');
    const sample = createSampleInvoiceData();
    setData((prev) => ({
      ...sample,
      logoDataUrl: prev.logoDataUrl,
      signatureDataUrl: prev.signatureDataUrl,
    }));
    flashStatus('Loaded Swiss studio sample invoice.');
  }

  function handleDuplicateInvoice() {
    setErrorMessage('');
    const duplicated = duplicateInvoiceData(data);
    setData(duplicated);
    flashStatus(`Duplicated as #${duplicated.invoiceNumber} (deposit & status reset).`);
  }

  function handleDownloadDueDateIcs() {
    setErrorMessage('');
    const dueDate = data.dueDate.trim();
    if (!dueDate) {
      setErrorMessage('Set a valid Due Date before exporting a calendar reminder.');
      return;
    }
    try {
      const invLabel = data.invoiceNumber.trim() || 'Invoice';
      const clientLabel = data.toName.trim() || 'Client';
      const balanceLabel = formatCurrency(totals.balanceDue, data.currency);
      const totalLabel = formatCurrency(totals.total, data.currency);

      downloadIcs(
        `${sanitizeFileName(invLabel)}-due-date.ics`,
        {
          uid: `invoice-due-${sanitizeFileName(invLabel)}-${dueDate}@localkit.local`,
          summary: `Invoice ${invLabel} Due — ${clientLabel} (${balanceLabel})`,
          description: `Invoice: ${invLabel}\nClient: ${clientLabel}\nTotal: ${totalLabel}\nBalance Due: ${balanceLabel}`,
          start: dueDate,
          allDay: true,
          alarm: {
            minutesBefore: 1440,
            description: `Reminder: Invoice ${invLabel} for ${clientLabel} (${balanceLabel}) is due.`,
          },
        },
        'LocalKit Invoices'
      );
      flashStatus(`Downloaded calendar reminder (.ics) for due date ${dueDate}.`);
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : 'Failed to generate .ics calendar reminder.'
      );
    }
  }

  async function handleShareLink() {
    setErrorMessage('');
    try {
      const result = buildShareableInvoiceUrl(
        data,
        window.location.origin,
        window.location.pathname
      );
      const copied = await copyTextToClipboard(result.url);
      if (copied) {
        setShareCopied(true);
        window.setTimeout(() => setShareCopied(false), 2000);
        flashStatus(
          result.omittedMedia
            ? 'Share link copied (embedded logo/signature omitted to keep URL compact).'
            : 'Zero-server share link copied to clipboard.'
        );
      } else {
        window.history.replaceState(null, '', result.url);
        flashStatus('Updated browser URL with shareable invoice link.');
      }
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? `Could not create share link: ${err.message}` : 'Share link failed.'
      );
    }
  }

  async function handleLogoUpload(file: File | undefined) {
    if (!isPro) {
      openProModal();
      return;
    }
    if (!file) return;
    setErrorMessage('');
    try {
      const pngDataUrl = await convertLogoFileToPngDataUrl(file);
      setData((prev) => ({ ...prev, logoDataUrl: pngDataUrl }));
      flashStatus(`Logo "${file.name}" attached.`);
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Failed to load logo image.');
    }
  }

  async function handleImportBillOcr(file: File | undefined) {
    if (!file || isScanningOcr) return;
    setErrorMessage('');
    setIsScanningOcr(true);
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
      const invoiceMeta = extractInvoiceMetadata(ocrResult.text);
      const extractedDate = invoiceMeta.issueDate;

      if (parsed.items.length === 0 && parsed.total === null) {
        setErrorMessage(
          `OCR completed (${ocrResult.confidence}% confidence) but no bill items or total were detected.`
        );
        return;
      }

      const mappedItems: LineItem[] = parsed.items.map((item) => {
        const qty = Math.max(1, item.quantity || 1);
        const rate = Math.round((item.price / qty) * 100) / 100;
        return {
          id: crypto.randomUUID(),
          description: item.name,
          qty,
          rate,
        };
      });

      const itemsSubtotal = mappedItems.reduce((sum, item) => sum + item.qty * item.rate, 0);
      const computedTaxPercent =
        parsed.taxAmount > 0 && itemsSubtotal > 0
          ? Math.round((parsed.taxAmount / itemsSubtotal) * 1000) / 10
          : null;
      const computedDiscountPercent =
        parsed.discountAmount > 0 && itemsSubtotal > 0
          ? Math.round((parsed.discountAmount / itemsSubtotal) * 1000) / 10
          : null;

      setData((prev) => ({
        ...prev,
        invoiceNumber: invoiceMeta.invoiceNumber || prev.invoiceNumber,
        toName:
          parsed.title && parsed.title !== 'Scanned Receipt' ? parsed.title : prev.toName,
        currency: parsed.currency in CURRENCIES ? parsed.currency : prev.currency,
        date: extractedDate || prev.date,
        dueDate: invoiceMeta.dueDate || prev.dueDate,
        items: mappedItems.length > 0 ? mappedItems : prev.items,
        taxPercent: computedTaxPercent !== null ? computedTaxPercent : prev.taxPercent,
        discountPercent:
          computedDiscountPercent !== null ? computedDiscountPercent : prev.discountPercent,
        notes:
          parsed.serviceAmount > 0
            ? `${prev.notes ? `${prev.notes}\n` : ''}Service charge from scan: ${formatCurrency(
                parsed.serviceAmount,
                parsed.currency in CURRENCIES ? parsed.currency : prev.currency
              )}`
            : prev.notes,
      }));

      flashStatus(
        `OCR imported ${mappedItems.length} item${mappedItems.length === 1 ? '' : 's'} (${ocrResult.confidence}% conf • ${ocrResult.usedPass}).`
      );
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : 'Failed to extract invoice fields with local OCR.'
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
      if (previewUrl) URL.revokeObjectURL(previewUrl);
      if (ocrPreviewUrl) URL.revokeObjectURL(ocrPreviewUrl);
      setIsScanningOcr(false);
    }
  }

  async function handleDownloadPdf() {
    if (isExportingPdf) return;
    setErrorMessage('');
    setIsExportingPdf(true);
    let url = '';
    try {
      const { generateInvoicePdfBlob } = await import('./invoicePdf');
      const blob = await generateInvoicePdfBlob(data, isPro, qrDataUrl);
      url = URL.createObjectURL(blob);
      const anchor = document.createElement('a');
      anchor.href = url;
      anchor.download = `${sanitizeFileName(data.invoiceNumber)}.pdf`;
      document.body.appendChild(anchor);
      anchor.click();
      document.body.removeChild(anchor);
      const urlToRevoke = url;
      url = '';
      window.setTimeout(() => URL.revokeObjectURL(urlToRevoke), 1000);
      flashStatus(`Exported ${data.paperSize} vector PDF.`);
    } catch (err) {
      if (url) {
        URL.revokeObjectURL(url);
      }
      setErrorMessage(
        err instanceof Error ? `PDF export failed: ${err.message}` : 'Failed to generate vector PDF.'
      );
    } finally {
      setIsExportingPdf(false);
    }
  }

  async function handleSaveLocal() {
    if (!isPro) {
      openProModal();
      return;
    }
    setErrorMessage('');
    try {
      await saveRecord({
        id: `inv-${data.invoiceNumber || crypto.randomUUID()}`,
        category: 'invoices',
        name: `${data.invoiceNumber} — ${data.toName}`,
        updatedAt: new Date().toISOString(),
        payload: data,
      });
      setSavedList(await listRecords('invoices'));
      flashStatus('Invoice saved to local IndexedDB.');
    } catch {
      setErrorMessage('Failed to save invoice to local IndexedDB.');
    }
  }

  async function handleDeleteSaved(id: string) {
    setErrorMessage('');
    try {
      await deleteRecord(id);
      setSavedList(await listRecords('invoices'));
    } catch {
      setErrorMessage('Failed to delete saved invoice.');
    }
  }

  function handleSelectClient(client: ClientProfile) {
    setData((prev) => ({
      ...prev,
      toName: client.name,
      toDetails: formatClientToDetails(client),
    }));
    flashStatus(`Loaded client: ${client.name}`);
  }

  async function handleSaveClient(client: ClientProfile) {
    setErrorMessage('');
    try {
      await saveClient(client);
      setClients(await listClients());
      flashStatus(`Saved client: ${client.name}`);
    } catch {
      setErrorMessage('Failed to save client profile to IndexedDB.');
    }
  }

  async function handleDeleteClient(id: string) {
    setErrorMessage('');
    try {
      await deleteClient(id);
      setClients(await listClients());
    } catch {
      setErrorMessage('Failed to delete client profile from IndexedDB.');
    }
  }

  const inputBaseClass =
    'w-full rounded-md border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#09090B] px-2.5 py-1.5 text-xs text-zinc-950 dark:text-zinc-100 outline-none focus:border-zinc-400 dark:focus:border-zinc-600';

  const scaledWidth = Math.round(paperSpec.width * activeScale);
  const scaledHeight = Math.round(paperHeight * activeScale);

  return (
    <div className="flex flex-col gap-4 lg:flex-row lg:items-start">
      <aside className="no-print w-full shrink-0 overflow-hidden rounded-xl border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#111113] lg:sticky lg:top-16 lg:max-h-[calc(100vh-5.5rem)] lg:w-[400px] lg:overflow-y-auto xl:w-[420px]">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-zinc-200/80 dark:border-zinc-800/80 bg-zinc-50/80 dark:bg-zinc-900/50 px-4 py-2.5">
          <div className="flex items-center gap-2">
            <span className="font-mono text-[11px] font-semibold uppercase tracking-wider text-zinc-600 dark:text-zinc-400">
              Inspector
            </span>
            <span className="rounded border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#09090B] px-1.5 py-0.5 font-mono text-[10px] tabular-nums text-zinc-600 dark:text-zinc-400">
              #{data.invoiceNumber || 'DRAFT'}
            </span>
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            <input
              ref={ocrInputRef}
              type="file"
              accept="image/*"
              className="hidden"
              onChange={(e) => {
                void handleImportBillOcr(e.target.files?.[0]);
                e.target.value = '';
              }}
            />
            <OcrLanguageSelect compact />
            <button
              type="button"
              disabled={isScanningOcr}
              onClick={() => ocrInputRef.current?.click()}
              title="Scan a bill or receipt photo locally with OCR to fill line items"
              className="inline-flex h-7 items-center gap-1 rounded-md border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#111113] px-2 text-[11px] font-medium text-zinc-700 transition-colors hover:border-zinc-300 hover:text-zinc-950 disabled:opacity-45 dark:text-zinc-300 dark:hover:border-zinc-700 dark:hover:text-white"
            >
              {isScanningOcr ? (
                <>
                  <Loader2 className="h-3 w-3 animate-spin" /> Scanning...
                </>
              ) : (
                <>
                  <ScanText className="h-3 w-3" /> Import OCR
                </>
              )}
            </button>
            <button
              type="button"
              onClick={handleLoadSample}
              className="inline-flex h-7 items-center gap-1 rounded-md border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#111113] px-2 text-[11px] font-medium text-zinc-700 transition-colors hover:border-zinc-300 hover:text-zinc-950 dark:text-zinc-300 dark:hover:border-zinc-700 dark:hover:text-white"
            >
              <Sparkles className="h-3 w-3" /> Load Sample Invoice
            </button>
            <button
              type="button"
              onClick={handleDuplicateInvoice}
              title="Duplicate & auto-increment invoice number"
              className="inline-flex h-7 items-center gap-1 rounded-md border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#111113] px-2 text-[11px] font-medium text-zinc-700 transition-colors hover:border-zinc-300 hover:text-zinc-950 dark:text-zinc-300 dark:hover:border-zinc-700 dark:hover:text-white"
            >
              <FilePlus2 className="h-3 w-3" /> Duplicate
            </button>
          </div>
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

        <InspectorSection title="Document & Stamp" defaultOpen>
          <div className="space-y-3">
            <div className="space-y-1.5">
              <label className="text-[11px] font-medium text-zinc-500 dark:text-zinc-400">
                Template
              </label>
              <SegmentedControl<InvoiceTemplate>
                ariaLabel="Invoice template"
                options={TEMPLATE_OPTIONS.map((t) => ({ value: t.value, label: t.label }))}
                value={data.template}
                onChange={(template) => setData((prev) => ({ ...prev, template }))}
                className="w-full justify-between [&>button]:flex-1"
              />
            </div>

            <div className="space-y-1.5">
              <label className="text-[11px] font-medium text-zinc-500 dark:text-zinc-400">
                Status Stamp
              </label>
              <SegmentedControl<InvoiceStatus>
                ariaLabel="Invoice status stamp"
                options={STATUS_OPTIONS}
                value={data.status}
                onChange={(status) => setData((prev) => ({ ...prev, status }))}
                className="w-full justify-between [&>button]:flex-1 [&>button]:px-1.5"
              />
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label className="text-[11px] font-medium text-zinc-500 dark:text-zinc-400">
                  Invoice #
                </label>
                <input
                  value={data.invoiceNumber}
                  onChange={(e) => setData({ ...data, invoiceNumber: e.target.value })}
                  className={`${inputBaseClass} mt-1 font-mono tabular-nums`}
                />
              </div>
              <div>
                <label className="text-[11px] font-medium text-zinc-500 dark:text-zinc-400">
                  Currency
                </label>
                <select
                  value={data.currency}
                  onChange={(e) => setData({ ...data, currency: e.target.value })}
                  className={`${inputBaseClass} mt-1 font-mono`}
                >
                  {Object.keys(CURRENCIES).map((c) => (
                    <option key={c} value={c}>
                      {c} ({CURRENCIES[c].trim()})
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="text-[11px] font-medium text-zinc-500 dark:text-zinc-400">
                  Issue Date
                </label>
                <input
                  type="date"
                  value={data.date}
                  onChange={(e) => setData({ ...data, date: e.target.value })}
                  className={`${inputBaseClass} mt-1 font-mono tabular-nums`}
                />
              </div>
              <div>
                <label className="text-[11px] font-medium text-zinc-500 dark:text-zinc-400">
                  Due Date
                </label>
                <input
                  type="date"
                  value={data.dueDate}
                  onChange={(e) => setData({ ...data, dueDate: e.target.value })}
                  className={`${inputBaseClass} mt-1 font-mono tabular-nums`}
                />
              </div>
            </div>

            <button
              type="button"
              onClick={handleDownloadDueDateIcs}
              className="inline-flex h-8 w-full items-center justify-center gap-1.5 rounded-md border border-zinc-200/80 dark:border-zinc-800/80 bg-zinc-50 dark:bg-[#09090B] px-3 text-xs font-medium text-zinc-800 transition-colors hover:border-zinc-300 hover:bg-white hover:text-zinc-950 dark:text-zinc-200 dark:hover:border-zinc-700 dark:hover:bg-zinc-900 dark:hover:text-white"
            >
              <CalendarPlus className="h-3.5 w-3.5" />
              <span>Add Due Date to Calendar (.ics)</span>
            </button>
          </div>
        </InspectorSection>

        <InspectorSection title="Parties & Clients" badge={String(clients.length)} defaultOpen>
          <div className="space-y-3">
            <ClientDirectory
              clients={clients}
              currentToName={data.toName}
              currentToDetails={data.toDetails}
              onSelectClient={handleSelectClient}
              onSaveClient={handleSaveClient}
              onDeleteClient={handleDeleteClient}
            />

            <div className="space-y-1.5">
              <label className="text-[11px] font-medium text-zinc-500 dark:text-zinc-400">
                From (Sender)
              </label>
              <input
                value={data.fromName}
                placeholder="Your Studio / Name"
                onChange={(e) => setData({ ...data, fromName: e.target.value })}
                className={inputBaseClass}
              />
              <textarea
                rows={2}
                value={data.fromDetails}
                placeholder="Email, address, tax ID..."
                onChange={(e) => setData({ ...data, fromDetails: e.target.value })}
                className={inputBaseClass}
              />
            </div>

            <div className="space-y-1.5">
              <label className="text-[11px] font-medium text-zinc-500 dark:text-zinc-400">
                Bill To (Client)
              </label>
              <input
                value={data.toName}
                placeholder="Client Name / Company"
                onChange={(e) => setData({ ...data, toName: e.target.value })}
                className={inputBaseClass}
              />
              <textarea
                rows={2}
                value={data.toDetails}
                placeholder="Client email, address, VAT / Tax ID..."
                onChange={(e) => setData({ ...data, toDetails: e.target.value })}
                className={inputBaseClass}
              />
            </div>
          </div>
        </InspectorSection>

        <InspectorSection
          title="Line Items"
          badge={`${data.items.length}`}
          defaultOpen
          action={
            <button
              type="button"
              onClick={addItem}
              className="inline-flex h-6 items-center gap-1 rounded-md border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#09090B] px-2 text-[11px] font-medium text-zinc-700 transition-colors hover:border-zinc-300 hover:text-zinc-950 dark:text-zinc-300 dark:hover:border-zinc-700 dark:hover:text-white"
            >
              <Plus className="h-3 w-3" /> Add
            </button>
          }
        >
          <div className="space-y-2.5 sm:space-y-2">
            <div className="hidden grid-cols-12 gap-1.5 font-mono text-[10px] uppercase tracking-wider text-zinc-400 sm:grid">
              <span className="col-span-6">Description</span>
              <span className="col-span-2 text-right">Qty</span>
              <span className="col-span-3 text-right">Rate</span>
              <span className="col-span-1" />
            </div>
            {data.items.map((item) => (
              <div
                key={item.id}
                className="grid grid-cols-12 items-center gap-1.5 rounded-lg border border-zinc-200/70 p-2 sm:rounded-none sm:border-0 sm:p-0 dark:border-zinc-800/70"
              >
                <input
                  value={item.description}
                  placeholder="Service or item"
                  onChange={(e) => updateItem(item.id, 'description', e.target.value)}
                  className={`${inputBaseClass} col-span-12 sm:col-span-6`}
                />
                <input
                  type="number"
                  min="0"
                  step="any"
                  aria-label="Quantity"
                  placeholder="Qty"
                  value={item.qty}
                  onChange={(e) =>
                    updateItem(item.id, 'qty', Math.max(0, Number(e.target.value) || 0))
                  }
                  className={`${inputBaseClass} col-span-4 sm:col-span-2 px-1.5 text-right font-mono tabular-nums`}
                />
                <input
                  type="number"
                  min="0"
                  step="any"
                  aria-label="Rate"
                  placeholder="Rate"
                  value={item.rate}
                  onChange={(e) =>
                    updateItem(item.id, 'rate', Math.max(0, Number(e.target.value) || 0))
                  }
                  className={`${inputBaseClass} col-span-6 sm:col-span-3 px-1.5 text-right font-mono tabular-nums`}
                />
                <button
                  type="button"
                  onClick={() => removeItem(item.id)}
                  disabled={data.items.length <= 1}
                  aria-label="Remove line item"
                  className="col-span-2 sm:col-span-1 flex h-8 sm:h-7 items-center justify-center rounded text-zinc-400 hover:bg-red-500/10 hover:text-red-600 disabled:opacity-30 dark:hover:text-red-400"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            ))}
          </div>
        </InspectorSection>

        <InspectorSection
          title="Tax, Discount & Deposit"
          badge={formatCurrency(totals.balanceDue, data.currency)}
          defaultOpen
        >
          <div className="space-y-3">
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
              <div>
                <label className="text-[11px] font-medium text-zinc-500 dark:text-zinc-400">
                  Tax %
                </label>
                <input
                  type="number"
                  min="0"
                  step="any"
                  value={data.taxPercent}
                  onChange={(e) =>
                    setData({ ...data, taxPercent: Math.max(0, Number(e.target.value) || 0) })
                  }
                  className={`${inputBaseClass} mt-1 text-right font-mono tabular-nums`}
                />
              </div>
              <div>
                <label className="text-[11px] font-medium text-zinc-500 dark:text-zinc-400">
                  Discount %
                </label>
                <input
                  type="number"
                  min="0"
                  step="any"
                  value={data.discountPercent}
                  onChange={(e) =>
                    setData({ ...data, discountPercent: Math.max(0, Number(e.target.value) || 0) })
                  }
                  className={`${inputBaseClass} mt-1 text-right font-mono tabular-nums`}
                />
              </div>
              <div>
                <label className="text-[11px] font-medium text-zinc-500 dark:text-zinc-400">
                  Deposit / Paid
                </label>
                <input
                  type="number"
                  min="0"
                  step="any"
                  aria-label="Deposit or amount paid"
                  value={data.amountPaid}
                  onChange={(e) =>
                    setData({ ...data, amountPaid: Math.max(0, Number(e.target.value) || 0) })
                  }
                  className={`${inputBaseClass} mt-1 text-right font-mono tabular-nums`}
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2 rounded-lg border border-zinc-200/80 dark:border-zinc-800/80 bg-zinc-50/70 dark:bg-zinc-900/50 p-2.5 text-xs">
              <div>
                <p className="font-mono text-[10px] uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
                  Grand Total
                </p>
                <p className="mt-0.5 font-mono text-xs font-semibold tabular-nums text-zinc-900 dark:text-zinc-100">
                  {formatCurrency(totals.total, data.currency)}
                </p>
              </div>
              <div className="text-right">
                <p className="font-mono text-[10px] uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
                  Balance Due
                </p>
                <p className="mt-0.5 font-mono text-sm font-bold tabular-nums text-zinc-950 dark:text-white">
                  {formatCurrency(totals.balanceDue, data.currency)}
                </p>
              </div>
            </div>
          </div>
        </InspectorSection>

        <InspectorSection
          title="Payment QR & Notes"
          badge={qrDataUrl ? 'QR Active' : undefined}
          defaultOpen
        >
          <div className="space-y-3">
            <div>
              <div className="flex items-center justify-between gap-2">
                <label className="inline-flex items-center gap-1.5 text-[11px] font-medium text-zinc-500 dark:text-zinc-400">
                  <QrCode className="h-3 w-3" /> Payment URL (Auto QR)
                </label>
                {data.paymentUrl && (
                  <button
                    type="button"
                    onClick={() => setData((prev) => ({ ...prev, paymentUrl: '' }))}
                    className="font-mono text-[10px] text-zinc-500 hover:text-zinc-950 dark:hover:text-zinc-200"
                  >
                    Clear
                  </button>
                )}
              </div>
              <input
                type="url"
                value={data.paymentUrl}
                onChange={(e) => setData({ ...data, paymentUrl: e.target.value })}
                placeholder="https://pay.studio.com/inv/001"
                className={`${inputBaseClass} mt-1 font-mono`}
              />
              {qrDataUrl && (
                <p className="mt-1 font-mono text-[10px] text-emerald-700 dark:text-emerald-400">
                  Embedded locally in preview & vector PDF.
                </p>
              )}
            </div>

            <div>
              <label className="text-[11px] font-medium text-zinc-500 dark:text-zinc-400">
                Notes & Payment Terms
              </label>
              <textarea
                rows={3}
                value={data.notes}
                placeholder="Bank details, IBAN, wire instructions, thank you note..."
                onChange={(e) => setData({ ...data, notes: e.target.value })}
                className={`${inputBaseClass} mt-1`}
              />
            </div>
          </div>
        </InspectorSection>

        <InspectorSection title="Branding & Signature" defaultOpen>
          <div className="space-y-3.5">
            <div className="space-y-2">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-medium text-zinc-700 dark:text-zinc-300">
                  Company Logo
                </span>
                <span className="rounded border border-zinc-200/80 dark:border-zinc-700/80 bg-zinc-100 dark:bg-zinc-900 px-1.5 py-0.2 font-mono text-[10px] uppercase text-zinc-600 dark:text-zinc-400">
                  Pro
                </span>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <label className="inline-flex h-7 cursor-pointer items-center gap-1.5 rounded-md border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#09090B] px-2.5 text-xs font-medium text-zinc-800 transition-colors hover:border-zinc-300 hover:text-zinc-950 dark:text-zinc-200 dark:hover:border-zinc-700 dark:hover:text-white">
                  <Upload className="h-3.5 w-3.5" />
                  <span>{data.logoDataUrl ? 'Replace Logo' : 'Upload Logo'}</span>
                  <input
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={(e) => {
                      handleLogoUpload(e.target.files?.[0]);
                      e.target.value = '';
                    }}
                  />
                </label>
                {data.logoDataUrl && (
                  <button
                    type="button"
                    onClick={() => setData((prev) => ({ ...prev, logoDataUrl: '' }))}
                    className="h-7 rounded-md border border-zinc-200/80 dark:border-zinc-800/80 px-2 text-xs text-zinc-500 hover:border-red-300 hover:text-red-600 dark:hover:text-red-400"
                  >
                    Remove
                  </button>
                )}
              </div>

              {data.logoDataUrl && (
                <div className="flex items-center justify-between gap-2 rounded-lg border border-zinc-200/80 dark:border-zinc-800/80 bg-zinc-50/70 dark:bg-zinc-900/50 p-2">
                  <div className="flex items-center gap-2.5">
                    <div className="rounded border border-zinc-200 bg-white p-1">
                      <img
                        src={data.logoDataUrl}
                        alt="Attached logo"
                        className="h-6 max-w-[80px] object-contain"
                      />
                    </div>
                    <span className="font-mono text-[10px] text-zinc-500 dark:text-zinc-400">
                      {isPro ? 'Active on invoice' : 'Staged (Pro required)'}
                    </span>
                  </div>
                  {!isPro && (
                    <button
                      type="button"
                      onClick={openProModal}
                      className="inline-flex items-center gap-1 rounded bg-zinc-950 px-2 py-0.5 text-[10px] font-medium text-white dark:bg-white dark:text-zinc-950"
                    >
                      <Lock className="h-2.5 w-2.5" /> Unlock
                    </button>
                  )}
                </div>
              )}
            </div>

            <div className="flex items-center justify-between gap-3 rounded-lg border border-zinc-200/80 dark:border-zinc-800/80 bg-zinc-50/60 dark:bg-zinc-900/40 px-3 py-2">
              <div className="min-w-0">
                <p className="text-xs font-medium text-zinc-800 dark:text-zinc-200">
                  Remove Footer Branding
                </p>
                <p className="font-mono text-[10px] text-zinc-500 dark:text-zinc-400">
                  Pro • White-label PDF & print
                </p>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={data.hideBranding}
                aria-label="Remove footer branding"
                onClick={() => {
                  if (!isPro) {
                    openProModal();
                    return;
                  }
                  setData((prev) => ({ ...prev, hideBranding: !prev.hideBranding }));
                }}
                className={`relative inline-flex h-5 w-9 shrink-0 items-center rounded-full border transition-colors ${
                  data.hideBranding && isPro
                    ? 'border-zinc-950 bg-zinc-950 dark:border-white dark:bg-white'
                    : 'border-zinc-300 bg-zinc-200 dark:border-zinc-700 dark:bg-zinc-800'
                }`}
              >
                <span
                  className={`inline-block h-3.5 w-3.5 rounded-full transition-transform ${
                    data.hideBranding && isPro
                      ? 'translate-x-4 bg-white dark:bg-zinc-950'
                      : 'translate-x-0.5 bg-white dark:bg-zinc-300'
                  }`}
                />
              </button>
            </div>

            <SignaturePad
              isPro={isPro}
              signatureDataUrl={data.signatureDataUrl}
              signatureName={data.signatureName}
              onChangeSignature={(signatureDataUrl) =>
                setData((prev) => ({ ...prev, signatureDataUrl }))
              }
              onChangeSignatureName={(signatureName) =>
                setData((prev) => ({ ...prev, signatureName }))
              }
            />
          </div>
        </InspectorSection>

        <InspectorSection
          title="Saved Invoices"
          badge={String(savedList.length)}
          defaultOpen={savedList.length > 0}
          action={
            <button
              type="button"
              onClick={handleSaveLocal}
              className="inline-flex h-6 items-center gap-1 rounded-md border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#09090B] px-2 text-[11px] font-medium text-zinc-700 transition-colors hover:border-zinc-300 hover:text-zinc-950 dark:text-zinc-300 dark:hover:border-zinc-700 dark:hover:text-white"
            >
              <Save className="h-3 w-3" /> Save (Pro)
            </button>
          }
        >
          {savedList.length === 0 ? (
            <p className="text-xs text-zinc-500 dark:text-zinc-400">
              No saved invoices yet. Save snapshots locally to IndexedDB for instant recall.
            </p>
          ) : (
            <div className="space-y-1.5">
              {savedList.map((rec) => (
                <div
                  key={rec.id}
                  className="flex items-center justify-between gap-2 rounded-md border border-zinc-200/80 dark:border-zinc-800/80 bg-zinc-50/70 dark:bg-zinc-900/50 px-2.5 py-1.5 text-xs"
                >
                  <button
                    type="button"
                    onClick={() => {
                      setData(normalizeInvoiceData(rec.payload));
                      flashStatus(`Loaded ${rec.name}`);
                    }}
                    className="truncate text-left font-medium text-zinc-900 hover:underline dark:text-zinc-100"
                  >
                    {rec.name}
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDeleteSaved(rec.id)}
                    aria-label={`Delete ${rec.name}`}
                    className="shrink-0 text-[11px] text-zinc-400 hover:text-red-600 dark:hover:text-red-400"
                  >
                    Delete
                  </button>
                </div>
              ))}
            </div>
          )}
        </InspectorSection>
      </aside>

      <section className="min-w-0 flex-1 space-y-3">
        <div className="no-print flex flex-wrap items-center justify-between gap-2.5 rounded-xl border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#111113] px-3.5 py-2.5">
          <div className="flex flex-wrap items-center gap-2.5">
            <SegmentedControl<PaperSize>
              ariaLabel="Paper size"
              options={PAPER_SIZE_OPTIONS}
              value={data.paperSize}
              onChange={(paperSize) => setData((prev) => ({ ...prev, paperSize }))}
            />
            <SegmentedControl<ZoomMode>
              ariaLabel="Preview zoom"
              options={ZOOM_OPTIONS}
              value={zoomMode}
              onChange={setZoomMode}
            />
            <span className="hidden font-mono text-[11px] tabular-nums text-zinc-500 dark:text-zinc-400 sm:inline">
              {displayedZoomPercent}% • {paperSpec.label}
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={handleShareLink}
              className="inline-flex h-8 items-center gap-1.5 rounded-md border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#111113] px-2.5 text-xs font-medium text-zinc-700 transition-colors hover:border-zinc-300 hover:text-zinc-950 dark:text-zinc-300 dark:hover:border-zinc-700 dark:hover:text-white"
            >
              {shareCopied ? (
                <>
                  <Check className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" /> Copied
                </>
              ) : (
                <>
                  <Link2 className="h-3.5 w-3.5" /> Share Link
                </>
              )}
            </button>
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex h-8 items-center gap-1.5 rounded-md border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#111113] px-2.5 text-xs font-medium text-zinc-700 transition-colors hover:border-zinc-300 hover:text-zinc-950 dark:text-zinc-300 dark:hover:border-zinc-700 dark:hover:text-white"
            >
              <Printer className="h-3.5 w-3.5" /> Print
            </button>
            <button
              type="button"
              onClick={handleSaveLocal}
              className="inline-flex h-8 items-center gap-1.5 rounded-md border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#111113] px-2.5 text-xs font-medium text-zinc-700 transition-colors hover:border-zinc-300 hover:text-zinc-950 dark:text-zinc-300 dark:hover:border-zinc-700 dark:hover:text-white"
            >
              <Save className="h-3.5 w-3.5" /> Save
            </button>
            <button
              type="button"
              disabled={isExportingPdf}
              onClick={handleDownloadPdf}
              className="inline-flex h-8 items-center gap-1.5 rounded-md bg-zinc-950 px-3 text-xs font-medium text-white transition-colors hover:bg-zinc-800 disabled:opacity-55 dark:bg-white dark:text-zinc-950 dark:hover:bg-zinc-200"
            >
              {isExportingPdf ? (
                <>
                  <Loader2 className="h-3.5 w-3.5 animate-spin" /> Exporting...
                </>
              ) : (
                <>
                  <Download className="h-3.5 w-3.5" /> Download PDF
                </>
              )}
            </button>
          </div>
        </div>

        <div
          ref={stageRef}
          className="workbench-canvas overflow-x-auto rounded-xl border border-zinc-200/80 dark:border-zinc-800/80 p-4 sm:p-6 print:overflow-visible print:border-0 print:bg-white print:p-0"
        >
          <div
            className="mx-auto print:h-auto! print:w-full!"
            style={{
              width: `${scaledWidth}px`,
              height: `${scaledHeight}px`,
            }}
          >
            <div
              ref={paperRef}
              className="flex origin-top-left flex-col border border-zinc-200/90 bg-white shadow-xl shadow-zinc-950/10 dark:shadow-black/45 print:min-h-0! print:w-full! print:transform-none! print:border-0 print:shadow-none"
              style={{
                width: `${paperSpec.width}px`,
                minHeight: `${paperSpec.minHeight}px`,
                transform: `scale(${activeScale})`,
              }}
            >
              <InvoicePreview data={data} isPro={isPro} qrDataUrl={qrDataUrl} />
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
