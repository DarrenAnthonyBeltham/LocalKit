import { useEffect, useRef, useState } from 'react';
import { PDFDocument } from 'pdf-lib';
import {
  CheckCircle2,
  Download,
  FileArchive,
  FilePlus2,
  Gauge,
  RefreshCw,
  Sparkles,
} from 'lucide-react';
import {
  EmptyWorkbench,
  InspectorSection,
  SegmentedControl,
} from '../../components/ui/StudioControls';
import { compressToTargetSize } from '../../lib/target-compress';
import {
  buildCompressedPdfFromCanvases,
  buildMergedPdfBytes,
  downloadBlob,
  formatBytes,
} from './pdfExporter';
import { rasterizePdfBytesToCanvases } from './pdfThumbnails';
import type { RasterizedPdfPage } from './pdfThumbnails';
import type {
  CompressTargetPreset,
  PageEntry,
  PageNumberFormat,
  PdfMetadata,
  SourcePdf,
  WatermarkSettings,
} from './types';

interface PdfCompressPanelProps {
  sources: SourcePdf[];
  pages: PageEntry[];
  metadata: PdfMetadata;
  watermark: WatermarkSettings;
  pageNumberFormat: PageNumberFormat;
  isPro: boolean;
  onLoadSample: () => Promise<void>;
  onError: (message: string) => void;
}

interface StandalonePdfTarget {
  name: string;
  bytes: Uint8Array;
  pageCount: number;
}

interface CompressOutcome {
  bytes: Uint8Array;
  originalBytes: number;
  compressedBytes: number;
  quality: number;
  scale: number;
  iterations: number;
  metTarget: boolean;
  targetBytes: number;
  filename: string;
}

const PRESET_OPTIONS: readonly { value: CompressTargetPreset; label: string }[] = [
  { value: '1mb', label: '< 1 MB' },
  { value: '2mb', label: '< 2 MB' },
  { value: '5mb', label: '< 5 MB' },
  { value: 'custom', label: 'Custom KB' },
];

function disposeRasterPages(rasterPages: RasterizedPdfPage[]): void {
  for (const item of rasterPages) {
    item.canvas.width = 0;
    item.canvas.height = 0;
  }
}

