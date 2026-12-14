import { useEffect, useMemo, useState, type CSSProperties } from 'react';
import {
  AlertCircle,
  Check,
  Copy,
  Eye,
  Lock,
  Play,
  RotateCcw,
  Save,
  Trash2,
  Wand2,
} from 'lucide-react';
import {
  InspectorSection,
  SegmentedControl,
  SliderField,
  type SegmentedOption,
} from '../../components/ui/StudioControls';
import { getProStatus, openProModal } from '../../lib/license';
import { deleteRecord, listRecords, saveRecord, type SavedRecord } from '../../lib/storage';
import BezierCurveEditor from './BezierCurveEditor';
import {
  buildAnimationShorthand,
  buildFramerMotion,
  buildKeyframesCss,
  buildRawCss,
  buildStopInlineStyle,
  buildTailwindV3,
  buildTailwindV4,
} from './codeGen';
import { ANIMATION_PRESETS } from './presets';
import PreviewTargetView from './PreviewTargets';
import TimelineRail from './TimelineRail';
import {
  DEFAULT_STOP_VALUES,
  addInterpolatedStop,
  cloneAnimConfig,
  formatBezier,
  interpolateBetweenStops,
  normalizeAnimConfig,
  sanitizeAnimationName,
  sortStops,
  type AnimConfig,
  type AnimationDirection,
  type AnimationFillMode,
  type ExportTab,
  type IterationOption,
  type KeyframeStop,
  type PreviewTarget,
  type SpeedOption,
  type TriggerMode,
} from './types';

type PresetCategoryFilter = 'all' | 'entrance' | 'micro' | 'attention' | 'idle';

const TARGET_OPTIONS: readonly SegmentedOption<PreviewTarget>[] = [
  { value: 'button', label: 'Button' },
  { value: 'modal', label: 'Modal Card' },
  { value: 'toast', label: 'Toast' },
  { value: 'badge', label: 'Badge' },
  { value: 'skeleton', label: 'Skeleton' },
];

const TRIGGER_OPTIONS: readonly SegmentedOption<TriggerMode>[] = [
  { value: 'mount', label: 'Mount' },
  { value: 'hover', label: 'Hover' },
  { value: 'click', label: 'Click' },
];

const ITERATION_OPTIONS: readonly SegmentedOption<IterationOption>[] = [
  { value: '1', label: '1×' },
  { value: '2', label: '2×' },
  { value: '3', label: '3×' },
  { value: 'infinite', label: '∞' },
];

const PRESET_FILTERS: readonly { id: PresetCategoryFilter; label: string }[] = [
  { id: 'all', label: 'All' },
  { id: 'entrance', label: 'Entrance' },
  { id: 'micro', label: 'Micro' },
  { id: 'attention', label: 'Attention' },
  { id: 'idle', label: 'Idle' },
];

