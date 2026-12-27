import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ChangeEvent,
} from 'react';
import {
  AlertCircle,
  Download,
  FileCode2,
  FileImage,
  FileSpreadsheet,
  ImagePlus,
  Lock,
  Printer,
  RotateCcw,
  Sparkles,
  Trash2,
  UserCheck,
  X,
} from 'lucide-react';
import { InspectorSection, SliderField } from '../../components/ui/StudioControls';
import { getProStatus, openProModal } from '../../lib/license';
import BusinessCardStage, { type StageMode } from './BusinessCardStage';
import {
  generateQrPngBlob,
  generateQrSvgString,
  processUploadedLogoFile,
  triggerBlobDownload,
} from './qrRenderer';
import {
  createDefaultPdfSheetConfig,
  createDefaultQrStyle,
  createEmptyContact,
  createSampleContact,
  normalizeContact,
  type PdfSheetConfig,
  type QrErrorLevel,
  type QrStyleConfig,
  type VCardContact,
} from './types';
import {
  buildVCard30,
  displayUrl,
  evaluateQrContrast,
  normalizeHexColor,
  slugifyContactFilename,
} from './vcard';

const DRAFT_STORAGE_KEY = 'localkit_vcard_qr_draft_v1';

interface ColorPreset {
  label: string;
  fg: string;
  bg: string;
}

const QR_COLOR_PRESETS: readonly ColorPreset[] = [
  { label: 'Obsidian', fg: '#09090b', bg: '#ffffff' },
  { label: 'Cobalt', fg: '#1e3a8a', bg: '#ffffff' },
  { label: 'Forest', fg: '#14532d', bg: '#f8fafc' },
  { label: 'Burgundy', fg: '#881337', bg: '#fff1f2' },
  { label: 'Slate', fg: '#334155', bg: '#f4f4f5' },
];

const ERROR_LEVELS: readonly { value: QrErrorLevel; label: string }[] = [
  { value: 'M', label: 'M (15%)' },
  { value: 'Q', label: 'Q (25%)' },
  { value: 'H', label: 'H (30%)' },
];

