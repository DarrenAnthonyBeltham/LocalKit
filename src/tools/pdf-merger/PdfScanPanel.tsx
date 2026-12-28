import { useEffect, useRef, useState } from 'react';
import {
  ArrowRight,
  CheckCircle2,
  ClipboardCheck,
  Download,
  Eye,
  FilePlus2,
  Layers,
  Loader2,
  RotateCcw,
  RotateCw,
  ScanLine,
  ScanText,
  Sparkles,
  Trash2,
  Wand2,
} from 'lucide-react';
import OcrLanguageSelect from '../../components/ui/OcrLanguageSelect';
import {
  EmptyWorkbench,
  InspectorSection,
  SegmentedControl,
  SliderField,
} from '../../components/ui/StudioControls';
import {
  applyFlatFieldNormalization,
  applySauvolaBinarization,
  estimateSkewAngleDeg,
  releaseOcrWorker,
  runSmartDualPassOcr,
} from '../../lib/ocr-engine';
import { buildA4PdfBytesFromCanvases, downloadBlob } from './pdfExporter';
import type { ScanFilterMode } from './types';

interface PdfScanPanelProps {
  onAppendCleanedPdf: (pdfBytes: Uint8Array, filename: string, pageCount: number) => boolean;
  onSwitchToOrganize: () => void;
  onError: (message: string) => void;
}

interface ScanSettings {
  rotation90: number;
  deskewDeg: number;
  filterMode: ScanFilterMode;
  adaptive: boolean;
  contrast: number;
  brightness: number;
  threshold: number;
}

interface ScanItem extends ScanSettings {
  id: string;
  name: string;
  file: File;
  previewCanvas: HTMLCanvasElement;
  naturalWidth: number;
  naturalHeight: number;
}

const FILTER_OPTIONS: readonly { value: ScanFilterMode; label: string }[] = [
  { value: 'original', label: 'Color' },
  { value: 'grayscale', label: 'Grayscale' },
  { value: 'binarize', label: 'B&W Scan' },
];

const DEFAULT_SCAN_SETTINGS: ScanSettings = {
  rotation90: 0,
  deskewDeg: 0,
  filterMode: 'binarize',
  adaptive: true,
  contrast: 1.35,
  brightness: 12,
  threshold: 148,
};

function clampByte(value: number): number {
  if (value <= 0) return 0;
  if (value >= 255) return 255;
  return value;
}

async function decodeFileToCanvas(
  file: File,
  maxEdge: number
): Promise<{ canvas: HTMLCanvasElement; naturalWidth: number; naturalHeight: number }> {
  if (typeof createImageBitmap === 'function') {
    const bitmap = await createImageBitmap(file);
    try {
      const naturalWidth = Math.max(1, bitmap.width);
      const naturalHeight = Math.max(1, bitmap.height);
      const scale = Math.min(1, maxEdge / Math.max(naturalWidth, naturalHeight));
      const canvas = document.createElement('canvas');
      canvas.width = Math.max(1, Math.round(naturalWidth * scale));
      canvas.height = Math.max(1, Math.round(naturalHeight * scale));
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        throw new Error('Unable to initialize canvas context.');
      }
      ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
      return { canvas, naturalWidth, naturalHeight };
    } finally {
      bitmap.close();
    }
  }

  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('Unable to decode image file.'));
      el.src = objectUrl;
    });
    const naturalWidth = Math.max(1, img.naturalWidth || img.width);
    const naturalHeight = Math.max(1, img.naturalHeight || img.height);
    const scale = Math.min(1, maxEdge / Math.max(naturalWidth, naturalHeight));
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(naturalWidth * scale));
    canvas.height = Math.max(1, Math.round(naturalHeight * scale));
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      throw new Error('Unable to initialize canvas context.');
    }
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
    return { canvas, naturalWidth, naturalHeight };
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

