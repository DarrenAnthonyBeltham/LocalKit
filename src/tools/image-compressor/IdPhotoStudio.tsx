import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  Check,
  Download,
  Eye,
  EyeOff,
  Grid2x2,
  Image as ImageIcon,
  Printer,
  RotateCcw,
  RotateCw,
  Sparkles,
  Upload,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import {
  InspectorSection,
  SegmentedControl,
  SliderField,
} from '../../components/ui/StudioControls';
import {
  DEFAULT_ID_CROP,
  ID_BACKGROUND_OPTIONS,
  ID_PHOTO_PRESETS,
  PRINT_SHEET_HEIGHT,
  PRINT_SHEET_WIDTH,
  buildPreparedSourceCanvas,
  clampCropOffsets,
  computePrintSheetLayout,
  drawIdPhotoToCanvas,
  generateSamplePortraitFile,
  getBackgroundById,
  getPresetById,
  renderIdPhotoExportBlob,
  renderPrintSheet,
  type IdBackgroundId,
  type IdCropState,
  type IdExportFormat,
  type IdPhotoPresetId,
  type PrintSheetResult,
} from './idPhotoPresets';
import { formatBytes, type ImageItem } from './types';

interface IdPhotoStudioProps {
  queueItems: ImageItem[];
  externalFile: { file: File; seq: number } | null;
}

const EXPORT_FORMAT_OPTIONS = [
  { value: 'image/jpeg' as const, label: 'JPEG (300 DPI)' },
  { value: 'image/png' as const, label: 'PNG' },
];

