import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  Archive,
  ClipboardPaste,
  Columns2,
  Download,
  FileSpreadsheet,
  Image as ImageIcon,
  Layers,
  Lock,
  Plus,
  RefreshCw,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import {
  DropOverlay,
  EmptyWorkbench,
  InspectorSection,
  SegmentedControl,
  SliderField,
} from '../../components/ui/StudioControls';
import { getProStatus, openProModal } from '../../lib/license';
import { subscribeLaunchFiles } from '../../lib/launch-queue';
import { consumeTransferFiles, stageTransferBlob } from '../../lib/transfer';
import BeforeAfterSlider from './BeforeAfterSlider';
import { CompressionEngine } from './compressionEngine';
import IdPhotoStudio from './IdPhotoStudio';
import MetadataCard from './MetadataCard';
import { inspectImageMetadata } from './metadataInspector';
import { generateSampleImageFile } from './sampleGenerator';
import SummaryBar from './SummaryBar';
import {
  buildOutputName,
  formatBytes,
  formatMimeLabel,
  qualityToPngColors,
  type CompressionMode,
  type ImageItem,
  type OutputFormat,
  type ResizePreset,
} from './types';

const FREE_BATCH_LIMIT = 3;

const TARGET_SIZE_PRESETS = [50, 150, 500] as const;

const RESIZE_PRESETS: readonly {
  id: ResizePreset;
  label: string;
  spec: string;
}[] = [
  { id: 'original', label: 'Original', spec: 'Native W×H' },
  { id: 'web-1920', label: '1920w Web', spec: 'Max 1920px' },
  { id: 'og-1200x630', label: '1200×630 OG', spec: 'Cover crop' },
  { id: 'square-1080', label: '1080×1080', spec: 'Square crop' },
];

const MODE_OPTIONS = [
  { value: 'quality' as const, label: 'Quality' },
  { value: 'target-size' as const, label: 'Target KB' },
];

function createUniqueZipKey(baseName: string, usedKeys: Set<string>): string {
  if (!usedKeys.has(baseName)) {
    usedKeys.add(baseName);
    return baseName;
  }
  const dotIndex = baseName.lastIndexOf('.');
  const stem = dotIndex > 0 ? baseName.slice(0, dotIndex) : baseName;
  const ext = dotIndex > 0 ? baseName.slice(dotIndex) : '';
  let counter = 2;
  let candidate = `${stem}-${counter}${ext}`;
  while (usedKeys.has(candidate)) {
    counter += 1;
    candidate = `${stem}-${counter}${ext}`;
  }
  usedKeys.add(candidate);
  return candidate;
}

function normalizeClipboardFile(file: File, index: number): File {
  const genericNames = new Set([
    '',
    'image.png',
    'image.jpg',
    'image.jpeg',
    'image.webp',
    'blob',
  ]);
  if (!genericNames.has(file.name.trim().toLowerCase())) {
    return file;
  }
  const ext =
    file.type === 'image/jpeg'
      ? 'jpg'
      : file.type === 'image/webp'
        ? 'webp'
        : 'png';
  const stamp = new Date().toISOString().replace(/[:.]/g, '-').slice(11, 19);
  const name = `clipboard-${stamp}-${index + 1}.${ext}`;
  return new File([file], name, { type: file.type || 'image/png' });
}

type StudioMode = 'compress' | 'id-photo';

type IntakeSource = 'picker' | 'drop' | 'paste' | 'sample' | 'transfer' | 'launch';