function renderFilteredScan(
  sourceCanvas: HTMLCanvasElement,
  settings: ScanSettings,
  targetCanvas: HTMLCanvasElement,
  bypassFilter = false
): void {
  const srcW = Math.max(1, sourceCanvas.width);
  const srcH = Math.max(1, sourceCanvas.height);

  if (bypassFilter) {
    targetCanvas.width = srcW;
    targetCanvas.height = srcH;
    const ctx = targetCanvas.getContext('2d');
    if (ctx) {
      ctx.drawImage(sourceCanvas, 0, 0);
    }
    return;
  }

  const totalRad = ((settings.rotation90 + settings.deskewDeg) * Math.PI) / 180;
  const cos = Math.abs(Math.cos(totalRad));
  const sin = Math.abs(Math.sin(totalRad));
  const outW = Math.max(1, Math.round(srcW * cos + srcH * sin));
  const outH = Math.max(1, Math.round(srcW * sin + srcH * cos));

  targetCanvas.width = outW;
  targetCanvas.height = outH;
  const ctx = targetCanvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) return;

  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, outW, outH);

  ctx.save();
  ctx.translate(outW / 2, outH / 2);
  ctx.rotate(totalRad);
  ctx.drawImage(sourceCanvas, -srcW / 2, -srcH / 2, srcW, srcH);
  ctx.restore();

  const needsPixelPass =
    settings.filterMode !== 'original' ||
    settings.contrast !== 1 ||
    settings.brightness !== 0;

  if (!needsPixelPass) return;

  const imageData = ctx.getImageData(0, 0, outW, outH);
  const data = imageData.data;
  const contrast = settings.contrast;
  const brightness = settings.brightness;
  const threshold = settings.threshold;
  const mode = settings.filterMode;

  if (settings.adaptive && mode === 'binarize') {
    const sauvolaK = 0.08 + ((220 - Math.max(60, Math.min(220, threshold))) / 160) * 0.24;
    applySauvolaBinarization(data, outW, outH, sauvolaK);
    ctx.putImageData(imageData, 0, 0);
    return;
  }

  if (settings.adaptive && mode === 'grayscale') {
    applyFlatFieldNormalization(data, outW, outH, 0.4);
    ctx.putImageData(imageData, 0, 0);
    return;
  }

  for (let i = 0; i < data.length; i += 4) {
    const r = clampByte((data[i] - 128) * contrast + 128 + brightness);
    const g = clampByte((data[i + 1] - 128) * contrast + 128 + brightness);
    const b = clampByte((data[i + 2] - 128) * contrast + 128 + brightness);

    if (mode === 'original') {
      data[i] = r;
      data[i + 1] = g;
      data[i + 2] = b;
    } else {
      const luma = 0.299 * r + 0.587 * g + 0.114 * b;
      const out = mode === 'binarize' ? (luma >= threshold ? 255 : 0) : luma;
      data[i] = out;
      data[i + 1] = out;
      data[i + 2] = out;
    }
  }

  ctx.putImageData(imageData, 0, 0);
}

async function createSampleScanPhotoFile(): Promise<File> {
  const canvas = document.createElement('canvas');
  canvas.width = 960;
  canvas.height = 1280;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Unable to generate sample scan.');
  }

  const bgGrad = ctx.createLinearGradient(0, 0, 960, 1280);
  bgGrad.addColorStop(0, '#c8c3b8');
  bgGrad.addColorStop(0.5, '#d6d1c6');
  bgGrad.addColorStop(1, '#aea89d');
  ctx.fillStyle = bgGrad;
  ctx.fillRect(0, 0, 960, 1280);

  ctx.save();
  ctx.translate(480, 640);
  ctx.rotate((-3.5 * Math.PI) / 180);

  const paperGrad = ctx.createLinearGradient(-340, -500, 340, 500);
  paperGrad.addColorStop(0, '#f3efe6');
  paperGrad.addColorStop(0.65, '#e8e2d5');
  paperGrad.addColorStop(1, '#d3ccbe');
  ctx.fillStyle = paperGrad;
  ctx.fillRect(-350, -510, 700, 1020);

  ctx.strokeStyle = '#6f6a60';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(-290, -400);
  ctx.lineTo(290, -400);
  ctx.stroke();

  ctx.fillStyle = '#3c3934';
  ctx.font = 'bold 30px monospace';
  ctx.fillText('FIELD NOTES / RECEIPT #408', -290, -425);

  ctx.font = '20px sans-serif';
  const lines = [
    'Client: LocalKit Studio Workbench',
    'Date: 2026-12-15',
    'Subject: On-site inspection & sign-off',
    '------------------------------------------',
    '1. Verify cable routing along North wall',
    '2. Confirm power draw under 420W peak',
    '3. Archive signed delivery slip locally',
    '4. Deskew +3.5 deg & binarize for PDF',
    '------------------------------------------',
    'TOTAL DUE: $1,240.00 (PAID)',
  ];
  lines.forEach((line, idx) => {
    ctx.fillStyle = idx % 2 === 0 ? '#423f39' : '#524e47';
    ctx.fillText(line, -290, -330 + idx * 54);
  });

  ctx.strokeStyle = '#33312d';
  ctx.lineWidth = 3;
  ctx.strokeRect(-290, 260, 580, 150);
  ctx.font = 'bold 22px monospace';
  ctx.fillStyle = '#3b3833';
  ctx.fillText('AUTHORIZED SIGNATURE', -265, 305);

  ctx.beginPath();
  ctx.moveTo(-260, 370);
  ctx.quadraticCurveTo(-180, 320, -120, 368);
  ctx.quadraticCurveTo(-70, 395, 10, 345);
  ctx.quadraticCurveTo(60, 330, 110, 365);
  ctx.stroke();

  ctx.restore();

  const blob = await new Promise<Blob>((resolve, reject) => {
    canvas.toBlob(
      (result) => {
        if (result) resolve(result);
        else reject(new Error('Failed to encode sample photo.'));
      },
      'image/jpeg',
      0.86
    );
  });
  canvas.width = 0;
  canvas.height = 0;
  return new File([blob], 'sample-note-photo.jpg', { type: 'image/jpeg' });
}

