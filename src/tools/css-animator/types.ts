export type CubicBezier = [number, number, number, number];

export type IterationOption = '1' | '2' | '3' | 'infinite';

export type AnimationDirection = 'normal' | 'reverse' | 'alternate' | 'alternate-reverse';

export type AnimationFillMode = 'none' | 'forwards' | 'backwards' | 'both';

export type ExportTab = 'css' | 'tw3' | 'tw4' | 'framer';

export type PreviewTarget = 'button' | 'modal' | 'toast' | 'badge' | 'skeleton';

export type TriggerMode = 'mount' | 'hover' | 'click';

export type SpeedOption = '0.25' | '0.5' | '1' | '2';

export interface KeyframeStop {
  id: string;
  percent: number;
  translateX: number;
  translateY: number;
  scale: number;
  rotate: number;
  skewX: number;
  rotateY: number;
  blur: number;
  opacity: number;
}

export interface AnimConfig {
  name: string;
  duration: number;
  delay: number;
  iterations: IterationOption;
  direction: AnimationDirection;
  fillMode: AnimationFillMode;
  bezier: CubicBezier;
  stops: KeyframeStop[];
}

export interface AnimationPreset {
  id: string;
  label: string;
  category: 'entrance' | 'micro' | 'attention' | 'idle';
  config: AnimConfig;
}

export interface EasingPreset {
  id: string;
  label: string;
  bezier: CubicBezier;
}

export const DEFAULT_STOP_VALUES: Omit<KeyframeStop, 'id' | 'percent'> = {
  translateX: 0,
  translateY: 0,
  scale: 1,
  rotate: 0,
  skewX: 0,
  rotateY: 0,
  blur: 0,
  opacity: 1,
};

export function createStopId(percent: number): string {
  return `stop-${Math.round(percent)}`;
}

export function createStop(
  percent: number,
  overrides: Partial<Omit<KeyframeStop, 'id' | 'percent'>> = {}
): KeyframeStop {
  const safePercent = Math.round(clampNumber(percent, 0, 100));
  return {
    id: createStopId(safePercent),
    percent: safePercent,
    ...DEFAULT_STOP_VALUES,
    ...overrides,
  };
}

export function clampNumber(value: number, min: number, max: number): number {
  if (!Number.isFinite(value)) return min;
  return Math.min(max, Math.max(min, value));
}

export function roundTo(value: number, decimals: number): number {
  const factor = Math.pow(10, decimals);
  return Math.round(value * factor) / factor;
}

export function formatBezier(bezier: CubicBezier): string {
  const x1 = roundTo(bezier[0], 2);
  const y1 = roundTo(bezier[1], 2);
  const x2 = roundTo(bezier[2], 2);
  const y2 = roundTo(bezier[3], 2);
  return `cubic-bezier(${x1}, ${y1}, ${x2}, ${y2})`;
}

export function parseBezierString(input: string): CubicBezier | null {
  const trimmed = input.trim().toLowerCase();
  if (trimmed === 'linear') return [0, 0, 1, 1];
  if (trimmed === 'ease') return [0.25, 0.1, 0.25, 1];
  if (trimmed === 'ease-in') return [0.42, 0, 1, 1];
  if (trimmed === 'ease-out') return [0, 0, 0.58, 1];
  if (trimmed === 'ease-in-out') return [0.42, 0, 0.58, 1];

  const match = trimmed.match(
    /^cubic-bezier\(\s*(-?\d*\.?\d+)\s*,\s*(-?\d*\.?\d+)\s*,\s*(-?\d*\.?\d+)\s*,\s*(-?\d*\.?\d+)\s*\)$/
  );
  if (!match) return null;

  const x1 = clampNumber(Number(match[1]), 0, 1);
  const y1 = clampNumber(Number(match[2]), -0.6, 1.6);
  const x2 = clampNumber(Number(match[3]), 0, 1);
  const y2 = clampNumber(Number(match[4]), -0.6, 1.6);

  return [roundTo(x1, 2), roundTo(y1, 2), roundTo(x2, 2), roundTo(y2, 2)];
}

export function sanitizeAnimationName(raw: string): string {
  const cleaned = raw
    .toLowerCase()
    .replace(/[^a-z0-9-]/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-+/, '')
    .replace(/-+$/, '');
  if (!cleaned || /^[0-9]/.test(cleaned)) {
    return cleaned ? `anim-${cleaned}` : 'custom-anim';
  }
  return cleaned;
}

