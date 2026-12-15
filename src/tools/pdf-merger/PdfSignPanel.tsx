import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { PointerEvent as ReactPointerEvent } from 'react';
import {
  Calendar,
  Check,
  ChevronLeft,
  ChevronRight,
  Download,
  Eraser,
  FilePlus2,
  MousePointer2,
  PenTool,
  Trash2,
  Type,
} from 'lucide-react';
import {
  EmptyWorkbench,
  InspectorSection,
  SliderField,
} from '../../components/ui/StudioControls';
import { buildSignedPdfBytes, downloadBlob } from './pdfExporter';
import { renderPdfPageCanvas } from './pdfThumbnails';
import type {
  PageEntry,
  PdfMetadata,
  SignAnnotation,
  SignToolMode,
  SourcePdf,
} from './types';

interface PdfSignPanelProps {
  sources: SourcePdf[];
  pages: PageEntry[];
  metadata: PdfMetadata;
  onAddFiles: (files: FileList | File[] | null) => Promise<void>;
  onLoadSample: () => Promise<void>;
  onError: (message: string) => void;
}

interface SignatureAsset {
  id: string;
  pngBytes: Uint8Array;
  previewUrl: string;
  aspectRatio: number;
}

interface DragOperation {
  kind: 'move' | 'resize';
  annId: string;
  startClientX: number;
  startClientY: number;
  origX: number;
  origY: number;
  origW: number;
  origH: number;
  containerW: number;
  containerH: number;
  lockAspect: boolean;
}

const INK_COLORS: readonly { value: string; label: string }[] = [
  { value: '#09090B', label: 'Ink Black' },
  { value: '#1E3A8A', label: 'Navy' },
  { value: '#1D4ED8', label: 'Royal Blue' },
  { value: '#DC2626', label: 'Red' },
];

const TOOL_BUTTONS: readonly {
  mode: SignToolMode;
  label: string;
  icon: typeof MousePointer2;
}[] = [
  { mode: 'select', label: 'Select', icon: MousePointer2 },
  { mode: 'signature', label: 'Signature', icon: PenTool },
  { mode: 'text', label: 'Text', icon: Type },
  { mode: 'check', label: 'Check', icon: Check },
  { mode: 'date', label: 'Date', icon: Calendar },
];