export default function PdfScanPanel({
  onAppendCleanedPdf,
  onSwitchToOrganize,
  onError,
}: PdfScanPanelProps) {
  const [items, setItems] = useState<ScanItem[]>([]);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [showOriginal, setShowOriginal] = useState(false);
  const [busy, setBusy] = useState(false);
  const [ocrBusy, setOcrBusy] = useState(false);
  const [ocrText, setOcrText] = useState('');
  const [ocrConfidence, setOcrConfidence] = useState<number | null>(null);
  const [copiedOcr, setCopiedOcr] = useState(false);
  const [addedBanner, setAddedBanner] = useState<string>('');
  const [previewDims, setPreviewDims] = useState<{ w: number; h: number }>({
    w: 0,
    h: 0,
  });

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const previewCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const itemsRef = useRef<ScanItem[]>([]);
  itemsRef.current = items;

  useEffect(() => {
    return () => {
      for (const item of itemsRef.current) {
        item.previewCanvas.width = 0;
        item.previewCanvas.height = 0;
      }
      void releaseOcrWorker();
    };
  }, []);

  const activeItem = items.find((item) => item.id === activeId) ?? items[0] ?? null;

  useEffect(() => {
    if (!activeItem || !previewCanvasRef.current) return;
    renderFilteredScan(
      activeItem.previewCanvas,
      activeItem,
      previewCanvasRef.current,
      showOriginal
    );
    setPreviewDims({
      w: previewCanvasRef.current.width,
      h: previewCanvasRef.current.height,
    });
  }, [activeItem, showOriginal]);

  async function handlePhotoUpload(files: FileList | File[] | null) {
    if (!files || files.length === 0) return;
    onError('');
    setAddedBanner('');
    setBusy(true);

    const fileArr = Array.isArray(files) ? files : Array.from(files);
    const created: ScanItem[] = [];
    const failed: string[] = [];

    try {
      for (const file of fileArr) {
        const lower = file.name.toLowerCase();
        const isImage =
          file.type.startsWith('image/') ||
          /\.(jpe?g|png|webp|bmp)$/i.test(lower);
        if (!isImage) {
          failed.push(file.name);
          continue;
        }
        try {
          const decoded = await decodeFileToCanvas(file, 1000);
          created.push({
            id: crypto.randomUUID(),
            name: file.name,
            file,
            previewCanvas: decoded.canvas,
            naturalWidth: decoded.naturalWidth,
            naturalHeight: decoded.naturalHeight,
            ...DEFAULT_SCAN_SETTINGS,
          });
        } catch {
          failed.push(file.name);
        }
      }

      if (failed.length > 0) {
        onError(
          `Could not decode ${failed.map((n) => `"${n}"`).join(', ')}. Upload JPG, PNG, or WebP photos.`
        );
      }

      if (created.length > 0) {
        setItems((prev) => [...prev, ...created]);
        setActiveId(created[0].id);
      }
    } finally {
      setBusy(false);
    }
  }

  async function handleLoadSamplePhoto() {
    if (busy) return;
    onError('');
    setAddedBanner('');
    setBusy(true);
    try {
      const sampleFile = await createSampleScanPhotoFile();
      setBusy(false);
      await handlePhotoUpload([sampleFile]);
    } catch {
      onError('Could not generate sample document photo.');
      setBusy(false);
    }
  }

  function updateActiveSettings(patch: Partial<ScanSettings>) {
    if (!activeItem) return;
    setAddedBanner('');
    setItems((prev) =>
      prev.map((item) => (item.id === activeItem.id ? { ...item, ...patch } : item))
    );
  }

  function handleAutoDeskew() {
    if (!activeItem) return;
    onError('');
    const tempCanvas = document.createElement('canvas');
    try {
      const swap = activeItem.rotation90 === 90 || activeItem.rotation90 === 270;
      const w = swap ? activeItem.previewCanvas.height : activeItem.previewCanvas.width;
      const h = swap ? activeItem.previewCanvas.width : activeItem.previewCanvas.height;
      tempCanvas.width = Math.max(1, w);
      tempCanvas.height = Math.max(1, h);
      const ctx = tempCanvas.getContext('2d', { willReadFrequently: true });
      if (!ctx) return;
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, w, h);
      ctx.save();
      ctx.translate(w / 2, h / 2);
      ctx.rotate((activeItem.rotation90 * Math.PI) / 180);
      ctx.drawImage(
        activeItem.previewCanvas,
        -activeItem.previewCanvas.width / 2,
        -activeItem.previewCanvas.height / 2
      );
      ctx.restore();
      const imageData = ctx.getImageData(0, 0, w, h);
      const angle = estimateSkewAngleDeg(imageData.data, w, h);
      updateActiveSettings({ deskewDeg: angle });
      setAddedBanner(
        Math.abs(angle) >= 0.5
          ? `Auto-deskew detected and applied ${angle > 0 ? '+' : ''}${angle.toFixed(1)}° correction.`
          : 'Page looks already level (0.0° skew detected).'
      );
    } catch {
      onError('Could not estimate skew angle for this image.');
    } finally {
      tempCanvas.width = 0;
      tempCanvas.height = 0;
    }
  }

  async function handleExtractOcr() {
    if (!activeItem || ocrBusy) return;
    onError('');
    setCopiedOcr(false);
    setOcrBusy(true);
    let colorCanvas: HTMLCanvasElement | null = null;
    let enhancedCanvas: HTMLCanvasElement | null = null;
    let sauvolaCanvas: HTMLCanvasElement | null = null;
    try {
      const decoded = await decodeFileToCanvas(activeItem.file, 2000);
      colorCanvas = document.createElement('canvas');
      enhancedCanvas = document.createElement('canvas');
      sauvolaCanvas = document.createElement('canvas');
      try {
        renderFilteredScan(
          decoded.canvas,
          { ...activeItem, filterMode: 'original', adaptive: false },
          colorCanvas,
          false
        );
        renderFilteredScan(
          decoded.canvas,
          { ...activeItem, filterMode: 'grayscale', adaptive: true },
          enhancedCanvas,
          false
        );
        renderFilteredScan(
          decoded.canvas,
          { ...activeItem, filterMode: 'binarize', adaptive: true },
          sauvolaCanvas,
          false
        );
      } finally {
        decoded.canvas.width = 0;
        decoded.canvas.height = 0;
      }
      const result = await runSmartDualPassOcr(
        enhancedCanvas,
        sauvolaCanvas,
        activeItem.deskewDeg,
        undefined,
        colorCanvas
      );
      setOcrText(result.text);
      setOcrConfidence(result.confidence);
      if (result.text.trim()) {
        await navigator.clipboard.writeText(result.text).catch(() => {});
        setCopiedOcr(true);
        window.setTimeout(() => setCopiedOcr(false), 3000);
      }
    } catch {
      onError('Failed to run local OCR text extraction on this scan.');
    } finally {
      if (colorCanvas) {
        colorCanvas.width = 0;
        colorCanvas.height = 0;
      }
      if (enhancedCanvas) {
        enhancedCanvas.width = 0;
        enhancedCanvas.height = 0;
      }
      if (sauvolaCanvas) {
        sauvolaCanvas.width = 0;
        sauvolaCanvas.height = 0;
      }
      setOcrBusy(false);
    }
  }

  function removeItem(id: string) {
    setItems((prev) => {
      const target = prev.find((item) => item.id === id);
      if (target) {
        target.previewCanvas.width = 0;
        target.previewCanvas.height = 0;
      }
      const next = prev.filter((item) => item.id !== id);
      if (activeId === id) {
        setActiveId(next[0]?.id ?? null);
      }
      return next;
    });
  }

  async function renderAllCleanedFullRes(): Promise<{
    canvases: HTMLCanvasElement[];
    usePng: boolean;
  }> {
    const outCanvases: HTMLCanvasElement[] = [];
    let anyBinarized = false;

    try {
      for (const item of items) {
        if (item.filterMode === 'binarize') anyBinarized = true;
        const decoded = await decodeFileToCanvas(item.file, 2200);
        const cleaned = document.createElement('canvas');
        try {
          renderFilteredScan(decoded.canvas, item, cleaned, false);
          outCanvases.push(cleaned);
        } finally {
          decoded.canvas.width = 0;
          decoded.canvas.height = 0;
        }
      }
      return { canvases: outCanvases, usePng: anyBinarized };
    } catch (err) {
      for (const c of outCanvases) {
        c.width = 0;
        c.height = 0;
      }
      throw err;
    }
  }

  async function handleAddToStack() {
    if (items.length === 0 || busy) return;
    onError('');
    setAddedBanner('');
    setBusy(true);
    let canvases: HTMLCanvasElement[] = [];
    try {
      const rendered = await renderAllCleanedFullRes();
      canvases = rendered.canvases;
      const baseName =
        items.length === 1
          ? `${items[0].name.replace(/\.[^.]+$/, '')}-cleaned.pdf`
          : `cleaned-scans-${items.length}p.pdf`;
      const pdfBytes = await buildA4PdfBytesFromCanvases(
        canvases,
        rendered.usePng,
        'Cleaned Scan Document'
      );
      const added = onAppendCleanedPdf(pdfBytes, baseName, items.length);
      if (added) {
        setAddedBanner(
          `Added ${items.length} cleaned page${items.length === 1 ? '' : 's'} to Merge Stack.`
        );
      }
    } catch {
      onError('Failed to process cleaned scan pages into PDF.');
    } finally {
      for (const c of canvases) {
        c.width = 0;
        c.height = 0;
      }
      setBusy(false);
    }
  }

  async function handleDownloadCleanedPdf() {
    if (items.length === 0 || busy) return;
    onError('');
    setBusy(true);
    let canvases: HTMLCanvasElement[] = [];
    try {
      const rendered = await renderAllCleanedFullRes();
      canvases = rendered.canvases;
      const baseName =
        items.length === 1
          ? `${items[0].name.replace(/\.[^.]+$/, '')}-cleaned.pdf`
          : `cleaned-scans-${items.length}p.pdf`;
      const pdfBytes = await buildA4PdfBytesFromCanvases(
        canvases,
        rendered.usePng,
        'Cleaned Scan Document'
      );
      downloadBlob(pdfBytes, 'application/pdf', baseName);
    } catch {
      onError('Failed to export cleaned scan PDF.');
    } finally {
      for (const c of canvases) {
        c.width = 0;
        c.height = 0;
      }
      setBusy(false);
    }
  }

  return (
    <div className="space-y-4">
      <input
        ref={fileInputRef}
        type="file"
        accept="image/jpeg,image/png,image/webp,.jpg,.jpeg,.png,.webp"
        multiple
        className="hidden"
        onChange={(event) => {
          void handlePhotoUpload(event.target.files);
          event.target.value = '';
        }}
      />

      <div className="flex flex-col gap-4 lg:flex-row lg:items-start">
        <aside className="w-full shrink-0 overflow-hidden rounded-xl border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#111113] lg:sticky lg:top-16 lg:w-[320px]">
          <InspectorSection
            title="Scan Photos"
            badge={`${items.length} PAGE${items.length === 1 ? '' : 'S'}`}
          >
            <div className="space-y-2">
              {items.length > 0 && (
                <div className="max-h-36 space-y-1 overflow-y-auto pr-0.5">
                  {items.map((item, idx) => {
                    const isActive = activeItem?.id === item.id;
                    return (
                      <div
                        key={item.id}
                        className={`flex items-center justify-between gap-2 rounded-lg border px-2.5 py-1.5 text-xs ${
                          isActive
                            ? 'border-zinc-950 bg-zinc-950 text-white dark:border-white dark:bg-white dark:text-zinc-950'
                            : 'border-zinc-200/80 dark:border-zinc-800/80 bg-zinc-50 dark:bg-[#09090B] text-zinc-800 dark:text-zinc-200'
                        }`}
                      >
                        <button
                          type="button"
                          onClick={() => setActiveId(item.id)}
                          className="min-w-0 flex-1 truncate text-left font-medium"
                        >
                          {String(idx + 1).padStart(2, '0')}. {item.name}
                        </button>
                        <button
                          type="button"
                          aria-label={`Remove ${item.name}`}
                          onClick={() => removeItem(item.id)}
                          className="rounded p-0.5 opacity-75 hover:opacity-100"
                        >
                          <Trash2 className="h-3 w-3" />
                        </button>
                      </div>
                    );
                  })}
                </div>
              )}

              <button
                type="button"
                disabled={busy}
                onClick={() => fileInputRef.current?.click()}
                className="inline-flex h-8 w-full items-center justify-center gap-1.5 rounded-md bg-zinc-950 px-3 text-xs font-medium text-white transition-colors hover:bg-zinc-800 disabled:opacity-45 dark:bg-white dark:text-zinc-950 dark:hover:bg-zinc-200"
              >
                <FilePlus2 className="h-3.5 w-3.5" />
                <span>Upload Phone Photo(s)</span>
              </button>

              <button
                type="button"
                disabled={busy}
                onClick={() => void handleLoadSamplePhoto()}
                className="inline-flex h-8 w-full items-center justify-center gap-1.5 rounded-md border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#09090B] px-3 text-xs font-medium text-zinc-700 transition-colors hover:border-zinc-400 hover:text-zinc-950 disabled:opacity-45 dark:text-zinc-300 dark:hover:border-zinc-600 dark:hover:text-white"
              >
                <Sparkles className="h-3.5 w-3.5" />
                <span>Load Sample Skewed Note</span>
              </button>
            </div>
          </InspectorSection>

          <InspectorSection title="Rotation & Deskew">
            <div className="space-y-3">
              <div className="grid grid-cols-3 gap-1.5">
                <button
                  type="button"
                  disabled={!activeItem}
                  onClick={() =>
                    activeItem &&
                    updateActiveSettings({
                      rotation90: (activeItem.rotation90 + 270) % 360,
                    })
                  }
                  className="inline-flex h-8 items-center justify-center gap-1 rounded-md border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#09090B] text-xs font-medium text-zinc-700 hover:border-zinc-400 disabled:opacity-40 dark:text-zinc-300"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  <span>-90°</span>
                </button>
                <button
                  type="button"
                  disabled={!activeItem}
                  onClick={() =>
                    activeItem &&
                    updateActiveSettings({
                      rotation90: (activeItem.rotation90 + 90) % 360,
                    })
                  }
                  className="inline-flex h-8 items-center justify-center gap-1 rounded-md border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#09090B] text-xs font-medium text-zinc-700 hover:border-zinc-400 disabled:opacity-40 dark:text-zinc-300"
                >
                  <RotateCw className="h-3.5 w-3.5" />
                  <span>+90°</span>
                </button>
                <button
                  type="button"
                  disabled={!activeItem}
                  onClick={() =>
                    activeItem &&
                    updateActiveSettings({
                      rotation90: 0,
                      deskewDeg: 0,
                    })
                  }
                  className="inline-flex h-8 items-center justify-center rounded-md border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#09090B] font-mono text-[11px] font-medium text-zinc-600 hover:border-zinc-400 disabled:opacity-40 dark:text-zinc-400"
                >
                  0° Reset
                </button>
              </div>

              <SliderField
                label="Deskew Angle"
                value={activeItem?.deskewDeg ?? 0}
                min={-15}
                max={15}
                step={0.5}
                unit="°"
                disabled={!activeItem}
                formatValue={(val) => val.toFixed(1)}
                onChange={(deskewDeg) => updateActiveSettings({ deskewDeg })}
              />

              <button
                type="button"
                disabled={!activeItem || busy}
                onClick={handleAutoDeskew}
                className="inline-flex h-8 w-full items-center justify-center gap-1.5 rounded-md border border-zinc-200/80 dark:border-zinc-800/80 bg-zinc-50 dark:bg-[#09090B] px-3 text-xs font-medium text-zinc-800 transition-colors hover:border-zinc-400 hover:text-zinc-950 disabled:opacity-40 dark:text-zinc-200 dark:hover:border-zinc-600 dark:hover:text-white"
              >
                <Wand2 className="h-3.5 w-3.5" />
                <span>Auto-Deskew Page</span>
              </button>
            </div>
          </InspectorSection>

          <InspectorSection title="Tone & Binarize">
            <div className="space-y-3">
              <SegmentedControl
                options={FILTER_OPTIONS}
                value={activeItem?.filterMode ?? 'binarize'}
                onChange={(filterMode) => updateActiveSettings({ filterMode })}
                ariaLabel="Scan filter mode"
                className="w-full grid grid-cols-3"
              />

              {(activeItem?.filterMode ?? 'binarize') !== 'original' && (
                <label className="flex cursor-pointer items-center justify-between gap-2 rounded-md border border-zinc-200/80 dark:border-zinc-800/80 bg-zinc-50 dark:bg-[#09090B] px-2.5 py-2 text-xs text-zinc-700 dark:text-zinc-300">
                  <span className="font-medium">Adaptive Shadow Removal</span>
                  <input
                    type="checkbox"
                    checked={activeItem?.adaptive ?? true}
                    disabled={!activeItem}
                    onChange={(e) => updateActiveSettings({ adaptive: e.target.checked })}
                    className="h-3.5 w-3.5 rounded accent-zinc-950 dark:accent-white"
                  />
                </label>
              )}

              <SliderField
                label="Contrast"
                value={activeItem?.contrast ?? 1.35}
                min={0.5}
                max={2.5}
                step={0.05}
                disabled={!activeItem}
                formatValue={(val) => val.toFixed(2)}
                onChange={(contrast) => updateActiveSettings({ contrast })}
              />

              <SliderField
                label="Brightness"
                value={activeItem?.brightness ?? 12}
                min={-80}
                max={80}
                step={2}
                disabled={!activeItem}
                onChange={(brightness) => updateActiveSettings({ brightness })}
              />

              {(activeItem?.filterMode ?? 'binarize') === 'binarize' && (
                <SliderField
                  label="B&W Threshold"
                  value={activeItem?.threshold ?? 148}
                  min={60}
                  max={220}
                  step={2}
                  disabled={!activeItem}
                  onChange={(threshold) => updateActiveSettings({ threshold })}
                />
              )}

              {activeItem && (
                <button
                  type="button"
                  onClick={() => updateActiveSettings(DEFAULT_SCAN_SETTINGS)}
                  className="inline-flex h-7 w-full items-center justify-center rounded-md border border-zinc-200/80 dark:border-zinc-800/80 bg-zinc-50 dark:bg-[#09090B] font-mono text-[11px] text-zinc-600 hover:border-zinc-400 hover:text-zinc-950 dark:text-zinc-400 dark:hover:text-white"
                >
                  Reset Scan Preset
                </button>
              )}
            </div>
          </InspectorSection>

          <InspectorSection title="Add to Output">
            <div className="space-y-2">
              <button
                type="button"
                disabled={items.length === 0 || busy}
                onClick={() => void handleAddToStack()}
                className="inline-flex h-9 w-full items-center justify-center gap-1.5 rounded-md bg-zinc-950 px-3 text-xs font-semibold text-white transition-colors hover:bg-zinc-800 disabled:opacity-45 dark:bg-white dark:text-zinc-950 dark:hover:bg-zinc-200"
              >
                <Layers className="h-3.5 w-3.5" />
                <span>
                  {busy
                    ? 'Processing Scan...'
                    : `Add Cleaned Page${items.length === 1 ? '' : 's'} to Stack`}
                </span>
              </button>

              <button
                type="button"
                disabled={items.length === 0 || busy}
                onClick={() => void handleDownloadCleanedPdf()}
                className="inline-flex h-8 w-full items-center justify-center gap-1.5 rounded-md border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#09090B] px-3 text-xs font-medium text-zinc-800 transition-colors hover:border-zinc-400 hover:text-zinc-950 disabled:opacity-45 dark:text-zinc-200 dark:hover:border-zinc-600 dark:hover:text-white"
              >
                <Download className="h-3.5 w-3.5" />
                <span>Download Cleaned PDF</span>
              </button>

              <OcrLanguageSelect className="w-full justify-between" />

              <button
                type="button"
                disabled={!activeItem || ocrBusy}
                onClick={() => void handleExtractOcr()}
                className="inline-flex h-8 w-full items-center justify-center gap-1.5 rounded-md border border-zinc-200/80 dark:border-zinc-800/80 bg-zinc-50 dark:bg-[#09090B] px-3 text-xs font-medium text-zinc-800 transition-colors hover:border-zinc-400 hover:text-zinc-950 disabled:opacity-45 dark:text-zinc-200 dark:hover:border-zinc-600 dark:hover:text-white"
              >
                {ocrBusy ? (
                  <>
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    <span>Running Local OCR...</span>
                  </>
                ) : copiedOcr ? (
                  <>
                    <ClipboardCheck className="h-3.5 w-3.5" />
                    <span>OCR Text Copied</span>
                  </>
                ) : (
                  <>
                    <ScanText className="h-3.5 w-3.5" />
                    <span>Extract &amp; Copy OCR Text</span>
                  </>
                )}
              </button>
            </div>
          </InspectorSection>
        </aside>

        <div className="min-w-0 flex-1 space-y-3">
          {addedBanner && (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-zinc-950/20 bg-zinc-950 px-3.5 py-2.5 text-xs text-white dark:border-white/20 dark:bg-white dark:text-zinc-950">
              <div className="flex items-center gap-2 font-medium">
                <CheckCircle2 className="h-4 w-4 shrink-0" />
                <span>{addedBanner}</span>
              </div>
              <button
                type="button"
                onClick={onSwitchToOrganize}
                className="inline-flex h-7 items-center gap-1 rounded-md bg-white/15 px-2.5 text-xs font-semibold hover:bg-white/25 dark:bg-zinc-950/15 dark:hover:bg-zinc-950/25"
              >
                <span>Open Organize &amp; Merge</span>
                <ArrowRight className="h-3.5 w-3.5" />
              </button>
            </div>
          )}

          {!activeItem ? (
            <EmptyWorkbench
              icon={<ScanLine className="h-5 w-5" />}
              title="Clean Up Phone Document Photos"
              description="Upload photos of receipts, whiteboards, or handwritten notes. Deskew crooked angles, boost contrast, binarize to crisp black & white, and push cleaned A4 pages straight into your PDF merge stack."
              primaryActionLabel="Select Document Photo(s)"
              onPrimaryAction={() => fileInputRef.current?.click()}
              sampleActionLabel="Load Sample Skewed Note"
              onLoadSample={() => void handleLoadSamplePhoto()}
              accept="image/jpeg,image/png,image/webp,.jpg,.jpeg,.png,.webp"
              multiple
              onFilesSelected={(files) => void handlePhotoUpload(files)}
              hint="Deskew ±15° • Contrast & Brightness • Grayscale & B&W Threshold • 0B uploaded"
              className="min-h-[480px]"
            />
          ) : (
            <>
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#111113] px-3 py-2">
                <div className="flex items-center gap-2 min-w-0">
                  <span className="truncate text-xs font-semibold text-zinc-950 dark:text-white">
                    {activeItem.name}
                  </span>
                  <span className="rounded border border-zinc-200/80 dark:border-zinc-800/80 bg-zinc-50 dark:bg-[#09090B] px-1.5 py-0.5 font-mono text-[10px] tabular-readout text-zinc-500 dark:text-zinc-400">
                    {previewDims.w} × {previewDims.h}
                  </span>
                </div>

                <button
                  type="button"
                  onClick={() => setShowOriginal((prev) => !prev)}
                  className={`inline-flex h-7 items-center gap-1.5 rounded-md border px-2.5 text-xs font-medium transition-colors ${
                    showOriginal
                      ? 'border-zinc-950 bg-zinc-950 text-white dark:border-white dark:bg-white dark:text-zinc-950'
                      : 'border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#09090B] text-zinc-700 hover:border-zinc-400 dark:text-zinc-300'
                  }`}
                >
                  <Eye className="h-3.5 w-3.5" />
                  <span>{showOriginal ? 'Showing Original' : 'Compare Original'}</span>
                </button>
              </div>

              <div className="workbench-canvas flex min-h-[480px] items-center justify-center rounded-xl border border-zinc-200/80 dark:border-zinc-800/80 p-4 sm:p-6">
                <canvas
                  ref={previewCanvasRef}
                  className="max-h-[680px] max-w-full rounded-lg border border-zinc-200/80 dark:border-zinc-800/80 bg-white shadow-lg"
                />
              </div>

              {ocrText && (
                <div className="rounded-xl border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#111113] p-3">
                  <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span className="text-xs font-semibold text-zinc-950 dark:text-white">
                        Extracted OCR Text
                      </span>
                      {ocrConfidence !== null && (
                        <span className="rounded border border-zinc-200/80 dark:border-zinc-800/80 bg-zinc-50 dark:bg-[#09090B] px-1.5 py-0.5 font-mono text-[10px] tabular-readout text-zinc-500 dark:text-zinc-400">
                          {ocrConfidence}% confidence
                        </span>
                      )}
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        void navigator.clipboard.writeText(ocrText).catch(() => {});
                        setCopiedOcr(true);
                        window.setTimeout(() => setCopiedOcr(false), 2500);
                      }}
                      className="inline-flex h-7 items-center gap-1 rounded-md border border-zinc-200/80 dark:border-zinc-800/80 px-2 text-[11px] font-medium text-zinc-700 hover:border-zinc-400 dark:text-zinc-300"
                    >
                      <ClipboardCheck className="h-3 w-3" />
                      <span>{copiedOcr ? 'Copied' : 'Copy'}</span>
                    </button>
                  </div>
                  <textarea
                    value={ocrText}
                    onChange={(e) => setOcrText(e.target.value)}
                    rows={8}
                    className="w-full rounded-lg border border-zinc-200/80 dark:border-zinc-800/80 bg-zinc-50 dark:bg-[#09090B] p-2.5 font-mono text-xs text-zinc-800 dark:text-zinc-200 focus:border-zinc-400 focus:outline-none"
                  />
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
}