export function sortStops(stops: readonly KeyframeStop[]): KeyframeStop[] {
  return [...stops].sort((a, b) => a.percent - b.percent);
}

export function interpolateBetweenStops(
  prev: KeyframeStop,
  next: KeyframeStop,
  percent: number
): KeyframeStop {
  const safePercent = Math.round(clampNumber(percent, 0, 100));
  const span = next.percent - prev.percent;
  const t = span <= 0 ? 0.5 : clampNumber((safePercent - prev.percent) / span, 0, 1);

  return {
    id: createStopId(safePercent),
    percent: safePercent,
    translateX: Math.round(prev.translateX + (next.translateX - prev.translateX) * t),
    translateY: Math.round(prev.translateY + (next.translateY - prev.translateY) * t),
    scale: roundTo(prev.scale + (next.scale - prev.scale) * t, 2),
    rotate: Math.round(prev.rotate + (next.rotate - prev.rotate) * t),
    skewX: Math.round(prev.skewX + (next.skewX - prev.skewX) * t),
    rotateY: Math.round(prev.rotateY + (next.rotateY - prev.rotateY) * t),
    blur: roundTo(prev.blur + (next.blur - prev.blur) * t, 1),
    opacity: roundTo(prev.opacity + (next.opacity - prev.opacity) * t, 2),
  };
}

export function addInterpolatedStop(
  stops: readonly KeyframeStop[],
  percent: number
): { stops: KeyframeStop[]; selectedId: string } {
  const sorted = sortStops(stops);
  const safePercent = Math.round(clampNumber(percent, 1, 99));
  const existing = sorted.find((s) => s.percent === safePercent);
  if (existing) {
    return { stops: sorted, selectedId: existing.id };
  }

  let prev = sorted[0];
  let next = sorted[sorted.length - 1];
  for (let i = 0; i < sorted.length - 1; i += 1) {
    if (sorted[i].percent < safePercent && sorted[i + 1].percent > safePercent) {
      prev = sorted[i];
      next = sorted[i + 1];
      break;
    }
  }

  const created = interpolateBetweenStops(prev, next, safePercent);
  let uniqueId = created.id;
  let suffix = 1;
  while (sorted.some((s) => s.id === uniqueId)) {
    uniqueId = `${created.id}-${suffix}`;
    suffix += 1;
  }
  const finalStop: KeyframeStop = { ...created, id: uniqueId };
  return {
    stops: sortStops([...sorted, finalStop]),
    selectedId: finalStop.id,
  };
}

