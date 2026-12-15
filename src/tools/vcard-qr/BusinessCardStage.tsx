import { useEffect, useRef, useState } from 'react';
import {
  Building2,
  Check,
  Copy,
  Globe,
  Lock,
  Mail,
  MapPin,
  Phone,
  Share2,
} from 'lucide-react';
import { SegmentedControl, type SegmentedOption } from '../../components/ui/StudioControls';
import { getEffectiveErrorLevel, getEffectiveQrColors, renderQrToCanvas } from './qrRenderer';
import type { CardFinish, PdfSheetConfig, QrStyleConfig, VCardContact } from './types';
import { displayUrl, evaluateQrContrast, hasAnyContactData } from './vcard';

export type StageMode = 'card' | 'sheet' | 'raw';

const STAGE_OPTIONS: readonly SegmentedOption<StageMode>[] = [
  { value: 'card', label: 'Card + QR' },
  { value: 'sheet', label: 'Print Sheet' },
  { value: 'raw', label: 'vCard 3.0' },
];

const FINISH_OPTIONS: readonly SegmentedOption<CardFinish>[] = [
  { value: 'light', label: 'Paper' },
  { value: 'dark', label: 'Obsidian' },
];

const PAPER_OPTIONS: readonly SegmentedOption<'a4' | 'letter'>[] = [
  { value: 'a4', label: 'A4' },
  { value: 'letter', label: 'Letter' },
];

const DENSITY_OPTIONS: readonly SegmentedOption<'8' | '10'>[] = [
  { value: '8', label: '8 Cards (2×4)' },
  { value: '10', label: '10 Cards (2×5)' },
];

interface BusinessCardStageProps {
  contact: VCardContact;
  vCardPayload: string;
  qrStyle: QrStyleConfig;
  sheetConfig: PdfSheetConfig;
  isPro: boolean;
  stageMode: StageMode;
  onStageModeChange: (mode: StageMode) => void;
  onSheetConfigChange: (next: PdfSheetConfig) => void;
  onRequestPro: () => void;
  onQrError: (message: string) => void;
}

