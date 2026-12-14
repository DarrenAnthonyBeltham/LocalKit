import { useEffect, useRef, useState, type CSSProperties } from 'react';
import {
  Crosshair,
  Download,
  FileSpreadsheet,
  MoveHorizontal,
  X,
} from 'lucide-react';
import { SegmentedControl } from '../../components/ui/StudioControls';
import { formatBytes, type ImageItem } from './types';

type ZoomLevel = '100' | '200';

const ZOOM_OPTIONS = [
  { value: '100' as const, label: '100%' },
  { value: '200' as const, label: '200% Loupe' },
];

interface BeforeAfterSliderProps {
  item: ImageItem;
  resolvedName: string;
  onDownload: (item: ImageItem) => void;
  onSendToInvoiceLogo: (item: ImageItem) => void;
  sendingLogo?: boolean;
  onClose?: () => void;
}

export default function BeforeAfterSlider({
  item,
  resolvedName,
  onDownload,
  onSendToInvoiceLogo,
  sendingLogo = false,
  onClose,
}: BeforeAfterSliderProps) {
  const [split, setSplit] = useState(50);
  const [zoom, setZoom] = useState<ZoomLevel>('100');
  const [focus, setFocus] = useState({ x: 50, y: 50 });
  const [draggingSplit, setDraggingSplit] = useState(false);
  const [panning, setPanning] = useState(false);
  const containerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    setFocus({ x: 50, y: 50 });
  }, [item.id, zoom]);

  const savedBytes = item.originalSize - item.compressedSize;
  const savedPercent =
    item.originalSize > 0 ? Math.round((savedBytes / item.originalSize) * 100) : 0;

  const origRatio = item.originalHeight > 0 ? item.originalWidth / item.originalHeight : 1;
  const outRatio = item.height > 0 ? item.width / item.height : 1;
  const isCropped = Math.abs(origRatio - outRatio) > 0.02;

  function updateSplitFromClientX(clientX: number) {
    const rect = containerRef.current?.getBoundingClientRect();
    if (!rect || rect.width <= 0) return;
    const rawPercent = ((clientX - rect.left) / rect.width) * 100;
    const clamped = Math.max(0, Math.min(100, rawPercent));
    setSplit(clamped);
  }

  function updateFocusFromClient(clientX: number, clientY: number) {
    const rect = containerRef.current?.getBoundingClientRect();
    if (!rect || rect.width <= 0 || rect.height <= 0) return;
    const x = Math.max(0, Math.min(100, ((clientX - rect.left) / rect.width) * 100));
    const y = Math.max(0, Math.min(100, ((clientY - rect.top) / rect.height) * 100));
    setFocus({ x, y });
  }

  function handleHandlePointerDown(e: React.PointerEvent<HTMLDivElement>) {
    e.stopPropagation();
    e.currentTarget.setPointerCapture(e.pointerId);
    setDraggingSplit(true);
    updateSplitFromClientX(e.clientX);
  }

  function handleHandlePointerMove(e: React.PointerEvent<HTMLDivElement>) {
    if (!draggingSplit) return;
    e.stopPropagation();
    updateSplitFromClientX(e.clientX);
  }

  function handleHandlePointerUp(e: React.PointerEvent<HTMLDivElement>) {
    if (!draggingSplit) return;
    e.stopPropagation();
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
    setDraggingSplit(false);
  }

  function handleStagePointerDown(e: React.PointerEvent<HTMLDivElement>) {
    e.currentTarget.setPointerCapture(e.pointerId);
    if (zoom === '200') {
      setPanning(true);
      updateFocusFromClient(e.clientX, e.clientY);
    } else {
      setDraggingSplit(true);
      updateSplitFromClientX(e.clientX);
    }
  }

  function handleStagePointerMove(e: React.PointerEvent<HTMLDivElement>) {
    if (draggingSplit) {
      updateSplitFromClientX(e.clientX);
      return;
    }
    if (zoom === '200' && (panning || e.pointerType === 'mouse')) {
      updateFocusFromClient(e.clientX, e.clientY);
    }
  }

  function handleStagePointerUp(e: React.PointerEvent<HTMLDivElement>) {
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
    setDraggingSplit(false);
    setPanning(false);
  }

  const imageTransformStyle: CSSProperties =
    zoom === '200'
      ? {
          transform: 'scale(2)',
          transformOrigin: `${focus.x}% ${focus.y}%`,
        }
      : {
          transform: 'scale(1)',
          transformOrigin: '50% 50%',
        };

  const splitRangeStyle = {
    '--attr-min': '0',
    '--attr-max': '100',
    '--control-value': String(Math.round(split)),
  } as CSSProperties;

  return (
    <section
      aria-label="Before and after image comparison"
      className="overflow-hidden rounded-xl border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#111113]"
    >
      <div className="flex flex-wrap items-center justify-between gap-2.5 border-b border-zinc-200/80 dark:border-zinc-800/80 px-4 py-2.5">
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="truncate font-mono text-xs font-semibold text-zinc-950 dark:text-white">
              {resolvedName}
            </h2>
            {item.usedQuantization && (
              <span className="rounded border border-zinc-200/80 dark:border-zinc-700/80 bg-zinc-100 dark:bg-zinc-900 px-1.5 py-0.5 font-mono text-[10px] font-medium text-zinc-700 dark:text-zinc-300">
                UPNG {item.appliedPngColors}c
              </span>
            )}
            {item.targetMet !== null && (
              <span
                className={`rounded border px-1.5 py-0.5 font-mono text-[10px] font-medium ${
                  item.targetMet
                    ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-400'
                    : 'border-amber-500/30 bg-amber-500/10 text-amber-700 dark:text-amber-400'
                }`}
              >
                {item.targetMet ? 'Target met' : 'Min floor hit'}
              </span>
            )}
          </div>
          <p className="mt-0.5 font-mono text-[11px] tabular-nums text-zinc-500 dark:text-zinc-400">
            {item.width} × {item.height} px • {formatBytes(item.originalSize)} →{' '}
            {formatBytes(item.compressedSize)}{' '}
            <span
              className={
                savedBytes >= 0
                  ? 'font-semibold text-emerald-600 dark:text-emerald-400'
                  : 'font-semibold text-amber-600 dark:text-amber-400'
              }
            >
              ({savedBytes >= 0 ? `-${savedPercent}%` : `+${Math.abs(savedPercent)}%`})
            </span>
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <SegmentedControl
            options={ZOOM_OPTIONS}
            value={zoom}
            onChange={setZoom}
            ariaLabel="Loupe zoom level"
            size="sm"
          />

          <button
            type="button"
            disabled={sendingLogo}
            onClick={() => onSendToInvoiceLogo(item)}
            className="inline-flex h-7 items-center gap-1.5 rounded-md border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#111113] px-2.5 text-xs font-medium text-zinc-700 transition-colors hover:border-zinc-300 hover:text-zinc-950 dark:text-zinc-300 dark:hover:border-zinc-700 dark:hover:text-white disabled:opacity-50"
          >
            <FileSpreadsheet className="h-3.5 w-3.5" />
            <span>{sendingLogo ? 'Sending...' : 'Send to Invoice Logo'}</span>
          </button>

          <button
            type="button"
            onClick={() => onDownload(item)}
            className="inline-flex h-7 items-center gap-1.5 rounded-md bg-zinc-950 px-2.5 text-xs font-medium text-white transition-colors hover:bg-zinc-800 dark:bg-white dark:text-zinc-950 dark:hover:bg-zinc-200"
          >
            <Download className="h-3.5 w-3.5" />
            <span>Download</span>
          </button>

          {onClose && (
            <button
              type="button"
              onClick={onClose}
              aria-label="Close comparison view"
              className="inline-flex h-7 w-7 items-center justify-center rounded-md border border-zinc-200/80 dark:border-zinc-800/80 text-zinc-500 transition-colors hover:text-zinc-950 dark:hover:text-white"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          )}
        </div>
      </div>

      <div className="p-3.5">
        <div
          ref={containerRef}
          onPointerDown={handleStagePointerDown}
          onPointerMove={handleStagePointerMove}
          onPointerUp={handleStagePointerUp}
          onPointerCancel={handleStagePointerUp}
          className={`relative h-72 w-full select-none touch-none overflow-hidden rounded-lg border border-zinc-200/80 dark:border-zinc-800/80 bg-zinc-100 dark:bg-[#09090B] sm:h-[420px] ${
            zoom === '200' ? 'cursor-crosshair' : 'cursor-ew-resize'
          }`}
          style={{
            backgroundImage:
              'repeating-conic-gradient(rgba(161,161,170,0.18) 0% 25%, transparent 0% 50%)',
            backgroundSize: '16px 16px',
          }}
        >
          <div className="pointer-events-none absolute inset-0 overflow-hidden">
            <img
              src={item.previewUrl}
              alt={`Compressed ${resolvedName}`}
              draggable={false}
              style={imageTransformStyle}
              className="h-full w-full object-contain will-change-transform"
            />
          </div>

          <div
            className="pointer-events-none absolute inset-0 overflow-hidden"
            style={{ clipPath: `inset(0 ${100 - split}% 0 0)` }}
          >
            <img
              src={item.originalUrl}
              alt={`Original ${item.file.name}`}
              draggable={false}
              style={imageTransformStyle}
              className="h-full w-full object-contain will-change-transform"
            />
          </div>

          <div
            role="slider"
            tabIndex={0}
            aria-label="Drag split comparison divider"
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={Math.round(split)}
            onPointerDown={handleHandlePointerDown}
            onPointerMove={handleHandlePointerMove}
            onPointerUp={handleHandlePointerUp}
            onPointerCancel={handleHandlePointerUp}
            onKeyDown={(e) => {
              if (e.key === 'ArrowLeft') setSplit((v) => Math.max(0, v - 5));
              if (e.key === 'ArrowRight') setSplit((v) => Math.min(100, v + 5));
            }}
            className="absolute inset-y-0 z-20 w-7 -translate-x-1/2 cursor-ew-resize"
            style={{ left: `${split}%` }}
          >
            <div className="pointer-events-none mx-auto h-full w-0.5 bg-zinc-950 shadow-[0_0_0_1px_rgba(255,255,255,0.85)] dark:bg-white dark:shadow-[0_0_0_1px_rgba(9,9,11,0.85)]" />
            <div className="pointer-events-none absolute top-1/2 left-1/2 flex h-8 w-8 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full border-2 border-white bg-zinc-950 text-white shadow-md dark:border-zinc-950 dark:bg-white dark:text-zinc-950">
              <MoveHorizontal className="h-3.5 w-3.5" />
            </div>
          </div>

          <span className="pointer-events-none absolute top-2.5 left-2.5 z-10 rounded border border-white/15 bg-zinc-950/80 px-2 py-0.5 font-mono text-[10px] font-medium tabular-nums text-white backdrop-blur-xs">
            ORIG • {formatBytes(item.originalSize)}
          </span>
          <span className="pointer-events-none absolute top-2.5 right-2.5 z-10 rounded border border-white/15 bg-zinc-950/80 px-2 py-0.5 font-mono text-[10px] font-medium tabular-nums text-white backdrop-blur-xs">
            OUT • {formatBytes(item.compressedSize)}
          </span>

          {zoom === '200' && (
            <span className="pointer-events-none absolute bottom-2.5 left-2.5 z-10 inline-flex items-center gap-1 rounded border border-white/15 bg-zinc-950/80 px-2 py-0.5 font-mono text-[10px] tabular-nums text-white backdrop-blur-xs">
              <Crosshair className="h-3 w-3" />
              <span>
                200% • {Math.round(focus.x)}%, {Math.round(focus.y)}%
              </span>
            </span>
          )}

          {isCropped && (
            <span className="pointer-events-none absolute right-2.5 bottom-2.5 z-10 rounded border border-white/15 bg-zinc-950/80 px-2 py-0.5 font-mono text-[10px] text-zinc-200 backdrop-blur-xs">
              CROP PRESET ACTIVE
            </span>
          )}
        </div>

        <div className="mt-3 flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() => setSplit(100)}
            className="h-7 rounded-md border border-zinc-200/80 dark:border-zinc-800/80 px-2 font-mono text-[11px] font-medium text-zinc-600 transition-colors hover:bg-zinc-100 hover:text-zinc-950 dark:text-zinc-400 dark:hover:bg-zinc-900 dark:hover:text-white"
          >
            Original
          </button>

          <input
            type="range"
            min={0}
            max={100}
            step={1}
            value={Math.round(split)}
            aria-label="Before and after split slider"
            style={splitRangeStyle}
            onChange={(e) => setSplit(Number(e.target.value))}
            className="studio-range flex-1"
          />

          <span className="w-10 text-right font-mono text-[11px] tabular-nums text-zinc-500 dark:text-zinc-400">
            {Math.round(split)}%
          </span>

          <button
            type="button"
            onClick={() => setSplit(50)}
            className="h-7 rounded-md border border-zinc-200/80 dark:border-zinc-800/80 px-2 font-mono text-[11px] font-medium text-zinc-600 transition-colors hover:bg-zinc-100 hover:text-zinc-950 dark:text-zinc-400 dark:hover:bg-zinc-900 dark:hover:text-white"
          >
            50/50
          </button>

          <button
            type="button"
            onClick={() => setSplit(0)}
            className="h-7 rounded-md border border-zinc-200/80 dark:border-zinc-800/80 px-2 font-mono text-[11px] font-medium text-zinc-600 transition-colors hover:bg-zinc-100 hover:text-zinc-950 dark:text-zinc-400 dark:hover:bg-zinc-900 dark:hover:text-white"
          >
            Output
          </button>

          {zoom === '200' && (
            <button
              type="button"
              onClick={() => setFocus({ x: 50, y: 50 })}
              className="h-7 rounded-md border border-zinc-200/80 dark:border-zinc-800/80 px-2 font-mono text-[11px] font-medium text-zinc-600 transition-colors hover:bg-zinc-100 hover:text-zinc-950 dark:text-zinc-400 dark:hover:bg-zinc-900 dark:hover:text-white"
            >
              Center
            </button>
          )}
        </div>
      </div>
    </section>
  );
}
