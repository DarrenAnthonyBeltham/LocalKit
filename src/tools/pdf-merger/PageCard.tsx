import { useEffect, useRef, useState } from 'react';
import type { DragEvent, MouseEvent } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Check,
  FileText,
  GripVertical,
  RotateCw,
  Trash2,
} from 'lucide-react';
import { renderPdfPageThumbnail } from './pdfThumbnails';
import type { PageEntry, SourcePdf } from './types';

interface PageCardProps {
  page: PageEntry;
  source: SourcePdf | undefined;
  index: number;
  total: number;
  selected: boolean;
  isDragging: boolean;
  isDropTarget: boolean;
  onToggleSelect: (id: string, index: number, shiftKey: boolean) => void;
  onMove: (index: number, direction: -1 | 1) => void;
  onRotate: (id: string) => void;
  onRemove: (id: string) => void;
  onDragStart: (index: number) => void;
  onDragEnter: (index: number) => void;
  onDragOver: (event: DragEvent<HTMLDivElement>, index: number) => void;
  onDrop: (event: DragEvent<HTMLDivElement>, index: number) => void;
  onDragEnd: () => void;
}

export default function PageCard({
  page,
  source,
  index,
  total,
  selected,
  isDragging,
  isDropTarget,
  onToggleSelect,
  onMove,
  onRotate,
  onRemove,
  onDragStart,
  onDragEnter,
  onDragOver,
  onDrop,
  onDragEnd,
}: PageCardProps) {
  const cardRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [isVisible, setIsVisible] = useState(false);
  const [renderStatus, setRenderStatus] = useState<'idle' | 'loading' | 'ready' | 'error'>('idle');

  useEffect(() => {
    const element = cardRef.current;
    if (!element) return;

    if (typeof IntersectionObserver === 'undefined') {
      setIsVisible(true);
      return;
    }

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          setIsVisible(true);
          observer.disconnect();
        }
      },
      { rootMargin: '200px', threshold: 0.01 }
    );

    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    if (!isVisible || !source || !canvasRef.current) return;

    const controller = new AbortController();
    setRenderStatus('loading');

    renderPdfPageThumbnail(
      source,
      page.pageIndex,
      page.rotation,
      canvasRef.current,
      controller.signal
    )
      .then(() => {
        if (!controller.signal.aborted) {
          setRenderStatus('ready');
        }
      })
      .catch(() => {
        if (!controller.signal.aborted) {
          setRenderStatus('error');
        }
      });

    return () => {
      controller.abort();
    };
  }, [isVisible, source, page.pageIndex, page.rotation]);

  function handleCardClick(event: MouseEvent<HTMLDivElement>) {
    const target = event.target as HTMLElement | null;
    if (target && target.closest('button')) return;
    if (event.shiftKey) {
      event.preventDefault();
      onToggleSelect(page.id, index, true);
    }
  }

  const cardClasses = [
    'group relative flex flex-col rounded-xl border bg-white dark:bg-[#111113] p-2.5 transition-all select-none',
    isDragging
      ? 'opacity-45 border-dashed border-zinc-500 dark:border-zinc-400 scale-[0.98]'
      : isDropTarget
        ? 'border-zinc-950 dark:border-white ring-2 ring-zinc-950/20 dark:ring-white/30 scale-[1.01] shadow-md'
        : selected
          ? 'border-zinc-950 dark:border-white ring-1 ring-zinc-950/15 dark:ring-white/20 bg-zinc-50 dark:bg-[#18181B]'
          : 'border-zinc-200/80 dark:border-zinc-800/80 hover:border-zinc-400 dark:hover:border-zinc-600',
  ].join(' ');

  const formattedIndex = String(index + 1).padStart(2, '0');

  return (
    <div
      ref={cardRef}
      draggable
      onClick={handleCardClick}
      onDragStart={(event) => {
        event.dataTransfer.effectAllowed = 'move';
        event.dataTransfer.setData('text/plain', String(index));
        onDragStart(index);
      }}
      onDragEnter={(event) => {
        event.preventDefault();
        onDragEnter(index);
      }}
      onDragOver={(event) => onDragOver(event, index)}
      onDrop={(event) => onDrop(event, index)}
      onDragEnd={onDragEnd}
      className={cardClasses}
    >
      <div className="mb-2 flex items-center justify-between gap-1.5">
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            role="checkbox"
            aria-checked={selected}
            aria-label={`Select page ${index + 1}`}
            title="Click to select, Shift+Click for range"
            onClick={(event) => {
              event.stopPropagation();
              onToggleSelect(page.id, index, event.shiftKey);
            }}
            className={`inline-flex h-4.5 w-4.5 items-center justify-center rounded border transition-colors ${
              selected
                ? 'border-zinc-950 bg-zinc-950 text-white dark:border-white dark:bg-white dark:text-zinc-950'
                : 'border-zinc-300 dark:border-zinc-700 bg-white dark:bg-[#09090B] hover:border-zinc-900 dark:hover:border-zinc-300'
            }`}
          >
            {selected && <Check className="h-3 w-3" />}
          </button>
          <span className="inline-flex h-5 min-w-6 items-center justify-center rounded border border-zinc-200/80 dark:border-zinc-800/80 bg-zinc-50 dark:bg-[#09090B] px-1.5 font-mono text-[11px] font-medium tabular-nums text-zinc-800 dark:text-zinc-200">
            {formattedIndex}
          </span>
        </div>

        <div className="flex items-center gap-1 text-zinc-400">
          {page.kind === 'image' && (
            <span className="rounded border border-zinc-200/80 dark:border-zinc-700/80 bg-zinc-100 dark:bg-zinc-900 px-1 py-0.2 font-mono text-[9px] font-medium uppercase text-zinc-600 dark:text-zinc-400">
              IMG
            </span>
          )}
          {page.rotation !== 0 && (
            <span className="rounded border border-zinc-900/20 dark:border-zinc-100/20 bg-zinc-100 dark:bg-zinc-800 px-1 py-0.2 font-mono text-[10px] font-medium tabular-nums text-zinc-800 dark:text-zinc-200">
              {page.rotation}°
            </span>
          )}
          <span
            className="cursor-grab active:cursor-grabbing rounded p-0.5 text-zinc-400 hover:bg-zinc-100 hover:text-zinc-700 dark:hover:bg-zinc-800 dark:hover:text-zinc-200"
            title="Drag to reorder"
            aria-hidden="true"
          >
            <GripVertical className="h-3.5 w-3.5" />
          </span>
        </div>
      </div>

      <div className="relative flex aspect-[3/4] w-full items-center justify-center overflow-hidden rounded-lg border border-zinc-200/80 dark:border-zinc-800/80 bg-zinc-100/80 dark:bg-[#09090B] p-2">
        <canvas
          ref={canvasRef}
          className={`max-h-full max-w-full rounded-xs bg-white shadow-xs transition-opacity duration-200 ${
            renderStatus === 'ready' ? 'opacity-100' : 'opacity-0'
          }`}
        />

        {(renderStatus === 'idle' || renderStatus === 'loading') && (
          <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 bg-zinc-100/90 dark:bg-[#09090B]/90">
            <div className="h-14 w-10 animate-pulse rounded bg-zinc-200 dark:bg-zinc-800" />
            <span className="font-mono text-[10px] text-zinc-400">RENDER</span>
          </div>
        )}

        {renderStatus === 'error' && (
          <div className="absolute inset-0 flex flex-col items-center justify-center gap-1.5 px-2 text-center text-zinc-400">
            <FileText className="h-6 w-6" />
            <span className="font-mono text-[10px]">NO PREVIEW</span>
          </div>
        )}
      </div>

      <div className="mt-2 min-w-0">
        <p
          className="truncate text-xs font-medium text-zinc-900 dark:text-zinc-100"
          title={page.sourceName}
        >
          {page.sourceName}
        </p>
        <p className="font-mono text-[10px] tabular-nums text-zinc-500 dark:text-zinc-400">
          {page.kind === 'image' ? 'A4 IMAGE' : `SRC P.${page.pageIndex + 1}`}
        </p>
      </div>

      <div className="mt-2 flex items-center justify-between border-t border-zinc-200/70 dark:border-zinc-800/70 pt-1.5">
        <div className="flex items-center gap-0.5">
          <button
            type="button"
            disabled={index === 0}
            aria-label={`Move page ${index + 1} earlier`}
            title="Move earlier"
            onClick={() => onMove(index, -1)}
            className="rounded p-1 text-zinc-600 dark:text-zinc-400 hover:bg-zinc-100 hover:text-zinc-950 dark:hover:bg-zinc-800 dark:hover:text-white disabled:opacity-30"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            disabled={index === total - 1}
            aria-label={`Move page ${index + 1} later`}
            title="Move later"
            onClick={() => onMove(index, 1)}
            className="rounded p-1 text-zinc-600 dark:text-zinc-400 hover:bg-zinc-100 hover:text-zinc-950 dark:hover:bg-zinc-800 dark:hover:text-white disabled:opacity-30"
          >
            <ArrowRight className="h-3.5 w-3.5" />
          </button>
        </div>

        <div className="flex items-center gap-0.5">
          <button
            type="button"
            aria-label={`Rotate page ${index + 1} clockwise`}
            title="Rotate +90°"
            onClick={() => onRotate(page.id)}
            className="rounded p-1 text-zinc-600 dark:text-zinc-400 hover:bg-zinc-100 hover:text-zinc-950 dark:hover:bg-zinc-800 dark:hover:text-white"
          >
            <RotateCw className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            aria-label={`Remove page ${index + 1}`}
            title="Remove page"
            onClick={() => onRemove(page.id)}
            className="rounded p-1 text-zinc-500 hover:bg-red-50 hover:text-red-600 dark:hover:bg-red-950/40 dark:hover:text-red-400"
          >
            <Trash2 className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>
    </div>
  );
}