export default function BusinessCardStage({
  contact,
  vCardPayload,
  qrStyle,
  sheetConfig,
  isPro,
  stageMode,
  onStageModeChange,
  onSheetConfigChange,
  onRequestPro,
  onQrError,
}: BusinessCardStageProps) {
  const cardQrRef = useRef<HTMLCanvasElement | null>(null);
  const stageQrRef = useRef<HTMLCanvasElement | null>(null);
  const [sheetQrPreviewUrl, setSheetQrPreviewUrl] = useState<string>('');
  const [copiedRaw, setCopiedRaw] = useState(false);

  const effectiveColors = getEffectiveQrColors(qrStyle, isPro);
  const effectiveEcc = getEffectiveErrorLevel(qrStyle, isPro);
  const contrast = evaluateQrContrast(effectiveColors.dark, effectiveColors.light);
  const payloadBytes = new TextEncoder().encode(vCardPayload).length;
  const hasContent = hasAnyContactData(contact);

  useEffect(() => {
    let cancelled = false;

    async function renderCanvases() {
      try {
        if (stageMode === 'card') {
          if (cardQrRef.current) {
            await renderQrToCanvas(cardQrRef.current, vCardPayload, qrStyle, 280, isPro);
          }
          if (stageQrRef.current) {
            await renderQrToCanvas(stageQrRef.current, vCardPayload, qrStyle, 440, isPro);
          }
        } else if (stageMode === 'sheet') {
          const tempCanvas = document.createElement('canvas');
          await renderQrToCanvas(tempCanvas, vCardPayload, qrStyle, 240, isPro);
          if (!cancelled) {
            setSheetQrPreviewUrl(tempCanvas.toDataURL('image/png'));
          }
        }
      } catch (err) {
        if (!cancelled) {
          onQrError(err instanceof Error ? err.message : 'Unable to generate QR matrix.');
        }
      }
    }

    renderCanvases();
    return () => {
      cancelled = true;
    };
  }, [vCardPayload, qrStyle, isPro, stageMode, onQrError]);

  async function handleCopyRaw() {
    try {
      await navigator.clipboard.writeText(vCardPayload);
      setCopiedRaw(true);
      window.setTimeout(() => setCopiedRaw(false), 1800);
    } catch {
      onQrError('Clipboard access was denied by the browser.');
    }
  }

  const isDarkCard = sheetConfig.cardFinish === 'dark';
  const displayName = contact.fullName.trim() || 'Your Full Name';
  const roleLine = [contact.jobTitle.trim(), contact.company.trim()].filter(Boolean).join(' • ');

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#111113] px-3 py-2.5">
        <SegmentedControl
          options={STAGE_OPTIONS}
          value={stageMode}
          onChange={onStageModeChange}
          ariaLabel="Stage preview mode"
        />

        <div className="flex flex-wrap items-center gap-2 font-mono text-[11px] tabular-readout text-zinc-500 dark:text-zinc-400">
          <span className="rounded border border-zinc-200/80 dark:border-zinc-800/80 bg-zinc-50 dark:bg-[#09090B] px-2 py-0.5">
            vCard 3.0 • {payloadBytes} B
          </span>
          <span className="rounded border border-zinc-200/80 dark:border-zinc-800/80 bg-zinc-50 dark:bg-[#09090B] px-2 py-0.5">
            ECC {effectiveEcc}
            {isPro && qrStyle.logoDataUrl ? ' (Logo)' : ''}
          </span>
        </div>
      </div>

      <div className="workbench-canvas rounded-xl border border-zinc-200/80 dark:border-zinc-800/80 p-4 sm:p-6">
        {stageMode === 'card' && (
          <div className="flex flex-col gap-6">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <span className="font-mono text-[11px] uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
                  Digital Card Preview
                </span>
                {!hasContent && (
                  <span className="rounded border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#111113] px-1.5 py-0.5 font-mono text-[10px] text-zinc-500 dark:text-zinc-400">
                    Placeholder
                  </span>
                )}
              </div>

              <SegmentedControl
                options={FINISH_OPTIONS}
                value={sheetConfig.cardFinish}
                onChange={(cardFinish) => onSheetConfigChange({ ...sheetConfig, cardFinish })}
                ariaLabel="Card surface finish"
              />
            </div>

            <div className="grid gap-6 xl:grid-cols-[minmax(0,1.45fr)_minmax(240px,0.9fr)] xl:items-center">
              <div
                className={`relative mx-auto w-full max-w-[540px] overflow-hidden rounded-xl border p-5 sm:p-6 shadow-sm transition-colors ${
                  isDarkCard
                    ? 'border-zinc-800 bg-[#09090B] text-zinc-100'
                    : 'border-zinc-300/90 bg-white text-zinc-950'
                }`}
              >
                <div className="flex flex-col gap-5 sm:flex-row sm:items-stretch sm:justify-between">
                  <div className="flex min-w-0 flex-1 flex-col justify-between gap-4">
                    <div>
                      <div className="flex items-center gap-2">
                        <span
                          className={`inline-block h-1.5 w-1.5 rounded-full ${
                            hasContent ? 'bg-emerald-500' : 'bg-zinc-400'
                          }`}
                          aria-hidden="true"
                        />
                        <span
                          className={`font-mono text-[10px] uppercase tracking-widest ${
                            isDarkCard ? 'text-zinc-500' : 'text-zinc-400'
                          }`}
                        >
                          Contact Card • 03
                        </span>
                      </div>

                      <h2
                        className={`mt-2 truncate text-lg font-semibold tracking-tight sm:text-xl ${
                          hasContent
                            ? isDarkCard
                              ? 'text-white'
                              : 'text-zinc-950'
                            : isDarkCard
                              ? 'text-zinc-600'
                              : 'text-zinc-400'
                        }`}
                      >
                        {displayName}
                      </h2>

                      <p
                        className={`mt-0.5 truncate text-xs font-medium ${
                          isDarkCard ? 'text-zinc-400' : 'text-zinc-600'
                        }`}
                      >
                        {roleLine || 'Role & Organization'}
                      </p>
                    </div>

                    <div
                      className={`border-t pt-3 space-y-1.5 text-xs ${
                        isDarkCard ? 'border-zinc-800/90 text-zinc-300' : 'border-zinc-200/80 text-zinc-700'
                      }`}
                    >
                      {contact.phone.trim() && (
                        <div className="flex items-center gap-2 min-w-0">
                          <Phone className="h-3 w-3 shrink-0 opacity-60" />
                          <span className="truncate font-mono text-[11px] tabular-readout">
                            {contact.phone.trim()}
                          </span>
                        </div>
                      )}
                      {contact.email.trim() && (
                        <div className="flex items-center gap-2 min-w-0">
                          <Mail className="h-3 w-3 shrink-0 opacity-60" />
                          <span className="truncate font-mono text-[11px]">
                            {contact.email.trim()}
                          </span>
                        </div>
                      )}
                      {contact.website.trim() && (
                        <div className="flex items-center gap-2 min-w-0">
                          <Globe className="h-3 w-3 shrink-0 opacity-60" />
                          <span className="truncate font-mono text-[11px]">
                            {displayUrl(contact.website)}
                          </span>
                        </div>
                      )}
                      {contact.socialUrl.trim() && (
                        <div className="flex items-center gap-2 min-w-0">
                          <Share2 className="h-3 w-3 shrink-0 opacity-60" />
                          <span className="truncate font-mono text-[11px]">
                            {displayUrl(contact.socialUrl)}
                          </span>
                        </div>
                      )}
                      {contact.address.trim() && (
                        <div className="flex items-center gap-2 min-w-0">
                          <MapPin className="h-3 w-3 shrink-0 opacity-60" />
                          <span className="truncate text-[11px]">{contact.address.trim()}</span>
                        </div>
                      )}
                      {!contact.phone.trim() &&
                        !contact.email.trim() &&
                        !contact.website.trim() &&
                        !contact.socialUrl.trim() &&
                        !contact.address.trim() && (
                          <div className="flex items-center gap-2 opacity-50">
                            <Building2 className="h-3 w-3 shrink-0" />
                            <span className="font-mono text-[11px]">
                              Add phone, email, or links in Inspector
                            </span>
                          </div>
                        )}
                    </div>

                    {contact.bioNote.trim() && (
                      <p
                        className={`line-clamp-2 border-t pt-2 text-[11px] leading-relaxed ${
                          isDarkCard
                            ? 'border-zinc-800/80 text-zinc-400'
                            : 'border-zinc-100 text-zinc-500'
                        }`}
                      >
                        {contact.bioNote.trim()}
                      </p>
                    )}
                  </div>

                  <div className="flex shrink-0 flex-row items-center justify-between gap-3 sm:flex-col sm:justify-center">
                    <div
                      className="rounded-lg border p-2 shadow-2xs"
                      style={{
                        backgroundColor: effectiveColors.light,
                        borderColor: isDarkCard ? 'rgba(63,63,70,0.9)' : 'rgba(228,228,231,0.9)',
                      }}
                    >
                      <canvas
                        ref={cardQrRef}
                        width={280}
                        height={280}
                        aria-label="Digital business card vCard QR preview"
                        className="block h-24 w-24 sm:h-28 sm:w-28"
                      />
                    </div>
                    <span
                      className={`font-mono text-[9px] uppercase tracking-widest ${
                        isDarkCard ? 'text-zinc-500' : 'text-zinc-400'
                      }`}
                    >
                      Scan vCard
                    </span>
                  </div>
                </div>
              </div>

              <div className="mx-auto flex w-full max-w-[280px] flex-col items-center rounded-xl border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#111113] p-4 shadow-xs">
                <div className="mb-2.5 flex w-full items-center justify-between">
                  <span className="font-mono text-[10px] font-semibold uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
                    Live QR Code
                  </span>
                  <span
                    className={`rounded px-1.5 py-0.5 font-mono text-[10px] font-medium ${
                      contrast.level === 'WARN'
                        ? 'bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300'
                        : 'bg-zinc-100 text-zinc-700 dark:bg-zinc-800 dark:text-zinc-200'
                    }`}
                  >
                    {contrast.ratioLabel} • {contrast.level}
                  </span>
                </div>

                <div
                  className="rounded-lg border border-zinc-200/80 dark:border-zinc-800/80 p-3"
                  style={{ backgroundColor: effectiveColors.light }}
                >
                  <canvas
                    ref={stageQrRef}
                    width={440}
                    height={440}
                    aria-label="Scannable vCard 3.0 QR code"
                    className="block h-44 w-44 sm:h-48 sm:w-48"
                  />
                </div>

                <p className="mt-2.5 text-center font-mono text-[10px] text-zinc-500 dark:text-zinc-400">
                  Point any phone camera to import contact offline
                </p>
              </div>
            </div>
          </div>
        )}

        {stageMode === 'sheet' && (
          <div className="flex flex-col gap-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-2">
                <SegmentedControl
                  options={PAPER_OPTIONS}
                  value={sheetConfig.paperSize}
                  onChange={(paperSize) => onSheetConfigChange({ ...sheetConfig, paperSize })}
                  ariaLabel="Paper size"
                />
                <SegmentedControl
                  options={DENSITY_OPTIONS}
                  value={String(sheetConfig.cardsPerSheet) as '8' | '10'}
                  onChange={(val) =>
                    onSheetConfigChange({
                      ...sheetConfig,
                      cardsPerSheet: val === '8' ? 8 : 10,
                    })
                  }
                  ariaLabel="Cards per sheet"
                />
                <button
                  type="button"
                  onClick={() =>
                    onSheetConfigChange({
                      ...sheetConfig,
                      showCutMarks: !sheetConfig.showCutMarks,
                    })
                  }
                  className={`inline-flex h-8 items-center gap-1.5 rounded-lg border px-2.5 text-xs font-medium transition-colors ${
                    sheetConfig.showCutMarks
                      ? 'border-zinc-950 bg-zinc-950 text-white dark:border-white dark:bg-white dark:text-zinc-950'
                      : 'border-zinc-200/80 bg-white text-zinc-700 dark:border-zinc-800/80 dark:bg-[#111113] dark:text-zinc-300'
                  }`}
                >
                  Cut Marks
                </button>
              </div>

              {!isPro && (
                <button
                  type="button"
                  onClick={onRequestPro}
                  className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#111113] px-2.5 text-xs font-medium text-zinc-700 hover:border-zinc-400 dark:text-zinc-300"
                >
                  <Lock className="h-3 w-3" />
                  <span>Unlock PDF Export</span>
                </button>
              )}
            </div>

            <div className="mx-auto w-full max-w-[640px] rounded-lg border border-zinc-300/80 dark:border-zinc-700/80 bg-white p-4 sm:p-6 text-zinc-950 shadow-sm">
              <div className="mb-3 flex items-center justify-between font-mono text-[10px] text-zinc-400">
                <span>
                  {sheetConfig.paperSize.toUpperCase()} SHEET • {sheetConfig.cardsPerSheet} CARDS
                </span>
                <span>{sheetConfig.showCutMarks ? 'CROP MARKS ON' : 'NO CROP MARKS'}</span>
              </div>

              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                {Array.from({ length: sheetConfig.cardsPerSheet }).map((_, idx) => (
                  <div
                    key={idx}
                    className={`relative flex items-center justify-between gap-2 border p-2.5 ${
                      isDarkCard
                        ? 'border-zinc-800 bg-[#09090B] text-zinc-100'
                        : 'border-zinc-300 bg-white text-zinc-950'
                    } ${sheetConfig.showCutMarks ? 'outline-1 outline-dashed outline-zinc-300 dark:outline-zinc-600 outline-offset-2' : ''}`}
                  >
                    <div className="min-w-0 flex-1 space-y-0.5">
                      <p className="truncate text-[11px] font-semibold">{displayName}</p>
                      <p
                        className={`truncate text-[9px] ${
                          isDarkCard ? 'text-zinc-400' : 'text-zinc-500'
                        }`}
                      >
                        {roleLine || 'Title • Company'}
                      </p>
                      <div
                        className={`my-1 border-t ${
                          isDarkCard ? 'border-zinc-800' : 'border-zinc-200'
                        }`}
                      />
                      {contact.phone.trim() && (
                        <p className="truncate font-mono text-[8.5px]">{contact.phone.trim()}</p>
                      )}
                      {contact.email.trim() && (
                        <p className="truncate font-mono text-[8.5px]">{contact.email.trim()}</p>
                      )}
                      {contact.website.trim() && (
                        <p className="truncate font-mono text-[8.5px]">
                          {displayUrl(contact.website)}
                        </p>
                      )}
                    </div>

                    {sheetQrPreviewUrl && (
                      <div className="shrink-0 rounded-xs bg-white p-0.5">
                        <img
                          src={sheetQrPreviewUrl}
                          alt="Card QR miniature"
                          className="h-12 w-12 object-contain"
                        />
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}

        {stageMode === 'raw' && (
          <div className="flex flex-col gap-3">
            <div className="flex items-center justify-between gap-2">
              <span className="font-mono text-[11px] uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
                RFC 2426 vCard 3.0 Payload
              </span>
              <button
                type="button"
                onClick={handleCopyRaw}
                className="inline-flex h-7 items-center gap-1.5 rounded-md border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#111113] px-2.5 text-xs font-medium text-zinc-700 transition-colors hover:border-zinc-300 hover:text-zinc-950 dark:text-zinc-300 dark:hover:border-zinc-700 dark:hover:text-white"
              >
                {copiedRaw ? <Check className="h-3.5 w-3.5 text-emerald-500" /> : <Copy className="h-3.5 w-3.5" />}
                <span>{copiedRaw ? 'Copied' : 'Copy Payload'}</span>
              </button>
            </div>

            <pre className="overflow-x-auto rounded-lg border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#111113] p-4 font-mono text-xs leading-relaxed text-zinc-800 dark:text-zinc-200">
              {vCardPayload}
            </pre>
          </div>
        )}
      </div>
    </div>
  );
}