export default function IdPhotoStudio({
  queueItems,
  externalFile,
}: IdPhotoStudioProps) {
  const [sourceFile, setSourceFile] = useState<File | null>(null);
  const [sourceMeta, setSourceMeta] = useState<{ width: number; height: number } | null>(null);
  const [preparedCanvas, setPreparedCanvas] = useState<HTMLCanvasElement | null>(null);
  const [presetId, setPresetId] = useState<IdPhotoPresetId>('us-2x2');
  const [backgroundId, setBackgroundId] = useState<IdBackgroundId>('white');
  const [backdropKeyEnabled, setBackdropKeyEnabled] = useState(false);
  const [backdropSensitivity, setBackdropSensitivity] = useState(38);
  const [exportFormat, setExportFormat] = useState<IdExportFormat>('image/jpeg');
  const [crop, setCrop] = useState<IdCropState>(DEFAULT_ID_CROP);
  const [showGuides, setShowGuides] = useState(true);
  const [isDragging, setIsDragging] = useState(false);
  const [busyAction, setBusyAction] = useState<'idle' | 'downloading' | 'sheet' | 'sample'>('idle');
  const [errorBanner, setErrorBanner] = useState('');
  const [statusNotice, setStatusNotice] = useState('');
  const [sheetResult, setSheetResult] = useState<PrintSheetResult | null>(null);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const previewCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const frameRef = useRef<HTMLDivElement | null>(null);
  const sheetSectionRef = useRef<HTMLDivElement | null>(null);
  const sheetPreviewUrlRef = useRef<string | null>(null);
  const dragOriginRef = useRef<{
    pointerId: number;
    clientX: number;
    clientY: number;
    startOffsetX: number;
    startOffsetY: number;
  } | null>(null);
  const lastExternalSeqRef = useRef<number>(0);

  const preset = useMemo(() => getPresetById(presetId), [presetId]);
  const background = useMemo(() => getBackgroundById(backgroundId), [backgroundId]);
  const sheetLayout = useMemo(
    () => computePrintSheetLayout(preset.printTileWidthPx, preset.printTileHeightPx),
    [preset]
  );

  function clearSheetPreview() {
    if (sheetPreviewUrlRef.current) {
      URL.revokeObjectURL(sheetPreviewUrlRef.current);
      sheetPreviewUrlRef.current = null;
    }
    setSheetResult(null);
  }

  function loadFileIntoStudio(file: File, noticeText?: string) {
    if (!file.type.startsWith('image/')) {
      setErrorBanner('Please select a valid JPG, PNG, WebP, GIF, or AVIF image.');
      return;
    }
    setErrorBanner('');
    setStatusNotice(noticeText ?? '');
    clearSheetPreview();
    setSourceFile(file);
    setCrop(DEFAULT_ID_CROP);
  }

  useEffect(() => {
    if (externalFile && externalFile.seq !== lastExternalSeqRef.current) {
      lastExternalSeqRef.current = externalFile.seq;
      loadFileIntoStudio(externalFile.file, `Loaded ${externalFile.file.name} into ID Photo Studio.`);
    }
  }, [externalFile]);

  useEffect(() => {
    if (!sourceFile && queueItems.length > 0) {
      setSourceFile(queueItems[0].file);
      setCrop(DEFAULT_ID_CROP);
    }
  }, [queueItems, sourceFile]);

  useEffect(() => {
    return () => {
      if (sheetPreviewUrlRef.current) {
        URL.revokeObjectURL(sheetPreviewUrlRef.current);
        sheetPreviewUrlRef.current = null;
      }
    };
  }, []);

  useEffect(() => {
    if (!sourceFile) {
      setPreparedCanvas(null);
      setSourceMeta(null);
      return;
    }

    let cancelled = false;

    void (async () => {
      let bitmap: ImageBitmap | null = null;
      try {
        bitmap = await createImageBitmap(sourceFile);
        if (cancelled) return;
        const rotatedW = crop.rotationDeg % 180 === 0 ? bitmap.width : bitmap.height;
        const rotatedH = crop.rotationDeg % 180 === 0 ? bitmap.height : bitmap.width;
        const prepared = buildPreparedSourceCanvas(
          bitmap,
          crop.rotationDeg,
          1600,
          backgroundId !== 'none' && backdropKeyEnabled,
          backdropSensitivity
        );
        if (cancelled) return;
        setSourceMeta({ width: rotatedW, height: rotatedH });
        setPreparedCanvas(prepared);
      } catch {
        if (!cancelled) {
          const isHeic =
            /\.heic$|\.heif$/i.test(sourceFile.name) ||
            sourceFile.type === 'image/heic' ||
            sourceFile.type === 'image/heif';
          setErrorBanner(
            isHeic
              ? 'This browser cannot decode HEIC photos. Convert on your device or use a browser/OS with native HEIC support.'
              : 'Unable to decode this image file in browser memory.'
          );
          setPreparedCanvas(null);
          setSourceMeta(null);
        }
      } finally {
        if (bitmap) {
          bitmap.close();
        }
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [
    sourceFile,
    crop.rotationDeg,
    backgroundId,
    backdropKeyEnabled,
    backdropSensitivity,
  ]);

  useEffect(() => {
    const canvas = previewCanvasRef.current;
    if (!canvas || !preparedCanvas) return;

    const rafId = window.requestAnimationFrame(() => {
      drawIdPhotoToCanvas(
        preparedCanvas,
        canvas,
        preset.widthPx,
        preset.heightPx,
        crop.zoom,
        crop.offsetX,
        crop.offsetY,
        background.hex,
        null
      );
    });

    return () => window.cancelAnimationFrame(rafId);
  }, [preparedCanvas, preset, crop.zoom, crop.offsetX, crop.offsetY, background.hex]);

  useEffect(() => {
    const el = frameRef.current;
    if (!el || !preparedCanvas) return;

    const onWheel = (event: WheelEvent) => {
      event.preventDefault();
      const delta = event.deltaY < 0 ? 0.08 : -0.08;
      setCrop((prev) => {
        const nextZoom = Number(Math.max(0.85, Math.min(4, prev.zoom + delta)).toFixed(2));
        const clamped = clampCropOffsets(
          preparedCanvas.width,
          preparedCanvas.height,
          preset.widthPx,
          preset.heightPx,
          nextZoom,
          prev.offsetX,
          prev.offsetY,
          background.hex !== null || nextZoom < 1
        );
        return {
          ...prev,
          zoom: nextZoom,
          offsetX: clamped.offsetX,
          offsetY: clamped.offsetY,
        };
      });
    };

    el.addEventListener('wheel', onWheel, { passive: false });
    return () => el.removeEventListener('wheel', onWheel);
  }, [preparedCanvas, preset, background.hex]);

  function updateZoom(nextZoomRaw: number) {
    const nextZoom = Number(Math.max(0.85, Math.min(4, nextZoomRaw)).toFixed(2));
    clearSheetPreview();
    setCrop((prev) => {
      if (!preparedCanvas) {
        return { ...prev, zoom: nextZoom };
      }
      const clamped = clampCropOffsets(
        preparedCanvas.width,
        preparedCanvas.height,
        preset.widthPx,
        preset.heightPx,
        nextZoom,
        prev.offsetX,
        prev.offsetY,
        background.hex !== null || nextZoom < 1
      );
      return {
        ...prev,
        zoom: nextZoom,
        offsetX: clamped.offsetX,
        offsetY: clamped.offsetY,
      };
    });
  }

  function handlePointerDown(event: React.PointerEvent<HTMLDivElement>) {
    if (!preparedCanvas || !frameRef.current) return;
    event.preventDefault();
    frameRef.current.setPointerCapture(event.pointerId);
    dragOriginRef.current = {
      pointerId: event.pointerId,
      clientX: event.clientX,
      clientY: event.clientY,
      startOffsetX: crop.offsetX,
      startOffsetY: crop.offsetY,
    };
    setIsDragging(true);
  }

  function handlePointerMove(event: React.PointerEvent<HTMLDivElement>) {
    const origin = dragOriginRef.current;
    if (!origin || origin.pointerId !== event.pointerId || !frameRef.current || !preparedCanvas) {
      return;
    }
    const rect = frameRef.current.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;

    const dxNorm = (event.clientX - origin.clientX) / rect.width;
    const dyNorm = (event.clientY - origin.clientY) / rect.height;

    const clamped = clampCropOffsets(
      preparedCanvas.width,
      preparedCanvas.height,
      preset.widthPx,
      preset.heightPx,
      crop.zoom,
      origin.startOffsetX + dxNorm,
      origin.startOffsetY + dyNorm,
      background.hex !== null || crop.zoom < 1
    );

    setCrop((prev) => ({
      ...prev,
      offsetX: clamped.offsetX,
      offsetY: clamped.offsetY,
    }));
  }

  function handlePointerUp(event: React.PointerEvent<HTMLDivElement>) {
    const origin = dragOriginRef.current;
    if (!origin || origin.pointerId !== event.pointerId) return;
    if (frameRef.current?.hasPointerCapture(event.pointerId)) {
      frameRef.current.releasePointerCapture(event.pointerId);
    }
    dragOriginRef.current = null;
    setIsDragging(false);
    clearSheetPreview();
  }

  function handleFrameKeyDown(event: React.KeyboardEvent<HTMLDivElement>) {
    if (!preparedCanvas) return;
    const step = event.shiftKey ? 0.04 : 0.015;
    let dx = 0;
    let dy = 0;

    if (event.key === 'ArrowLeft') dx = -step;
    else if (event.key === 'ArrowRight') dx = step;
    else if (event.key === 'ArrowUp') dy = -step;
    else if (event.key === 'ArrowDown') dy = step;
    else if (event.key === '+' || event.key === '=') {
      event.preventDefault();
      updateZoom(crop.zoom + 0.1);
      return;
    } else if (event.key === '-' || event.key === '_') {
      event.preventDefault();
      updateZoom(crop.zoom - 0.1);
      return;
    } else {
      return;
    }

    event.preventDefault();
    clearSheetPreview();
    setCrop((prev) => {
      const clamped = clampCropOffsets(
        preparedCanvas.width,
        preparedCanvas.height,
        preset.widthPx,
        preset.heightPx,
        prev.zoom,
        prev.offsetX + dx,
        prev.offsetY + dy,
        background.hex !== null || prev.zoom < 1
      );
      return {
        ...prev,
        offsetX: clamped.offsetX,
        offsetY: clamped.offsetY,
      };
    });
  }

  function triggerBlobDownload(blob: Blob, filename: string) {
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = filename;
    anchor.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  function buildStem(): string {
    const raw = sourceFile?.name.trim() || 'id-photo';
    return raw.replace(/\.[^.]+$/, '') || 'id-photo';
  }

  async function handleDownloadSingle() {
    if (!sourceFile || busyAction !== 'idle') return;
    setErrorBanner('');
    setStatusNotice('');
    setBusyAction('downloading');
    try {
      const blob = await renderIdPhotoExportBlob(
        sourceFile,
        preset,
        crop,
        backgroundId,
        exportFormat,
        backgroundId !== 'none' && backdropKeyEnabled,
        backdropSensitivity
      );
      const ext = exportFormat === 'image/png' ? 'png' : 'jpg';
      const filename = `${buildStem()}-${preset.id}-${preset.widthPx}x${preset.heightPx}.${ext}`;
      triggerBlobDownload(blob, filename);
      setStatusNotice(
        `Downloaded ${preset.label} (${preset.widthPx}×${preset.heightPx} px, ${formatBytes(blob.size)}).`
      );
    } catch {
      setErrorBanner('Failed to render high-DPI ID photo export.');
    } finally {
      setBusyAction('idle');
    }
  }

  async function handleGeneratePrintSheet(targetFormat: IdExportFormat = exportFormat) {
    if (!sourceFile || busyAction !== 'idle') return;
    setErrorBanner('');
    setStatusNotice('');
    setBusyAction('sheet');
    try {
      const result = await renderPrintSheet(
        sourceFile,
        preset,
        crop,
        backgroundId,
        targetFormat,
        backgroundId !== 'none' && backdropKeyEnabled,
        backdropSensitivity
      );
      if (sheetPreviewUrlRef.current) {
        URL.revokeObjectURL(sheetPreviewUrlRef.current);
      }
      sheetPreviewUrlRef.current = result.previewUrl;
      setSheetResult(result);
      setStatusNotice(
        `Generated 4×6 print sheet (${PRINT_SHEET_WIDTH}×${PRINT_SHEET_HEIGHT} px @ 300 DPI) with ${result.layout.copies} copies.`
      );
      window.requestAnimationFrame(() => {
        sheetSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
      });
    } catch {
      setErrorBanner('Failed to generate 4×6 print sheet.');
    } finally {
      setBusyAction('idle');
    }
  }

  async function handleDownloadSheetAs(targetFormat: IdExportFormat) {
    if (!sourceFile || busyAction !== 'idle') return;
    if (sheetResult && sheetResult.format === targetFormat) {
      const ext = targetFormat === 'image/png' ? 'png' : 'jpg';
      triggerBlobDownload(sheetResult.blob, `${buildStem()}-4x6-print-sheet.${ext}`);
      return;
    }

    setErrorBanner('');
    setBusyAction('sheet');
    try {
      const result = await renderPrintSheet(
        sourceFile,
        preset,
        crop,
        backgroundId,
        targetFormat,
        backgroundId !== 'none' && backdropKeyEnabled,
        backdropSensitivity
      );
      if (sheetPreviewUrlRef.current) {
        URL.revokeObjectURL(sheetPreviewUrlRef.current);
      }
      sheetPreviewUrlRef.current = result.previewUrl;
      setSheetResult(result);
      const ext = targetFormat === 'image/png' ? 'png' : 'jpg';
      triggerBlobDownload(result.blob, `${buildStem()}-4x6-print-sheet.${ext}`);
    } catch {
      setErrorBanner('Failed to export 4×6 print sheet.');
    } finally {
      setBusyAction('idle');
    }
  }

  async function handleLoadSamplePortrait() {
    if (busyAction !== 'idle') return;
    setErrorBanner('');
    setBusyAction('sample');
    try {
      const sample = await generateSamplePortraitFile();
      loadFileIntoStudio(
        sample,
        'Loaded studio portrait specimen (transparent cutout ready for background fill).'
      );
    } catch {
      setErrorBanner('Failed to render procedural portrait sample.');
    } finally {
      setBusyAction('idle');
    }
  }

  const headCenterY = ((preset.headTopRatio + preset.headBottomRatio) / 2) * 100;
  const headRadiusY = ((preset.headBottomRatio - preset.headTopRatio) / 2) * 100;
  const headRadiusX = (preset.ovalWidthRatio / 2) * 100;
  const eyeLineY = preset.eyeLineRatio * 100;
  const headTopY = preset.headTopRatio * 100;
  const headBottomY = preset.headBottomRatio * 100;

  return (
    <div className="relative">
      <input
        ref={fileInputRef}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={(e) => {
          const picked = e.target.files?.[0];
          if (picked) {
            loadFileIntoStudio(picked, `Loaded ${picked.name} into ID Photo Studio.`);
          }
          e.target.value = '';
        }}
      />

      <div className="flex flex-col gap-4 lg:flex-row lg:items-start">
        <aside
          aria-label="ID photo studio inspector"
          className="no-print w-full shrink-0 overflow-hidden rounded-xl border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#111113] lg:sticky lg:top-16 lg:w-[320px]"
        >
          <div className="flex items-center justify-between border-b border-zinc-200/80 dark:border-zinc-800/80 px-4 py-2.5">
            <span className="font-mono text-[11px] font-semibold uppercase tracking-wider text-zinc-950 dark:text-white">
              ID / Passport Studio
            </span>
            <span className="font-mono text-[10px] uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
              {preset.dpiLabel}
            </span>
          </div>

          <InspectorSection title="Official Size Preset" badge={`${preset.widthPx}×${preset.heightPx}`}>
            <div className="grid grid-cols-1 gap-1.5">
              {ID_PHOTO_PRESETS.map((entry) => {
                const active = entry.id === presetId;
                return (
                  <button
                    key={entry.id}
                    type="button"
                    onClick={() => {
                      setPresetId(entry.id);
                      clearSheetPreview();
                    }}
                    className={`flex items-center justify-between rounded-lg border px-2.5 py-2 text-left transition-colors ${
                      active
                        ? 'border-zinc-950 bg-zinc-950 text-white dark:border-white dark:bg-white dark:text-zinc-950'
                        : 'border-zinc-200/80 dark:border-zinc-800/80 bg-zinc-50/70 dark:bg-[#09090B] text-zinc-800 hover:border-zinc-400 dark:text-zinc-200 dark:hover:border-zinc-600'
                    }`}
                  >
                    <span className="font-mono text-[11px] font-semibold leading-tight">
                      {entry.label}
                    </span>
                    <span
                      className={`font-mono text-[10px] tabular-nums ${
                        active
                          ? 'text-zinc-300 dark:text-zinc-600'
                          : 'text-zinc-500 dark:text-zinc-400'
                      }`}
                    >
                      {entry.widthPx}×{entry.heightPx}
                    </span>
                  </button>
                );
              })}
            </div>
          </InspectorSection>

          <InspectorSection title="Background Color Fill" badge={background.hex ?? 'Original'}>
            <div className="space-y-3">
              <div className="grid grid-cols-2 gap-1.5">
                {ID_BACKGROUND_OPTIONS.map((opt) => {
                  const active = opt.id === backgroundId;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => {
                        setBackgroundId(opt.id);
                        clearSheetPreview();
                      }}
                      className={`flex items-center gap-2 rounded-lg border px-2.5 py-2 text-left transition-colors ${
                        active
                          ? 'border-zinc-950 bg-zinc-950 text-white dark:border-white dark:bg-white dark:text-zinc-950'
                          : 'border-zinc-200/80 dark:border-zinc-800/80 bg-zinc-50/70 dark:bg-[#09090B] text-zinc-800 hover:border-zinc-400 dark:text-zinc-200 dark:hover:border-zinc-600'
                      }`}
                    >
                      <span
                        className={`h-3.5 w-3.5 shrink-0 rounded-sm border border-zinc-300 dark:border-zinc-600 ${opt.swatchClass}`}
                        aria-hidden="true"
                      />
                      <span className="min-w-0 truncate text-[11px] font-medium">
                        {opt.label}
                      </span>
                    </button>
                  );
                })}
              </div>

              {backgroundId !== 'none' && (
                <div className="space-y-2 rounded-lg border border-zinc-200/80 dark:border-zinc-800/80 bg-zinc-50/70 dark:bg-[#09090B] p-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] font-medium text-zinc-700 dark:text-zinc-300">
                      Replace Photo Backdrop
                    </span>
                    <button
                      type="button"
                      role="switch"
                      aria-checked={backdropKeyEnabled}
                      onClick={() => {
                        setBackdropKeyEnabled((prev) => !prev);
                        clearSheetPreview();
                      }}
                      className={`inline-flex h-5 items-center rounded-full border px-2 font-mono text-[10px] font-semibold transition-colors ${
                        backdropKeyEnabled
                          ? 'border-zinc-950 bg-zinc-950 text-white dark:border-white dark:bg-white dark:text-zinc-950'
                          : 'border-zinc-300 dark:border-zinc-700 bg-white dark:bg-[#111113] text-zinc-600 dark:text-zinc-400'
                      }`}
                    >
                      {backdropKeyEnabled ? 'ON' : 'OFF'}
                    </button>
                  </div>

                  {backdropKeyEnabled ? (
                    <SliderField
                      label="Edge Sensitivity"
                      value={backdropSensitivity}
                      min={12}
                      max={85}
                      step={1}
                      onChange={(val) => {
                        setBackdropSensitivity(val);
                        clearSheetPreview();
                      }}
                      hint="Keys uniform outer wall pixels cleanly"
                    />
                  ) : (
                    <p className="text-[10px] leading-relaxed text-zinc-500 dark:text-zinc-400">
                      Fills transparent cutouts & margins. Toggle ON to key out a uniform wall behind opaque portraits.
                    </p>
                  )}
                </div>
              )}
            </div>
          </InspectorSection>

          <InspectorSection title="Crop & Alignment" badge={`${Math.round(crop.zoom * 100)}%`}>
            <div className="space-y-3">
              <SliderField
                label="Zoom"
                value={Math.round(crop.zoom * 100)}
                min={85}
                max={350}
                step={5}
                unit="%"
                disabled={!sourceFile}
                onChange={(val) => updateZoom(val / 100)}
                hint="Drag photo or scroll wheel over frame to position face"
              />

              <div className="grid grid-cols-3 gap-1.5">
                <button
                  type="button"
                  disabled={!sourceFile}
                  onClick={() => {
                    clearSheetPreview();
                    setCrop((prev) => ({
                      ...prev,
                      rotationDeg: ((prev.rotationDeg + 90) % 360) as 0 | 90 | 180 | 270,
                      offsetX: 0,
                      offsetY: 0,
                    }));
                  }}
                  className="inline-flex h-7 items-center justify-center gap-1 rounded-md border border-zinc-200/80 dark:border-zinc-800/80 bg-zinc-50 dark:bg-[#09090B] px-2 text-[11px] font-medium text-zinc-700 transition-colors hover:border-zinc-400 hover:text-zinc-950 dark:text-zinc-300 dark:hover:border-zinc-600 dark:hover:text-white disabled:opacity-45"
                >
                  <RotateCw className="h-3 w-3" />
                  <span>90°</span>
                </button>

                <button
                  type="button"
                  disabled={!sourceFile}
                  onClick={() => {
                    clearSheetPreview();
                    setCrop((prev) => ({ ...prev, zoom: 1, offsetX: 0, offsetY: 0 }));
                  }}
                  className="inline-flex h-7 items-center justify-center gap-1 rounded-md border border-zinc-200/80 dark:border-zinc-800/80 bg-zinc-50 dark:bg-[#09090B] px-2 text-[11px] font-medium text-zinc-700 transition-colors hover:border-zinc-400 hover:text-zinc-950 dark:text-zinc-300 dark:hover:border-zinc-600 dark:hover:text-white disabled:opacity-45"
                >
                  <RotateCcw className="h-3 w-3" />
                  <span>Reset</span>
                </button>

                <button
                  type="button"
                  onClick={() => setShowGuides((prev) => !prev)}
                  className={`inline-flex h-7 items-center justify-center gap-1 rounded-md border px-2 text-[11px] font-medium transition-colors ${
                    showGuides
                      ? 'border-zinc-950 bg-zinc-950 text-white dark:border-white dark:bg-white dark:text-zinc-950'
                      : 'border-zinc-200/80 dark:border-zinc-800/80 bg-zinc-50 dark:bg-[#09090B] text-zinc-700 dark:text-zinc-300'
                  }`}
                >
                  {showGuides ? <Eye className="h-3 w-3" /> : <EyeOff className="h-3 w-3" />}
                  <span>Guides</span>
                </button>
              </div>
            </div>
          </InspectorSection>

          <InspectorSection title="High-DPI Export" badge={exportFormat === 'image/png' ? 'PNG' : 'JPG'}>
            <div className="space-y-3">
              <SegmentedControl
                options={EXPORT_FORMAT_OPTIONS}
                value={exportFormat}
                ariaLabel="ID photo export format"
                className="w-full justify-between"
                onChange={(next) => {
                  setExportFormat(next);
                }}
              />

              <button
                type="button"
                disabled={!sourceFile || busyAction !== 'idle'}
                onClick={() => void handleDownloadSingle()}
                className="inline-flex h-9 w-full items-center justify-center gap-2 rounded-md bg-zinc-950 px-3 text-xs font-semibold text-white transition-colors hover:bg-zinc-800 dark:bg-white dark:text-zinc-950 dark:hover:bg-zinc-200 disabled:cursor-not-allowed disabled:opacity-45"
              >
                <Download className="h-3.5 w-3.5" />
                <span>
                  {busyAction === 'downloading'
                    ? 'Rendering...'
                    : `Download ${preset.widthPx}×${preset.heightPx} Photo`}
                </span>
              </button>

              {!preset.isSocial && (
                <>
                  <button
                    type="button"
                    disabled={!sourceFile || busyAction !== 'idle'}
                    onClick={() => void handleGeneratePrintSheet(exportFormat)}
                    className="inline-flex h-9 w-full items-center justify-center gap-2 rounded-md border border-zinc-950 dark:border-white bg-white dark:bg-[#09090B] px-3 text-xs font-semibold text-zinc-950 dark:text-white transition-colors hover:bg-zinc-100 dark:hover:bg-zinc-900 disabled:cursor-not-allowed disabled:opacity-45"
                  >
                    <Grid2x2 className="h-3.5 w-3.5" />
                    <span>
                      {busyAction === 'sheet'
                        ? 'Building 4×6 Sheet...'
                        : `4×6 Print Sheet (${sheetLayout.copies} Copies)`}
                    </span>
                  </button>

                  <p className="font-mono text-[10px] leading-relaxed text-zinc-500 dark:text-zinc-400">
                    1800×1200 px (300 DPI) • {sheetLayout.cols}×{sheetLayout.rows} grid with monochrome cut lines
                  </p>
                </>
              )}
            </div>
          </InspectorSection>

          <div className="grid grid-cols-2 gap-2 border-t border-zinc-200/80 dark:border-zinc-800/80 p-4">
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              disabled={busyAction !== 'idle'}
              className="inline-flex h-8 items-center justify-center gap-1.5 rounded-md border border-zinc-200/80 dark:border-zinc-800/80 bg-zinc-50 dark:bg-[#09090B] px-2.5 text-xs font-medium text-zinc-700 transition-colors hover:border-zinc-400 hover:text-zinc-950 dark:text-zinc-300 dark:hover:border-zinc-600 dark:hover:text-white disabled:opacity-45"
            >
              <Upload className="h-3.5 w-3.5" />
              <span>Load Photo</span>
            </button>

            <button
              type="button"
              onClick={() => void handleLoadSamplePortrait()}
              disabled={busyAction !== 'idle'}
              className="inline-flex h-8 items-center justify-center gap-1.5 rounded-md border border-zinc-200/80 dark:border-zinc-800/80 bg-zinc-50 dark:bg-[#09090B] px-2.5 text-xs font-medium text-zinc-700 transition-colors hover:border-zinc-400 hover:text-zinc-950 dark:text-zinc-300 dark:hover:border-zinc-600 dark:hover:text-white disabled:opacity-45"
            >
              <Sparkles className="h-3.5 w-3.5" />
              <span>Portrait Sample</span>
            </button>
          </div>
        </aside>

        <div className="min-w-0 flex-1 space-y-4">
          {errorBanner && (
            <div
              role="alert"
              className="no-print flex items-start justify-between gap-3 rounded-xl border border-red-500/30 bg-red-500/10 px-4 py-2.5 text-xs text-red-700 dark:text-red-300"
            >
              <div className="flex items-start gap-2">
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                <span>{errorBanner}</span>
              </div>
              <button
                type="button"
                onClick={() => setErrorBanner('')}
                aria-label="Dismiss error"
                className="rounded p-0.5 hover:bg-red-500/15"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          )}

          {statusNotice && (
            <div
              role="status"
              className="no-print flex items-center justify-between gap-3 rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-4 py-2 text-xs font-medium text-emerald-700 dark:text-emerald-300"
            >
              <div className="flex items-center gap-2">
                <Check className="h-3.5 w-3.5 shrink-0" />
                <span>{statusNotice}</span>
              </div>
              <button
                type="button"
                onClick={() => setStatusNotice('')}
                aria-label="Dismiss notice"
                className="rounded p-0.5 hover:bg-emerald-500/15"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          )}

          {!sourceFile ? (
            <div
              onDragOver={(e) => {
                e.preventDefault();
              }}
              onDrop={(e) => {
                e.preventDefault();
                const dropped = e.dataTransfer.files?.[0];
                if (dropped) {
                  loadFileIntoStudio(dropped, `Loaded ${dropped.name} into ID Photo Studio.`);
                }
              }}
              className="no-print workbench-canvas flex min-h-[480px] flex-col items-center justify-center rounded-xl border border-zinc-200/80 dark:border-zinc-800/80 px-6 py-14 text-center"
            >
              <div className="mb-4 flex h-11 w-11 items-center justify-center rounded-lg border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#111113] text-zinc-900 dark:text-zinc-100">
                <ImageIcon className="h-5 w-5" />
              </div>
              <h2 className="text-base font-semibold tracking-tight text-zinc-950 dark:text-white">
                Load a portrait into ID / Passport Photo Studio
              </h2>
              <p className="mt-1.5 max-w-md text-xs leading-relaxed text-zinc-600 dark:text-zinc-400">
                Align faces inside official 2×2 in, EU 35×45 mm, 3×4 cm, 4×6 cm, or LinkedIn Square presets, fill solid studio backgrounds, export 300 DPI photos, and tile a 4×6 print sheet locally.
              </p>
              <div className="mt-6 flex flex-wrap items-center justify-center gap-2">
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="inline-flex h-8 items-center gap-1.5 rounded-md bg-zinc-950 px-3.5 text-xs font-medium text-white transition-colors hover:bg-zinc-800 dark:bg-white dark:text-zinc-950 dark:hover:bg-zinc-200"
                >
                  <Upload className="h-3.5 w-3.5" />
                  <span>Select Portrait Photo</span>
                </button>
                <button
                  type="button"
                  onClick={() => void handleLoadSamplePortrait()}
                  className="inline-flex h-8 items-center gap-1.5 rounded-md border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#111113] px-3 text-xs font-medium text-zinc-700 transition-colors hover:border-zinc-400 hover:text-zinc-950 dark:text-zinc-300 dark:hover:border-zinc-600 dark:hover:text-white"
                >
                  <Sparkles className="h-3.5 w-3.5" />
                  <span>Load Portrait Sample</span>
                </button>
              </div>
              <p className="mt-4 font-mono text-[11px] text-zinc-500 dark:text-zinc-400">
                Drop anywhere or paste Ctrl+V / ⌘V • 100% browser canvas • 0B uploaded
              </p>
            </div>
          ) : (
            <div className="no-print workbench-canvas space-y-4 rounded-xl border border-zinc-200/80 dark:border-zinc-800/80 p-3.5 sm:p-5">
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#111113] px-3.5 py-2">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-mono text-[11px] font-semibold text-zinc-950 dark:text-white">
                    {preset.label}
                  </span>
                  <span className="rounded border border-zinc-200/80 dark:border-zinc-800/80 bg-zinc-50 dark:bg-[#09090B] px-1.5 py-0.5 font-mono text-[10px] tabular-nums text-zinc-600 dark:text-zinc-400">
                    {preset.shortSpec}
                  </span>
                  {sourceMeta && (
                    <span className="font-mono text-[10px] tabular-nums text-zinc-500 dark:text-zinc-400">
                      Source {sourceMeta.width}×{sourceMeta.height}
                    </span>
                  )}
                </div>

                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    aria-label="Zoom out"
                    onClick={() => updateZoom(crop.zoom - 0.1)}
                    className="inline-flex h-7 w-7 items-center justify-center rounded border border-zinc-200/80 dark:border-zinc-800/80 text-zinc-600 hover:border-zinc-400 hover:text-zinc-950 dark:text-zinc-400 dark:hover:border-zinc-600 dark:hover:text-white"
                  >
                    <ZoomOut className="h-3.5 w-3.5" />
                  </button>
                  <span className="min-w-[44px] text-center font-mono text-[11px] font-medium tabular-nums text-zinc-900 dark:text-zinc-100">
                    {Math.round(crop.zoom * 100)}%
                  </span>
                  <button
                    type="button"
                    aria-label="Zoom in"
                    onClick={() => updateZoom(crop.zoom + 0.1)}
                    className="inline-flex h-7 w-7 items-center justify-center rounded border border-zinc-200/80 dark:border-zinc-800/80 text-zinc-600 hover:border-zinc-400 hover:text-zinc-950 dark:text-zinc-400 dark:hover:border-zinc-600 dark:hover:text-white"
                  >
                    <ZoomIn className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>

              {queueItems.length > 0 && (
                <div className="flex flex-wrap items-center gap-1.5 rounded-lg border border-zinc-200/80 dark:border-zinc-800/80 bg-white/80 dark:bg-[#111113]/80 px-3 py-2">
                  <span className="mr-1 font-mono text-[10px] font-semibold uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
                    From Queue:
                  </span>
                  {queueItems.map((item) => {
                    const active = sourceFile?.name === item.file.name && sourceFile?.size === item.file.size;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() =>
                          loadFileIntoStudio(item.file, `Switched ID studio source to ${item.file.name}.`)
                        }
                        className={`max-w-[160px] truncate rounded border px-2 py-0.5 font-mono text-[10px] transition-colors ${
                          active
                            ? 'border-zinc-950 bg-zinc-950 text-white dark:border-white dark:bg-white dark:text-zinc-950'
                            : 'border-zinc-200/80 dark:border-zinc-800/80 bg-zinc-50 dark:bg-[#09090B] text-zinc-700 hover:border-zinc-400 dark:text-zinc-300 dark:hover:border-zinc-600'
                        }`}
                      >
                        {item.file.name}
                      </button>
                    );
                  })}
                </div>
              )}

              <div className="flex flex-col items-center justify-center rounded-xl border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#111113] p-4 sm:p-6">
                <div
                  ref={frameRef}
                  tabIndex={0}
                  role="application"
                  aria-label="Interactive ID photo crop frame. Drag to pan, scroll wheel or use plus and minus keys to zoom, arrow keys to nudge."
                  onPointerDown={handlePointerDown}
                  onPointerMove={handlePointerMove}
                  onPointerUp={handlePointerUp}
                  onPointerCancel={handlePointerUp}
                  onKeyDown={handleFrameKeyDown}
                  style={{
                    aspectRatio: `${preset.widthPx} / ${preset.heightPx}`,
                    backgroundImage:
                      backgroundId === 'none'
                        ? 'linear-gradient(45deg, rgba(161,161,170,0.16) 25%, transparent 25%), linear-gradient(-45deg, rgba(161,161,170,0.16) 25%, transparent 25%), linear-gradient(45deg, transparent 75%, rgba(161,161,170,0.16) 75%), linear-gradient(-45deg, transparent 75%, rgba(161,161,170,0.16) 75%)'
                        : undefined,
                    backgroundSize: backgroundId === 'none' ? '16px 16px' : undefined,
                    backgroundPosition:
                      backgroundId === 'none' ? '0 0, 0 8px, 8px -8px, -8px 0' : undefined,
                  }}
                  className={`relative w-full max-w-[360px] select-none overflow-hidden rounded-lg border-2 border-zinc-950 dark:border-zinc-200 shadow-lg touch-none outline-none ${
                    isDragging ? 'cursor-grabbing' : 'cursor-grab'
                  }`}
                >
                  <canvas
                    ref={previewCanvasRef}
                    className="block h-full w-full"
                  />

                  {showGuides && !preset.isSocial && (
                    <svg
                      viewBox="0 0 100 100"
                      preserveAspectRatio="none"
                      aria-hidden="true"
                      className="pointer-events-none absolute inset-0 h-full w-full"
                    >
                      <line
                        x1="50"
                        y1="0"
                        x2="50"
                        y2="100"
                        stroke="rgba(0,0,0,0.45)"
                        strokeWidth="0.6"
                        strokeDasharray="1.8 1.8"
                      />
                      <line
                        x1="50"
                        y1="0"
                        x2="50"
                        y2="100"
                        stroke="rgba(255,255,255,0.85)"
                        strokeWidth="0.35"
                        strokeDasharray="1.8 1.8"
                      />

                      <line
                        x1="12"
                        y1={headTopY}
                        x2="88"
                        y2={headTopY}
                        stroke="rgba(0,0,0,0.45)"
                        strokeWidth="0.6"
                        strokeDasharray="2 1.5"
                      />
                      <line
                        x1="12"
                        y1={headTopY}
                        x2="88"
                        y2={headTopY}
                        stroke="rgba(255,255,255,0.85)"
                        strokeWidth="0.35"
                        strokeDasharray="2 1.5"
                      />

                      <line
                        x1="12"
                        y1={headBottomY}
                        x2="88"
                        y2={headBottomY}
                        stroke="rgba(0,0,0,0.45)"
                        strokeWidth="0.6"
                        strokeDasharray="2 1.5"
                      />
                      <line
                        x1="12"
                        y1={headBottomY}
                        x2="88"
                        y2={headBottomY}
                        stroke="rgba(255,255,255,0.85)"
                        strokeWidth="0.35"
                        strokeDasharray="2 1.5"
                      />

                      <line
                        x1="0"
                        y1={eyeLineY}
                        x2="100"
                        y2={eyeLineY}
                        stroke="rgba(0,0,0,0.55)"
                        strokeWidth="0.8"
                      />
                      <line
                        x1="0"
                        y1={eyeLineY}
                        x2="100"
                        y2={eyeLineY}
                        stroke="rgba(255,255,255,0.95)"
                        strokeWidth="0.45"
                      />

                      <ellipse
                        cx="50"
                        cy={headCenterY}
                        rx={headRadiusX}
                        ry={headRadiusY}
                        fill="none"
                        stroke="rgba(0,0,0,0.55)"
                        strokeWidth="0.95"
                        strokeDasharray="2.4 1.6"
                      />
                      <ellipse
                        cx="50"
                        cy={headCenterY}
                        rx={headRadiusX}
                        ry={headRadiusY}
                        fill="none"
                        stroke="rgba(255,255,255,0.95)"
                        strokeWidth="0.5"
                        strokeDasharray="2.4 1.6"
                      />

                      <rect
                        x="3"
                        y={Math.max(2, eyeLineY - 5.2)}
                        width="20"
                        height="4.4"
                        rx="0.8"
                        fill="rgba(9,9,11,0.72)"
                      />
                      <text
                        x="5"
                        y={Math.max(5.2, eyeLineY - 2)}
                        fill="#FFFFFF"
                        fontSize="2.6"
                        fontFamily="monospace"
                        fontWeight="600"
                      >
                        EYE LINE
                      </text>
                    </svg>
                  )}
                </div>

                <p className="mt-3 text-center font-mono text-[11px] text-zinc-500 dark:text-zinc-400">
                  Drag to align head inside oval • Scroll or use slider to zoom • Arrow keys to nudge
                </p>
              </div>
            </div>
          )}

          {sheetResult && (
            <div
              ref={sheetSectionRef}
              className="rounded-xl border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#111113] p-4"
            >
              <div className="no-print mb-3 flex flex-wrap items-center justify-between gap-2 border-b border-zinc-200/80 dark:border-zinc-800/80 pb-3">
                <div>
                  <h3 className="text-xs font-semibold uppercase tracking-wider text-zinc-950 dark:text-white">
                    4×6 Print Sheet Ready
                  </h3>
                  <p className="mt-0.5 font-mono text-[11px] tabular-nums text-zinc-500 dark:text-zinc-400">
                    {PRINT_SHEET_WIDTH}×{PRINT_SHEET_HEIGHT} px (300 DPI) • {sheetResult.layout.copies} copies ({sheetResult.layout.cols}×{sheetResult.layout.rows}) • {formatBytes(sheetResult.blob.size)}
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    disabled={busyAction !== 'idle'}
                    onClick={() => void handleDownloadSheetAs('image/png')}
                    className="inline-flex h-8 items-center gap-1.5 rounded-md bg-zinc-950 px-3 text-xs font-medium text-white transition-colors hover:bg-zinc-800 dark:bg-white dark:text-zinc-950 dark:hover:bg-zinc-200 disabled:opacity-45"
                  >
                    <Download className="h-3.5 w-3.5" />
                    <span>Download PNG</span>
                  </button>

                  <button
                    type="button"
                    disabled={busyAction !== 'idle'}
                    onClick={() => void handleDownloadSheetAs('image/jpeg')}
                    className="inline-flex h-8 items-center gap-1.5 rounded-md border border-zinc-200/80 dark:border-zinc-800/80 bg-zinc-50 dark:bg-[#09090B] px-3 text-xs font-medium text-zinc-800 transition-colors hover:border-zinc-400 hover:text-zinc-950 dark:text-zinc-200 dark:hover:border-zinc-600 dark:hover:text-white disabled:opacity-45"
                  >
                    <Download className="h-3.5 w-3.5" />
                    <span>Download JPG</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => window.print()}
                    className="inline-flex h-8 items-center gap-1.5 rounded-md border border-zinc-200/80 dark:border-zinc-800/80 bg-zinc-50 dark:bg-[#09090B] px-3 text-xs font-medium text-zinc-800 transition-colors hover:border-zinc-400 hover:text-zinc-950 dark:text-zinc-200 dark:hover:border-zinc-600 dark:hover:text-white"
                  >
                    <Printer className="h-3.5 w-3.5" />
                    <span>Print Sheet</span>
                  </button>

                  <button
                    type="button"
                    aria-label="Close print sheet preview"
                    onClick={clearSheetPreview}
                    className="inline-flex h-8 w-8 items-center justify-center rounded-md border border-zinc-200/80 dark:border-zinc-800/80 text-zinc-500 hover:border-zinc-400 hover:text-zinc-950 dark:hover:border-zinc-600 dark:hover:text-white"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>

              <div className="print-only-container overflow-hidden rounded-lg border border-zinc-200/80 dark:border-zinc-800/80 bg-zinc-100 dark:bg-[#09090B] p-2 sm:p-3">
                <img
                  src={sheetResult.previewUrl}
                  alt={`4x6 print sheet with ${sheetResult.layout.copies} copies of ${preset.label}`}
                  className="mx-auto block w-full max-w-[720px] rounded border border-zinc-300 dark:border-zinc-700 bg-white shadow-sm"
                />
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
