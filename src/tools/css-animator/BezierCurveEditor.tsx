import { useRef, useState, type KeyboardEvent, type PointerEvent } from 'react';
import { EASING_PRESETS } from './presets';
import {
  clampNumber,
  formatBezier,
  parseBezierString,
  roundTo,
  type CubicBezier,
} from './types';

interface BezierCurveEditorProps {
  value: CubicBezier;
  onChange: (next: CubicBezier) => void;
}

const VIEW_W = 268;
const VIEW_H = 296;
const LEFT_X = 36;
const BOX_W = 196;
const TOP_Y = 82;
const BOX_H = 128;
const BOTTOM_Y = TOP_Y + BOX_H;
const RIGHT_X = LEFT_X + BOX_W;
const MIN_Y = -0.6;
const MAX_Y = 1.6;

function toSvgX(normX: number): number {
  return LEFT_X + normX * BOX_W;
}

function toSvgY(normY: number): number {
  return BOTTOM_Y - normY * BOX_H;
}

function bezierEquals(a: CubicBezier, b: CubicBezier): boolean {
  return (
    Math.abs(a[0] - b[0]) < 0.005 &&
    Math.abs(a[1] - b[1]) < 0.005 &&
    Math.abs(a[2] - b[2]) < 0.005 &&
    Math.abs(a[3] - b[3]) < 0.005
  );
}