export default function CssAnimator() {
  const [isPro, setIsPro] = useState(false);
  const [activePresetId, setActivePresetId] = useState<string>(ANIMATION_PRESETS[0].id);
  const [presetFilter, setPresetFilter] = useState<PresetCategoryFilter>('all');
  const [cfg, setCfg] = useState<AnimConfig>(() => cloneAnimConfig(ANIMATION_PRESETS[0].config));
  const [selectedStopId, setSelectedStopId] = useState<string>(ANIMATION_PRESETS[0].config.stops[0].id);
  const [inspectStopMode, setInspectStopMode] = useState(false);
  const [previewTarget, setPreviewTarget] = useState<PreviewTarget>('modal');
  const [triggerMode, setTriggerMode] = useState<TriggerMode>('mount');
  const [isHovered, setIsHovered] = useState(false);
  const [hoverReplayKey, setHoverReplayKey] = useState(0);
  const [clickActive, setClickActive] = useState(false);
  const [clickReplayKey, setClickReplayKey] = useState(0);
  const [speed, setSpeed] = useState<SpeedOption>('1');
  const [isPaused, setIsPaused] = useState(false);
  const [replayKey, setReplayKey] = useState(0);
  const [exportTab, setExportTab] = useState<ExportTab>('css');
  const [reducedMotion, setReducedMotion] = useState(true);
  const [copied, setCopied] = useState(false);
  const [savedPresets, setSavedPresets] = useState<SavedRecord[]>([]);
  const [statusMessage, setStatusMessage] = useState<string>('');
  const [errorMessage, setErrorMessage] = useState<string>('');

  useEffect(() => {
    setIsPro(getProStatus().isPro);
    listRecords('animations')
      .then(setSavedPresets)
      .catch(() => {
        setErrorMessage('Could not load saved presets from browser storage.');
      });
    const handler = () => {
      const nextIsPro = getProStatus().isPro;
      setIsPro(nextIsPro);
      if (!nextIsPro) {
        setExportTab('css');
      }
    };
    window.addEventListener('pro-status-changed', handler);
    return () => window.removeEventListener('pro-status-changed', handler);
  }, []);

  useEffect(() => {
    function handleKeyDown(e: KeyboardEvent) {
      if (e.code !== 'Space' || e.metaKey || e.ctrlKey || e.altKey) return;
      const target = e.target as HTMLElement | null;
      if (target) {
        const tag = target.tagName;
        if (
          tag === 'INPUT' ||
          tag === 'TEXTAREA' ||
          tag === 'SELECT' ||
          target.isContentEditable
        ) {
          return;
        }
      }
      e.preventDefault();
      if (inspectStopMode) {
        setInspectStopMode(false);
        setIsPaused(false);
        setReplayKey((k) => k + 1);
        return;
      }
      if (triggerMode === 'click' && !clickActive) {
        setClickActive(true);
        setIsPaused(false);
        setClickReplayKey((k) => k + 1);
        return;
      }
      setIsPaused((prev) => !prev);
    }
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [inspectStopMode, triggerMode, clickActive]);

  const sortedStops = useMemo(() => sortStops(cfg.stops), [cfg.stops]);

  const currentStop = useMemo(
    () => sortedStops.find((s) => s.id === selectedStopId) ?? sortedStops[0],
    [sortedStops, selectedStopId]
  );

  const currentStopIndex = useMemo(
    () => sortedStops.findIndex((s) => s.id === currentStop.id),
    [sortedStops, currentStop.id]
  );

  const canDeleteStop = currentStop.percent !== 0 && currentStop.percent !== 100;
  const canInterpolateStop =
    currentStopIndex > 0 && currentStopIndex < sortedStops.length - 1;

  const filteredPresets = useMemo(() => {
    if (presetFilter === 'all') return ANIMATION_PRESETS;
    return ANIMATION_PRESETS.filter((p) => p.category === presetFilter);
  }, [presetFilter]);

  const safeName = useMemo(() => sanitizeAnimationName(cfg.name), [cfg.name]);
  const speedMultiplier = Number(speed);
  const keyframesCss = useMemo(() => buildKeyframesCss(cfg), [cfg]);
  const rawCss = useMemo(() => buildRawCss(cfg, reducedMotion), [cfg, reducedMotion]);
  const tailwindV3 = useMemo(() => buildTailwindV3(cfg, reducedMotion), [cfg, reducedMotion]);
  const tailwindV4 = useMemo(() => buildTailwindV4(cfg, reducedMotion), [cfg, reducedMotion]);
  const framerMotion = useMemo(() => buildFramerMotion(cfg, reducedMotion), [cfg, reducedMotion]);

  const activeSnippet =
    exportTab === 'css'
      ? rawCss
      : exportTab === 'tw3'
        ? tailwindV3
        : exportTab === 'tw4'
          ? tailwindV4
          : framerMotion;

  const previewAnimationShorthand = useMemo(
    () => buildAnimationShorthand(cfg, speedMultiplier),
    [cfg, speedMultiplier]
  );

  const inspectInlineStyle = useMemo(
    () => buildStopInlineStyle(currentStop, sortedStops),
    [currentStop, sortedStops]
  );

  function triggerReplay() {
    setInspectStopMode(false);
    setIsPaused(false);
    if (triggerMode === 'click') {
      setClickActive(true);
      setClickReplayKey((k) => k + 1);
    } else if (triggerMode === 'hover') {
      setHoverReplayKey((k) => k + 1);
    }
    setReplayKey((k) => k + 1);
  }

  function handleTogglePlayPause() {
    if (inspectStopMode) {
      setInspectStopMode(false);
      setIsPaused(false);
      setReplayKey((k) => k + 1);
      return;
    }
    if (triggerMode === 'click' && !clickActive) {
      setClickActive(true);
      setIsPaused(false);
      setClickReplayKey((k) => k + 1);
      return;
    }
    setIsPaused((prev) => !prev);
  }

  function handleTriggerModeChange(nextMode: TriggerMode) {
    setTriggerMode(nextMode);
    setInspectStopMode(false);
    setIsPaused(false);
    setIsHovered(false);
    setClickActive(false);
    setReplayKey((k) => k + 1);
  }

  function applyPreset(presetId: string) {
    const found = ANIMATION_PRESETS.find((p) => p.id === presetId);
    if (!found) return;
    const cloned = cloneAnimConfig(found.config);
    setActivePresetId(found.id);
    setCfg(cloned);
    setSelectedStopId(cloned.stops[0].id);
    setInspectStopMode(false);
    setIsPaused(false);
    if (triggerMode === 'click') {
      setClickActive(true);
      setClickReplayKey((k) => k + 1);
    }
    setReplayKey((k) => k + 1);
    setErrorMessage('');
  }

  function updateActiveStop<K extends keyof Omit<KeyframeStop, 'id' | 'percent'>>(
    field: K,
    value: KeyframeStop[K]
  ) {
    setActivePresetId('');
    setCfg((prev) => ({
      ...prev,
      stops: prev.stops.map((stop) =>
        stop.id === currentStop.id ? { ...stop, [field]: value } : stop
      ),
    }));
  }

  function handleSpeedChange(nextSpeed: SpeedOption) {
    setSpeed(nextSpeed);
    if (!inspectStopMode) {
      setIsPaused(false);
      if (triggerMode === 'click') {
        setClickActive(true);
        setClickReplayKey((k) => k + 1);
      } else if (triggerMode === 'hover' && isHovered) {
        setHoverReplayKey((k) => k + 1);
      }
      setReplayKey((k) => k + 1);
    }
  }

  function handleAddStopAtPercent(percent: number) {
    setActivePresetId('');
    const result = addInterpolatedStop(sortedStops, percent);
    setCfg((prev) => ({ ...prev, stops: result.stops }));
    setSelectedStopId(result.selectedId);
  }

  function handleMoveStopPercent(stopId: string, nextPercent: number) {
    setActivePresetId('');
    setCfg((prev) => {
      const target = prev.stops.find((s) => s.id === stopId);
      if (!target || target.percent === 0 || target.percent === 100) return prev;
      const occupied = new Set(
        prev.stops.filter((s) => s.id !== stopId).map((s) => s.percent)
      );
      if (occupied.has(nextPercent)) return prev;
      const updated = prev.stops.map((s) =>
        s.id === stopId ? { ...s, percent: nextPercent } : s
      );
      return { ...prev, stops: sortStops(updated) };
    });
  }

  function handleDeleteSelectedStop() {
    if (!canDeleteStop) return;
    setActivePresetId('');
    const remaining = sortStops(sortedStops.filter((s) => s.id !== currentStop.id));
    const fallbackIndex = Math.max(0, Math.min(currentStopIndex - 1, remaining.length - 1));
    setCfg((prev) => ({ ...prev, stops: remaining }));
    setSelectedStopId(remaining[fallbackIndex].id);
  }

  function handleResetActiveStop() {
    setActivePresetId('');
    setCfg((prev) => ({
      ...prev,
      stops: prev.stops.map((s) =>
        s.id === currentStop.id
          ? { id: s.id, percent: s.percent, ...DEFAULT_STOP_VALUES }
          : s
      ),
    }));
  }

  function handleInterpolateActiveStop() {
    if (!canInterpolateStop) return;
    const prevNeighbor = sortedStops[currentStopIndex - 1];
    const nextNeighbor = sortedStops[currentStopIndex + 1];
    const interpolated = interpolateBetweenStops(
      prevNeighbor,
      nextNeighbor,
      currentStop.percent
    );
    setActivePresetId('');
    setCfg((prev) => ({
      ...prev,
      stops: prev.stops.map((s) =>
        s.id === currentStop.id ? { ...interpolated, id: s.id } : s
      ),
    }));
  }

  function selectTab(tab: ExportTab) {
    if (!isPro && tab !== 'css') {
      openProModal();
      return;
    }
    setExportTab(tab);
  }

  async function copyCode() {
    try {
      await navigator.clipboard.writeText(activeSnippet);
      setCopied(true);
      setErrorMessage('');
      window.setTimeout(() => setCopied(false), 1500);
    } catch {
      setErrorMessage('Clipboard access was blocked. Select and copy the snippet manually.');
    }
  }

  async function handleSavePreset() {
    if (!isPro) {
      openProModal();
      return;
    }
    try {
      const cleanName = sanitizeAnimationName(cfg.name);
      await saveRecord({
        id: `anim-${cleanName}`,
        category: 'animations',
        name: cleanName,
        updatedAt: new Date().toISOString(),
        payload: { ...cfg, name: cleanName, stops: sortedStops },
      });
      setSavedPresets(await listRecords('animations'));
      setErrorMessage('');
      setStatusMessage(`Saved "${cleanName}" locally.`);
      window.setTimeout(() => setStatusMessage(''), 2000);
    } catch {
      setErrorMessage('Failed to save preset to local IndexedDB storage.');
    }
  }

  async function handleDeleteSavedPreset(id: string) {
    try {
      await deleteRecord(id);
      setSavedPresets(await listRecords('animations'));
      setErrorMessage('');
    } catch {
      setErrorMessage('Could not delete saved preset.');
    }
  }

  function handleLoadSavedPreset(record: SavedRecord) {
    const normalized = normalizeAnimConfig(record.payload, ANIMATION_PRESETS[0].config);
    setActivePresetId('');
    setCfg(normalized);
    setSelectedStopId(normalized.stops[0].id);
    setInspectStopMode(false);
    setIsPaused(false);
    setReplayKey((k) => k + 1);
    setErrorMessage('');
  }

  const isAnimationActive =
    !inspectStopMode &&
    (triggerMode === 'mount' ||
      (triggerMode === 'hover' && isHovered) ||
      (triggerMode === 'click' && clickActive));

  const previewAnimationKey = inspectStopMode
    ? `inspect-${currentStop.id}`
    : triggerMode === 'hover'
      ? `hover-${speed}-${hoverReplayKey}-${isHovered ? 'on' : 'off'}`
      : triggerMode === 'click'
        ? `click-${speed}-${clickReplayKey}-${clickActive ? 'on' : 'off'}`
        : `mount-${speed}-${replayKey}`;

  const previewTargetStyle: CSSProperties = inspectStopMode
    ? inspectInlineStyle
    : isAnimationActive
      ? {
          animation: previewAnimationShorthand,
          animationPlayState: isPaused ? 'paused' : 'running',
        }
      : {};

  const stageStatusLabel = inspectStopMode
    ? `Holding ${currentStop.percent}%`
    : triggerMode === 'hover'
      ? isHovered
        ? `Hover active · ${speed}×`
        : 'Hover target to play'
      : triggerMode === 'click'
        ? clickActive
          ? `Clicked · ${speed}×`
          : 'Click target to trigger'
        : isPaused
          ? `Paused · ${speed}×`
          : `Playing · ${speed}×`;

  return (
    <div className="space-y-4">
      <style>{keyframesCss}</style>

      {errorMessage && (
        <div
          role="alert"
          className="flex items-center justify-between gap-3 rounded-lg border border-rose-500/30 bg-rose-500/10 px-3.5 py-2 text-xs font-medium text-rose-700 dark:text-rose-300"
        >
          <div className="flex items-center gap-2">
            <AlertCircle className="h-4 w-4 shrink-0" />
            <span>{errorMessage}</span>
          </div>
          <button
            type="button"
            onClick={() => setErrorMessage('')}
            className="rounded px-2 py-0.5 text-xs hover:bg-rose-500/15"
          >
            Dismiss
          </button>
        </div>
      )}

      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_390px] xl:grid-cols-[minmax(0,1fr)_410px] items-start">
        <div className="min-w-0 space-y-4">
          <div className="overflow-hidden rounded-xl border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#111113]">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-zinc-200/80 dark:border-zinc-800/80 px-3.5 py-2.5">
              <div className="flex flex-wrap items-center gap-2">
                <SegmentedControl
                  options={TARGET_OPTIONS}
                  value={previewTarget}
                  onChange={setPreviewTarget}
                  ariaLabel="Preview target"
                  size="sm"
                />
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <SegmentedControl
                  options={TRIGGER_OPTIONS}
                  value={triggerMode}
                  onChange={handleTriggerModeChange}
                  ariaLabel="Animation trigger mode"
                  size="sm"
                />

                <button
                  type="button"
                  onClick={() => setInspectStopMode((prev) => !prev)}
                  className={`inline-flex h-7 items-center gap-1.5 rounded-md border px-2.5 text-xs font-medium transition-colors ${
                    inspectStopMode
                      ? 'border-zinc-950 bg-zinc-950 text-white dark:border-white dark:bg-white dark:text-zinc-950'
                      : 'border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#111113] text-zinc-700 hover:border-zinc-300 hover:text-zinc-950 dark:text-zinc-300 dark:hover:border-zinc-700 dark:hover:text-white'
                  }`}
                >
                  {inspectStopMode ? (
                    <>
                      <Play className="h-3 w-3" />
                      <span>Live</span>
                    </>
                  ) : (
                    <>
                      <Eye className="h-3 w-3" />
                      <span className="font-mono tabular-nums">Hold {currentStop.percent}%</span>
                    </>
                  )}
                </button>
              </div>
            </div>

            <div className="workbench-canvas relative flex min-h-[300px] sm:min-h-[360px] items-center justify-center overflow-hidden p-8">
              <div className="pointer-events-none absolute left-3 top-3 flex flex-wrap items-center gap-1.5">
                <span className="rounded border border-zinc-200/80 dark:border-zinc-800/80 bg-white/90 dark:bg-[#111113]/90 px-2 py-0.5 font-mono text-[10px] tabular-nums text-zinc-700 dark:text-zinc-300 backdrop-blur-xs">
                  .animate-{safeName}
                </span>
                <span className="hidden sm:inline-flex rounded border border-zinc-200/80 dark:border-zinc-800/80 bg-white/90 dark:bg-[#111113]/90 px-2 py-0.5 font-mono text-[10px] tabular-nums text-zinc-500 dark:text-zinc-400 backdrop-blur-xs">
                  {cfg.duration}s · {formatBezier(cfg.bezier)}
                </span>
              </div>

              <div className="pointer-events-none absolute right-3 top-3">
                <span className="inline-flex items-center gap-1.5 rounded border border-zinc-200/80 dark:border-zinc-800/80 bg-white/90 dark:bg-[#111113]/90 px-2 py-0.5 font-mono text-[10px] tabular-nums text-zinc-600 dark:text-zinc-400 backdrop-blur-xs">
                  <span
                    className={`h-1.5 w-1.5 rounded-full ${
                      isAnimationActive && !isPaused
                        ? 'bg-emerald-500'
                        : 'bg-zinc-400 dark:bg-zinc-600'
                    }`}
                  />
                  <span>{stageStatusLabel}</span>
                </span>
              </div>

              <div
                onMouseEnter={() => {
                  if (triggerMode === 'hover') {
                    setInspectStopMode(false);
                    setIsPaused(false);
                    setIsHovered(true);
                    setHoverReplayKey((k) => k + 1);
                  }
                }}
                onMouseLeave={() => {
                  if (triggerMode === 'hover') {
                    setIsHovered(false);
                  }
                }}
                onClick={() => {
                  if (triggerMode === 'click') {
                    setInspectStopMode(false);
                    setIsPaused(false);
                    setClickActive(true);
                    setClickReplayKey((k) => k + 1);
                  }
                }}
                className={`p-6 ${triggerMode === 'click' ? 'cursor-pointer' : ''}`}
              >
                <div key={previewAnimationKey} style={previewTargetStyle}>
                  <PreviewTargetView
                    target={previewTarget}
                    safeName={safeName}
                    stopCount={sortedStops.length}
                  />
                </div>
              </div>

              {triggerMode !== 'mount' && !inspectStopMode && (
                <div className="pointer-events-none absolute bottom-3 left-1/2 -translate-x-1/2">
                  <span className="rounded border border-zinc-200/80 dark:border-zinc-800/80 bg-white/90 dark:bg-[#111113]/90 px-2.5 py-0.5 font-mono text-[10px] text-zinc-500 dark:text-zinc-400 backdrop-blur-xs">
                    {triggerMode === 'hover'
                      ? 'Move cursor over element to preview hover transition'
                      : 'Click element on canvas to re-trigger animation'}
                  </span>
                </div>
              )}
            </div>

            <TimelineRail
              cfg={{ ...cfg, stops: sortedStops }}
              selectedStopId={currentStop.id}
              isPaused={isPaused}
              inspectStopMode={inspectStopMode}
              showPlayhead={isAnimationActive}
              replayKey={
                triggerMode === 'click'
                  ? clickReplayKey
                  : triggerMode === 'hover'
                    ? hoverReplayKey
                    : replayKey
              }
              speed={speed}
              onSelectStop={setSelectedStopId}
              onAddStopAtPercent={handleAddStopAtPercent}
              onMoveStopPercent={handleMoveStopPercent}
              onDeleteSelectedStop={handleDeleteSelectedStop}
              onTogglePlayPause={handleTogglePlayPause}
              onReplay={triggerReplay}
              onSpeedChange={handleSpeedChange}
            />
          </div>

          <div className="overflow-hidden rounded-xl border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#111113]">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-zinc-200/80 dark:border-zinc-800/80 px-3.5 py-2.5">
              <div className="flex flex-wrap items-center gap-1">
                {([
                  { id: 'css' as const, label: 'Raw CSS', proOnly: false },
                  { id: 'tw3' as const, label: 'Tailwind v3', proOnly: true },
                  { id: 'tw4' as const, label: 'Tailwind v4 @theme', proOnly: true },
                  { id: 'framer' as const, label: 'Framer Motion', proOnly: true },
                ]).map((tab) => {
                  const active = exportTab === tab.id;
                  return (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => selectTab(tab.id)}
                      className={`inline-flex h-7 items-center gap-1.5 rounded-md px-2.5 text-xs font-medium transition-colors ${
                        active
                          ? 'bg-zinc-950 text-white dark:bg-white dark:text-zinc-950'
                          : 'text-zinc-600 hover:bg-zinc-100 hover:text-zinc-950 dark:text-zinc-400 dark:hover:bg-zinc-900 dark:hover:text-zinc-100'
                      }`}
                    >
                      {tab.proOnly && !isPro && <Lock className="h-3 w-3 opacity-75" />}
                      <span>{tab.label}</span>
                    </button>
                  );
                })}
              </div>

              <div className="flex flex-wrap items-center gap-2.5">
                <label className="inline-flex cursor-pointer items-center gap-2 select-none">
                  <button
                    type="button"
                    role="switch"
                    aria-checked={reducedMotion}
                    aria-label="Include prefers-reduced-motion safety wrapper"
                    onClick={() => setReducedMotion((prev) => !prev)}
                    className={`relative inline-flex h-4 w-7 shrink-0 items-center rounded-full transition-colors ${
                      reducedMotion
                        ? 'bg-zinc-950 dark:bg-white'
                        : 'bg-zinc-300 dark:bg-zinc-700'
                    }`}
                  >
                    <span
                      className={`inline-block h-3 w-3 rounded-full transition-transform ${
                        reducedMotion
                          ? 'translate-x-3.5 bg-white dark:bg-zinc-950'
                          : 'translate-x-0.5 bg-white dark:bg-zinc-300'
                      }`}
                    />
                  </button>
                  <span className="font-mono text-[11px] text-zinc-600 dark:text-zinc-400">
                    reduced-motion
                  </span>
                </label>

                <button
                  type="button"
                  onClick={copyCode}
                  className="inline-flex h-7 items-center gap-1.5 rounded-md border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#09090B] px-2.5 text-xs font-medium text-zinc-800 transition-colors hover:border-zinc-300 hover:text-zinc-950 dark:text-zinc-200 dark:hover:border-zinc-700 dark:hover:text-white"
                >
                  {copied ? (
                    <Check className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
                  ) : (
                    <Copy className="h-3.5 w-3.5" />
                  )}
                  <span>{copied ? 'Copied' : 'Copy'}</span>
                </button>
              </div>
            </div>

            <pre className="max-h-[340px] overflow-auto bg-zinc-950 p-4 font-mono text-[11px] leading-relaxed text-zinc-100">
              <code>{activeSnippet}</code>
            </pre>
          </div>
        </div>

        <aside className="min-w-0 overflow-hidden rounded-xl border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#111113]">
          <InspectorSection
            title="Keyframe Stop"
            badge={`${currentStop.percent}%`}
            defaultOpen={true}
            action={
              <div className="flex items-center gap-1">
                {canInterpolateStop && (
                  <button
                    type="button"
                    onClick={handleInterpolateActiveStop}
                    title="Interpolate from neighboring stops"
                    className="inline-flex h-6 items-center gap-1 rounded border border-zinc-200/80 dark:border-zinc-800/80 px-1.5 text-[10px] font-medium text-zinc-600 hover:border-zinc-300 hover:text-zinc-950 dark:text-zinc-400 dark:hover:border-zinc-700 dark:hover:text-white"
                  >
                    <Wand2 className="h-3 w-3" />
                    <span>Lerp</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={handleResetActiveStop}
                  title={`Reset ${currentStop.percent}% stop`}
                  className="inline-flex h-6 items-center gap-1 rounded border border-zinc-200/80 dark:border-zinc-800/80 px-1.5 text-[10px] font-medium text-zinc-600 hover:border-zinc-300 hover:text-zinc-950 dark:text-zinc-400 dark:hover:border-zinc-700 dark:hover:text-white"
                >
                  <RotateCcw className="h-3 w-3" />
                  <span>Reset</span>
                </button>
                {canDeleteStop && (
                  <button
                    type="button"
                    onClick={handleDeleteSelectedStop}
                    title={`Delete ${currentStop.percent}% stop`}
                    aria-label={`Delete ${currentStop.percent}% stop`}
                    className="inline-flex h-6 w-6 items-center justify-center rounded border border-zinc-200/80 dark:border-zinc-800/80 text-zinc-500 hover:border-rose-300 hover:text-rose-600 dark:text-zinc-400 dark:hover:border-rose-900 dark:hover:text-rose-400"
                  >
                    <Trash2 className="h-3 w-3" />
                  </button>
                )}
              </div>
            }
          >
            <div className="mb-3 flex flex-wrap gap-1">
              {sortedStops.map((stop) => {
                const isSelected = stop.id === currentStop.id;
                return (
                  <button
                    key={stop.id}
                    type="button"
                    onClick={() => setSelectedStopId(stop.id)}
                    className={`rounded-md border px-2 py-0.5 font-mono text-[11px] font-medium tabular-nums transition-colors ${
                      isSelected
                        ? 'border-zinc-950 bg-zinc-950 text-white dark:border-white dark:bg-white dark:text-zinc-950'
                        : 'border-zinc-200/80 dark:border-zinc-800/80 bg-zinc-50 dark:bg-[#09090B] text-zinc-600 hover:border-zinc-400 hover:text-zinc-950 dark:text-zinc-400 dark:hover:border-zinc-600 dark:hover:text-white'
                    }`}
                  >
                    {stop.percent}%
                  </button>
                );
              })}
            </div>

            <div className="space-y-3">
              <SliderField
                label="Translate X"
                value={currentStop.translateX}
                min={-160}
                max={160}
                step={1}
                unit="px"
                onChange={(val) => updateActiveStop('translateX', Math.round(val))}
              />
              <SliderField
                label="Translate Y"
                value={currentStop.translateY}
                min={-160}
                max={160}
                step={1}
                unit="px"
                onChange={(val) => updateActiveStop('translateY', Math.round(val))}
              />
              <SliderField
                label="Scale"
                value={currentStop.scale}
                min={0.2}
                max={2}
                step={0.05}
                unit="×"
                onChange={(val) => updateActiveStop('scale', val)}
              />
              <SliderField
                label="Rotate"
                value={currentStop.rotate}
                min={-360}
                max={360}
                step={1}
                unit="°"
                onChange={(val) => updateActiveStop('rotate', Math.round(val))}
              />
              <SliderField
                label="Skew X"
                value={currentStop.skewX}
                min={-45}
                max={45}
                step={1}
                unit="°"
                onChange={(val) => updateActiveStop('skewX', Math.round(val))}
              />
              <SliderField
                label="Rotate Y (3D)"
                value={currentStop.rotateY}
                min={-180}
                max={180}
                step={1}
                unit="°"
                onChange={(val) => updateActiveStop('rotateY', Math.round(val))}
              />
              <SliderField
                label="Blur"
                value={currentStop.blur}
                min={0}
                max={24}
                step={0.5}
                unit="px"
                onChange={(val) => updateActiveStop('blur', val)}
              />
              <SliderField
                label="Opacity"
                value={currentStop.opacity}
                min={0}
                max={1}
                step={0.05}
                onChange={(val) => updateActiveStop('opacity', val)}
              />
            </div>
          </InspectorSection>

          <InspectorSection title="Timing & Playback" badge={`${cfg.duration}s`} defaultOpen={true}>
            <div className="space-y-3">
              <div>
                <div className="flex items-center justify-between gap-2">
                  <label className="text-xs font-medium text-zinc-700 dark:text-zinc-300">
                    Animation Name
                  </label>
                  <span className="font-mono text-[10px] text-zinc-500 dark:text-zinc-400">
                    .animate-{safeName}
                  </span>
                </div>
                <input
                  value={cfg.name}
                  onChange={(e) => {
                    setActivePresetId('');
                    setCfg((prev) => ({ ...prev, name: e.target.value }));
                  }}
                  placeholder="fade-up"
                  className="mt-1 w-full rounded-md border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#09090B] px-2.5 py-1.5 font-mono text-xs text-zinc-950 dark:text-zinc-100 outline-none focus:border-zinc-400 dark:focus:border-zinc-600"
                />
              </div>

              <SliderField
                label="Duration"
                value={cfg.duration}
                min={0.1}
                max={5}
                step={0.05}
                unit="s"
                onChange={(val) => {
                  setActivePresetId('');
                  setCfg((prev) => ({ ...prev, duration: val }));
                }}
              />

              <SliderField
                label="Delay"
                value={cfg.delay}
                min={0}
                max={2}
                step={0.05}
                unit="s"
                onChange={(val) => {
                  setActivePresetId('');
                  setCfg((prev) => ({ ...prev, delay: val }));
                }}
              />

              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-medium text-zinc-700 dark:text-zinc-300">
                  Iterations
                </span>
                <SegmentedControl
                  options={ITERATION_OPTIONS}
                  value={cfg.iterations}
                  onChange={(val) => {
                    setActivePresetId('');
                    setCfg((prev) => ({ ...prev, iterations: val }));
                  }}
                  ariaLabel="Iteration count"
                  size="sm"
                />
              </div>

              <div className="grid grid-cols-2 gap-2">
                <label className="block">
                  <span className="text-[11px] font-medium text-zinc-600 dark:text-zinc-400">
                    Direction
                  </span>
                  <select
                    value={cfg.direction}
                    onChange={(e) => {
                      setActivePresetId('');
                      setCfg((prev) => ({
                        ...prev,
                        direction: e.target.value as AnimationDirection,
                      }));
                    }}
                    className="mt-1 w-full rounded-md border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#09090B] px-2 py-1.5 font-mono text-xs text-zinc-950 dark:text-zinc-100 outline-none focus:border-zinc-400 dark:focus:border-zinc-600"
                  >
                    <option value="normal">normal</option>
                    <option value="reverse">reverse</option>
                    <option value="alternate">alternate</option>
                    <option value="alternate-reverse">alternate-reverse</option>
                  </select>
                </label>

                <label className="block">
                  <span className="text-[11px] font-medium text-zinc-600 dark:text-zinc-400">
                    Fill Mode
                  </span>
                  <select
                    value={cfg.fillMode}
                    onChange={(e) => {
                      setActivePresetId('');
                      setCfg((prev) => ({
                        ...prev,
                        fillMode: e.target.value as AnimationFillMode,
                      }));
                    }}
                    className="mt-1 w-full rounded-md border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#09090B] px-2 py-1.5 font-mono text-xs text-zinc-950 dark:text-zinc-100 outline-none focus:border-zinc-400 dark:focus:border-zinc-600"
                  >
                    <option value="both">both</option>
                    <option value="forwards">forwards</option>
                    <option value="backwards">backwards</option>
                    <option value="none">none</option>
                  </select>
                </label>
              </div>
            </div>
          </InspectorSection>

          <InspectorSection title="Cubic-Bezier Curve" defaultOpen={true}>
            <BezierCurveEditor
              value={cfg.bezier}
              onChange={(nextBezier) => {
                setActivePresetId('');
                setCfg((prev) => ({ ...prev, bezier: nextBezier }));
              }}
            />
          </InspectorSection>

          <InspectorSection
            title="UI Presets"
            badge={`${ANIMATION_PRESETS.length}`}
            defaultOpen={true}
          >
            <div className="mb-2.5 flex flex-wrap gap-1">
              {PRESET_FILTERS.map((filter) => {
                const active = presetFilter === filter.id;
                return (
                  <button
                    key={filter.id}
                    type="button"
                    onClick={() => setPresetFilter(filter.id)}
                    className={`rounded-md px-2 py-0.5 text-[11px] font-medium transition-colors ${
                      active
                        ? 'bg-zinc-950 text-white dark:bg-white dark:text-zinc-950'
                        : 'text-zinc-500 hover:bg-zinc-100 hover:text-zinc-900 dark:text-zinc-400 dark:hover:bg-zinc-900 dark:hover:text-zinc-100'
                    }`}
                  >
                    {filter.label}
                  </button>
                );
              })}
            </div>

            <div className="grid grid-cols-2 gap-1.5">
              {filteredPresets.map((preset) => {
                const selected = activePresetId === preset.id;
                return (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() => applyPreset(preset.id)}
                    className={`flex flex-col items-start rounded-lg border px-2.5 py-2 text-left transition-colors ${
                      selected
                        ? 'border-zinc-950 bg-zinc-950 text-white dark:border-white dark:bg-white dark:text-zinc-950'
                        : 'border-zinc-200/80 dark:border-zinc-800/80 bg-zinc-50/70 dark:bg-[#09090B] text-zinc-800 dark:text-zinc-200 hover:border-zinc-400 dark:hover:border-zinc-600'
                    }`}
                  >
                    <span className="text-xs font-semibold leading-tight">{preset.label}</span>
                    <span
                      className={`mt-0.5 font-mono text-[10px] tabular-nums ${
                        selected
                          ? 'text-zinc-300 dark:text-zinc-600'
                          : 'text-zinc-500 dark:text-zinc-400'
                      }`}
                    >
                      {preset.config.duration}s · {preset.config.stops.length} stops ·{' '}
                      {preset.config.iterations === 'infinite' ? '∞' : `${preset.config.iterations}×`}
                    </span>
                  </button>
                );
              })}
            </div>
          </InspectorSection>

          <InspectorSection
            title="Saved Local Presets"
            badge={`${savedPresets.length}`}
            defaultOpen={true}
            action={
              <button
                type="button"
                onClick={handleSavePreset}
                className="inline-flex h-6 items-center gap-1 rounded-md bg-zinc-950 px-2 text-[11px] font-medium text-white transition-colors hover:bg-zinc-800 dark:bg-white dark:text-zinc-950 dark:hover:bg-zinc-200"
              >
                {!isPro ? <Lock className="h-3 w-3" /> : <Save className="h-3 w-3" />}
                <span>{isPro ? 'Save' : 'Save (Pro)'}</span>
              </button>
            }
          >
            {statusMessage && (
              <p className="mb-2 font-mono text-[11px] text-emerald-600 dark:text-emerald-400">
                {statusMessage}
              </p>
            )}

            {savedPresets.length === 0 ? (
              <p className="text-xs text-zinc-500 dark:text-zinc-400">
                No local presets saved yet. Presets persist in browser IndexedDB with zero server
                uploads.
              </p>
            ) : (
              <div className="flex flex-wrap gap-1.5">
                {savedPresets.map((item) => (
                  <div
                    key={item.id}
                    className="inline-flex items-center overflow-hidden rounded-md border border-zinc-200/80 dark:border-zinc-800/80 bg-zinc-50 dark:bg-[#09090B]"
                  >
                    <button
                      type="button"
                      onClick={() => handleLoadSavedPreset(item)}
                      className="px-2.5 py-1 font-mono text-[11px] font-medium text-zinc-800 hover:bg-zinc-100 dark:text-zinc-200 dark:hover:bg-zinc-800"
                    >
                      {item.name}
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDeleteSavedPreset(item.id)}
                      aria-label={`Delete saved preset ${item.name}`}
                      className="border-l border-zinc-200/80 dark:border-zinc-800/80 px-1.5 py-1 text-zinc-500 hover:bg-rose-500/10 hover:text-rose-600 dark:text-zinc-400 dark:hover:text-rose-400"
                    >
                      <Trash2 className="h-3 w-3" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </InspectorSection>
        </aside>
      </div>
    </div>
  );
}
