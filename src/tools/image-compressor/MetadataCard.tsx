import { ShieldCheck } from 'lucide-react';
import {
  formatAspectRatio,
  formatMegapixels,
  formatMimeLabel,
  type ImageItem,
} from './types';

interface MetadataCardProps {
  item: ImageItem;
  resolvedName: string;
}

export default function MetadataCard({ item, resolvedName }: MetadataCardProps) {
  const { metadata } = item;
  const outputFormatLabel = formatMimeLabel(item.outputFormat);
  const dimensionsChanged =
    item.originalWidth !== item.width || item.originalHeight !== item.height;

  const qualityReadout =
    item.outputFormat === 'image/png'
      ? item.appliedPngColors === 0
        ? 'Lossless PNG'
        : `${item.appliedPngColors}-color UPNG`
      : `Q ${Math.round(item.appliedQuality * 100)}%`;

  const headerDetails: string[] = [];
  if (metadata.orientation !== null) {
    headerDetails.push(`Orientation ${metadata.orientation}`);
  }
  if (metadata.camera) {
    headerDetails.push(metadata.camera);
  }
  if (metadata.detectedTags.length > 0) {
    headerDetails.push(metadata.detectedTags.join(', '));
  }

  return (
    <section
      aria-label="Image metadata and dimensions summary"
      className="rounded-xl border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#111113] p-3.5"
    >
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-zinc-200/80 dark:border-zinc-800/80 pb-2.5">
        <div className="flex items-center gap-2 min-w-0">
          <span className="font-mono text-[11px] font-semibold uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
            Metadata & Geometry
          </span>
          <span className="truncate rounded border border-zinc-200/80 dark:border-zinc-800/80 bg-zinc-50 dark:bg-[#09090B] px-1.5 py-0.5 font-mono text-[10px] text-zinc-600 dark:text-zinc-400">
            {resolvedName}
          </span>
        </div>

        <span className="inline-flex items-center gap-1.5 rounded border border-emerald-500/30 bg-emerald-500/10 px-2 py-0.5 font-mono text-[10px] font-medium text-emerald-700 dark:text-emerald-400">
          <ShieldCheck className="h-3 w-3 shrink-0" />
          <span>Metadata stripped on export</span>
        </span>
      </div>

      <div className="mt-3 grid grid-cols-2 gap-2.5 sm:grid-cols-3 xl:grid-cols-6">
        <div className="rounded-lg border border-zinc-200/70 dark:border-zinc-800/70 bg-zinc-50/70 dark:bg-[#09090B] px-2.5 py-2">
          <p className="font-mono text-[10px] uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
            Original W×H
          </p>
          <p className="mt-0.5 font-mono text-xs font-semibold tabular-nums text-zinc-950 dark:text-zinc-100">
            {item.originalWidth} × {item.originalHeight}
          </p>
        </div>

        <div className="rounded-lg border border-zinc-200/70 dark:border-zinc-800/70 bg-zinc-50/70 dark:bg-[#09090B] px-2.5 py-2">
          <p className="font-mono text-[10px] uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
            Output W×H
          </p>
          <p className="mt-0.5 font-mono text-xs font-semibold tabular-nums text-zinc-950 dark:text-zinc-100">
            {item.width} × {item.height}
            {dimensionsChanged && (
              <span className="ml-1 text-[10px] font-normal text-zinc-500 dark:text-zinc-400">
                scaled
              </span>
            )}
          </p>
        </div>

        <div className="rounded-lg border border-zinc-200/70 dark:border-zinc-800/70 bg-zinc-50/70 dark:bg-[#09090B] px-2.5 py-2">
          <p className="font-mono text-[10px] uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
            Megapixels
          </p>
          <p className="mt-0.5 font-mono text-xs font-semibold tabular-nums text-zinc-950 dark:text-zinc-100">
            {formatMegapixels(item.width, item.height)}
          </p>
        </div>

        <div className="rounded-lg border border-zinc-200/70 dark:border-zinc-800/70 bg-zinc-50/70 dark:bg-[#09090B] px-2.5 py-2">
          <p className="font-mono text-[10px] uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
            Aspect Ratio
          </p>
          <p className="mt-0.5 font-mono text-xs font-semibold tabular-nums text-zinc-950 dark:text-zinc-100">
            {formatAspectRatio(item.width, item.height)}
          </p>
        </div>

        <div className="rounded-lg border border-zinc-200/70 dark:border-zinc-800/70 bg-zinc-50/70 dark:bg-[#09090B] px-2.5 py-2">
          <p className="font-mono text-[10px] uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
            Format
          </p>
          <p className="mt-0.5 font-mono text-xs font-semibold tabular-nums text-zinc-950 dark:text-zinc-100">
            {metadata.container} → {outputFormatLabel}
          </p>
        </div>

        <div className="rounded-lg border border-zinc-200/70 dark:border-zinc-800/70 bg-zinc-50/70 dark:bg-[#09090B] px-2.5 py-2">
          <p className="font-mono text-[10px] uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
            Encoding
          </p>
          <p className="mt-0.5 font-mono text-xs font-semibold tabular-nums text-zinc-950 dark:text-zinc-100">
            {qualityReadout}
          </p>
        </div>
      </div>

      <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-zinc-200/70 dark:border-zinc-800/70 bg-zinc-50/50 dark:bg-[#09090B] px-3 py-1.5 font-mono text-[11px] text-zinc-600 dark:text-zinc-400">
        <div className="flex flex-wrap items-center gap-2">
          <span className="font-semibold text-zinc-900 dark:text-zinc-200">
            Header Scan:
          </span>
          {metadata.hasExif || metadata.hasIccProfile || metadata.hasTextChunks ? (
            <span>
              {headerDetails.join(' • ')}
              {metadata.hasGps ? ' (GPS scrubbed)' : ''}
            </span>
          ) : (
            <span>
              No EXIF/XMP headers detected{metadata.colorDepth ? ` • ${metadata.colorDepth}` : ''}
            </span>
          )}
        </div>
        {item.iterations > 1 && (
          <span className="tabular-nums text-zinc-500 dark:text-zinc-400">
            Binary search: {item.iterations} passes
          </span>
        )}
      </div>
    </section>
  );
}