export default function VCardQrWorkbench() {
  const [isPro, setIsPro] = useState(false);
  const [contact, setContact] = useState<VCardContact>(createEmptyContact);
  const [qrStyle, setQrStyle] = useState<QrStyleConfig>(createDefaultQrStyle);
  const [sheetConfig, setSheetConfig] = useState<PdfSheetConfig>(createDefaultPdfSheetConfig);
  const [stageMode, setStageMode] = useState<StageMode>('card');
  const [hydrated, setHydrated] = useState(false);
  const [busyAction, setBusyAction] = useState<string>('');
  const [errorMessage, setErrorMessage] = useState<string>('');
  const [statusMessage, setStatusMessage] = useState<string>('');
  const [printQrUrl, setPrintQrUrl] = useState<string>('');
  const logoInputRef = useRef<HTMLInputElement | null>(null);

  const flashStatus = useCallback((message: string) => {
    setStatusMessage(message);
    window.setTimeout(() => {
      setStatusMessage((prev) => (prev === message ? '' : prev));
    }, 3600);
  }, []);

  useEffect(() => {
    setIsPro(getProStatus().isPro);
    try {
      const raw = localStorage.getItem(DRAFT_STORAGE_KEY);
      if (raw) {
        const rawParsed: unknown = JSON.parse(raw);
        if (
          rawParsed &&
          typeof rawParsed === 'object' &&
          !Array.isArray(rawParsed) &&
          'contact' in rawParsed &&
          (rawParsed as { contact?: unknown }).contact
        ) {
          setContact(normalizeContact((rawParsed as { contact?: unknown }).contact));
        }
      }
    } catch {}
    setHydrated(true);

    const onProChanged = () => {
      setIsPro(getProStatus().isPro);
    };
    window.addEventListener('pro-status-changed', onProChanged);
    return () => window.removeEventListener('pro-status-changed', onProChanged);
  }, []);

  useEffect(() => {
    if (!hydrated) return;
    const timer = window.setTimeout(() => {
      try {
        localStorage.setItem(DRAFT_STORAGE_KEY, JSON.stringify({ contact }));
      } catch {}
    }, 200);
    return () => window.clearTimeout(timer);
  }, [contact, hydrated]);

  const vCardPayload = useMemo(() => buildVCard30(contact), [contact]);
  const contrast = useMemo(
    () =>
      evaluateQrContrast(
        isPro ? qrStyle.fgColor : '#09090b',
        isPro ? qrStyle.bgColor : '#ffffff'
      ),
    [qrStyle.fgColor, qrStyle.bgColor, isPro]
  );

  function updateField<K extends keyof VCardContact>(field: K, value: VCardContact[K]) {
    setContact((prev) => ({ ...prev, [field]: value }));
  }

  function handleLoadSample() {
    setContact(createSampleContact());
    setErrorMessage('');
    flashStatus('Loaded sample contact.');
  }

  function handleClearContact() {
    setContact(createEmptyContact());
    setErrorMessage('');
    flashStatus('Cleared contact fields.');
  }

  function requirePro(): boolean {
    if (isPro) return true;
    openProModal();
    return false;
  }

  async function handleLogoSelected(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    if (!requirePro()) return;

    setErrorMessage('');
    try {
      const dataUrl = await processUploadedLogoFile(file);
      setQrStyle((prev) => ({
        ...prev,
        logoDataUrl: dataUrl,
        logoName: file.name,
      }));
      flashStatus(`Applied center logo (${file.name}) with ECC H.`);
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Unable to process uploaded logo.');
    }
  }

  function handleDownloadVcf() {
    setErrorMessage('');
    try {
      const bytes = new TextEncoder().encode(vCardPayload);
      const blob = new Blob([new Uint8Array(bytes)], { type: 'text/vcard;charset=utf-8' });
      const filename = `${slugifyContactFilename(contact)}.vcf`;
      triggerBlobDownload(blob, filename);
      flashStatus(`Downloaded ${filename}`);
    } catch {
      setErrorMessage('Failed to generate .vcf contact file.');
    }
  }

  async function handleDownloadPng() {
    setErrorMessage('');
    setBusyAction('png');
    try {
      const blob = await generateQrPngBlob(vCardPayload, qrStyle, isPro, 1024);
      const filename = `${slugifyContactFilename(contact)}-qr.png`;
      triggerBlobDownload(blob, filename);
      flashStatus(`Downloaded ${filename} (1024×1024 PNG)`);
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Failed to export QR PNG.');
    } finally {
      setBusyAction('');
    }
  }

  async function handleDownloadSvg() {
    setErrorMessage('');
    setBusyAction('svg');
    try {
      const svgString = await generateQrSvgString(vCardPayload, qrStyle, isPro);
      const bytes = new TextEncoder().encode(svgString);
      const blob = new Blob([new Uint8Array(bytes)], { type: 'image/svg+xml;charset=utf-8' });
      const filename = `${slugifyContactFilename(contact)}-qr.svg`;
      triggerBlobDownload(blob, filename);
      flashStatus(`Downloaded ${filename}`);
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Failed to export QR SVG.');
    } finally {
      setBusyAction('');
    }
  }

  async function handleDownloadPdfSheet() {
    if (!requirePro()) return;
    setErrorMessage('');
    setBusyAction('pdf');
    try {
      const { generateContactCardSheetPdfBlob } = await import('./pdfSheet');
      const blob = await generateContactCardSheetPdfBlob(contact, qrStyle, sheetConfig, isPro);
      const filename = `${slugifyContactFilename(contact)}-cards-${sheetConfig.paperSize}.pdf`;
      triggerBlobDownload(blob, filename);
      flashStatus(`Downloaded ${sheetConfig.cardsPerSheet}-card ${sheetConfig.paperSize.toUpperCase()} PDF sheet.`);
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Failed to generate multi-card PDF sheet.');
    } finally {
      setBusyAction('');
    }
  }

  async function handlePrintSheet() {
    if (!requirePro()) return;
    setErrorMessage('');
    setBusyAction('print');
    try {
      const pngBlob = await generateQrPngBlob(vCardPayload, qrStyle, isPro, 512);
      const objectUrl = URL.createObjectURL(pngBlob);
      setPrintQrUrl(objectUrl);
      window.setTimeout(() => {
        window.print();
        window.setTimeout(() => {
          URL.revokeObjectURL(objectUrl);
          setPrintQrUrl('');
        }, 1200);
      }, 120);
    } catch {
      setErrorMessage('Failed to prepare print sheet.');
    } finally {
      setBusyAction('');
    }
  }

  const displayName = contact.fullName.trim() || 'LocalKit Contact';
  const roleLine = [contact.jobTitle.trim(), contact.company.trim()].filter(Boolean).join(' • ');

  return (
    <>
      <div className="no-print space-y-3">
        {errorMessage && (
          <div
            role="alert"
            className="flex items-center justify-between gap-3 rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs text-red-800 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-200"
          >
            <div className="flex items-center gap-2">
              <AlertCircle className="h-4 w-4 shrink-0" />
              <span>{errorMessage}</span>
            </div>
            <button
              type="button"
              onClick={() => setErrorMessage('')}
              aria-label="Dismiss error"
              className="rounded p-0.5 hover:bg-red-100 dark:hover:bg-red-900/50"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        )}

        <div className="grid gap-4 lg:grid-cols-[390px_minmax(0,1fr)] xl:grid-cols-[410px_minmax(0,1fr)] lg:items-start">
          <aside className="rounded-xl border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#111113] overflow-hidden">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-zinc-200/80 dark:border-zinc-800/80 bg-zinc-50/70 dark:bg-[#09090B]/60 px-4 py-2.5">
              <span className="font-mono text-[11px] font-semibold uppercase tracking-wider text-zinc-600 dark:text-zinc-300">
                Contact Inspector
              </span>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={handleLoadSample}
                  className="inline-flex h-7 items-center gap-1.5 rounded-md bg-zinc-950 px-2.5 text-xs font-medium text-white transition-colors hover:bg-zinc-800 dark:bg-white dark:text-zinc-950 dark:hover:bg-zinc-200"
                >
                  <Sparkles className="h-3 w-3" />
                  <span>Load Sample Contact</span>
                </button>
                <button
                  type="button"
                  onClick={handleClearContact}
                  title="Clear all fields"
                  aria-label="Clear all fields"
                  className="inline-flex h-7 w-7 items-center justify-center rounded-md border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#111113] text-zinc-500 transition-colors hover:border-zinc-300 hover:text-zinc-950 dark:text-zinc-400 dark:hover:border-zinc-700 dark:hover:text-white"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>

            <InspectorSection title="Identity & Role" defaultOpen={true}>
              <div className="space-y-2.5">
                <div>
                  <label
                    htmlFor="vcard-full-name"
                    className="mb-1 block text-xs font-medium text-zinc-700 dark:text-zinc-300"
                  >
                    Full Name
                  </label>
                  <input
                    id="vcard-full-name"
                    type="text"
                    value={contact.fullName}
                    onChange={(e) => updateField('fullName', e.target.value)}
                    placeholder="Elena Vance"
                    className="h-8 w-full rounded-md border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#09090B] px-2.5 text-xs text-zinc-950 dark:text-zinc-100 placeholder:text-zinc-400 focus:border-zinc-400 dark:focus:border-zinc-600 focus:outline-none"
                  />
                </div>

                <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                  <div>
                    <label
                      htmlFor="vcard-job-title"
                      className="mb-1 block text-xs font-medium text-zinc-700 dark:text-zinc-300"
                    >
                      Job Title
                    </label>
                    <input
                      id="vcard-job-title"
                      type="text"
                      value={contact.jobTitle}
                      onChange={(e) => updateField('jobTitle', e.target.value)}
                      placeholder="Principal Designer"
                      className="h-8 w-full rounded-md border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#09090B] px-2.5 text-xs text-zinc-950 dark:text-zinc-100 placeholder:text-zinc-400 focus:border-zinc-400 dark:focus:border-zinc-600 focus:outline-none"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="vcard-company"
                      className="mb-1 block text-xs font-medium text-zinc-700 dark:text-zinc-300"
                    >
                      Company
                    </label>
                    <input
                      id="vcard-company"
                      type="text"
                      value={contact.company}
                      onChange={(e) => updateField('company', e.target.value)}
                      placeholder="Atelier Nord"
                      className="h-8 w-full rounded-md border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#09090B] px-2.5 text-xs text-zinc-950 dark:text-zinc-100 placeholder:text-zinc-400 focus:border-zinc-400 dark:focus:border-zinc-600 focus:outline-none"
                    />
                  </div>
                </div>
              </div>
            </InspectorSection>

            <InspectorSection title="Direct Contact" defaultOpen={true}>
              <div className="space-y-2.5">
                <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                  <div>
                    <label
                      htmlFor="vcard-phone"
                      className="mb-1 block text-xs font-medium text-zinc-700 dark:text-zinc-300"
                    >
                      Phone
                    </label>
                    <input
                      id="vcard-phone"
                      type="tel"
                      value={contact.phone}
                      onChange={(e) => updateField('phone', e.target.value)}
                      placeholder="+41 44 580 24 90"
                      className="h-8 w-full rounded-md border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#09090B] px-2.5 font-mono text-xs text-zinc-950 dark:text-zinc-100 placeholder:text-zinc-400 focus:border-zinc-400 dark:focus:border-zinc-600 focus:outline-none"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="vcard-email"
                      className="mb-1 block text-xs font-medium text-zinc-700 dark:text-zinc-300"
                    >
                      Email
                    </label>
                    <input
                      id="vcard-email"
                      type="email"
                      value={contact.email}
                      onChange={(e) => updateField('email', e.target.value)}
                      placeholder="elena@ateliernord.ch"
                      className="h-8 w-full rounded-md border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#09090B] px-2.5 font-mono text-xs text-zinc-950 dark:text-zinc-100 placeholder:text-zinc-400 focus:border-zinc-400 dark:focus:border-zinc-600 focus:outline-none"
                    />
                  </div>
                </div>

                <div>
                  <label
                    htmlFor="vcard-website"
                    className="mb-1 block text-xs font-medium text-zinc-700 dark:text-zinc-300"
                  >
                    Website
                  </label>
                  <input
                    id="vcard-website"
                    type="url"
                    value={contact.website}
                    onChange={(e) => updateField('website', e.target.value)}
                    placeholder="https://ateliernord.ch"
                    className="h-8 w-full rounded-md border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#09090B] px-2.5 font-mono text-xs text-zinc-950 dark:text-zinc-100 placeholder:text-zinc-400 focus:border-zinc-400 dark:focus:border-zinc-600 focus:outline-none"
                  />
                </div>

                <div>
                  <label
                    htmlFor="vcard-social"
                    className="mb-1 block text-xs font-medium text-zinc-700 dark:text-zinc-300"
                  >
                    LinkedIn / GitHub URL
                  </label>
                  <input
                    id="vcard-social"
                    type="url"
                    value={contact.socialUrl}
                    onChange={(e) => updateField('socialUrl', e.target.value)}
                    placeholder="https://github.com/elenavance"
                    className="h-8 w-full rounded-md border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#09090B] px-2.5 font-mono text-xs text-zinc-950 dark:text-zinc-100 placeholder:text-zinc-400 focus:border-zinc-400 dark:focus:border-zinc-600 focus:outline-none"
                  />
                </div>

                <div>
                  <label
                    htmlFor="vcard-address"
                    className="mb-1 block text-xs font-medium text-zinc-700 dark:text-zinc-300"
                  >
                    City / Address
                  </label>
                  <input
                    id="vcard-address"
                    type="text"
                    value={contact.address}
                    onChange={(e) => updateField('address', e.target.value)}
                    placeholder="Talstrasse 82, 8001 Zurich"
                    className="h-8 w-full rounded-md border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#09090B] px-2.5 text-xs text-zinc-950 dark:text-zinc-100 placeholder:text-zinc-400 focus:border-zinc-400 dark:focus:border-zinc-600 focus:outline-none"
                  />
                </div>
              </div>
            </InspectorSection>

            <InspectorSection title="Bio Note" defaultOpen={true}>
              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <label
                    htmlFor="vcard-bio"
                    className="text-xs font-medium text-zinc-700 dark:text-zinc-300"
                  >
                    Note
                  </label>
                  <span className="font-mono text-[10px] tabular-readout text-zinc-400">
                    {contact.bioNote.length}/180
                  </span>
                </div>
                <textarea
                  id="vcard-bio"
                  rows={2}
                  maxLength={180}
                  value={contact.bioNote}
                  onChange={(e) => updateField('bioNote', e.target.value)}
                  placeholder="Short intro or meeting context encoded in vCard NOTE..."
                  className="w-full resize-none rounded-md border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#09090B] px-2.5 py-1.5 text-xs leading-relaxed text-zinc-950 dark:text-zinc-100 placeholder:text-zinc-400 focus:border-zinc-400 dark:focus:border-zinc-600 focus:outline-none"
                />
              </div>
            </InspectorSection>

            <InspectorSection
              title="QR Styling & Logo"
              badge={isPro ? 'PRO ACTIVE' : 'PRO'}
              defaultOpen={true}
            >
              <div className="space-y-3.5">
                {!isPro && (
                  <button
                    type="button"
                    onClick={openProModal}
                    className="flex w-full items-center justify-between gap-2 rounded-lg border border-zinc-200/80 dark:border-zinc-800/80 bg-zinc-50 dark:bg-[#09090B] px-3 py-2 text-left transition-colors hover:border-zinc-300 dark:hover:border-zinc-700"
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <Lock className="h-3.5 w-3.5 shrink-0 text-zinc-500" />
                      <span className="truncate text-xs font-medium text-zinc-700 dark:text-zinc-300">
                        Unlock custom QR colors, center logo &amp; PDF sheet
                      </span>
                    </div>
                    <span className="shrink-0 rounded bg-zinc-950 px-2 py-0.5 font-mono text-[10px] font-medium text-white dark:bg-white dark:text-zinc-950">
                      Upgrade
                    </span>
                  </button>
                )}

                <div>
                  <div className="mb-1.5 flex items-center justify-between">
                    <span className="text-xs font-medium text-zinc-700 dark:text-zinc-300">
                      Color Palette
                    </span>
                    <span
                      className={`rounded px-1.5 py-0.5 font-mono text-[10px] font-medium ${
                        contrast.level === 'WARN'
                          ? 'bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300'
                          : 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300'
                      }`}
                    >
                      WCAG {contrast.ratioLabel} • {contrast.level}
                    </span>
                  </div>

                  <div className="mb-2 flex flex-wrap gap-1.5">
                    {QR_COLOR_PRESETS.map((preset) => {
                      const active =
                        isPro &&
                        qrStyle.fgColor.toLowerCase() === preset.fg &&
                        qrStyle.bgColor.toLowerCase() === preset.bg;
                      return (
                        <button
                          key={preset.label}
                          type="button"
                          onClick={() => {
                            if (!requirePro()) return;
                            setQrStyle((prev) => ({
                              ...prev,
                              fgColor: preset.fg,
                              bgColor: preset.bg,
                            }));
                          }}
                          className={`inline-flex items-center gap-1.5 rounded-md border px-2 py-1 text-[11px] font-medium transition-colors ${
                            active
                              ? 'border-zinc-950 bg-zinc-950 text-white dark:border-white dark:bg-white dark:text-zinc-950'
                              : 'border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#09090B] text-zinc-700 dark:text-zinc-300 hover:border-zinc-300'
                          }`}
                        >
                          <span
                            className="h-2.5 w-2.5 rounded-full border border-zinc-300 dark:border-zinc-700"
                            style={{ backgroundColor: preset.fg }}
                            aria-hidden="true"
                          />
                          <span>{preset.label}</span>
                        </button>
                      );
                    })}
                  </div>

                  <div className="grid grid-cols-2 gap-2">
                    <div className="space-y-1">
                      <label
                        htmlFor="qr-fg-hex"
                        className="block font-mono text-[10px] uppercase tracking-wider text-zinc-500 dark:text-zinc-400"
                      >
                        Foreground
                      </label>
                      <div className="flex items-center gap-1.5 rounded-md border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#09090B] px-1.5 py-1">
                        <input
                          type="color"
                          aria-label="QR foreground color picker"
                          value={normalizeHexColor(qrStyle.fgColor, '#09090b')}
                          onClick={(e) => {
                            if (!isPro) {
                              e.preventDefault();
                              openProModal();
                            }
                          }}
                          onChange={(e) => {
                            if (!requirePro()) return;
                            setQrStyle((prev) => ({ ...prev, fgColor: e.target.value }));
                          }}
                          className="h-5 w-5 shrink-0 cursor-pointer rounded border-0 bg-transparent p-0"
                        />
                        <input
                          id="qr-fg-hex"
                          type="text"
                          value={qrStyle.fgColor}
                          onFocus={() => {
                            if (!isPro) openProModal();
                          }}
                          onChange={(e) => {
                            if (!requirePro()) return;
                            setQrStyle((prev) => ({ ...prev, fgColor: e.target.value }));
                          }}
                          className="w-full bg-transparent font-mono text-xs text-zinc-900 dark:text-zinc-100 focus:outline-none"
                        />
                      </div>
                    </div>

                    <div className="space-y-1">
                      <label
                        htmlFor="qr-bg-hex"
                        className="block font-mono text-[10px] uppercase tracking-wider text-zinc-500 dark:text-zinc-400"
                      >
                        Background
                      </label>
                      <div className="flex items-center gap-1.5 rounded-md border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#09090B] px-1.5 py-1">
                        <input
                          type="color"
                          aria-label="QR background color picker"
                          value={normalizeHexColor(qrStyle.bgColor, '#ffffff')}
                          onClick={(e) => {
                            if (!isPro) {
                              e.preventDefault();
                              openProModal();
                            }
                          }}
                          onChange={(e) => {
                            if (!requirePro()) return;
                            setQrStyle((prev) => ({ ...prev, bgColor: e.target.value }));
                          }}
                          className="h-5 w-5 shrink-0 cursor-pointer rounded border-0 bg-transparent p-0"
                        />
                        <input
                          id="qr-bg-hex"
                          type="text"
                          value={qrStyle.bgColor}
                          onFocus={() => {
                            if (!isPro) openProModal();
                          }}
                          onChange={(e) => {
                            if (!requirePro()) return;
                            setQrStyle((prev) => ({ ...prev, bgColor: e.target.value }));
                          }}
                          className="w-full bg-transparent font-mono text-xs text-zinc-900 dark:text-zinc-100 focus:outline-none"
                        />
                      </div>
                    </div>
                  </div>

                  <p className="mt-1.5 text-[11px] text-zinc-500 dark:text-zinc-400">
                    {contrast.summary}
                  </p>
                </div>

                <div className="border-t border-zinc-200/80 dark:border-zinc-800/80 pt-3">
                  <div className="mb-1.5 flex items-center justify-between">
                    <span className="text-xs font-medium text-zinc-700 dark:text-zinc-300">
                      Error Correction
                    </span>
                    <span className="font-mono text-[10px] text-zinc-400">
                      {isPro && qrStyle.logoDataUrl ? 'Auto H for Logo' : 'Redundancy'}
                    </span>
                  </div>
                  <div className="grid grid-cols-3 gap-1.5">
                    {ERROR_LEVELS.map((level) => {
                      const active =
                        (isPro && qrStyle.logoDataUrl ? 'H' : qrStyle.errorCorrection) ===
                        level.value;
                      return (
                        <button
                          key={level.value}
                          type="button"
                          disabled={Boolean(isPro && qrStyle.logoDataUrl)}
                          onClick={() =>
                            setQrStyle((prev) => ({ ...prev, errorCorrection: level.value }))
                          }
                          className={`h-7 rounded-md border font-mono text-[11px] transition-colors disabled:opacity-60 ${
                            active
                              ? 'border-zinc-950 bg-zinc-950 text-white dark:border-white dark:bg-white dark:text-zinc-950'
                              : 'border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#09090B] text-zinc-600 dark:text-zinc-400'
                          }`}
                        >
                          {level.label}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="border-t border-zinc-200/80 dark:border-zinc-800/80 pt-3 space-y-2.5">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-medium text-zinc-700 dark:text-zinc-300">
                      Center Logo Overlay
                    </span>
                    {!isPro && (
                      <span className="inline-flex items-center gap-1 rounded border border-zinc-200/80 dark:border-zinc-800/80 px-1.5 py-0.5 font-mono text-[10px] text-zinc-500">
                        <Lock className="h-2.5 w-2.5" />
                        PRO
                      </span>
                    )}
                  </div>

                  <input
                    ref={logoInputRef}
                    type="file"
                    accept="image/png,image/jpeg,image/webp,image/svg+xml"
                    onChange={handleLogoSelected}
                    className="hidden"
                  />

                  {qrStyle.logoDataUrl && isPro ? (
                    <div className="space-y-2.5 rounded-lg border border-zinc-200/80 dark:border-zinc-800/80 bg-zinc-50 dark:bg-[#09090B] p-2.5">
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2 min-w-0">
                          <img
                            src={qrStyle.logoDataUrl}
                            alt="Uploaded QR center logo"
                            className="h-8 w-8 rounded border border-zinc-200/80 dark:border-zinc-800/80 bg-white object-contain p-0.5"
                          />
                          <span className="truncate font-mono text-[11px] text-zinc-700 dark:text-zinc-300">
                            {qrStyle.logoName || 'center-logo.png'}
                          </span>
                        </div>
                        <button
                          type="button"
                          onClick={() =>
                            setQrStyle((prev) => ({
                              ...prev,
                              logoDataUrl: null,
                              logoName: '',
                            }))
                          }
                          aria-label="Remove center logo"
                          className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-md border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#111113] text-zinc-500 hover:text-red-600"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>

                      <SliderField
                        label="Logo Size"
                        min={16}
                        max={26}
                        step={1}
                        unit="%"
                        value={Math.round(qrStyle.logoScale * 100)}
                        onChange={(val) =>
                          setQrStyle((prev) => ({ ...prev, logoScale: val / 100 }))
                        }
                      />
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => {
                        if (!requirePro()) return;
                        logoInputRef.current?.click();
                      }}
                      className="flex h-9 w-full items-center justify-center gap-2 rounded-md border border-dashed border-zinc-300 dark:border-zinc-700 bg-zinc-50/70 dark:bg-[#09090B] px-3 text-xs font-medium text-zinc-700 transition-colors hover:border-zinc-400 hover:text-zinc-950 dark:text-zinc-300 dark:hover:border-zinc-500 dark:hover:text-white"
                    >
                      <ImagePlus className="h-3.5 w-3.5" />
                      <span>Upload Center Logo (PNG / SVG)</span>
                    </button>
                  )}
                </div>
              </div>
            </InspectorSection>
          </aside>

          <section className="flex min-w-0 flex-col gap-3">
            <BusinessCardStage
              contact={contact}
              vCardPayload={vCardPayload}
              qrStyle={qrStyle}
              sheetConfig={sheetConfig}
              isPro={isPro}
              stageMode={stageMode}
              onStageModeChange={setStageMode}
              onSheetConfigChange={setSheetConfig}
              onRequestPro={openProModal}
              onQrError={setErrorMessage}
            />

            <div className="rounded-xl border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#111113] p-4">
              <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={handleDownloadVcf}
                    className="inline-flex h-8 items-center gap-1.5 rounded-md bg-zinc-950 px-3 text-xs font-medium text-white transition-colors hover:bg-zinc-800 dark:bg-white dark:text-zinc-950 dark:hover:bg-zinc-200"
                  >
                    <UserCheck className="h-3.5 w-3.5" />
                    <span>Download .vcf</span>
                  </button>

                  <button
                    type="button"
                    disabled={busyAction === 'png'}
                    onClick={handleDownloadPng}
                    className="inline-flex h-8 items-center gap-1.5 rounded-md border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#09090B] px-3 text-xs font-medium text-zinc-800 transition-colors hover:border-zinc-300 hover:text-zinc-950 dark:text-zinc-200 dark:hover:border-zinc-700 dark:hover:text-white disabled:opacity-50"
                  >
                    <FileImage className="h-3.5 w-3.5" />
                    <span>{busyAction === 'png' ? 'Rendering...' : 'Download QR PNG'}</span>
                  </button>

                  <button
                    type="button"
                    disabled={busyAction === 'svg'}
                    onClick={handleDownloadSvg}
                    className="inline-flex h-8 items-center gap-1.5 rounded-md border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#09090B] px-3 text-xs font-medium text-zinc-800 transition-colors hover:border-zinc-300 hover:text-zinc-950 dark:text-zinc-200 dark:hover:border-zinc-700 dark:hover:text-white disabled:opacity-50"
                  >
                    <FileCode2 className="h-3.5 w-3.5" />
                    <span>{busyAction === 'svg' ? 'Rendering...' : 'Download QR SVG'}</span>
                  </button>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    disabled={busyAction === 'pdf'}
                    onClick={handleDownloadPdfSheet}
                    className="inline-flex h-8 items-center gap-1.5 rounded-md border border-zinc-200/80 dark:border-zinc-800/80 bg-zinc-50 dark:bg-[#09090B] px-3 text-xs font-medium text-zinc-900 transition-colors hover:border-zinc-400 dark:text-zinc-100 dark:hover:border-zinc-600 disabled:opacity-50"
                  >
                    {isPro ? (
                      <Download className="h-3.5 w-3.5" />
                    ) : (
                      <Lock className="h-3.5 w-3.5 text-zinc-500" />
                    )}
                    <FileSpreadsheet className="h-3.5 w-3.5 hidden sm:inline" />
                    <span>
                      {busyAction === 'pdf'
                        ? 'Building PDF...'
                        : `Print PDF Sheet (${sheetConfig.cardsPerSheet})`}
                    </span>
                  </button>

                  <button
                    type="button"
                    disabled={busyAction === 'print'}
                    onClick={handlePrintSheet}
                    className="inline-flex h-8 items-center gap-1.5 rounded-md border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#09090B] px-2.5 text-xs font-medium text-zinc-700 transition-colors hover:border-zinc-300 hover:text-zinc-950 dark:text-zinc-300 dark:hover:border-zinc-700 dark:hover:text-white disabled:opacity-50"
                  >
                    {!isPro && <Lock className="h-3 w-3 text-zinc-500" />}
                    <Printer className="h-3.5 w-3.5" />
                    <span>Print</span>
                  </button>
                </div>
              </div>

              {statusMessage && (
                <p
                  role="status"
                  className="mt-2.5 font-mono text-[11px] text-emerald-700 dark:text-emerald-400"
                >
                  {statusMessage}
                </p>
              )}
            </div>
          </section>
        </div>
      </div>

      <div className="hidden print:block print-only-container">
        <div className="mb-3 flex items-center justify-between font-mono text-[10px] text-zinc-500">
          <span>
            LOCALKIT VCARD PRINT SHEET • {sheetConfig.paperSize.toUpperCase()} •{' '}
            {sheetConfig.cardsPerSheet} CARDS
          </span>
          <span>VCARD 3.0</span>
        </div>

        <div className="grid grid-cols-2 gap-3">
          {Array.from({ length: sheetConfig.cardsPerSheet }).map((_, idx) => (
            <div
              key={idx}
              className={`avoid-break flex items-center justify-between gap-3 border p-4 ${
                sheetConfig.cardFinish === 'dark'
                  ? 'border-zinc-800 bg-zinc-950 text-white'
                  : 'border-zinc-300 bg-white text-zinc-950'
              }`}
            >
              <div className="min-w-0 flex-1 space-y-1">
                <p className="truncate text-sm font-semibold">{displayName}</p>
                {roleLine && <p className="truncate text-[10px] opacity-75">{roleLine}</p>}
                <div className="my-1.5 border-t border-current opacity-20" />
                {contact.phone.trim() && (
                  <p className="truncate font-mono text-[9px]">{contact.phone.trim()}</p>
                )}
                {contact.email.trim() && (
                  <p className="truncate font-mono text-[9px]">{contact.email.trim()}</p>
                )}
                {contact.website.trim() && (
                  <p className="truncate font-mono text-[9px]">{displayUrl(contact.website)}</p>
                )}
                {contact.socialUrl.trim() && (
                  <p className="truncate font-mono text-[9px]">{displayUrl(contact.socialUrl)}</p>
                )}
                {contact.address.trim() && (
                  <p className="truncate text-[9px] opacity-80">{contact.address.trim()}</p>
                )}
              </div>

              {printQrUrl && (
                <div className="shrink-0 bg-white p-1">
                  <img src={printQrUrl} alt="vCard QR" className="h-20 w-20 object-contain" />
                </div>
              )}
            </div>
          ))}
        </div>
      </div>
    </>
  );
}
