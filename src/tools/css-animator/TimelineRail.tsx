import { useRef, useState, type KeyboardEvent, type MouseEvent, type PointerEvent } from 'react';
import { Pause, Play, Plus, RotateCcw, Trash2 } from 'lucide-react';
import { SegmentedControl, type SegmentedOption } from '../../components/ui/StudioControls';
import { clampNumber, roundTo, type AnimConfig, type KeyframeStop, type SpeedOption } from './types';

interface TimelineRailProps {
  cfg: AnimConfig;
  selectedStopId: string;
  isPaused: boolean;
  inspectStopMode: boolean;
  showPlayhead: boolean;
  replayKey: number;
  speed: SpeedOption;
  onSelectStop: (id: string) => void;
  onAddStopAtPercent: (percent: number) => void;
  onMoveStopPercent: (id: string, nextPercent: number) => void;
  onDeleteSelectedStop: () => void;
  onTogglePlayPause: () => void;
  onReplay: () => void;
  onSpeedChange: (speed: SpeedOption) => void;
}

const SPEED_OPTIONS: readonly SegmentedOption<SpeedOption>[] = [
  { value: '0.25', label: '0.25×' },
  { value: '0.5', label: '0.5×' },
  { value: '1', label: '1×' },
  { value: '2', label: '2×' },
];

const RULER_TICKS = [0, 25, 50, 75, 100];