export function cloneAnimConfig(config: AnimConfig): AnimConfig {
  return {
    ...config,
    bezier: [config.bezier[0], config.bezier[1], config.bezier[2], config.bezier[3]],
    stops: sortStops(config.stops).map((stop) => ({ ...stop })),
  };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

function normalizeStopData(raw: unknown, percent: number): KeyframeStop {
  const safePercent = Math.round(clampNumber(percent, 0, 100));
  if (!isRecord(raw)) return createStop(safePercent);
  return {
    id: createStopId(safePercent),
    percent: safePercent,
    translateX: Math.round(clampNumber(Number(raw.translateX ?? 0), -160, 160)),
    translateY: Math.round(clampNumber(Number(raw.translateY ?? 0), -160, 160)),
    scale: roundTo(clampNumber(Number(raw.scale ?? 1), 0.2, 2), 2),
    rotate: Math.round(clampNumber(Number(raw.rotate ?? 0), -360, 360)),
    skewX: Math.round(clampNumber(Number(raw.skewX ?? 0), -45, 45)),
    rotateY: Math.round(clampNumber(Number(raw.rotateY ?? 0), -180, 180)),
    blur: roundTo(clampNumber(Number(raw.blur ?? 0), 0, 24), 1),
    opacity: roundTo(clampNumber(Number(raw.opacity ?? 1), 0, 1), 2),
  };
}

function ensureBoundaryStops(rawStops: KeyframeStop[]): KeyframeStop[] {
  const deduped = new Map<number, KeyframeStop>();
  for (const stop of rawStops) {
    const pct = Math.round(clampNumber(stop.percent, 0, 100));
    deduped.set(pct, { ...stop, id: createStopId(pct), percent: pct });
  }
  if (!deduped.has(0)) {
    deduped.set(0, createStop(0));
  }
  if (!deduped.has(100)) {
    deduped.set(100, createStop(100));
  }
  return sortStops(Array.from(deduped.values()));
}

function normalizeSharedMeta(
  payload: Record<string, unknown>,
  fallback: AnimConfig
): Omit<AnimConfig, 'stops'> {
  const rawBezier =
    Array.isArray(payload.bezier) && payload.bezier.length === 4
      ? ([
          roundTo(clampNumber(Number(payload.bezier[0]), 0, 1), 2),
          roundTo(clampNumber(Number(payload.bezier[1]), -0.6, 1.6), 2),
          roundTo(clampNumber(Number(payload.bezier[2]), 0, 1), 2),
          roundTo(clampNumber(Number(payload.bezier[3]), -0.6, 1.6), 2),
        ] as CubicBezier)
      : ([...fallback.bezier] as CubicBezier);

  const validIterations: IterationOption[] = ['1', '2', '3', 'infinite'];
  const validDirections: AnimationDirection[] = [
    'normal',
    'reverse',
    'alternate',
    'alternate-reverse',
  ];
  const validFillModes: AnimationFillMode[] = ['none', 'forwards', 'backwards', 'both'];

  const iterations = validIterations.includes(payload.iterations as IterationOption)
    ? (payload.iterations as IterationOption)
    : fallback.iterations;
  const direction = validDirections.includes(payload.direction as AnimationDirection)
    ? (payload.direction as AnimationDirection)
    : fallback.direction;
  const fillMode = validFillModes.includes(payload.fillMode as AnimationFillMode)
    ? (payload.fillMode as AnimationFillMode)
    : fallback.fillMode;

  return {
    name: typeof payload.name === 'string' ? sanitizeAnimationName(payload.name) : fallback.name,
    duration: roundTo(clampNumber(Number(payload.duration ?? fallback.duration), 0.1, 5), 2),
    delay: roundTo(clampNumber(Number(payload.delay ?? 0), 0, 2), 2),
    iterations,
    direction,
    fillMode,
    bezier: rawBezier,
  };
}

export function normalizeAnimConfig(payload: unknown, fallback: AnimConfig): AnimConfig {
  if (!isRecord(payload)) return cloneAnimConfig(fallback);

  if (Array.isArray(payload.stops) && payload.stops.length > 0) {
    const parsedStops: KeyframeStop[] = [];
    for (const item of payload.stops) {
      if (isRecord(item) && Number.isFinite(Number(item.percent))) {
        parsedStops.push(normalizeStopData(item, Number(item.percent)));
      }
    }
    if (parsedStops.length > 0) {
      return {
        ...normalizeSharedMeta(payload, fallback),
        stops: ensureBoundaryStops(parsedStops),
      };
    }
  }

  if (isRecord(payload.stops)) {
    const legacyStops: KeyframeStop[] = [];
    for (const [key, value] of Object.entries(payload.stops)) {
      const pct = Number(key.replace('%', '').trim());
      if (Number.isFinite(pct) && isRecord(value)) {
        legacyStops.push(normalizeStopData(value, pct));
      }
    }
    if (legacyStops.length > 0) {
      return {
        ...normalizeSharedMeta(payload, fallback),
        stops: ensureBoundaryStops(legacyStops),
      };
    }
  }

  const start = createStop(0, {
    translateY: Math.round(clampNumber(Number(payload.translateY ?? 0), -160, 160)),
    scale: roundTo(clampNumber(Number(payload.scaleFrom ?? 1), 0.2, 2), 2),
    opacity: roundTo(clampNumber(Number(payload.opacityFrom ?? 1), 0, 1), 2),
  });
  const end = createStop(100, {
    scale: roundTo(clampNumber(Number(payload.scaleTo ?? 1), 0.2, 2), 2),
    rotate: Math.round(clampNumber(Number(payload.rotateTo ?? 0), -360, 360)),
    opacity: 1,
  });
  const mid = interpolateBetweenStops(start, end, 50);
  const parsedBezier =
    typeof payload.easing === 'string'
      ? parseBezierString(payload.easing) ?? fallback.bezier
      : fallback.bezier;
  const isInfinite = Boolean(payload.infinite);

  return {
    name: typeof payload.name === 'string' ? sanitizeAnimationName(payload.name) : fallback.name,
    duration: roundTo(clampNumber(Number(payload.duration ?? 0.6), 0.1, 5), 2),
    delay: 0,
    iterations: isInfinite ? 'infinite' : '1',
    direction: isInfinite ? 'alternate' : 'normal',
    fillMode: isInfinite ? 'both' : 'forwards',
    bezier: [...parsedBezier] as CubicBezier,
    stops: [start, mid, end],
  };
}