export default function BezierCurveEditor({ value, onChange }: BezierCurveEditorProps) {
  const svgRef = useRef<SVGSVGElement | null>(null);
  const [draggingHandle, setDraggingHandle] = useState<'p1' | 'p2' | null>(null);
  const [manualText, setManualText] = useState<string | null>(null);
  const [coordDrafts, setCoordDrafts] = useState<[string | null, string | null, string | null, string | null]>([
    null,
    null,
    null,
    null,
  ]);
  const [parseError, setParseError] = useState<string>('');

  const [x1, y1, x2, y2] = value;

  const p0x = toSvgX(0);
  const p0y = toSvgY(0);
  const p3x = toSvgX(1);
  const p3y = toSvgY(1);
  const p1x = toSvgX(x1);
  const p1y = toSvgY(y1);
  const p2x = toSvgX(x2);
  const p2y = toSvgY(y2);

  const curvePath = `M ${p0x} ${p0y} C ${p1x} ${p1y}, ${p2x} ${p2y}, ${p3x} ${p3y}`;
  const formatted = formatBezier(value);

  function updateFromPointer(e: PointerEvent<SVGGElement>, handle: 'p1' | 'p2') {
    const svg = svgRef.current;
    if (!svg) return;
    const rect = svg.getBoundingClientRect();
    if (rect.width === 0 || rect.height === 0) return;

    const svgX = ((e.clientX - rect.left) / rect.width) * VIEW_W;
    const svgY = ((e.clientY - rect.top) / rect.height) * VIEW_H;

    const normX = roundTo(clampNumber((svgX - LEFT_X) / BOX_W, 0, 1), 2);
    const normY = roundTo(clampNumber((BOTTOM_Y - svgY) / BOX_H, MIN_Y, MAX_Y), 2);

    setManualText(null);
    setParseError('');
    if (handle === 'p1') {
      onChange([normX, normY, x2, y2]);
    } else {
      onChange([x1, y1, normX, normY]);
    }
  }

  function handlePointerDown(e: PointerEvent<SVGGElement>, handle: 'p1' | 'p2') {
    e.preventDefault();
    e.currentTarget.setPointerCapture(e.pointerId);
    setDraggingHandle(handle);
    updateFromPointer(e, handle);
  }

  function handlePointerMove(e: PointerEvent<SVGGElement>, handle: 'p1' | 'p2') {
    if (draggingHandle !== handle) return;
    updateFromPointer(e, handle);
  }

  function handlePointerUp(e: PointerEvent<SVGGElement>) {
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
    setDraggingHandle(null);
  }

  function handleKeyDown(e: KeyboardEvent<SVGGElement>, handle: 'p1' | 'p2') {
    const step = e.shiftKey ? 0.1 : 0.02;
    let dx = 0;
    let dy = 0;
    if (e.key === 'ArrowLeft') dx = -step;
    else if (e.key === 'ArrowRight') dx = step;
    else if (e.key === 'ArrowUp') dy = step;
    else if (e.key === 'ArrowDown') dy = -step;
    else return;

    e.preventDefault();
    setManualText(null);
    setParseError('');
    if (handle === 'p1') {
      onChange([
        roundTo(clampNumber(x1 + dx, 0, 1), 2),
        roundTo(clampNumber(y1 + dy, MIN_Y, MAX_Y), 2),
        x2,
        y2,
      ]);
    } else {
      onChange([
        x1,
        y1,
        roundTo(clampNumber(x2 + dx, 0, 1), 2),
        roundTo(clampNumber(y2 + dy, MIN_Y, MAX_Y), 2),
      ]);
    }
  }

  function handleCoordinateChange(index: 0 | 1 | 2 | 3, raw: string) {
    setCoordDrafts((prev) => {
      const next: [string | null, string | null, string | null, string | null] = [
        prev[0],
        prev[1],
        prev[2],
        prev[3],
      ];
      next[index] = raw;
      return next;
    });
    const trimmed = raw.trim();
    if (trimmed === '' || trimmed === '-' || trimmed === '.' || trimmed === '-.') return;
    const parsed = Number(trimmed);
    if (!Number.isFinite(parsed)) return;
    const isX = index === 0 || index === 2;
    const clamped = roundTo(clampNumber(parsed, isX ? 0 : MIN_Y, isX ? 1 : MAX_Y), 2);
    const next: CubicBezier = [value[0], value[1], value[2], value[3]];
    next[index] = clamped;
    setManualText(null);
    setParseError('');
    onChange(next);
  }

  function handleCoordinateBlur(index: 0 | 1 | 2 | 3) {
    setCoordDrafts((prev) => {
      const next: [string | null, string | null, string | null, string | null] = [
        prev[0],
        prev[1],
        prev[2],
        prev[3],
      ];
      next[index] = null;
      return next;
    });
  }

  function handleManualInput(raw: string) {
    setManualText(raw);
    const parsed = parseBezierString(raw);
    if (parsed) {
      setParseError('');
      onChange(parsed);
    } else {
      setParseError('Enter cubic-bezier(x1, y1, x2, y2) with x in 0..1 and y in -0.6..1.6.');
    }
  }

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between gap-2">
        <span className="text-[11px] font-medium text-zinc-500 dark:text-zinc-400">
          Drag handles or enter coordinates
        </span>
        <span className="rounded border border-zinc-200/80 dark:border-zinc-800/80 bg-zinc-50 dark:bg-[#09090B] px-1.5 py-0.5 font-mono text-[10px] tabular-nums text-zinc-800 dark:text-zinc-200">
          {x1}, {y1}, {x2}, {y2}
        </span>
      </div>

      <div className="mx-auto w-full max-w-[260px]">
        <svg
          ref={svgRef}
          viewBox={`0 0 ${VIEW_W} ${VIEW_H}`}
          style={{ touchAction: 'none' }}
          className="w-full select-none overflow-visible rounded-lg border border-zinc-200/80 dark:border-zinc-800/80 bg-zinc-50/70 dark:bg-[#09090B]"
          role="img"
          aria-label={`Interactive cubic-bezier curve graph for ${formatted}`}
        >
          <rect
            x={LEFT_X}
            y={12}
            width={BOX_W}
            height={TOP_Y - 12}
            className="fill-zinc-950/[0.025] dark:fill-white/[0.03]"
          />
          <rect
            x={LEFT_X}
            y={BOTTOM_Y}
            width={BOX_W}
            height={280 - BOTTOM_Y}
            className="fill-zinc-950/[0.025] dark:fill-white/[0.03]"
          />

          <line
            x1={LEFT_X}
            y1={toSvgY(1.5)}
            x2={RIGHT_X}
            y2={toSvgY(1.5)}
            className="stroke-zinc-200 dark:stroke-zinc-800"
            strokeDasharray="3 3"
            strokeWidth="1"
          />
          <line
            x1={LEFT_X}
            y1={toSvgY(-0.5)}
            x2={RIGHT_X}
            y2={toSvgY(-0.5)}
            className="stroke-zinc-200 dark:stroke-zinc-800"
            strokeDasharray="3 3"
            strokeWidth="1"
          />

          {[0.25, 0.5, 0.75].map((step) => (
            <g key={step}>
              <line
                x1={toSvgX(step)}
                y1={TOP_Y}
                x2={toSvgX(step)}
                y2={BOTTOM_Y}
                className="stroke-zinc-200/80 dark:stroke-zinc-800/80"
                strokeWidth="1"
              />
              <line
                x1={LEFT_X}
                y1={toSvgY(step)}
                x2={RIGHT_X}
                y2={toSvgY(step)}
                className="stroke-zinc-200/80 dark:stroke-zinc-800/80"
                strokeWidth="1"
              />
            </g>
          ))}

          <rect
            x={LEFT_X}
            y={TOP_Y}
            width={BOX_W}
            height={BOX_H}
            fill="none"
            className="stroke-zinc-300 dark:stroke-zinc-700"
            strokeWidth="1.25"
          />

          <line
            x1={p0x}
            y1={p0y}
            x2={p3x}
            y2={p3y}
            className="stroke-zinc-300 dark:stroke-zinc-700"
            strokeDasharray="4 4"
            strokeWidth="1"
          />

          <text
            x={LEFT_X - 6}
            y={toSvgY(1.5) + 3}
            textAnchor="end"
            className="fill-zinc-400 dark:fill-zinc-500 text-[9px] font-mono tabular-nums"
          >
            1.5
          </text>
          <text
            x={LEFT_X - 6}
            y={TOP_Y + 3}
            textAnchor="end"
            className="fill-zinc-600 dark:fill-zinc-400 text-[9px] font-mono font-semibold tabular-nums"
          >
            1.0
          </text>
          <text
            x={LEFT_X - 6}
            y={BOTTOM_Y + 3}
            textAnchor="end"
            className="fill-zinc-600 dark:fill-zinc-400 text-[9px] font-mono font-semibold tabular-nums"
          >
            0.0
          </text>
          <text
            x={LEFT_X - 6}
            y={toSvgY(-0.5) + 3}
            textAnchor="end"
            className="fill-zinc-400 dark:fill-zinc-500 text-[9px] font-mono tabular-nums"
          >
            -0.5
          </text>
          <text
            x={RIGHT_X}
            y={BOTTOM_Y + 13}
            textAnchor="end"
            className="fill-zinc-400 dark:fill-zinc-500 text-[9px] font-mono tabular-nums"
          >
            1.0
          </text>
          <text
            x={(LEFT_X + RIGHT_X) / 2}
            y={VIEW_H - 5}
            textAnchor="middle"
            className="fill-zinc-400 dark:fill-zinc-500 text-[9px] font-mono"
          >
            P1 (solid) · P2 (ring)
          </text>

          <line
            x1={p0x}
            y1={p0y}
            x2={p1x}
            y2={p1y}
            className="stroke-zinc-400 dark:stroke-zinc-500"
            strokeWidth="1.5"
          />
          <line
            x1={p3x}
            y1={p3y}
            x2={p2x}
            y2={p2y}
            className="stroke-zinc-400 dark:stroke-zinc-500"
            strokeWidth="1.5"
          />

          <path
            d={curvePath}
            fill="none"
            className="stroke-zinc-950 dark:stroke-white"
            strokeWidth="2.5"
            strokeLinecap="round"
          />

          <circle cx={p0x} cy={p0y} r={3.5} className="fill-zinc-500 dark:fill-zinc-400" />
          <circle cx={p3x} cy={p3y} r={3.5} className="fill-zinc-500 dark:fill-zinc-400" />

          <g
            role="slider"
            tabIndex={0}
            aria-label={`Control point P1 at x ${x1}, y ${y1}`}
            aria-valuenow={x1}
            aria-valuemin={0}
            aria-valuemax={1}
            onPointerDown={(e) => handlePointerDown(e, 'p1')}
            onPointerMove={(e) => handlePointerMove(e, 'p1')}
            onPointerUp={handlePointerUp}
            onPointerCancel={handlePointerUp}
            onKeyDown={(e) => handleKeyDown(e, 'p1')}
            className="cursor-grab active:cursor-grabbing focus:outline-none"
          >
            <circle cx={p1x} cy={p1y} r={16} fill="transparent" />
            <circle
              cx={p1x}
              cy={p1y}
              r={draggingHandle === 'p1' ? 8.5 : 7}
              className="fill-zinc-950 stroke-white dark:fill-white dark:stroke-zinc-950 transition-all"
              strokeWidth="2.25"
            />
          </g>

          <g
            role="slider"
            tabIndex={0}
            aria-label={`Control point P2 at x ${x2}, y ${y2}`}
            aria-valuenow={x2}
            aria-valuemin={0}
            aria-valuemax={1}
            onPointerDown={(e) => handlePointerDown(e, 'p2')}
            onPointerMove={(e) => handlePointerMove(e, 'p2')}
            onPointerUp={handlePointerUp}
            onPointerCancel={handlePointerUp}
            onKeyDown={(e) => handleKeyDown(e, 'p2')}
            className="cursor-grab active:cursor-grabbing focus:outline-none"
          >
            <circle cx={p2x} cy={p2y} r={16} fill="transparent" />
            <circle
              cx={p2x}
              cy={p2y}
              r={draggingHandle === 'p2' ? 8.5 : 7}
              className="fill-white stroke-zinc-950 dark:fill-zinc-950 dark:stroke-white transition-all"
              strokeWidth="2.5"
            />
            <circle
              cx={p2x}
              cy={p2y}
              r={2}
              className="fill-zinc-950 dark:fill-white pointer-events-none"
            />
          </g>
        </svg>
      </div>

      <div className="grid grid-cols-4 gap-1.5">
        {([
          { idx: 0 as const, label: 'P1 X', min: 0, max: 1, val: x1 },
          { idx: 1 as const, label: 'P1 Y', min: MIN_Y, max: MAX_Y, val: y1 },
          { idx: 2 as const, label: 'P2 X', min: 0, max: 1, val: x2 },
          { idx: 3 as const, label: 'P2 Y', min: MIN_Y, max: MAX_Y, val: y2 },
        ]).map((field) => (
          <label key={field.label} className="block">
            <span className="font-mono text-[10px] font-medium uppercase text-zinc-500 dark:text-zinc-400">
              {field.label}
            </span>
            <input
              type="text"
              inputMode="decimal"
              aria-label={field.label}
              value={coordDrafts[field.idx] ?? String(field.val)}
              onChange={(e) => handleCoordinateChange(field.idx, e.target.value)}
              onBlur={() => handleCoordinateBlur(field.idx)}
              className="mt-0.5 w-full rounded-md border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#09090B] px-1.5 py-1 font-mono text-xs tabular-nums text-zinc-950 dark:text-zinc-100 outline-none focus:border-zinc-400 dark:focus:border-zinc-600"
            />
          </label>
        ))}
      </div>

      <div>
        <div className="mb-1.5 text-[11px] font-medium text-zinc-500 dark:text-zinc-400">
          Quick Easing
        </div>
        <div className="grid grid-cols-4 gap-1">
          {EASING_PRESETS.map((preset) => {
            const isActive = bezierEquals(value, preset.bezier);
            return (
              <button
                key={preset.id}
                type="button"
                onClick={() => {
                  setManualText(null);
                  setParseError('');
                  onChange([
                    preset.bezier[0],
                    preset.bezier[1],
                    preset.bezier[2],
                    preset.bezier[3],
                  ]);
                }}
                className={`rounded-md border px-2 py-1 text-center text-[11px] font-medium transition-colors ${
                  isActive
                    ? 'border-zinc-950 bg-zinc-950 text-white dark:border-white dark:bg-white dark:text-zinc-950'
                    : 'border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#09090B] text-zinc-700 dark:text-zinc-300 hover:border-zinc-400 dark:hover:border-zinc-600'
                }`}
              >
                {preset.label}
              </button>
            );
          })}
        </div>
      </div>

      <div>
        <label className="text-[11px] font-medium text-zinc-500 dark:text-zinc-400">
          Easing Function
        </label>
        <input
          value={manualText ?? formatted}
          onChange={(e) => handleManualInput(e.target.value)}
          onBlur={() => {
            setManualText(null);
            setParseError('');
          }}
          className="mt-1 w-full rounded-md border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#09090B] px-2.5 py-1.5 font-mono text-xs tabular-nums text-zinc-950 dark:text-zinc-100 outline-none focus:border-zinc-400 dark:focus:border-zinc-600"
        />
        {parseError && (
          <p className="mt-1 text-[11px] text-rose-600 dark:text-rose-400">{parseError}</p>
        )}
      </div>
    </div>
  );
}