export default function PdfCompressPanel({
  sources,
  pages,
  metadata,
  watermark,
  pageNumberFormat,
  isPro,
  onLoadSample,
  onError,
}: PdfCompressPanelProps) {
  const [preset, setPreset] = useState<CompressTargetPreset>('1mb');
  const [customKb, setCustomKb] = useState<string>('500');
  const [standaloneFile, setStandaloneFile] = useState<StandalonePdfTarget | null>(null);
  const [stackSnapshot, setStackSnapshot] = useState<{
    bytes: Uint8Array;
    pageCount: number;
  } | null>(null);
  const [preparingStack, setPreparingStack] = useState(false);
  const [compressing, setCompressing] = useState(false);
  const [progressText, setProgressText] = useState('');
  const [outcome, setOutcome] = useState<CompressOutcome | null>(null);

  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (standaloneFile || pages.length === 0) {
      setStackSnapshot(null);
      return;
    }

    let cancelled = false;
    setPreparingStack(true);

    void buildMergedPdfBytes(sources, pages, {
      watermark,
      pageNumberFormat,
      metadata,
      isPro,
    })
      .then((bytes) => {
        if (!cancelled) {
          setStackSnapshot({ bytes, pageCount: pages.length });
          setOutcome(null);
        }
      })
      .catch(() => {
        if (!cancelled) {
          onError('Unable to compile current workbench PDF for compression.');
        }
      })
      .finally(() => {
        if (!cancelled) {
          setPreparingStack(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [standaloneFile, sources, pages, watermark, pageNumberFormat, metadata, isPro, onError]);

  const activeTarget = standaloneFile
    ? {
        name: standaloneFile.name,
        bytes: standaloneFile.bytes,
        pageCount: standaloneFile.pageCount,
        isStack: false,
      }
    : stackSnapshot
      ? {
          name: 'workbench-stack.pdf',
          bytes: stackSnapshot.bytes,
          pageCount: stackSnapshot.pageCount,
          isStack: true,
        }
      : null;

  const parsedCustomKb = Math.max(20, Math.min(100000, Number(customKb) || 500));
  const targetMaxBytes =
    preset === '1mb'
      ? 1_000_000
      : preset === '2mb'
        ? 2_000_000
        : preset === '5mb'
          ? 5_000_000
          : Math.round(parsedCustomKb * 1024);

  async function handlePdfUpload(files: FileList | File[] | null) {
    if (!files || files.length === 0) return;
    const file = Array.isArray(files) ? files[0] : files[0];
    if (!file) return;

    const lower = file.name.toLowerCase();
    if (file.type !== 'application/pdf' && !lower.endsWith('.pdf')) {
      onError('Compress to Size accepts PDF (.pdf) files.');
      return;
    }

    onError('');
    try {
      const bytes = new Uint8Array(await file.arrayBuffer());
      const doc = await PDFDocument.load(bytes);
      setStandaloneFile({
        name: file.name,
        bytes,
        pageCount: doc.getPageCount(),
      });
      setOutcome(null);
    } catch {
      onError(`Could not open "${file.name}". Encrypted or corrupted PDFs are unsupported.`);
    }
  }

  async function runCompression() {
    if (!activeTarget || compressing) return;
    onError('');
    setCompressing(true);
    setProgressText('Initializing rasterizer...');

    const scaleCandidates = [1.5, 1.0, 0.72];
    let bestResult: CompressOutcome | null = null;

    try {
      for (const scale of scaleCandidates) {
        let rasterPages: RasterizedPdfPage[] = [];
        try {
          setProgressText(`Rendering ${activeTarget.pageCount} page(s) at ${scale.toFixed(2)}x...`);
          rasterPages = await rasterizePdfBytesToCanvases(
            activeTarget.bytes,
            scale,
            (done, total) => {
              setProgressText(`Rasterizing page ${done} / ${total} (${scale.toFixed(2)}x)...`);
            }
          );

          setProgressText(`Optimizing JPEG quality (${scale.toFixed(2)}x)...`);
          const result = await compressToTargetSize({
            maxBytes: targetMaxBytes,
            minQuality: 0.12,
            maxQuality: 0.92,
            maxIterations: 7,
            toleranceRatio: 0.03,
            renderAtQuality: async (quality) => {
              const pdfBytes = await buildCompressedPdfFromCanvases(
                rasterPages,
                quality,
                metadata
              );
              return new Blob([new Uint8Array(pdfBytes)], { type: 'application/pdf' });
            },
          });

          const compressedBytes = new Uint8Array(await result.blob.arrayBuffer());
          const candidate: CompressOutcome = {
            bytes: compressedBytes,
            originalBytes: activeTarget.bytes.byteLength,
            compressedBytes: compressedBytes.byteLength,
            quality: result.quality,
            scale,
            iterations: result.iterations,
            metTarget: result.metTarget,
            targetBytes: targetMaxBytes,
            filename: activeTarget.name.replace(/\.pdf$/i, '') + '-compressed.pdf',
          };

          if (
            !bestResult ||
            (candidate.metTarget && !bestResult.metTarget) ||
            (!bestResult.metTarget && candidate.compressedBytes < bestResult.compressedBytes)
          ) {
            bestResult = candidate;
          }

          if (candidate.metTarget) {
            break;
          }
        } finally {
          disposeRasterPages(rasterPages);
        }
      }

      if (bestResult) {
        setOutcome(bestResult);
      }
    } catch {
      onError('Failed to compress PDF. Encrypted or corrupted documents are unsupported.');
    } finally {
      setCompressing(false);
      setProgressText('');
    }
  }

  const savedPercent =
    outcome && outcome.originalBytes > 0
      ? ((outcome.originalBytes - outcome.compressedBytes) / outcome.originalBytes) * 100
      : 0;

  return (
    <div className="space-y-4">
      <input
        ref={fileInputRef}
        type="file"
        accept="application/pdf,.pdf"
        className="hidden"
        onChange={(event) => {
          void handlePdfUpload(event.target.files);
          event.target.value = '';
        }}
      />

      <div className="flex flex-col gap-4 lg:flex-row lg:items-start">
        <aside className="w-full shrink-0 overflow-hidden rounded-xl border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#111113] lg:sticky lg:top-16 lg:w-[320px]">
          <InspectorSection
            title="Source PDF"
            badge={activeTarget ? `${activeTarget.pageCount}P` : 'EMPTY'}
          >
            <div className="space-y-2.5">
              {activeTarget ? (
                <div className="rounded-lg border border-zinc-200/80 dark:border-zinc-800/80 bg-zinc-50 dark:bg-[#09090B] p-2.5">
                  <p className="truncate text-xs font-medium text-zinc-950 dark:text-white">
                    {activeTarget.name}
                  </p>
                  <div className="mt-1 flex items-center justify-between font-mono text-[11px] tabular-readout text-zinc-500 dark:text-zinc-400">
                    <span>{activeTarget.pageCount} page(s)</span>
                    <span>{formatBytes(activeTarget.bytes.byteLength)}</span>
                  </div>
                </div>
              ) : (
                <p className="text-xs text-zinc-500 dark:text-zinc-400">
                  Upload any PDF or use pages loaded in Organize &amp; Merge.
                </p>
              )}

              <div className="grid grid-cols-1 gap-2">
                <button
                  type="button"
                  disabled={compressing}
                  onClick={() => fileInputRef.current?.click()}
                  className="inline-flex h-8 w-full items-center justify-center gap-1.5 rounded-md bg-zinc-950 px-3 text-xs font-medium text-white transition-colors hover:bg-zinc-800 disabled:opacity-45 dark:bg-white dark:text-zinc-950 dark:hover:bg-zinc-200"
                >
                  <FilePlus2 className="h-3.5 w-3.5" />
                  <span>{standaloneFile ? 'Replace PDF File' : 'Upload PDF to Compress'}</span>
                </button>

                {standaloneFile && pages.length > 0 && (
                  <button
                    type="button"
                    disabled={compressing}
                    onClick={() => {
                      setStandaloneFile(null);
                      setOutcome(null);
                    }}
                    className="inline-flex h-8 w-full items-center justify-center gap-1.5 rounded-md border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#09090B] px-3 text-xs font-medium text-zinc-700 transition-colors hover:border-zinc-400 hover:text-zinc-950 dark:text-zinc-300 dark:hover:border-zinc-600 dark:hover:text-white"
                  >
                    <RefreshCw className="h-3.5 w-3.5" />
                    <span>Use Workbench Stack ({pages.length}p)</span>
                  </button>
                )}

                {!activeTarget && (
                  <button
                    type="button"
                    disabled={compressing}
                    onClick={() => void onLoadSample()}
                    className="inline-flex h-8 w-full items-center justify-center gap-1.5 rounded-md border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#09090B] px-3 text-xs font-medium text-zinc-700 transition-colors hover:border-zinc-400 hover:text-zinc-950 dark:text-zinc-300 dark:hover:border-zinc-600 dark:hover:text-white"
                  >
                    <Sparkles className="h-3.5 w-3.5" />
                    <span>Load Sample 3-Page PDF</span>
                  </button>
                )}
              </div>
            </div>
          </InspectorSection>

          <InspectorSection title="Target Size">
            <div className="space-y-3">
              <SegmentedControl
                options={PRESET_OPTIONS}
                value={preset}
                onChange={(val) => {
                  setPreset(val);
                  setOutcome(null);
                }}
                ariaLabel="Compression target preset"
                className="w-full grid grid-cols-2 gap-0.5"
              />

              {preset === 'custom' && (
                <div>
                  <label
                    htmlFor="compress-custom-kb"
                    className="block text-xs font-medium text-zinc-700 dark:text-zinc-300"
                  >
                    Target Maximum (KB)
                  </label>
                  <div className="mt-1 flex items-center gap-1.5">
                    <input
                      id="compress-custom-kb"
                      type="number"
                      min={20}
                      max={100000}
                      step={50}
                      value={customKb}
                      onChange={(event) => {
                        setCustomKb(event.target.value);
                        setOutcome(null);
                      }}
                      className="h-8 min-w-0 flex-1 rounded-md border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#09090B] px-2.5 font-mono text-xs tabular-readout text-zinc-950 dark:text-zinc-100 outline-none focus:border-zinc-500"
                    />
                    <span className="font-mono text-xs text-zinc-500 dark:text-zinc-400">
                      KB
                    </span>
                  </div>
                </div>
              )}

              <div className="flex items-center justify-between rounded-lg border border-zinc-200/80 dark:border-zinc-800/80 bg-zinc-50 dark:bg-[#09090B] px-2.5 py-2">
                <span className="text-[11px] text-zinc-500 dark:text-zinc-400">Ceiling</span>
                <span className="font-mono text-xs font-semibold tabular-readout text-zinc-950 dark:text-white">
                  {formatBytes(targetMaxBytes)} ({targetMaxBytes.toLocaleString()} B)
                </span>
              </div>
            </div>
          </InspectorSection>

          <InspectorSection title="Execute">
            <div className="space-y-2">
              <button
                type="button"
                disabled={!activeTarget || compressing || preparingStack}
                onClick={() => void runCompression()}
                className="inline-flex h-9 w-full items-center justify-center gap-1.5 rounded-md bg-zinc-950 px-3 text-xs font-semibold text-white transition-colors hover:bg-zinc-800 disabled:opacity-45 dark:bg-white dark:text-zinc-950 dark:hover:bg-zinc-200"
              >
                <Gauge className="h-3.5 w-3.5" />
                <span>
                  {compressing
                    ? 'Compressing...'
                    : preparingStack
                      ? 'Preparing Stack...'
                      : 'Compress to Target Size'}
                </span>
              </button>

              {outcome && (
                <button
                  type="button"
                  onClick={() =>
                    downloadBlob(outcome.bytes, 'application/pdf', outcome.filename)
                  }
                  className="inline-flex h-9 w-full items-center justify-center gap-1.5 rounded-md border border-zinc-950 bg-white px-3 text-xs font-semibold text-zinc-950 transition-colors hover:bg-zinc-100 dark:border-white dark:bg-[#09090B] dark:text-white dark:hover:bg-zinc-900"
                >
                  <Download className="h-3.5 w-3.5" />
                  <span>Download Compressed PDF</span>
                </button>
              )}
            </div>
          </InspectorSection>
        </aside>

        <div className="min-w-0 flex-1">
          {!activeTarget && !preparingStack ? (
            <EmptyWorkbench
              icon={<FileArchive className="h-5 w-5" />}
              title="Compress Any PDF Under a Byte Target"
              description="Pages are rasterized locally via pdfjs-dist and binary-searched with JPEG compression via pdf-lib until the PDF fits under your size ceiling."
              primaryActionLabel="Select PDF to Compress"
              onPrimaryAction={() => fileInputRef.current?.click()}
              sampleActionLabel="Load Sample 3-Page PDF"
              onLoadSample={() => void onLoadSample()}
              accept="application/pdf,.pdf"
              multiple={false}
              onFilesSelected={(files) => void handlePdfUpload(files)}
              hint="Targets: < 1 MB • < 2 MB • < 5 MB • Custom KB • 0B uploaded"
              className="min-h-[460px]"
            />
          ) : (
            <div className="workbench-canvas flex min-h-[460px] flex-col justify-between rounded-xl border border-zinc-200/80 dark:border-zinc-800/80 p-5">
              <div className="space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-zinc-200/80 dark:border-zinc-800/80 pb-3">
                  <div>
                    <p className="font-mono text-[11px] uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
                      Byte Size Telemetry
                    </p>
                    <h2 className="mt-0.5 text-sm font-semibold text-zinc-950 dark:text-white">
                      {activeTarget ? activeTarget.name : 'Compiling workbench stack...'}
                    </h2>
                  </div>

                  {outcome && (
                    <span
                      className={`inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1 font-mono text-[11px] font-semibold ${
                        outcome.metTarget
                          ? 'border-zinc-950 bg-zinc-950 text-white dark:border-white dark:bg-white dark:text-zinc-950'
                          : 'border-amber-500/40 bg-amber-500/10 text-amber-700 dark:text-amber-300'
                      }`}
                    >
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      <span>
                        {outcome.metTarget ? 'TARGET MET' : 'MIN SIZE REACHED'}
                      </span>
                    </span>
                  )}
                </div>

                <div className="grid gap-3 sm:grid-cols-3">
                  <div className="rounded-xl border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#111113] p-4">
                    <p className="font-mono text-[10px] uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
                      Before
                    </p>
                    <p className="mt-1.5 font-mono text-xl font-semibold tabular-readout text-zinc-950 dark:text-white">
                      {activeTarget ? formatBytes(activeTarget.bytes.byteLength) : '—'}
                    </p>
                    <p className="mt-1 font-mono text-[11px] tabular-readout text-zinc-500 dark:text-zinc-400">
                      {activeTarget
                        ? `${activeTarget.bytes.byteLength.toLocaleString()} bytes`
                        : 'Preparing'}
                    </p>
                  </div>

                  <div className="rounded-xl border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#111113] p-4">
                    <p className="font-mono text-[10px] uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
                      After
                    </p>
                    <p className="mt-1.5 font-mono text-xl font-semibold tabular-readout text-zinc-950 dark:text-white">
                      {outcome ? formatBytes(outcome.compressedBytes) : '—'}
                    </p>
                    <p className="mt-1 font-mono text-[11px] tabular-readout text-zinc-500 dark:text-zinc-400">
                      {outcome
                        ? `${outcome.compressedBytes.toLocaleString()} bytes`
                        : `Target ≤ ${formatBytes(targetMaxBytes)}`}
                    </p>
                  </div>

                  <div className="rounded-xl border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#111113] p-4">
                    <p className="font-mono text-[10px] uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
                      Delta / Quality
                    </p>
                    <p className="mt-1.5 font-mono text-xl font-semibold tabular-readout text-zinc-950 dark:text-white">
                      {outcome
                        ? `${savedPercent >= 0 ? '-' : '+'}${Math.abs(savedPercent).toFixed(1)}%`
                        : '—'}
                    </p>
                    <p className="mt-1 font-mono text-[11px] tabular-readout text-zinc-500 dark:text-zinc-400">
                      {outcome
                        ? `JPEG Q${Math.round(outcome.quality * 100)} • ${outcome.scale.toFixed(2)}x • ${outcome.iterations} pass`
                        : 'Ready to optimize'}
                    </p>
                  </div>
                </div>

                {compressing && (
                  <div className="rounded-xl border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#111113] p-4">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono text-xs font-medium text-zinc-950 dark:text-white">
                        {progressText || 'Compressing PDF...'}
                      </span>
                      <span className="h-2 w-2 animate-pulse rounded-full bg-zinc-950 dark:bg-white" />
                    </div>
                  </div>
                )}

                {outcome && (
                  <div className="rounded-xl border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#111113] p-4">
                    <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                      <div>
                        <p className="text-xs font-semibold text-zinc-950 dark:text-white">
                          Compressed Archive Ready
                        </p>
                        <p className="mt-0.5 font-mono text-[11px] tabular-readout text-zinc-500 dark:text-zinc-400">
                          {outcome.filename} • {formatBytes(outcome.originalBytes)} →{' '}
                          {formatBytes(outcome.compressedBytes)}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() =>
                          downloadBlob(outcome.bytes, 'application/pdf', outcome.filename)
                        }
                        className="inline-flex h-8 shrink-0 items-center justify-center gap-1.5 rounded-md bg-zinc-950 px-3.5 text-xs font-semibold text-white transition-colors hover:bg-zinc-800 dark:bg-white dark:text-zinc-950 dark:hover:bg-zinc-200"
                      >
                        <Download className="h-3.5 w-3.5" />
                        <span>Download PDF</span>
                      </button>
                    </div>
                  </div>
                )}
              </div>

              <p className="mt-6 font-mono text-[11px] text-zinc-500 dark:text-zinc-400">
                Binary search runs locally across JPEG quality and raster scale • Zero server uploads
              </p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