function getTodayFormatted(): string {
  const now = new Date();
  const yyyy = now.getFullYear();
  const mm = String(now.getMonth() + 1).padStart(2, '0');
  const dd = String(now.getDate()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}`;
}

function clamp(val: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, val));
}

function extractTrimmedSignature(
  canvas: HTMLCanvasElement
): Promise<{ pngBytes: Uint8Array; aspectRatio: number } | null> {
  const ctx = canvas.getContext('2d');
  if (!ctx) return Promise.resolve(null);
  const { width, height } = canvas;
  const imageData = ctx.getImageData(0, 0, width, height);
  const data = imageData.data;

  let minX = width;
  let minY = height;
  let maxX = -1;
  let maxY = -1;

  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const alpha = data[(y * width + x) * 4 + 3];
      if (alpha > 8) {
        if (x < minX) minX = x;
        if (y < minY) minY = y;
        if (x > maxX) maxX = x;
        if (y > maxY) maxY = y;
      }
    }
  }

  if (maxX < minX || maxY < minY) {
    return Promise.resolve(null);
  }

  const pad = 10;
  const cropX = Math.max(0, minX - pad);
  const cropY = Math.max(0, minY - pad);
  const cropW = Math.min(width - cropX, maxX - minX + 1 + pad * 2);
  const cropH = Math.min(height - cropY, maxY - minY + 1 + pad * 2);

  const outCanvas = document.createElement('canvas');
  outCanvas.width = Math.max(1, cropW);
  outCanvas.height = Math.max(1, cropH);
  const outCtx = outCanvas.getContext('2d');
  if (!outCtx) {
    return Promise.resolve(null);
  }
  outCtx.drawImage(canvas, cropX, cropY, cropW, cropH, 0, 0, cropW, cropH);

  return new Promise((resolve) => {
    outCanvas.toBlob((blob) => {
      outCanvas.width = 0;
      outCanvas.height = 0;
      if (!blob) {
        resolve(null);
        return;
      }
      blob
        .arrayBuffer()
        .then((buf) =>
          resolve({
            pngBytes: new Uint8Array(buf),
            aspectRatio: cropW / Math.max(1, cropH),
          })
        )
        .catch(() => resolve(null));
    }, 'image/png');
  });
}

export default function PdfSignPanel({
  sources,
  pages,
  metadata,
  onAddFiles,
  onLoadSample,
  onError,
}: PdfSignPanelProps) {
  const [activePageIndex, setActivePageIndex] = useState(0);
  const [toolMode, setToolMode] = useState<SignToolMode>('signature');
  const [inkColor, setInkColor] = useState<string>('#09090B');
  const [strokeWidth, setStrokeWidth] = useState<number>(3);
  const [defaultText, setDefaultText] = useState<string>('Approved');
  const [defaultDate, setDefaultDate] = useState<string>(getTodayFormatted);
  const [defaultFontSize, setDefaultFontSize] = useState<number>(14);
  const [annotations, setAnnotations] = useState<SignAnnotation[]>([]);
  const [selectedAnnId, setSelectedAnnId] = useState<string | null>(null);
  const [editingAnnId, setEditingAnnId] = useState<string | null>(null);
  const [currentSignature, setCurrentSignature] = useState<SignatureAsset | null>(null);
  const [signatureBank, setSignatureBank] = useState<
    Map<string, { pngBytes: Uint8Array; previewUrl: string }>
  >(() => new Map());
  const [padHasInk, setPadHasInk] = useState(false);
  const [renderState, setRenderState] = useState<'idle' | 'loading' | 'ready' | 'error'>(
    'idle'
  );
  const [pageSizePt, setPageSizePt] = useState<{ width: number; height: number }>({
    width: 595.28,
    height: 841.89,
  });
  const [overlayBoxWidth, setOverlayBoxWidth] = useState<number>(595.28);
  const [flattening, setFlattening] = useState(false);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const sigPadRef = useRef<HTMLCanvasElement | null>(null);
  const padDrawingRef = useRef(false);
  const padLastPointRef = useRef<{ x: number; y: number } | null>(null);
  const pageCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const overlayRef = useRef<HTMLDivElement | null>(null);
  const dragOpRef = useRef<DragOperation | null>(null);
  const createdUrlsRef = useRef<string[]>([]);

  const safePageIndex =
    pages.length === 0 ? 0 : Math.min(activePageIndex, pages.length - 1);
  const activePage = pages[safePageIndex] ?? null;

  const sourceMap = useMemo(() => {
    const map = new Map<string, SourcePdf>();
    for (const src of sources) {
      map.set(src.id, src);
    }
    return map;
  }, [sources]);

  useEffect(() => {
    if (safePageIndex !== activePageIndex) {
      setActivePageIndex(safePageIndex);
    }
  }, [safePageIndex, activePageIndex]);

  useEffect(() => {
    const validPageIds = new Set(pages.map((p) => p.id));
    setAnnotations((prev) => {
      const next = prev.filter((ann) => validPageIds.has(ann.pageId));
      return next.length === prev.length ? prev : next;
    });
  }, [pages]);

  useEffect(() => {
    return () => {
      for (const url of createdUrlsRef.current) {
        URL.revokeObjectURL(url);
      }
      createdUrlsRef.current = [];
    };
  }, []);

  useEffect(() => {
    const element = overlayRef.current;
    if (!element) return;

    const updateWidth = () => {
      const rect = element.getBoundingClientRect();
      if (rect.width > 0) {
        setOverlayBoxWidth(rect.width);
      }
    };
    updateWidth();

    if (typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(updateWidth);
    observer.observe(element);
    return () => observer.disconnect();
  }, [activePage?.id, renderState]);

  useEffect(() => {
    if (!activePage || !pageCanvasRef.current) return;
    const source = sourceMap.get(activePage.sourceId);
    if (!source) return;

    const controller = new AbortController();
    const renderScale = 1.75;
    setRenderState('loading');

    renderPdfPageCanvas(
      source,
      activePage.pageIndex,
      activePage.rotation,
      renderScale,
      pageCanvasRef.current,
      controller.signal
    )
      .then((dims) => {
        if (!controller.signal.aborted && dims.width > 0 && dims.height > 0) {
          setPageSizePt({
            width: dims.width / renderScale,
            height: dims.height / renderScale,
          });
          setRenderState('ready');
        }
      })
      .catch(() => {
        if (!controller.signal.aborted) {
          setRenderState('error');
        }
      });

    return () => {
      controller.abort();
    };
  }, [activePage, sourceMap]);

  const activePageAnnotations = useMemo(() => {
    if (!activePage) return [];
    return annotations.filter((ann) => ann.pageId === activePage.id);
  }, [annotations, activePage]);

  const selectedAnnotation = useMemo(
    () => annotations.find((ann) => ann.id === selectedAnnId) ?? null,
    [annotations, selectedAnnId]
  );

  const commitSignatureFromPad = useCallback(async () => {
    const canvas = sigPadRef.current;
    if (!canvas) return;
    const extracted = await extractTrimmedSignature(canvas);
    if (!extracted) return;

    const blob = new Blob([new Uint8Array(extracted.pngBytes)], { type: 'image/png' });
    const previewUrl = URL.createObjectURL(blob);
    createdUrlsRef.current.push(previewUrl);
    const id = crypto.randomUUID();

    setSignatureBank((prev) => {
      const next = new Map(prev);
      next.set(id, { pngBytes: extracted.pngBytes, previewUrl });
      return next;
    });
    setCurrentSignature({
      id,
      pngBytes: extracted.pngBytes,
      previewUrl,
      aspectRatio: extracted.aspectRatio,
    });
  }, []);

  function getPadCoords(event: ReactPointerEvent<HTMLCanvasElement>) {
    const canvas = event.currentTarget;
    const rect = canvas.getBoundingClientRect();
    const scaleX = canvas.width / Math.max(1, rect.width);
    const scaleY = canvas.height / Math.max(1, rect.height);
    return {
      x: (event.clientX - rect.left) * scaleX,
      y: (event.clientY - rect.top) * scaleY,
    };
  }

  function handlePadPointerDown(event: ReactPointerEvent<HTMLCanvasElement>) {
    event.preventDefault();
    event.currentTarget.setPointerCapture(event.pointerId);
    const pt = getPadCoords(event);
    const ctx = event.currentTarget.getContext('2d');
    if (!ctx) return;
    padDrawingRef.current = true;
    padLastPointRef.current = pt;
    ctx.strokeStyle = inkColor;
    ctx.fillStyle = inkColor;
    ctx.lineWidth = strokeWidth * 1.6;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.arc(pt.x, pt.y, (strokeWidth * 1.6) / 2, 0, Math.PI * 2);
    ctx.fill();
    setPadHasInk(true);
  }

  function handlePadPointerMove(event: ReactPointerEvent<HTMLCanvasElement>) {
    if (!padDrawingRef.current || !padLastPointRef.current) return;
    const pt = getPadCoords(event);
    const ctx = event.currentTarget.getContext('2d');
    if (!ctx) return;
    ctx.strokeStyle = inkColor;
    ctx.lineWidth = strokeWidth * 1.6;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(padLastPointRef.current.x, padLastPointRef.current.y);
    ctx.lineTo(pt.x, pt.y);
    ctx.stroke();
    padLastPointRef.current = pt;
  }

  function handlePadPointerUp(event: ReactPointerEvent<HTMLCanvasElement>) {
    if (!padDrawingRef.current) return;
    padDrawingRef.current = false;
    padLastPointRef.current = null;
    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId);
    }
    void commitSignatureFromPad();
  }

  function clearSignaturePad() {
    const canvas = sigPadRef.current;
    if (canvas) {
      const ctx = canvas.getContext('2d');
      if (ctx) {
        ctx.clearRect(0, 0, canvas.width, canvas.height);
      }
    }
    setPadHasInk(false);
    setCurrentSignature(null);
  }

  function placeAnnotationAt(normX: number, normY: number, forcedMode?: SignToolMode) {
    if (!activePage) return;
    const mode = forcedMode ?? toolMode;
    if (mode === 'select') return;

    if (mode === 'signature') {
      if (!currentSignature) {
        onError('Draw your signature in the Signature Pad first before placing it.');
        return;
      }
      onError('');
      const pageAspect = pageSizePt.width / Math.max(1, pageSizePt.height);
      const w = 0.28;
      const h = clamp((w * pageAspect) / Math.max(0.25, currentSignature.aspectRatio), 0.04, 0.35);
      const x = clamp(normX - w / 2, 0, 1 - w);
      const y = clamp(normY - h / 2, 0, 1 - h);
      const nextAnn: SignAnnotation = {
        id: crypto.randomUUID(),
        pageId: activePage.id,
        kind: 'signature',
        x,
        y,
        w,
        h,
        signatureId: currentSignature.id,
      };
      setAnnotations((prev) => [...prev, nextAnn]);
      setSelectedAnnId(nextAnn.id);
      setEditingAnnId(null);
      return;
    }

    if (mode === 'check') {
      onError('');
      const pageAspect = pageSizePt.width / Math.max(1, pageSizePt.height);
      const w = 0.055;
      const h = clamp(w * pageAspect, 0.03, 0.14);
      const nextAnn: SignAnnotation = {
        id: crypto.randomUUID(),
        pageId: activePage.id,
        kind: 'check',
        x: clamp(normX - w / 2, 0, 1 - w),
        y: clamp(normY - h / 2, 0, 1 - h),
        w,
        h,
        color: inkColor,
      };
      setAnnotations((prev) => [...prev, nextAnn]);
      setSelectedAnnId(nextAnn.id);
      setEditingAnnId(null);
      return;
    }

    if (mode === 'text' || mode === 'date') {
      onError('');
      const isDate = mode === 'date';
      const w = isDate ? 0.22 : 0.28;
      const h = 0.055;
      const nextAnn: SignAnnotation = {
        id: crypto.randomUUID(),
        pageId: activePage.id,
        kind: mode,
        x: clamp(normX - w / 2, 0, 1 - w),
        y: clamp(normY - h / 2, 0, 1 - h),
        w,
        h,
        text: isDate ? defaultDate : defaultText || 'Text',
        fontSize: defaultFontSize,
        color: inkColor,
      };
      setAnnotations((prev) => [...prev, nextAnn]);
      setSelectedAnnId(nextAnn.id);
      setEditingAnnId(nextAnn.id);
    }
  }

  function handleOverlayClick(event: React.MouseEvent<HTMLDivElement>) {
    if (event.target !== event.currentTarget) return;
    if (toolMode === 'select') {
      setSelectedAnnId(null);
      setEditingAnnId(null);
      return;
    }
    const rect = event.currentTarget.getBoundingClientRect();
    const normX = clamp((event.clientX - rect.left) / Math.max(1, rect.width), 0, 1);
    const normY = clamp((event.clientY - rect.top) / Math.max(1, rect.height), 0, 1);
    placeAnnotationAt(normX, normY);
  }

  function startDragOperation(
    event: ReactPointerEvent<HTMLElement>,
    ann: SignAnnotation,
    kind: 'move' | 'resize'
  ) {
    event.stopPropagation();
    event.preventDefault();
    const container = overlayRef.current;
    if (!container) return;
    const rect = container.getBoundingClientRect();
    event.currentTarget.setPointerCapture(event.pointerId);
    setSelectedAnnId(ann.id);
    if (kind === 'move' && editingAnnId !== ann.id) {
      setEditingAnnId(null);
    }
    dragOpRef.current = {
      kind,
      annId: ann.id,
      startClientX: event.clientX,
      startClientY: event.clientY,
      origX: ann.x,
      origY: ann.y,
      origW: ann.w,
      origH: ann.h,
      containerW: Math.max(1, rect.width),
      containerH: Math.max(1, rect.height),
      lockAspect: ann.kind === 'signature' || ann.kind === 'check',
    };
  }

  function handleItemPointerMove(event: ReactPointerEvent<HTMLElement>) {
    const op = dragOpRef.current;
    if (!op) return;
    const dxNorm = (event.clientX - op.startClientX) / op.containerW;
    const dyNorm = (event.clientY - op.startClientY) / op.containerH;

    setAnnotations((prev) =>
      prev.map((ann) => {
        if (ann.id !== op.annId) return ann;
        if (op.kind === 'move') {
          return {
            ...ann,
            x: clamp(op.origX + dxNorm, 0, 1 - ann.w),
            y: clamp(op.origY + dyNorm, 0, 1 - ann.h),
          };
        }
        const nextW = clamp(op.origW + dxNorm, 0.035, 1 - op.origX);
        const nextH = op.lockAspect
          ? clamp((nextW / Math.max(0.01, op.origW)) * op.origH, 0.025, 1 - op.origY)
          : clamp(op.origH + dyNorm, 0.03, 1 - op.origY);
        const finalW = op.lockAspect
          ? clamp((nextH / Math.max(0.01, op.origH)) * op.origW, 0.035, 1 - op.origX)
          : nextW;
        return {
          ...ann,
          w: finalW,
          h: nextH,
        };
      })
    );
  }

  function endDragOperation(event: ReactPointerEvent<HTMLElement>) {
    if (!dragOpRef.current) return;
    dragOpRef.current = null;
    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId);
    }
  }

  function updateSelectedAnnotation(patch: Partial<SignAnnotation>) {
    if (!selectedAnnId) return;
    setAnnotations((prev) =>
      prev.map((ann) => (ann.id === selectedAnnId ? { ...ann, ...patch } : ann))
    );
  }

  function deleteAnnotation(id: string) {
    setAnnotations((prev) => prev.filter((ann) => ann.id !== id));
    if (selectedAnnId === id) setSelectedAnnId(null);
    if (editingAnnId === id) setEditingAnnId(null);
  }

  async function handleFlattenDownload() {
    if (pages.length === 0 || flattening) return;
    onError('');
    setFlattening(true);
    try {
      const rawSignatureMap = new Map<string, Uint8Array>();
      for (const [id, asset] of signatureBank.entries()) {
        rawSignatureMap.set(id, asset.pngBytes);
      }
      const signedBytes = await buildSignedPdfBytes(
        sources,
        pages,
        annotations,
        rawSignatureMap,
        metadata
      );
      downloadBlob(signedBytes, 'application/pdf', 'signed-document.pdf');
    } catch {
      onError('Failed to flatten annotations into PDF. Please verify source files.');
    } finally {
      setFlattening(false);
    }
  }

  const ptToPxScale = overlayBoxWidth / Math.max(1, pageSizePt.width);

  return (
    <div className="space-y-4">
      <input
        ref={fileInputRef}
        type="file"
        accept="application/pdf,.pdf,image/jpeg,image/png,.jpg,.jpeg,.png"
        multiple
        className="hidden"
        onChange={(event) => {
          void onAddFiles(event.target.files);
          event.target.value = '';
        }}
      />

      <div className="flex flex-col gap-4 lg:flex-row lg:items-start">
        <aside className="w-full shrink-0 overflow-hidden rounded-xl border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#111113] lg:sticky lg:top-16 lg:w-[320px]">
          <InspectorSection
            title="Signature Pad"
            badge={padHasInk ? 'READY' : 'EMPTY'}
            action={
              padHasInk ? (
                <button
                  type="button"
                  onClick={clearSignaturePad}
                  className="inline-flex items-center gap-1 rounded border border-zinc-200/80 dark:border-zinc-800/80 px-1.5 py-0.5 font-mono text-[10px] text-zinc-600 hover:text-zinc-950 dark:text-zinc-400 dark:hover:text-white"
                >
                  <Eraser className="h-2.5 w-2.5" />
                  <span>Clear</span>
                </button>
              ) : undefined
            }
          >
            <div className="space-y-2.5">
              <div className="relative overflow-hidden rounded-lg border border-zinc-200/80 dark:border-zinc-800/80 bg-white">
                <canvas
                  ref={sigPadRef}
                  width={520}
                  height={180}
                  onPointerDown={handlePadPointerDown}
                  onPointerMove={handlePadPointerMove}
                  onPointerUp={handlePadPointerUp}
                  onPointerCancel={handlePadPointerUp}
                  className="block h-[108px] w-full cursor-crosshair touch-none"
                />
                <div className="pointer-events-none absolute inset-x-4 bottom-4 border-b border-dashed border-zinc-300" />
                {!padHasInk && (
                  <span className="pointer-events-none absolute inset-0 flex items-center justify-center font-mono text-[11px] text-zinc-400">
                    Sign here with mouse or touch
                  </span>
                )}
              </div>

              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5">
                  {INK_COLORS.map((swatch) => (
                    <button
                      key={swatch.value}
                      type="button"
                      aria-label={swatch.label}
                      title={swatch.label}
                      onClick={() => setInkColor(swatch.value)}
                      className={`h-5 w-5 rounded-full border transition-transform ${
                        inkColor === swatch.value
                          ? 'scale-110 border-zinc-950 ring-2 ring-zinc-950/20 dark:border-white dark:ring-white/30'
                          : 'border-zinc-300 dark:border-zinc-700'
                      }`}
                      style={{ backgroundColor: swatch.value }}
                    />
                  ))}
                </div>

                <div className="flex items-center gap-1">
                  {[2, 3, 4].map((w) => (
                    <button
                      key={w}
                      type="button"
                      onClick={() => setStrokeWidth(w)}
                      className={`h-6 rounded border px-1.5 font-mono text-[10px] ${
                        strokeWidth === w
                          ? 'border-zinc-950 bg-zinc-950 text-white dark:border-white dark:bg-white dark:text-zinc-950'
                          : 'border-zinc-200/80 dark:border-zinc-800/80 text-zinc-600 dark:text-zinc-400'
                      }`}
                    >
                      {w}px
                    </button>
                  ))}
                </div>
              </div>

              {pages.length > 0 && (
                <button
                  type="button"
                  disabled={!currentSignature}
                  onClick={() => {
                    setToolMode('signature');
                    placeAnnotationAt(0.5, 0.72, 'signature');
                  }}
                  className="inline-flex h-8 w-full items-center justify-center gap-1.5 rounded-md border border-zinc-200/80 dark:border-zinc-800/80 bg-zinc-50 dark:bg-[#09090B] px-3 text-xs font-medium text-zinc-900 transition-colors hover:border-zinc-400 disabled:opacity-45 dark:text-zinc-100 dark:hover:border-zinc-600"
                >
                  <PenTool className="h-3.5 w-3.5" />
                  <span>Stamp Signature on Page</span>
                </button>
              )}
            </div>
          </InspectorSection>

          <InspectorSection title="Click-to-Place Tools">
            <div className="space-y-3">
              <div className="grid grid-cols-3 gap-1">
                {TOOL_BUTTONS.map((btn) => {
                  const Icon = btn.icon;
                  const active = toolMode === btn.mode;
                  return (
                    <button
                      key={btn.mode}
                      type="button"
                      onClick={() => setToolMode(btn.mode)}
                      className={`inline-flex h-8 items-center justify-center gap-1 rounded-md border px-2 text-[11px] font-medium transition-colors ${
                        active
                          ? 'border-zinc-950 bg-zinc-950 text-white dark:border-white dark:bg-white dark:text-zinc-950'
                          : 'border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#09090B] text-zinc-700 hover:border-zinc-400 dark:text-zinc-300 dark:hover:border-zinc-600'
                      }`}
                    >
                      <Icon className="h-3 w-3 shrink-0" />
                      <span>{btn.label}</span>
                    </button>
                  );
                })}
              </div>

              {toolMode === 'text' && (
                <div>
                  <label
                    htmlFor="sign-default-text"
                    className="block text-xs font-medium text-zinc-700 dark:text-zinc-300"
                  >
                    Default Text Stamp
                  </label>
                  <input
                    id="sign-default-text"
                    type="text"
                    value={defaultText}
                    onChange={(event) => setDefaultText(event.target.value)}
                    className="mt-1 h-8 w-full rounded-md border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#09090B] px-2.5 text-xs text-zinc-950 dark:text-zinc-100 outline-none focus:border-zinc-500"
                  />
                </div>
              )}

              {toolMode === 'date' && (
                <div>
                  <label
                    htmlFor="sign-default-date"
                    className="block text-xs font-medium text-zinc-700 dark:text-zinc-300"
                  >
                    Date Stamp Value
                  </label>
                  <input
                    id="sign-default-date"
                    type="text"
                    value={defaultDate}
                    onChange={(event) => setDefaultDate(event.target.value)}
                    className="mt-1 h-8 w-full rounded-md border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#09090B] px-2.5 font-mono text-xs text-zinc-950 dark:text-zinc-100 outline-none focus:border-zinc-500"
                  />
                </div>
              )}

              {(toolMode === 'text' || toolMode === 'date') && (
                <SliderField
                  label="Text Size"
                  value={defaultFontSize}
                  min={9}
                  max={32}
                  step={1}
                  unit="pt"
                  onChange={setDefaultFontSize}
                />
              )}
            </div>
          </InspectorSection>

          {selectedAnnotation && (
            <InspectorSection
              title="Selected Item"
              badge={selectedAnnotation.kind.toUpperCase()}
              action={
                <button
                  type="button"
                  onClick={() => deleteAnnotation(selectedAnnotation.id)}
                  className="inline-flex items-center gap-1 rounded border border-red-500/30 px-1.5 py-0.5 font-mono text-[10px] text-red-600 hover:bg-red-500/10 dark:text-red-400"
                >
                  <Trash2 className="h-2.5 w-2.5" />
                  <span>Remove</span>
                </button>
              }
            >
              <div className="space-y-2.5">
                {(selectedAnnotation.kind === 'text' ||
                  selectedAnnotation.kind === 'date') && (
                  <>
                    <div>
                      <label
                        htmlFor="selected-ann-text"
                        className="block text-xs font-medium text-zinc-700 dark:text-zinc-300"
                      >
                        Content
                      </label>
                      <input
                        id="selected-ann-text"
                        type="text"
                        value={selectedAnnotation.text ?? ''}
                        onChange={(event) =>
                          updateSelectedAnnotation({ text: event.target.value })
                        }
                        className="mt-1 h-8 w-full rounded-md border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#09090B] px-2.5 text-xs text-zinc-950 dark:text-zinc-100 outline-none focus:border-zinc-500"
                      />
                    </div>
                    <SliderField
                      label="Font Size"
                      value={selectedAnnotation.fontSize ?? 14}
                      min={9}
                      max={36}
                      step={1}
                      unit="pt"
                      onChange={(fontSize) => updateSelectedAnnotation({ fontSize })}
                    />
                  </>
                )}

                {selectedAnnotation.kind !== 'signature' && (
                  <div className="flex items-center gap-1.5">
                    {INK_COLORS.map((swatch) => (
                      <button
                        key={swatch.value}
                        type="button"
                        aria-label={swatch.label}
                        onClick={() => updateSelectedAnnotation({ color: swatch.value })}
                        className={`h-5 w-5 rounded-full border ${
                          selectedAnnotation.color === swatch.value
                            ? 'border-zinc-950 ring-2 ring-zinc-950/20 dark:border-white dark:ring-white/30'
                            : 'border-zinc-300 dark:border-zinc-700'
                        }`}
                        style={{ backgroundColor: swatch.value }}
                      />
                    ))}
                  </div>
                )}

                <p className="font-mono text-[10px] tabular-readout text-zinc-500 dark:text-zinc-400">
                  Drag box to move • Drag corner handle to resize
                </p>
              </div>
            </InspectorSection>
          )}

          <InspectorSection
            title="Flatten & Export"
            badge={`${annotations.length} ITEM${annotations.length === 1 ? '' : 'S'}`}
          >
            <div className="space-y-2">
              <button
                type="button"
                disabled={pages.length === 0 || flattening}
                onClick={() => void handleFlattenDownload()}
                className="inline-flex h-9 w-full items-center justify-center gap-1.5 rounded-md bg-zinc-950 px-3 text-xs font-semibold text-white transition-colors hover:bg-zinc-800 disabled:opacity-45 dark:bg-white dark:text-zinc-950 dark:hover:bg-zinc-200"
              >
                <Download className="h-3.5 w-3.5" />
                <span>
                  {flattening ? 'Flattening PDF...' : 'Download Signed PDF'}
                </span>
              </button>

              {annotations.length > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    setAnnotations([]);
                    setSelectedAnnId(null);
                    setEditingAnnId(null);
                  }}
                  className="inline-flex h-8 w-full items-center justify-center gap-1.5 rounded-md border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#09090B] px-3 text-xs font-medium text-zinc-600 transition-colors hover:border-red-300 hover:text-red-600 dark:text-zinc-400 dark:hover:border-red-900 dark:hover:text-red-400"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  <span>Clear All Annotations</span>
                </button>
              )}
            </div>
          </InspectorSection>
        </aside>

        <div className="min-w-0 flex-1 space-y-3">
          {pages.length === 0 ? (
            <EmptyWorkbench
              icon={<PenTool className="h-5 w-5" />}
              title="Sign & Fill Any PDF Locally"
              description="Draw a crisp signature on the pad, then click any page to place draggable signatures, text fields, checkmarks, and date stamps before flattening with pdf-lib."
              primaryActionLabel="Select PDF to Sign"
              onPrimaryAction={() => fileInputRef.current?.click()}
              sampleActionLabel="Load Sample 3-Page PDF"
              onLoadSample={() => void onLoadSample()}
              accept="application/pdf,.pdf,image/jpeg,image/png,.jpg,.jpeg,.png"
              multiple
              onFilesSelected={(files) => void onAddFiles(files)}
              hint="Pointer-capture signature pad • Drag & resize fields • 0B uploaded"
              className="min-h-[480px]"
            />
          ) : (
            <>
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#111113] px-3 py-2">
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    disabled={safePageIndex <= 0}
                    aria-label="Previous page"
                    onClick={() => setActivePageIndex((prev) => Math.max(0, prev - 1))}
                    className="inline-flex h-7 w-7 items-center justify-center rounded-md border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#09090B] text-zinc-700 hover:border-zinc-400 disabled:opacity-35 dark:text-zinc-300"
                  >
                    <ChevronLeft className="h-3.5 w-3.5" />
                  </button>
                  <span className="px-2 font-mono text-xs font-medium tabular-readout text-zinc-950 dark:text-white">
                    Page {safePageIndex + 1} / {pages.length}
                  </span>
                  <button
                    type="button"
                    disabled={safePageIndex >= pages.length - 1}
                    aria-label="Next page"
                    onClick={() =>
                      setActivePageIndex((prev) => Math.min(pages.length - 1, prev + 1))
                    }
                    className="inline-flex h-7 w-7 items-center justify-center rounded-md border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#09090B] text-zinc-700 hover:border-zinc-400 disabled:opacity-35 dark:text-zinc-300"
                  >
                    <ChevronRight className="h-3.5 w-3.5" />
                  </button>
                </div>

                <div className="flex items-center gap-2">
                  <span className="hidden font-mono text-[11px] text-zinc-500 dark:text-zinc-400 sm:inline">
                    {toolMode === 'select'
                      ? 'Drag items to move • Corner to resize'
                      : `Click page to place ${toolMode}`}
                  </span>
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="inline-flex h-7 items-center gap-1.5 rounded-md border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#09090B] px-2.5 text-xs font-medium text-zinc-700 hover:border-zinc-400 dark:text-zinc-300"
                  >
                    <FilePlus2 className="h-3.5 w-3.5" />
                    <span>Add PDF</span>
                  </button>
                </div>
              </div>

              <div className="workbench-canvas flex min-h-[480px] items-start justify-center rounded-xl border border-zinc-200/80 dark:border-zinc-800/80 p-4 sm:p-6">
                <div
                  className={`relative mx-auto w-full max-w-[700px] select-none overflow-hidden rounded-lg border border-zinc-200/80 dark:border-zinc-800/80 bg-white shadow-lg ${
                    toolMode === 'select' ? 'cursor-default' : 'cursor-crosshair'
                  }`}
                >
                  <canvas ref={pageCanvasRef} className="block h-auto w-full bg-white" />

                  {renderState === 'loading' && (
                    <div className="absolute inset-0 flex items-center justify-center bg-white/75">
                      <span className="font-mono text-xs text-zinc-500">
                        Rendering page...
                      </span>
                    </div>
                  )}

                  {renderState === 'error' && (
                    <div className="absolute inset-0 flex items-center justify-center bg-zinc-100">
                      <span className="font-mono text-xs text-zinc-500">
                        Unable to render page preview
                      </span>
                    </div>
                  )}

                  <div
                    ref={overlayRef}
                    onClick={handleOverlayClick}
                    className="absolute inset-0"
                  >
                    {activePageAnnotations.map((ann) => {
                      const isSelected = selectedAnnId === ann.id;
                      const isEditing = editingAnnId === ann.id;
                      const sigUrl =
                        ann.kind === 'signature' && ann.signatureId
                          ? signatureBank.get(ann.signatureId)?.previewUrl ?? ''
                          : '';

                      const scaledFontPx = Math.max(
                        8,
                        (ann.fontSize ?? 14) * ptToPxScale
                      );

                      return (
                        <div
                          key={ann.id}
                          onPointerDown={(event) => startDragOperation(event, ann, 'move')}
                          onPointerMove={handleItemPointerMove}
                          onPointerUp={endDragOperation}
                          onPointerCancel={endDragOperation}
                          onDoubleClick={(event) => {
                            event.stopPropagation();
                            if (ann.kind === 'text' || ann.kind === 'date') {
                              setEditingAnnId(ann.id);
                              setSelectedAnnId(ann.id);
                            }
                          }}
                          style={{
                            left: `${ann.x * 100}%`,
                            top: `${ann.y * 100}%`,
                            width: `${ann.w * 100}%`,
                            height: `${ann.h * 100}%`,
                          }}
                          className={`group absolute touch-none rounded transition-shadow ${
                            isSelected
                              ? 'ring-2 ring-zinc-950 bg-zinc-950/5'
                              : 'hover:ring-1 hover:ring-zinc-400'
                          } cursor-move`}
                        >
                          {ann.kind === 'signature' && sigUrl && (
                            <img
                              src={sigUrl}
                              alt="Signature"
                              draggable={false}
                              className="h-full w-full object-contain pointer-events-none"
                            />
                          )}

                          {ann.kind === 'check' && (
                            <svg
                              viewBox="0 0 24 24"
                              className="h-full w-full pointer-events-none"
                              fill="none"
                            >
                              <path
                                d="M4.5 13L10 18.5L20 5.5"
                                stroke={ann.color ?? '#09090B'}
                                strokeWidth="3"
                                strokeLinecap="round"
                                strokeLinejoin="round"
                              />
                            </svg>
                          )}

                          {(ann.kind === 'text' || ann.kind === 'date') &&
                            (isEditing ? (
                              <input
                                type="text"
                                autoFocus
                                value={ann.text ?? ''}
                                onPointerDown={(event) => event.stopPropagation()}
                                onChange={(event) =>
                                  setAnnotations((prev) =>
                                    prev.map((item) =>
                                      item.id === ann.id
                                        ? { ...item, text: event.target.value }
                                        : item
                                    )
                                  )
                                }
                                onBlur={() => setEditingAnnId(null)}
                                onKeyDown={(event) => {
                                  if (event.key === 'Enter' || event.key === 'Escape') {
                                    setEditingAnnId(null);
                                  }
                                }}
                                style={{
                                  fontSize: `${scaledFontPx}px`,
                                  color: ann.color ?? '#09090B',
                                }}
                                className="h-full w-full bg-white/90 px-1 font-sans leading-tight outline-none"
                              />
                            ) : (
                              <div
                                style={{
                                  fontSize: `${scaledFontPx}px`,
                                  color: ann.color ?? '#09090B',
                                }}
                                className={`h-full w-full overflow-hidden whitespace-pre-wrap px-1 py-0.5 leading-tight ${
                                  ann.kind === 'date' ? 'font-semibold' : 'font-normal'
                                }`}
                              >
                                {ann.text}
                              </div>
                            ))}

                          {isSelected && (
                            <>
                              <button
                                type="button"
                                aria-label="Delete annotation"
                                onPointerDown={(event) => event.stopPropagation()}
                                onClick={(event) => {
                                  event.stopPropagation();
                                  deleteAnnotation(ann.id);
                                }}
                                className="absolute -right-2 -top-2 flex h-5 w-5 items-center justify-center rounded-full bg-zinc-950 text-white shadow hover:bg-red-600"
                              >
                                <Trash2 className="h-2.5 w-2.5" />
                              </button>

                              <div
                                onPointerDown={(event) =>
                                  startDragOperation(event, ann, 'resize')
                                }
                                onPointerMove={handleItemPointerMove}
                                onPointerUp={endDragOperation}
                                onPointerCancel={endDragOperation}
                                title="Drag to resize"
                                className="absolute -bottom-1.5 -right-1.5 h-3.5 w-3.5 cursor-nwse-resize rounded-xs border border-white bg-zinc-950 shadow"
                              />
                            </>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