export default function TimelineRail({
  cfg,
  selectedStopId,
  isPaused,
  inspectStopMode,
  showPlayhead,
  replayKey,
  speed,
  onSelectStop,
  onAddStopAtPercent,
  onMoveStopPercent,
  onDeleteSelectedStop,
  onTogglePlayPause,
  onReplay,
  onSpeedChange,
}: TimelineRailProps) {
  const trackRef = useRef<HTMLDivElement | null>(null);
  const didDragRef = useRef(false);
  const [draggingId, setDraggingId] = useState<string | null>(null);
  const [hoverPercent, setHoverPercent] = useState<number | null>(null);

  const selectedStop: KeyframeStop | undefined = cfg.stops.find((s) => s.id === selectedStopId);
  const canDeleteSelected =
    selectedStop !== undefined && selectedStop.percent !== 0 && selectedStop.percent !== 100;

  const speedMultiplier = Number(speed);
  const playheadDuration = roundTo(Math.max(0.05, cfg.duration / speedMultiplier), 2);
  const playheadDelay = roundTo(cfg.delay / speedMultiplier, 2);

  function percentFromClientX(clientX: number): number {
    const track = trackRef.current;
    if (!track) return 50;
    const rect = track.getBoundingClientRect();
    if (rect.width <= 0) return 50;
    const ratio = clampNumber((clientX - rect.left) / rect.width, 0, 1);
    return Math.round(ratio * 100);
  }

  function handleTrackClick(e: MouseEvent<HTMLDivElement>) {
    if (didDragRef.current) {
      didDragRef.current = false;
      return;
    }
    if ((e.target as HTMLElement).closest('[data-stop-marker="true"]')) {
      return;
    }
    const pct = clampNumber(percentFromClientX(e.clientX), 1, 99);
    onAddStopAtPercent(pct);
  }

  function handleTrackMouseMove(e: MouseEvent<HTMLDivElement>) {
    if (draggingId) return;
    setHoverPercent(percentFromClientX(e.clientX));
  }

  function handleStopPointerDown(e: PointerEvent<HTMLButtonElement>, stop: KeyframeStop) {
    e.stopPropagation();
    didDragRef.current = false;
    onSelectStop(stop.id);
    if (stop.percent === 0 || stop.percent === 100) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    setDraggingId(stop.id);
  }

  function handleStopPointerMove(e: PointerEvent<HTMLButtonElement>, stop: KeyframeStop) {
    if (draggingId !== stop.id) return;
    const pct = clampNumber(percentFromClientX(e.clientX), 1, 99);
    if (pct !== stop.percent) {
      didDragRef.current = true;
      onMoveStopPercent(stop.id, pct);
    }
  }

  function handleStopPointerUp(e: PointerEvent<HTMLButtonElement>) {
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
    setDraggingId(null);
    if (didDragRef.current) {
      window.setTimeout(() => {
        didDragRef.current = false;
      }, 0);
    }
  }

  function handleStopKeyDown(e: KeyboardEvent<HTMLButtonElement>, stop: KeyframeStop) {
    if (stop.percent === 0 || stop.percent === 100) return;
    if (e.key === 'ArrowLeft') {
      e.preventDefault();
      onMoveStopPercent(stop.id, clampNumber(stop.percent - (e.shiftKey ? 5 : 1), 1, 99));
    } else if (e.key === 'ArrowRight') {
      e.preventDefault();
      onMoveStopPercent(stop.id, clampNumber(stop.percent + (e.shiftKey ? 5 : 1), 1, 99));
    } else if (e.key === 'Delete' || e.key === 'Backspace') {
      e.preventDefault();
      onDeleteSelectedStop();
    }
  }

  function handleQuickAddStop() {
    const sorted = cfg.stops;
    let bestGap = -1;
    let bestMid = 50;
    for (let i = 0; i < sorted.length - 1; i += 1) {
      const gap = sorted[i + 1].percent - sorted[i].percent;
      if (gap > bestGap) {
        bestGap = gap;
        bestMid = Math.round((sorted[i].percent + sorted[i + 1].percent) / 2);
      }
    }
    if (bestGap >= 2) {
      onAddStopAtPercent(clampNumber(bestMid, 1, 99));
    }
  }

  const playheadStyle = showPlayhead
    ? {
        animationName: 'localkit-timeline-sweep',
        animationDuration: `${playheadDuration}s`,
        animationDelay: `${playheadDelay}s`,
        animationTimingFunction: 'linear',
        animationIterationCount: cfg.iterations,
        animationDirection: cfg.direction,
        animationFillMode: cfg.fillMode,
        animationPlayState: isPaused ? 'paused' : 'running',
      }
    : undefined;

  return (
    <div className="border-t border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#111113]">
      <style>
        {'@keyframes localkit-timeline-sweep { 0% { left: 0%; } 100% { left: 100%; } }'}
      </style>

      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-zinc-200/80 dark:border-zinc-800/80 px-3.5 py-2.5">
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={onTogglePlayPause}
            className="inline-flex h-7 items-center gap-1.5 rounded-md bg-zinc-950 px-2.5 text-xs font-medium text-white transition-colors hover:bg-zinc-800 dark:bg-white dark:text-zinc-950 dark:hover:bg-zinc-200"
          >
            {isPaused || inspectStopMode ? (
              <>
                <Play className="h-3.5 w-3.5" />
                <span>Play</span>
              </>
            ) : (
              <>
                <Pause className="h-3.5 w-3.5" />
                <span>Pause</span>
              </>
            )}
            <kbd className="ml-0.5 hidden rounded border border-white/20 px-1 font-mono text-[9px] text-zinc-300 sm:inline dark:border-zinc-950/20 dark:text-zinc-600">
              Space
            </kbd>
          </button>

          <button
            type="button"
            onClick={onReplay}
            className="inline-flex h-7 items-center gap-1.5 rounded-md border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#111113] px-2.5 text-xs font-medium text-zinc-700 transition-colors hover:border-zinc-300 hover:text-zinc-950 dark:text-zinc-300 dark:hover:border-zinc-700 dark:hover:text-white"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            <span>Replay</span>
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <SegmentedControl
            options={SPEED_OPTIONS}
            value={speed}
            onChange={onSpeedChange}
            ariaLabel="Playback speed"
            size="sm"
          />

          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={handleQuickAddStop}
              className="inline-flex h-7 items-center gap-1 rounded-md border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#111113] px-2 text-xs font-medium text-zinc-700 transition-colors hover:border-zinc-300 hover:text-zinc-950 dark:text-zinc-300 dark:hover:border-zinc-700 dark:hover:text-white"
              title="Add interpolated keyframe stop"
            >
              <Plus className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Stop</span>
            </button>

            <button
              type="button"
              disabled={!canDeleteSelected}
              onClick={onDeleteSelectedStop}
              aria-label="Delete selected keyframe stop"
              title={
                canDeleteSelected
                  ? `Delete ${selectedStop?.percent}% stop`
                  : '0% and 100% boundary stops cannot be deleted'
              }
              className="inline-flex h-7 items-center gap-1 rounded-md border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#111113] px-2 text-xs font-medium text-zinc-700 transition-colors hover:border-rose-300 hover:text-rose-600 disabled:cursor-not-allowed disabled:opacity-40 dark:text-zinc-300 dark:hover:border-rose-900 dark:hover:text-rose-400"
            >
              <Trash2 className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Delete</span>
            </button>
          </div>
        </div>
      </div>

      <div className="px-4 pb-3.5 pt-3">
        <div className="mb-2 flex items-center justify-between gap-2 text-[11px]">
          <span className="font-mono tabular-nums text-zinc-500 dark:text-zinc-400">
            Timeline · {cfg.stops.length} stops
          </span>
          <span className="font-mono tabular-nums text-zinc-500 dark:text-zinc-400">
            {hoverPercent !== null
              ? `Click track to add stop at ${clampNumber(hoverPercent, 1, 99)}%`
              : 'Click empty track to add stop · Drag intermediate diamonds'}
          </span>
        </div>

        <div className="px-2">
          <div
            ref={trackRef}
            onClick={handleTrackClick}
            onMouseMove={handleTrackMouseMove}
            onMouseLeave={() => setHoverPercent(null)}
            className="relative h-14 cursor-crosshair select-none"
          >
            <div className="absolute inset-x-0 top-5 h-1.5 rounded-full bg-zinc-200 dark:bg-zinc-800" />

            {RULER_TICKS.map((tick) => (
              <div
                key={tick}
                style={{ left: `${tick}%` }}
                className="pointer-events-none absolute top-0 flex -translate-x-1/2 flex-col items-center"
              >
                <span className="font-mono text-[9px] tabular-nums text-zinc-400 dark:text-zinc-500">
                  {tick}%
                </span>
                <span className="mt-0.5 h-2 w-px bg-zinc-300 dark:bg-zinc-700" />
              </div>
            ))}

            {hoverPercent !== null && !draggingId && (
              <div
                style={{ left: `${clampNumber(hoverPercent, 1, 99)}%` }}
                className="pointer-events-none absolute top-3.5 h-4 w-px -translate-x-1/2 bg-zinc-400/70 dark:bg-zinc-500/70"
              />
            )}

            {showPlayhead && (
              <div
                key={`playhead-${replayKey}-${playheadDuration}-${cfg.iterations}-${cfg.direction}`}
                style={playheadStyle}
                className="pointer-events-none absolute top-2.5 h-6 w-0.5 -translate-x-1/2 rounded-full bg-zinc-950/70 dark:bg-white/70"
              />
            )}

            {cfg.stops.map((stop) => {
              const isSelected = stop.id === selectedStopId;
              const isBoundary = stop.percent === 0 || stop.percent === 100;
              return (
                <button
                  key={stop.id}
                  type="button"
                  data-stop-marker="true"
                  aria-label={`Keyframe stop at ${stop.percent}%`}
                  aria-pressed={isSelected}
                  style={{ left: `${stop.percent}%`, touchAction: 'none' }}
                  onClick={(e) => {
                    e.stopPropagation();
                    onSelectStop(stop.id);
                  }}
                  onPointerDown={(e) => handleStopPointerDown(e, stop)}
                  onPointerMove={(e) => handleStopPointerMove(e, stop)}
                  onPointerUp={handleStopPointerUp}
                  onPointerCancel={handleStopPointerUp}
                  onKeyDown={(e) => handleStopKeyDown(e, stop)}
                  className={`group absolute top-3.5 -translate-x-1/2 flex flex-col items-center focus:outline-none ${
                    isBoundary ? 'cursor-pointer' : 'cursor-grab active:cursor-grabbing'
                  }`}
                >
                  <span
                    className={`block h-3.5 w-3.5 rotate-45 rounded-[2px] border-2 transition-transform ${
                      isSelected
                        ? 'scale-115 border-zinc-950 bg-zinc-950 ring-2 ring-zinc-950/20 dark:border-white dark:bg-white dark:ring-white/25'
                        : 'border-zinc-500 bg-white hover:border-zinc-950 dark:border-zinc-400 dark:bg-[#111113] dark:hover:border-white'
                    }`}
                  />
                  <span
                    className={`mt-1.5 rounded px-1 py-0.2 font-mono text-[10px] font-medium tabular-nums leading-tight transition-colors ${
                      isSelected
                        ? 'bg-zinc-950 text-white dark:bg-white dark:text-zinc-950'
                        : 'text-zinc-600 group-hover:text-zinc-950 dark:text-zinc-400 dark:group-hover:text-white'
                    }`}
                  >
                    {stop.percent}%
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}