export default function ImageCompressor() {
  const [studioMode, setStudioMode] = useState<StudioMode>('compress');
  const [idExternalFile, setIdExternalFile] = useState<{ file: File; seq: number } | null>(null);
  const [isPro, setIsPro] = useState(false);
  const [items, setItems] = useState<ImageItem[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [mode, setMode] = useState<CompressionMode>('quality');
  const [quality, setQuality] = useState(0.8);
  const [targetKb, setTargetKb] = useState<string>('150');
  const [format, setFormat] = useState<OutputFormat>('image/jpeg');
  const [resizePreset, setResizePreset] = useState<ResizePreset>('original');
  const [maxWidth, setMaxWidth] = useState<string>('');
  const [renamePattern, setRenamePattern] = useState<string>('');
  const [settingsDirty, setSettingsDirty] = useState(false);
  const [processing, setProcessing] = useState(false);
  const [packingFavicons, setPackingFavicons] = useState(false);
  const [sendingLogoId, setSendingLogoId] = useState<string | null>(null);
  const [errorBanner, setErrorBanner] = useState<string>('');
  const [statusNotice, setStatusNotice] = useState<string>('');

  const studioModeRef = useRef<StudioMode>('compress');
  const idExternalSeqRef = useRef(0);
  const engineRef = useRef<CompressionEngine | null>(null);
  const itemsRef = useRef<ImageItem[]>([]);
  const processingRef = useRef(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const transferCheckedRef = useRef(false);
  const handleFilesRef = useRef<(files: File[], source: IntakeSource) => Promise<void>>(
    async () => {}
  );

  itemsRef.current = items;
  studioModeRef.current = studioMode;

  useEffect(() => {
    engineRef.current = new CompressionEngine();
    setIsPro(getProStatus().isPro);
    const onProChange = () => setIsPro(getProStatus().isPro);
    window.addEventListener('pro-status-changed', onProChange);
    const unsubscribeLaunch = subscribeLaunchFiles((files) => {
      void handleFilesRef.current(files, 'launch');
    });
    return () => {
      unsubscribeLaunch();
      window.removeEventListener('pro-status-changed', onProChange);
      engineRef.current?.dispose();
      engineRef.current = null;
      for (const item of itemsRef.current) {
        URL.revokeObjectURL(item.originalUrl);
        URL.revokeObjectURL(item.previewUrl);
      }
    };
  }, []);

  useEffect(() => {
    if (transferCheckedRef.current) return;
    transferCheckedRef.current = true;

    let cancelled = false;
    void (async () => {
      try {
        const pending = await consumeTransferFiles('image-compressor');
        if (!cancelled && pending.length > 0) {
          await handleFilesRef.current(pending, 'transfer');
        }
      } catch {
      }
    })();

    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    const onPaste = (event: ClipboardEvent) => {
      if (processingRef.current) return;
      const target = event.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.isContentEditable)
      ) {
        const clipboardTypes = event.clipboardData?.types ?? [];
        const hasImageEntry = Array.from(event.clipboardData?.items ?? []).some(
          (entry) => entry.kind === 'file' && entry.type.startsWith('image/')
        );
        if (!hasImageEntry && !clipboardTypes.includes('Files')) return;
      }

      const clipboard = event.clipboardData;
      if (!clipboard) return;

      const pastedImages: File[] = [];
      if (clipboard.items && clipboard.items.length > 0) {
        for (let i = 0; i < clipboard.items.length; i += 1) {
          const entry = clipboard.items[i];
          if (entry.kind === 'file' && entry.type.startsWith('image/')) {
            const file = entry.getAsFile();
            if (file) {
              pastedImages.push(normalizeClipboardFile(file, pastedImages.length));
            }
          }
        }
      } else if (clipboard.files && clipboard.files.length > 0) {
        for (let i = 0; i < clipboard.files.length; i += 1) {
          const file = clipboard.files[i];
          if (file.type.startsWith('image/')) {
            pastedImages.push(normalizeClipboardFile(file, pastedImages.length));
          }
        }
      }

      if (pastedImages.length === 0) return;
      event.preventDefault();
      void handleFilesRef.current(pastedImages, 'paste');
    };

    window.addEventListener('paste', onPaste);
    return () => window.removeEventListener('paste', onPaste);
  }, []);

  function getParsedWidthLimit(): number | null {
    if (resizePreset !== 'original' || !isPro || !maxWidth.trim()) return null;
    const parsed = Number(maxWidth);
    if (!Number.isFinite(parsed) || parsed <= 0) return null;
    return Math.round(parsed);
  }

  function getParsedTargetBytes(): number | null {
    if (mode !== 'target-size') return null;
    const parsed = Number(targetKb);
    if (!Number.isFinite(parsed) || parsed <= 0) return 150 * 1024;
    return Math.max(5 * 1024, Math.round(parsed * 1024));
  }

  async function processIncomingFiles(
    rawFiles: File[],
    source: IntakeSource
  ): Promise<void> {
    if (rawFiles.length === 0 || processingRef.current) return;
    setErrorBanner('');
    setStatusNotice('');

    const validImages = rawFiles.filter((file) => file.type.startsWith('image/'));
    const skippedCount = rawFiles.length - validImages.length;

    if (validImages.length === 0) {
      setErrorBanner(
        'No supported image files found. Please use JPG, PNG, WebP, GIF, or AVIF images.'
      );
      return;
    }

    if (studioModeRef.current === 'id-photo') {
      idExternalSeqRef.current += 1;
      setIdExternalFile({ file: validImages[0], seq: idExternalSeqRef.current });
      return;
    }

    if (!isPro && itemsRef.current.length + validImages.length > FREE_BATCH_LIMIT) {
      setErrorBanner(
        `Free tier supports up to ${FREE_BATCH_LIMIT} images per batch. Remove existing items or unlock Pro for unlimited batches.`
      );
      openProModal();
      return;
    }

    const engine = engineRef.current ?? new CompressionEngine();
    engineRef.current = engine;

    processingRef.current = true;
    setProcessing(true);
    try {
      const widthLimit = getParsedWidthLimit();
      const targetBytes = getParsedTargetBytes();
      const created: ImageItem[] = [];
      const failedNames: string[] = [];

      for (const file of validImages) {
        try {
          const [result, metadata] = await Promise.all([
            engine.compress(file, {
              mode,
              quality,
              targetBytes,
              format,
              resizePreset,
              maxWidth: widthLimit,
            }),
            inspectImageMetadata(file),
          ]);
          created.push({
            id: crypto.randomUUID(),
            file,
            originalSize: file.size,
            originalWidth: result.originalWidth,
            originalHeight: result.originalHeight,
            originalUrl: URL.createObjectURL(file),
            compressedBlob: result.blob,
            compressedSize: result.blob.size,
            previewUrl: URL.createObjectURL(result.blob),
            outputName: result.outputName,
            width: result.width,
            height: result.height,
            outputFormat: format,
            usedQuantization: result.usedQuantization,
            appliedQuality: result.appliedQuality,
            appliedPngColors: result.appliedPngColors,
            targetMet: result.targetMet,
            iterations: result.iterations,
            resizePreset,
            metadata,
          });
        } catch {
          failedNames.push(file.name || 'image');
        }
      }

      if (created.length > 0) {
        setItems((prev) => [...prev, ...created]);
        setSelectedId((prev) => prev ?? created[0].id);
        setSettingsDirty(false);
        if (source === 'paste') {
          setStatusNotice(
            `Pasted ${created.length} ${created.length === 1 ? 'image' : 'images'} from clipboard.`
          );
        } else if (source === 'transfer') {
          setStatusNotice(
            `Loaded ${created.length} transferred ${created.length === 1 ? 'image' : 'images'} into workbench.`
          );
        } else if (source === 'launch') {
          setStatusNotice(
            `Opened ${created.length} ${created.length === 1 ? 'image' : 'images'} from OS file launch.`
          );
        } else if (source === 'sample') {
          setStatusNotice('Loaded 1600 × 1066 procedural calibration specimen.');
        }
      }

      const errorParts: string[] = [];
      if (skippedCount > 0) {
        errorParts.push(
          `Skipped ${skippedCount} unsupported ${skippedCount === 1 ? 'file' : 'files'}.`
        );
      }
      if (failedNames.length > 0) {
        const hasHeicFailure = failedNames.some((n) => /\.heic$|\.heif$/i.test(n));
        errorParts.push(
          hasHeicFailure
            ? `This browser cannot decode HEIC photos (${failedNames.join(', ')}). Convert on your device or use a browser/OS with native HEIC support.`
            : `Could not decode: ${failedNames.join(', ')}.`
        );
      }
      if (errorParts.length > 0) {
        setErrorBanner(errorParts.join(' '));
      }
    } finally {
      processingRef.current = false;
      setProcessing(false);
    }
  }

  handleFilesRef.current = processIncomingFiles;

  async function handleLoadSample() {
    if (processing) return;
    setErrorBanner('');
    try {
      const sampleFile = await generateSampleImageFile();
      await processIncomingFiles([sampleFile], 'sample');
    } catch {
      setErrorBanner('Failed to render procedural sample image.');
    }
  }

  async function reprocessAll() {
    const snapshot = itemsRef.current;
    if (snapshot.length === 0 || processingRef.current) return;
    setErrorBanner('');
    setStatusNotice('');
    processingRef.current = true;
    setProcessing(true);

    const engine = engineRef.current ?? new CompressionEngine();
    engineRef.current = engine;
    const widthLimit = getParsedWidthLimit();
    const targetBytes = getParsedTargetBytes();
    const updated: ImageItem[] = [];
    const failedNames: string[] = [];
    const stalePreviewUrls: string[] = [];

    try {
      for (const item of snapshot) {
        try {
          const result = await engine.compress(item.file, {
            mode,
            quality,
            targetBytes,
            format,
            resizePreset,
            maxWidth: widthLimit,
          });
          stalePreviewUrls.push(item.previewUrl);
          updated.push({
            ...item,
            compressedBlob: result.blob,
            compressedSize: result.blob.size,
            previewUrl: URL.createObjectURL(result.blob),
            outputName: result.outputName,
            width: result.width,
            height: result.height,
            originalWidth: result.originalWidth,
            originalHeight: result.originalHeight,
            outputFormat: format,
            usedQuantization: result.usedQuantization,
            appliedQuality: result.appliedQuality,
            appliedPngColors: result.appliedPngColors,
            targetMet: result.targetMet,
            iterations: result.iterations,
            resizePreset,
          });
        } catch {
          failedNames.push(item.file.name || item.outputName);
          updated.push(item);
        }
      }

      setItems(updated);
      setSettingsDirty(false);
      for (const staleUrl of stalePreviewUrls) {
        URL.revokeObjectURL(staleUrl);
      }
      if (failedNames.length > 0) {
        setErrorBanner(`Failed to reprocess: ${failedNames.join(', ')}.`);
      }
    } finally {
      processingRef.current = false;
      setProcessing(false);
    }
  }

  function resolveItemName(item: ImageItem, index: number): string {
    return buildOutputName(item.file.name, item.outputFormat, renamePattern, index + 1);
  }

  function triggerBlobDownload(blob: Blob, filename: string) {
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = filename;
    anchor.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  function downloadSingle(item: ImageItem) {
    const idx = Math.max(
      0,
      items.findIndex((entry) => entry.id === item.id)
    );
    const filename = resolveItemName(item, idx);
    triggerBlobDownload(item.compressedBlob, filename);
  }

  async function downloadAllZip() {
    if (!isPro) {
      openProModal();
      return;
    }
    if (items.length === 0) return;
    setErrorBanner('');

    try {
      const zipEntries: Record<string, Uint8Array> = {};
      const usedKeys = new Set<string>();
      for (let i = 0; i < items.length; i += 1) {
        const item = items[i];
        const resolved = resolveItemName(item, i);
        const key = createUniqueZipKey(resolved, usedKeys);
        zipEntries[key] = new Uint8Array(await item.compressedBlob.arrayBuffer());
      }
      const { zipSync } = await import('fflate');
      const zipped = zipSync(zipEntries);
      const blob = new Blob([new Uint8Array(zipped)], { type: 'application/zip' });
      triggerBlobDownload(blob, 'compressed-images.zip');
    } catch {
      setErrorBanner('Failed to create ZIP archive. Please try downloading files individually.');
    }
  }

  async function handleExportFaviconPack() {
    const targetItem = selectedItem ?? items[0];
    if (!targetItem || packingFavicons) return;
    setErrorBanner('');
    setStatusNotice('');
    setPackingFavicons(true);
    try {
      const { createFaviconPackZip } = await import('./faviconPack');
      const zipBlob = await createFaviconPackZip(targetItem.file);
      const stem =
        (targetItem.file.name.trim() || 'icon').replace(/\.[^.]+$/, '') || 'icon';
      triggerBlobDownload(zipBlob, `${stem}-favicon-pack.zip`);
      setStatusNotice(
        `Exported Favicon Pack ZIP (16, 32, 180, 512 px + manifest) from ${targetItem.file.name}.`
      );
    } catch {
      setErrorBanner('Failed to generate Favicon Pack ZIP.');
    } finally {
      setPackingFavicons(false);
    }
  }

  async function handleSendToInvoiceLogo(item: ImageItem) {
    if (sendingLogoId) return;
    setErrorBanner('');
    setSendingLogoId(item.id);
    try {
      const idx = Math.max(
        0,
        items.findIndex((entry) => entry.id === item.id)
      );
      const filename = resolveItemName(item, idx);
      await stageTransferBlob(
        'invoice-logo',
        item.compressedBlob,
        filename,
        'image-compressor',
        'image-to-logo'
      );
      window.location.href = '/tools/invoice-generator';
    } catch {
      setErrorBanner('Could not stage image for Invoice Generator. Please try again.');
      setSendingLogoId(null);
    }
  }

  function removeItem(id: string) {
    if (processingRef.current) return;
    const current = itemsRef.current;
    const target = current.find((entry) => entry.id === id);
    if (!target) return;
    const remaining = current.filter((entry) => entry.id !== id);
    setItems(remaining);
    setSelectedId((currentSelected) => {
      if (currentSelected !== id) return currentSelected;
      return remaining.length > 0 ? remaining[0].id : null;
    });
    URL.revokeObjectURL(target.originalUrl);
    URL.revokeObjectURL(target.previewUrl);
  }

  function clearAll() {
    if (processingRef.current) return;
    const oldItems = itemsRef.current;
    setItems([]);
    setSelectedId(null);
    setSettingsDirty(false);
    setErrorBanner('');
    setStatusNotice('');
    for (const item of oldItems) {
      URL.revokeObjectURL(item.originalUrl);
      URL.revokeObjectURL(item.previewUrl);
    }
  }

  const selectedIndex = items.findIndex((item) => item.id === selectedId);
  const selectedItem = selectedIndex >= 0 ? items[selectedIndex] : null;
  const pngColorCount = qualityToPngColors(quality);

  const formatOptions = useMemo(
    () => [
      { value: 'image/jpeg' as const, label: 'JPEG' },
      { value: 'image/png' as const, label: 'PNG' },
      {
        value: 'image/webp' as const,
        label: 'WebP',
        badge: isPro ? undefined : 'PRO',
      },
    ],
    [isPro]
  );

  const renamePreview = useMemo(() => {
    const sampleItem = selectedItem ?? items[0];
    const sampleName = sampleItem ? sampleItem.file.name : 'swiss-optics-specimen.png';
    const sampleFormat = sampleItem ? sampleItem.outputFormat : format;
    const sampleIndex = selectedIndex >= 0 ? selectedIndex + 1 : 1;
    return buildOutputName(sampleName, sampleFormat, renamePattern, sampleIndex);
  }, [selectedItem, items, format, selectedIndex, renamePattern]);

  return (
    <div className="relative">
      <div className="no-print mb-4 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#111113] p-1.5">
        <div
          role="radiogroup"
          aria-label="Photo studio mode"
          className="inline-flex w-full sm:w-auto items-center gap-1 rounded-lg border border-zinc-200/80 dark:border-zinc-800/80 bg-zinc-50 dark:bg-[#09090B] p-0.5"
        >
          <button
            type="button"
            role="radio"
            aria-checked={studioMode === 'compress'}
            onClick={() => setStudioMode('compress')}
            className={`flex-1 sm:flex-none rounded-md px-3 py-1.5 text-xs font-semibold transition-colors ${
              studioMode === 'compress'
                ? 'bg-zinc-950 text-white dark:bg-white dark:text-zinc-950'
                : 'text-zinc-600 hover:text-zinc-950 dark:text-zinc-400 dark:hover:text-white'
            }`}
          >
            Compress &amp; Resize
          </button>
          <button
            type="button"
            role="radio"
            aria-checked={studioMode === 'id-photo'}
            onClick={() => setStudioMode('id-photo')}
            className={`flex-1 sm:flex-none rounded-md px-3 py-1.5 text-xs font-semibold transition-colors ${
              studioMode === 'id-photo'
                ? 'bg-zinc-950 text-white dark:bg-white dark:text-zinc-950'
                : 'text-zinc-600 hover:text-zinc-950 dark:text-zinc-400 dark:hover:text-white'
            }`}
          >
            ID / Passport Photo
          </button>
        </div>

        <span className="hidden md:inline-block px-2 font-mono text-[11px] text-zinc-500 dark:text-zinc-400">
          {studioMode === 'compress'
            ? 'Web Worker Compression • UPNG • Target KB'
            : '300 DPI Cropper • Official Presets • 4×6 Print Sheet'}
        </span>
      </div>

      <DropOverlay
        disabled={processing}
        onDropFiles={(files) => {
          void processIncomingFiles(files, 'drop');
        }}
        title={
          studioMode === 'id-photo'
            ? 'Drop portrait photo into ID Studio'
            : 'Drop images into workbench'
        }
        subtitle={
          studioMode === 'id-photo'
            ? 'JPG, PNG, WebP, GIF, or AVIF • Cropped locally in browser'
            : 'JPG, PNG, WebP, GIF, or AVIF • Processed locally in Web Worker'
        }
        acceptLabel={
          studioMode === 'id-photo'
            ? 'Local 300 DPI ID Studio • 0B uploaded'
            : 'Local Web Worker + UPNG • 0B uploaded'
        }
      />

      <input
        ref={fileInputRef}
        type="file"
        accept="image/*"
        multiple
        className="hidden"
        onChange={(e) => {
          const picked = e.target.files ? Array.from(e.target.files) : [];
          if (picked.length > 0) {
            void processIncomingFiles(picked, 'picker');
          }
          e.target.value = '';
        }}
      />

      {studioMode === 'id-photo' ? (
        <IdPhotoStudio queueItems={items} externalFile={idExternalFile} />
      ) : (
      <div className="flex flex-col gap-4 lg:flex-row lg:items-start">
        <aside
          aria-label="Compression inspector"
          className="w-full shrink-0 overflow-hidden rounded-xl border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#111113] lg:sticky lg:top-16 lg:w-[320px]"
        >
          <div className="flex items-center justify-between border-b border-zinc-200/80 dark:border-zinc-800/80 px-4 py-2.5">
            <span className="font-mono text-[11px] font-semibold uppercase tracking-wider text-zinc-950 dark:text-white">
              Inspector
            </span>
            <span className="font-mono text-[10px] uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
              {isPro ? 'Pro Unlocked' : `Free • Max ${FREE_BATCH_LIMIT}`}
            </span>
          </div>

          <InspectorSection title="Format & Mode" badge={formatMimeLabel(format)}>
            <div className="space-y-3.5">
              <div>
                <p className="mb-1.5 text-[11px] font-medium text-zinc-600 dark:text-zinc-400">
                  Output Format
                </p>
                <SegmentedControl
                  options={formatOptions}
                  value={format}
                  ariaLabel="Output image format"
                  className="w-full justify-between"
                  onChange={(next) => {
                    if (!isPro && next === 'image/webp') {
                      openProModal();
                      return;
                    }
                    setFormat(next);
                    if (items.length > 0) setSettingsDirty(true);
                  }}
                />
              </div>

              <div>
                <p className="mb-1.5 text-[11px] font-medium text-zinc-600 dark:text-zinc-400">
                  Compression Target
                </p>
                <SegmentedControl
                  options={MODE_OPTIONS}
                  value={mode}
                  ariaLabel="Compression mode"
                  className="w-full justify-between"
                  onChange={(next) => {
                    setMode(next);
                    if (items.length > 0) setSettingsDirty(true);
                  }}
                />
              </div>

              {mode === 'quality' ? (
                <SliderField
                  label="Quality"
                  value={Math.round(quality * 100)}
                  min={10}
                  max={100}
                  step={5}
                  unit="%"
                  onChange={(val) => {
                    setQuality(Number((val / 100).toFixed(2)));
                    if (items.length > 0) setSettingsDirty(true);
                  }}
                  hint={
                    format === 'image/png'
                      ? pngColorCount === 0
                        ? 'UPNG Lossless 24/32-bit PNG'
                        : `UPNG quantized palette (${pngColorCount} colors, alpha preserved)`
                      : 'Higher quality retains micro-detail at larger file size'
                  }
                />
              ) : (
                <div className="space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <label
                      htmlFor="target-kb-input"
                      className="text-xs font-medium text-zinc-700 dark:text-zinc-300"
                    >
                      Under Target Size
                    </label>
                    <div className="flex items-center gap-1">
                      <input
                        id="target-kb-input"
                        type="number"
                        min={5}
                        max={20000}
                        step={10}
                        value={targetKb}
                        onChange={(e) => {
                          setTargetKb(e.target.value);
                          if (items.length > 0) setSettingsDirty(true);
                        }}
                        className="w-20 rounded border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#09090B] px-2 py-1 text-right font-mono text-xs tabular-nums text-zinc-950 dark:text-zinc-100 outline-none focus:border-zinc-400 dark:focus:border-zinc-600"
                      />
                      <span className="font-mono text-[11px] text-zinc-500 dark:text-zinc-400">
                        KB
                      </span>
                    </div>
                  </div>

                  <div className="grid grid-cols-3 gap-1.5">
                    {TARGET_SIZE_PRESETS.map((presetKb) => {
                      const active = Number(targetKb) === presetKb;
                      return (
                        <button
                          key={presetKb}
                          type="button"
                          onClick={() => {
                            setTargetKb(String(presetKb));
                            if (items.length > 0) setSettingsDirty(true);
                          }}
                          className={`h-7 rounded-md border font-mono text-[11px] font-medium tabular-nums transition-colors ${
                            active
                              ? 'border-zinc-950 bg-zinc-950 text-white dark:border-white dark:bg-white dark:text-zinc-950'
                              : 'border-zinc-200/80 dark:border-zinc-800/80 bg-zinc-50 dark:bg-[#09090B] text-zinc-700 hover:border-zinc-400 dark:text-zinc-300 dark:hover:border-zinc-600'
                          }`}
                        >
                          {presetKb} KB
                        </button>
                      );
                    })}
                  </div>

                  <p className="text-[11px] leading-relaxed text-zinc-500 dark:text-zinc-400">
                    {format === 'image/png'
                      ? 'Binary-searches UPNG palette sizes (8–256 colors) to fit under target.'
                      : 'Runs binary search on encoder quality inside Web Worker.'}
                  </p>
                </div>
              )}
            </div>
          </InspectorSection>

          <InspectorSection title="Resize & Presets" badge={resizePreset === 'original' ? 'Native' : 'Preset'}>
            <div className="space-y-3">
              <div className="grid grid-cols-2 gap-1.5">
                {RESIZE_PRESETS.map((preset) => {
                  const active = resizePreset === preset.id;
                  return (
                    <button
                      key={preset.id}
                      type="button"
                      onClick={() => {
                        setResizePreset(preset.id);
                        if (items.length > 0) setSettingsDirty(true);
                      }}
                      className={`rounded-lg border px-2.5 py-2 text-left transition-colors ${
                        active
                          ? 'border-zinc-950 bg-zinc-950 text-white dark:border-white dark:bg-white dark:text-zinc-950'
                          : 'border-zinc-200/80 dark:border-zinc-800/80 bg-zinc-50/70 dark:bg-[#09090B] text-zinc-800 hover:border-zinc-400 dark:text-zinc-200 dark:hover:border-zinc-600'
                      }`}
                    >
                      <p className="font-mono text-[11px] font-semibold leading-tight">
                        {preset.label}
                      </p>
                      <p
                        className={`mt-0.5 font-mono text-[10px] ${
                          active
                            ? 'text-zinc-300 dark:text-zinc-600'
                            : 'text-zinc-500 dark:text-zinc-400'
                        }`}
                      >
                        {preset.spec}
                      </p>
                    </button>
                  );
                })}
              </div>

              {resizePreset === 'original' && (
                <div>
                  <label
                    htmlFor="max-width-input"
                    className="mb-1 flex items-center justify-between text-[11px] font-medium text-zinc-600 dark:text-zinc-400"
                  >
                    <span>Custom Max Width (px)</span>
                    {!isPro && (
                      <span className="inline-flex items-center gap-1 font-mono text-[10px] text-zinc-500">
                        <Lock className="h-2.5 w-2.5" />
                        <span>PRO</span>
                      </span>
                    )}
                  </label>
                  <div
                    onClick={() => {
                      if (!isPro) openProModal();
                    }}
                  >
                    <input
                      id="max-width-input"
                      type="number"
                      min={16}
                      max={16000}
                      placeholder="Original width"
                      value={maxWidth}
                      readOnly={!isPro}
                      onChange={(e) => {
                        if (!isPro) return;
                        setMaxWidth(e.target.value);
                        if (items.length > 0) setSettingsDirty(true);
                      }}
                      className={`w-full rounded-md border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#09090B] px-2.5 py-1.5 font-mono text-xs tabular-nums text-zinc-950 dark:text-zinc-100 outline-none focus:border-zinc-400 dark:focus:border-zinc-600 ${
                        !isPro ? 'cursor-pointer opacity-60' : ''
                      }`}
                    />
                  </div>
                </div>
              )}

              <div className="rounded-lg border border-zinc-200/80 dark:border-zinc-800/80 bg-zinc-50/70 dark:bg-[#09090B] p-2.5">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <p className="text-xs font-semibold text-zinc-900 dark:text-zinc-100">
                      Favicon Pack ZIP
                    </p>
                    <p className="font-mono text-[10px] tabular-nums text-zinc-500 dark:text-zinc-400">
                      16 • 32 • 180 • 512 px PNGs
                    </p>
                  </div>
                  <button
                    type="button"
                    disabled={items.length === 0 || packingFavicons}
                    onClick={() => void handleExportFaviconPack()}
                    className="inline-flex h-7 items-center gap-1.5 rounded-md border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-[#111113] px-2.5 font-mono text-[11px] font-medium text-zinc-900 transition-colors hover:border-zinc-950 dark:text-zinc-100 dark:hover:border-white disabled:cursor-not-allowed disabled:opacity-45"
                  >
                    <Layers className="h-3 w-3" />
                    <span>{packingFavicons ? 'Packing...' : 'Export'}</span>
                  </button>
                </div>
              </div>
            </div>
          </InspectorSection>

          <InspectorSection title="Bulk Rename" defaultOpen={true}>
            <div className="space-y-2">
              <input
                type="text"
                aria-label="Bulk rename pattern"
                placeholder="e.g. hero-{n} or {name}-web"
                value={renamePattern}
                onChange={(e) => setRenamePattern(e.target.value)}
                className="w-full rounded-md border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#09090B] px-2.5 py-1.5 font-mono text-xs text-zinc-950 dark:text-zinc-100 outline-none focus:border-zinc-400 dark:focus:border-zinc-600"
              />

              <div className="flex flex-wrap items-center gap-1">
                {(['{name}', '{n}', '{nn}'] as const).map((token) => (
                  <button
                    key={token}
                    type="button"
                    onClick={() =>
                      setRenamePattern((prev) =>
                        prev ? `${prev}-${token}` : `asset-${token}`
                      )
                    }
                    className="rounded border border-zinc-200/80 dark:border-zinc-800/80 bg-zinc-50 dark:bg-[#09090B] px-1.5 py-0.5 font-mono text-[10px] text-zinc-600 hover:border-zinc-400 hover:text-zinc-950 dark:text-zinc-400 dark:hover:border-zinc-600 dark:hover:text-white"
                  >
                    +{token}
                  </button>
                ))}
                {renamePattern && (
                  <button
                    type="button"
                    onClick={() => setRenamePattern('')}
                    className="ml-auto font-mono text-[10px] text-zinc-500 hover:text-zinc-950 dark:hover:text-white"
                  >
                    Reset
                  </button>
                )}
              </div>

              <p className="truncate rounded border border-zinc-200/70 dark:border-zinc-800/70 bg-zinc-50/70 dark:bg-[#09090B] px-2 py-1 font-mono text-[10px] text-zinc-600 dark:text-zinc-400">
                Preview: <span className="text-zinc-950 dark:text-zinc-200">{renamePreview}</span>
              </p>
            </div>
          </InspectorSection>

          <div className="space-y-2 p-4">
            <button
              type="button"
              onClick={() => void reprocessAll()}
              disabled={processing || items.length === 0}
              className="inline-flex h-9 w-full items-center justify-center gap-2 rounded-md bg-zinc-950 px-3 text-xs font-semibold text-white transition-colors hover:bg-zinc-800 dark:bg-white dark:text-zinc-950 dark:hover:bg-zinc-200 disabled:cursor-not-allowed disabled:opacity-45"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${processing ? 'animate-spin' : ''}`} />
              <span>
                {processing
                  ? 'Processing Batch...'
                  : settingsDirty
                    ? 'Apply Updated Settings'
                    : 'Reprocess Batch'}
              </span>
            </button>

            <button
              type="button"
              onClick={() => void downloadAllZip()}
              disabled={items.length === 0 || processing}
              className="inline-flex h-8 w-full items-center justify-center gap-1.5 rounded-md border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#09090B] px-3 text-xs font-medium text-zinc-800 transition-colors hover:border-zinc-400 hover:text-zinc-950 dark:text-zinc-200 dark:hover:border-zinc-600 dark:hover:text-white disabled:cursor-not-allowed disabled:opacity-45"
            >
              <Archive className="h-3.5 w-3.5" />
              <span>{isPro ? 'Download All as ZIP' : 'Download All as ZIP (Pro)'}</span>
            </button>

            <div className="grid grid-cols-2 gap-2 pt-1">
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                disabled={processing}
                className="inline-flex h-8 items-center justify-center gap-1.5 rounded-md border border-zinc-200/80 dark:border-zinc-800/80 bg-zinc-50 dark:bg-[#09090B] px-2.5 text-xs font-medium text-zinc-700 transition-colors hover:border-zinc-400 hover:text-zinc-950 dark:text-zinc-300 dark:hover:border-zinc-600 dark:hover:text-white disabled:opacity-45"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>Add Images</span>
              </button>
              <button
                type="button"
                onClick={() => void handleLoadSample()}
                disabled={processing}
                className="inline-flex h-8 items-center justify-center gap-1.5 rounded-md border border-zinc-200/80 dark:border-zinc-800/80 bg-zinc-50 dark:bg-[#09090B] px-2.5 text-xs font-medium text-zinc-700 transition-colors hover:border-zinc-400 hover:text-zinc-950 dark:text-zinc-300 dark:hover:border-zinc-600 dark:hover:text-white disabled:opacity-45"
              >
                <Sparkles className="h-3.5 w-3.5" />
                <span>Load Sample</span>
              </button>
            </div>
          </div>
        </aside>

        <div className="min-w-0 flex-1 space-y-4">
          {errorBanner && (
            <div
              role="alert"
              className="flex items-start justify-between gap-3 rounded-xl border border-red-500/30 bg-red-500/10 px-4 py-2.5 text-xs text-red-700 dark:text-red-300"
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
              className="flex items-center justify-between gap-3 rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-4 py-2 text-xs font-medium text-emerald-700 dark:text-emerald-300"
            >
              <div className="flex items-center gap-2">
                <ClipboardPaste className="h-3.5 w-3.5 shrink-0" />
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

          {items.length === 0 ? (
            <EmptyWorkbench
              icon={<ImageIcon className="h-5 w-5" />}
              title="Drop images into the workbench"
              description="Compress JPEG, quantize PNG with UPNG, convert WebP, hit exact KB targets, inspect at 200% zoom, and strip EXIF metadata locally in a Web Worker."
              primaryActionLabel="Select Images"
              onPrimaryAction={() => fileInputRef.current?.click()}
              sampleActionLabel="Load Sample Image"
              onLoadSample={() => void handleLoadSample()}
              accept="image/*"
              multiple
              onFilesSelected={(files) => {
                void processIncomingFiles(files, 'picker');
              }}
              hint="Press Ctrl+V / ⌘V to paste screenshots • Drop anywhere in window • 0B uploaded"
              className="min-h-[460px]"
            />
          ) : (
            <div className="workbench-canvas space-y-4 rounded-xl border border-zinc-200/80 dark:border-zinc-800/80 p-3.5 sm:p-4">
              <SummaryBar
                items={items}
                isPro={isPro}
                freeLimit={FREE_BATCH_LIMIT}
                disabled={processing}
                onClearAll={clearAll}
              />

              {selectedItem && (
                <div className="space-y-3">
                  <BeforeAfterSlider
                    item={selectedItem}
                    resolvedName={resolveItemName(selectedItem, selectedIndex)}
                    onDownload={downloadSingle}
                    onSendToInvoiceLogo={(target) => void handleSendToInvoiceLogo(target)}
                    sendingLogo={sendingLogoId === selectedItem.id}
                    onClose={() => setSelectedId(null)}
                  />
                  <MetadataCard
                    item={selectedItem}
                    resolvedName={resolveItemName(selectedItem, selectedIndex)}
                  />
                </div>
              )}

              <div className="space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-mono text-[11px] font-semibold uppercase tracking-wider text-zinc-600 dark:text-zinc-400">
                    Queue ({items.length})
                  </span>
                  <span className="inline-flex items-center gap-1.5 rounded border border-zinc-200/80 dark:border-zinc-800/80 bg-white/80 dark:bg-[#111113]/80 px-2 py-0.5 font-mono text-[10px] text-zinc-500 dark:text-zinc-400">
                    <ClipboardPaste className="h-3 w-3" />
                    <span>Drop anywhere or press Ctrl+V to append</span>
                  </span>
                </div>

                <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
                  {items.map((item, idx) => {
                    const resolvedName = resolveItemName(item, idx);
                    const deltaBytes = item.originalSize - item.compressedSize;
                    const savings =
                      item.originalSize > 0
                        ? Math.round((deltaBytes / item.originalSize) * 100)
                        : 0;
                    const isSelected = item.id === selectedId;

                    return (
                      <div
                        key={item.id}
                        className={`overflow-hidden rounded-xl border bg-white dark:bg-[#111113] transition-colors ${
                          isSelected
                            ? 'border-zinc-950 ring-1 ring-zinc-950 dark:border-white dark:ring-white'
                            : 'border-zinc-200/80 dark:border-zinc-800/80'
                        }`}
                      >
                        <button
                          type="button"
                          onClick={() => setSelectedId(item.id)}
                          className="relative block h-36 w-full overflow-hidden bg-zinc-100 dark:bg-[#09090B] text-left"
                        >
                          <img
                            src={item.previewUrl}
                            alt={resolvedName}
                            className="h-full w-full object-cover"
                          />
                          <div className="absolute top-2 left-2 flex flex-wrap gap-1">
                            <span className="rounded bg-zinc-950/80 px-1.5 py-0.5 font-mono text-[10px] font-medium text-white">
                              {formatMimeLabel(item.outputFormat)}
                            </span>
                            {item.usedQuantization && (
                              <span className="rounded bg-zinc-950/80 px-1.5 py-0.5 font-mono text-[10px] font-medium text-zinc-200">
                                UPNG {item.appliedPngColors}c
                              </span>
                            )}
                          </div>
                          <span className="absolute right-2 bottom-2 rounded bg-zinc-950/80 px-1.5 py-0.5 font-mono text-[10px] tabular-nums text-white">
                            {item.width} × {item.height}
                          </span>
                        </button>

                        <div className="p-3">
                          <p
                            title={resolvedName}
                            className="truncate font-mono text-xs font-semibold text-zinc-950 dark:text-zinc-100"
                          >
                            {resolvedName}
                          </p>
                          <div className="mt-1 flex items-center justify-between font-mono text-[11px] tabular-nums text-zinc-500 dark:text-zinc-400">
                            <span>
                              {formatBytes(item.originalSize)} → {formatBytes(item.compressedSize)}
                            </span>
                            <span
                              className={
                                deltaBytes >= 0
                                  ? 'font-semibold text-emerald-600 dark:text-emerald-400'
                                  : 'font-semibold text-amber-600 dark:text-amber-400'
                              }
                            >
                              {deltaBytes >= 0 ? `-${savings}%` : `+${Math.abs(savings)}%`}
                            </span>
                          </div>

                          <div className="mt-2.5 flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => setSelectedId(item.id)}
                              className={`inline-flex h-7 items-center justify-center gap-1 rounded-md border px-2 text-[11px] font-medium transition-colors ${
                                isSelected
                                  ? 'border-zinc-950 bg-zinc-950 text-white dark:border-white dark:bg-white dark:text-zinc-950'
                                  : 'border-zinc-200/80 dark:border-zinc-800/80 text-zinc-700 hover:border-zinc-400 dark:text-zinc-300 dark:hover:border-zinc-600'
                              }`}
                            >
                              <Columns2 className="h-3 w-3" />
                              <span>Loupe</span>
                            </button>

                            <button
                              type="button"
                              disabled={sendingLogoId === item.id}
                              onClick={() => void handleSendToInvoiceLogo(item)}
                              title="Send to Invoice Generator logo"
                              className="inline-flex h-7 items-center justify-center gap-1 rounded-md border border-zinc-200/80 dark:border-zinc-800/80 px-2 text-[11px] font-medium text-zinc-700 transition-colors hover:border-zinc-400 hover:text-zinc-950 dark:text-zinc-300 dark:hover:border-zinc-600 dark:hover:text-white disabled:opacity-45"
                            >
                              <FileSpreadsheet className="h-3 w-3" />
                              <span>Logo</span>
                            </button>

                            <button
                              type="button"
                              onClick={() => downloadSingle(item)}
                              className="inline-flex h-7 flex-1 items-center justify-center gap-1 rounded-md bg-zinc-950 px-2 text-[11px] font-medium text-white transition-colors hover:bg-zinc-800 dark:bg-white dark:text-zinc-950 dark:hover:bg-zinc-200"
                            >
                              <Download className="h-3 w-3" />
                              <span>Save</span>
                            </button>

                            <button
                              type="button"
                              disabled={processing}
                              onClick={() => removeItem(item.id)}
                              aria-label={`Remove ${resolvedName}`}
                              className="inline-flex h-7 w-7 items-center justify-center rounded-md border border-zinc-200/80 dark:border-zinc-800/80 text-zinc-500 transition-colors hover:border-red-300 hover:text-red-600 dark:hover:border-red-900 dark:hover:text-red-400 disabled:cursor-not-allowed disabled:opacity-45"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
      )}
    </div>
  );
}
