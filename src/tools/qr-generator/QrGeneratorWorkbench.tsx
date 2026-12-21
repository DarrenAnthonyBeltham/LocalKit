import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import QRCode from 'qrcode';
import {
  Camera,
  Check,
  Copy,
  Download,
  Lock,
  Save,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { InspectorSection, SegmentedControl } from '../../components/ui/StudioControls';
import {
  deleteRecord,
  listRecords,
  saveRecord,
  type SavedRecord,
} from '../../lib/storage';
import { getProStatus, openProModal } from '../../lib/license';
import {
  buildQrPayload,
  getContrastRatio,
  stripSecretsForPreset,
  type QrPayloadDraft,
  type QrPayloadType,
} from './qrPayload';

type Mode = 'generate' | 'scan';
type Ecl = 'L' | 'M' | 'Q' | 'H';

interface DetectedBarcode {
  rawValue?: string;
}

interface BarcodeDetectorLike {
  detect(source: ImageBitmapSource): Promise<DetectedBarcode[]>;
}

interface BarcodeDetectorConstructor {
  new (options?: { formats?: string[] }): BarcodeDetectorLike;
}

const DEFAULT_DRAFT: QrPayloadDraft = {
  type: 'url',
  url: 'https://localkit.local',
  text: '',
  wifiSsid: '',
  wifiPassword: '',
  wifiEncryption: 'WPA',
  wifiHidden: false,
  emailTo: '',
  emailSubject: '',
  emailBody: '',
  smsPhone: '',
  smsBody: '',
  phone: '',
  geoLat: '',
  geoLng: '',
};

const TYPE_OPTIONS: readonly { value: QrPayloadType; label: string }[] = [
  { value: 'url', label: 'URL' },
  { value: 'text', label: 'Text' },
  { value: 'wifi', label: 'Wi-Fi' },
  { value: 'email', label: 'Email' },
  { value: 'sms', label: 'SMS' },
  { value: 'phone', label: 'Phone' },
  { value: 'geo', label: 'Geo' },
];

const FREE_PRESET_LIMIT = 1;

function getBarcodeDetectorCtor(): BarcodeDetectorConstructor | null {
  if (typeof window === 'undefined') return null;
  const candidate = (window as unknown as { BarcodeDetector?: BarcodeDetectorConstructor })
    .BarcodeDetector;
  return typeof candidate === 'function' ? candidate : null;
}

function downloadBlob(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export default function QrGeneratorWorkbench() {
  const [mode, setMode] = useState<Mode>('generate');
  const [draft, setDraft] = useState<QrPayloadDraft>(DEFAULT_DRAFT);
  const [fgColor, setFgColor] = useState('#09090b');
  const [bgColor, setBgColor] = useState('#ffffff');
  const [size, setSize] = useState(320);
  const [ecl, setEcl] = useState<Ecl>('M');
  const [margin, setMargin] = useState(2);
  const [label, setLabel] = useState('');
  const [presetName, setPresetName] = useState('');
  const [presets, setPresets] = useState<SavedRecord[]>([]);
  const [isPro, setIsPro] = useState(false);
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const [scannerSupported, setScannerSupported] = useState(false);
  const [cameraActive, setCameraActive] = useState(false);
  const [scannedText, setScannedText] = useState('');
  const [scanError, setScanError] = useState('');

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const rafRef = useRef<number | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const payload = useMemo(() => buildQrPayload(draft), [draft]);
  const contrast = useMemo(() => getContrastRatio(fgColor, bgColor), [fgColor, bgColor]);

  const stopCamera = useCallback(() => {
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    setCameraActive(false);
  }, []);

  const refreshPresets = useCallback(async () => {
    try {
      const items = await listRecords('qr-presets');
      setPresets(items);
    } catch {
      setError('Could not read saved QR presets from local storage.');
    }
  }, []);

  useEffect(() => {
    setIsPro(getProStatus().isPro);
    setScannerSupported(getBarcodeDetectorCtor() !== null);
    void refreshPresets();
    const onProChange = () => setIsPro(getProStatus().isPro);
    window.addEventListener('pro-status-changed', onProChange);
    return () => {
      window.removeEventListener('pro-status-changed', onProChange);
      stopCamera();
    };
  }, [refreshPresets, stopCamera]);

  useEffect(() => {
    if (mode !== 'generate') {
      return;
    }
    stopCamera();
    const canvas = canvasRef.current;
    if (!canvas) return;
    if (!payload) {
      const ctx = canvas.getContext('2d');
      if (ctx) {
        canvas.width = size;
        canvas.height = size;
        ctx.clearRect(0, 0, size, size);
      }
      return;
    }
    let cancelled = false;
    setError('');
    QRCode.toCanvas(canvas, payload, {
      width: size,
      margin,
      errorCorrectionLevel: ecl,
      color: { dark: fgColor, light: bgColor },
    }).catch((err: unknown) => {
      if (!cancelled) {
        setError(err instanceof Error ? err.message : 'Failed to render QR code.');
      }
    });
    return () => {
      cancelled = true;
    };
  }, [mode, payload, size, margin, ecl, fgColor, bgColor, stopCamera]);

  async function handleDownloadPng() {
    if (!payload) {
      setError('Enter content first to generate a QR code.');
      return;
    }
    setError('');
    try {
      const exportCanvas = document.createElement('canvas');
      await QRCode.toCanvas(exportCanvas, payload, {
        width: size,
        margin,
        errorCorrectionLevel: ecl,
        color: { dark: fgColor, light: bgColor },
      });
      let outCanvas = exportCanvas;
      const trimmedLabel = label.trim();
      if (trimmedLabel) {
        const padded = document.createElement('canvas');
        padded.width = exportCanvas.width;
        padded.height = exportCanvas.height + 44;
        const ctx = padded.getContext('2d');
        if (ctx) {
          ctx.fillStyle = bgColor;
          ctx.fillRect(0, 0, padded.width, padded.height);
          ctx.drawImage(exportCanvas, 0, 0);
          ctx.fillStyle = fgColor;
          ctx.font = '600 15px "JetBrains Mono", monospace';
          ctx.textAlign = 'center';
          ctx.fillText(trimmedLabel.slice(0, 48), padded.width / 2, exportCanvas.height + 26);
          outCanvas = padded;
        }
      }
      const blob = await new Promise<Blob>((resolve, reject) => {
        outCanvas.toBlob(
          (res) => (res ? resolve(res) : reject(new Error('Could not export PNG.'))),
          'image/png'
        );
      });
      exportCanvas.width = 0;
      exportCanvas.height = 0;
      outCanvas.width = 0;
      outCanvas.height = 0;
      downloadBlob(blob, `localkit-qr-${draft.type}.png`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to export PNG.');
    }
  }

  async function handleDownloadSvg() {
    if (!payload) {
      setError('Enter content first to generate a QR code.');
      return;
    }
    setError('');
    try {
      const svg = await QRCode.toString(payload, {
        type: 'svg',
        width: size,
        margin,
        errorCorrectionLevel: ecl,
        color: { dark: fgColor, light: bgColor },
      });
      const bytes = new TextEncoder().encode(svg);
      downloadBlob(
        new Blob([new Uint8Array(bytes)], { type: 'image/svg+xml;charset=utf-8' }),
        `localkit-qr-${draft.type}.svg`
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to export SVG.');
    }
  }

  async function handleCopyPayload() {
    if (!payload) return;
    try {
      await navigator.clipboard.writeText(payload);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1600);
    } catch {
      setError('Clipboard access was denied. Copy the payload manually.');
    }
  }

  async function handleSavePreset() {
    if (!payload) {
      setError('Enter content before saving a preset.');
      return;
    }
    if (!isPro && presets.length >= FREE_PRESET_LIMIT) {
      openProModal();
      return;
    }
    setError('');
    const sanitized = stripSecretsForPreset(draft);
    const id = `qr-${Date.now()}`;
    const defaultName =
      presetName.trim() ||
      label.trim() ||
      (draft.type === 'wifi'
        ? `Wi-Fi: ${draft.wifiSsid || 'Network'}`
        : `${draft.type.toUpperCase()} QR`);
    const record: SavedRecord = {
      id,
      category: 'qr-presets',
      name: defaultName,
      updatedAt: new Date().toISOString(),
      payload: {
        draft: sanitized,
        fgColor,
        bgColor,
        size,
        ecl,
        margin,
        label,
      },
    };
    try {
      await saveRecord(record);
      setPresetName('');
      setNotice(
        draft.type === 'wifi'
          ? 'Preset saved locally without the Wi-Fi password for safety.'
          : 'Preset saved locally.'
      );
      window.setTimeout(() => setNotice(''), 3000);
      await refreshPresets();
    } catch {
      setError('Failed to save preset locally.');
    }
  }

  function loadPreset(record: SavedRecord) {
    const data = record.payload as Partial<{
      draft: QrPayloadDraft;
      fgColor: string;
      bgColor: string;
      size: number;
      ecl: Ecl;
      margin: number;
      label: string;
    }>;
    if (data.draft) {
      setDraft({ ...DEFAULT_DRAFT, ...data.draft });
    }
    if (typeof data.fgColor === 'string') setFgColor(data.fgColor);
    if (typeof data.bgColor === 'string') setBgColor(data.bgColor);
    if (typeof data.size === 'number') setSize(data.size);
    if (data.ecl) setEcl(data.ecl);
    if (typeof data.margin === 'number') setMargin(data.margin);
    if (typeof data.label === 'string') setLabel(data.label);
    setMode('generate');
    setNotice(
      data.draft?.type === 'wifi'
        ? 'Wi-Fi preset loaded. Re-enter password before exporting.'
        : `Loaded preset "${record.name}".`
    );
    window.setTimeout(() => setNotice(''), 3000);
  }

  async function handleDeletePreset(id: string) {
    try {
      await deleteRecord(id);
      await refreshPresets();
    } catch {
      setError('Could not delete preset.');
    }
  }

  function loadSampleWifi() {
    setDraft({
      ...DEFAULT_DRAFT,
      type: 'wifi',
      wifiSsid: 'Studio-Guest-5G',
      wifiPassword: 'ExamplePassword2026',
      wifiEncryption: 'WPA',
      wifiHidden: false,
    });
    setLabel('Guest Wi-Fi');
    setMode('generate');
  }

  async function startCameraScan() {
    setScanError('');
    setScannedText('');
    const Ctor = getBarcodeDetectorCtor();
    if (!Ctor) {
      setScanError('This browser does not support native BarcodeDetector QR scanning.');
      return;
    }
    if (!navigator.mediaDevices || typeof navigator.mediaDevices.getUserMedia !== 'function') {
      setScanError('Camera access is unavailable in this browser context.');
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: { ideal: 'environment' } },
        audio: false,
      });
      streamRef.current = stream;
      setCameraActive(true);
      const video = videoRef.current;
      if (video) {
        video.srcObject = stream;
        await video.play();
      }
      const detector = new Ctor({ formats: ['qr_code'] });
      const scanFrame = async () => {
        if (!streamRef.current || !videoRef.current) return;
        try {
          if (videoRef.current.readyState >= 2) {
            const found = await detector.detect(videoRef.current);
            const value = found.find((f) => typeof f.rawValue === 'string' && f.rawValue.length > 0)?.rawValue;
            if (value) {
              setScannedText(value);
              stopCamera();
              return;
            }
          }
        } catch {}
        rafRef.current = requestAnimationFrame(() => {
          void scanFrame();
        });
      };
      rafRef.current = requestAnimationFrame(() => {
        void scanFrame();
      });
    } catch (err) {
      stopCamera();
      setScanError(
        err instanceof Error ? err.message : 'Camera permission was denied or unavailable.'
      );
    }
  }

  async function handleImageScan(file: File | null) {
    if (!file) return;
    setScanError('');
    setScannedText('');
    const Ctor = getBarcodeDetectorCtor();
    if (!Ctor) {
      setScanError(
        'Native BarcodeDetector is unavailable in this browser. Try Chromium on desktop/Android or a built-in OS camera scanner.'
      );
      return;
    }
    let bitmap: ImageBitmap | null = null;
    try {
      bitmap = await createImageBitmap(file);
      const detector = new Ctor({ formats: ['qr_code'] });
      const found = await detector.detect(bitmap);
      const value = found.find((f) => typeof f.rawValue === 'string' && f.rawValue.length > 0)?.rawValue;
      if (value) {
        setScannedText(value);
      } else {
        setScanError('No QR code detected in that image. Try a clearer crop with higher contrast.');
      }
    } catch (err) {
      setScanError(err instanceof Error ? err.message : 'Could not decode QR image.');
    } finally {
      if (bitmap) {
        bitmap.close();
      }
    }
  }

  function updateDraft<K extends keyof QrPayloadDraft>(key: K, value: QrPayloadDraft[K]) {
    setDraft((prev) => ({ ...prev, [key]: value }));
  }

  const contrastLabel =
    contrast >= 4.5 ? 'Strong contrast' : contrast >= 3 ? 'Fair contrast' : 'Low contrast (hard to scan)';

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <SegmentedControl<Mode>
          value={mode}
          onChange={setMode}
          ariaLabel="QR workbench mode"
          options={[
            { value: 'generate', label: 'Generate QR' },
            { value: 'scan', label: 'Scan QR' },
          ]}
        />
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={loadSampleWifi}
            className="inline-flex h-8 items-center gap-1.5 rounded-md border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#111113] px-3 text-xs font-medium text-zinc-700 hover:text-zinc-950 dark:text-zinc-300 dark:hover:text-white"
          >
            Load Sample Wi-Fi
          </button>
        </div>
      </div>

      {error && (
        <div className="rounded-lg border border-red-300 dark:border-red-900/70 bg-red-50 dark:bg-red-950/30 px-3 py-2 text-xs text-red-700 dark:text-red-300">
          {error}
        </div>
      )}
      {notice && (
        <div className="rounded-lg border border-emerald-300 dark:border-emerald-900/70 bg-emerald-50 dark:bg-emerald-950/30 px-3 py-2 text-xs text-emerald-800 dark:text-emerald-300">
          {notice}
        </div>
      )}

      {mode === 'generate' ? (
        <div className="grid gap-4 lg:grid-cols-[360px_1fr]">
          <aside className="rounded-xl border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#111113] overflow-hidden self-start">
            <InspectorSection title="Payload Type" defaultOpen>
              <div className="flex flex-wrap gap-1.5">
                {TYPE_OPTIONS.map((opt) => (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() => updateDraft('type', opt.value)}
                    className={`rounded-md border px-2.5 py-1 text-xs font-medium transition-colors ${
                      draft.type === opt.value
                        ? 'border-zinc-950 bg-zinc-950 text-white dark:border-white dark:bg-white dark:text-zinc-950'
                        : 'border-zinc-200/80 dark:border-zinc-800/80 text-zinc-600 hover:text-zinc-950 dark:text-zinc-400 dark:hover:text-white'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>

              <div className="mt-3 space-y-2.5">
                {draft.type === 'url' && (
                  <label className="block space-y-1">
                    <span className="text-[11px] font-medium text-zinc-600 dark:text-zinc-400">Website URL</span>
                    <input
                      type="text"
                      value={draft.url}
                      onChange={(e) => updateDraft('url', e.target.value)}
                      placeholder="https://example.com"
                      className="w-full rounded-md border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#09090B] px-2.5 py-1.5 text-xs text-zinc-950 dark:text-zinc-100 outline-none focus:border-zinc-500"
                    />
                  </label>
                )}

                {draft.type === 'text' && (
                  <label className="block space-y-1">
                    <span className="text-[11px] font-medium text-zinc-600 dark:text-zinc-400">Plain text</span>
                    <textarea
                      rows={4}
                      value={draft.text}
                      onChange={(e) => updateDraft('text', e.target.value)}
                      placeholder="Write any text or note..."
                      className="w-full rounded-md border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#09090B] px-2.5 py-1.5 text-xs text-zinc-950 dark:text-zinc-100 outline-none focus:border-zinc-500"
                    />
                  </label>
                )}

                {draft.type === 'wifi' && (
                  <>
                    <label className="block space-y-1">
                      <span className="text-[11px] font-medium text-zinc-600 dark:text-zinc-400">Network name (SSID)</span>
                      <input
                        type="text"
                        value={draft.wifiSsid}
                        onChange={(e) => updateDraft('wifiSsid', e.target.value)}
                        placeholder="Office-WiFi"
                        className="w-full rounded-md border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#09090B] px-2.5 py-1.5 text-xs text-zinc-950 dark:text-zinc-100 outline-none focus:border-zinc-500"
                      />
                    </label>
                    <label className="block space-y-1">
                      <span className="text-[11px] font-medium text-zinc-600 dark:text-zinc-400">Encryption</span>
                      <select
                        value={draft.wifiEncryption}
                        onChange={(e) =>
                          updateDraft('wifiEncryption', e.target.value as 'WPA' | 'WEP' | 'nopass')
                        }
                        className="w-full rounded-md border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#09090B] px-2.5 py-1.5 text-xs text-zinc-950 dark:text-zinc-100 outline-none"
                      >
                        <option value="WPA">WPA / WPA2 / WPA3</option>
                        <option value="WEP">WEP</option>
                        <option value="nopass">Open (no password)</option>
                      </select>
                    </label>
                    {draft.wifiEncryption !== 'nopass' && (
                      <label className="block space-y-1">
                        <span className="text-[11px] font-medium text-zinc-600 dark:text-zinc-400">Password (never saved in presets)</span>
                        <input
                          type="password"
                          value={draft.wifiPassword}
                          onChange={(e) => updateDraft('wifiPassword', e.target.value)}
                          placeholder="Network password"
                          autoComplete="off"
                          className="w-full rounded-md border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#09090B] px-2.5 py-1.5 text-xs text-zinc-950 dark:text-zinc-100 outline-none focus:border-zinc-500"
                        />
                      </label>
                    )}
                    <label className="flex items-center gap-2 text-xs text-zinc-700 dark:text-zinc-300">
                      <input
                        type="checkbox"
                        checked={draft.wifiHidden}
                        onChange={(e) => updateDraft('wifiHidden', e.target.checked)}
                      />
                      Hidden network
                    </label>
                  </>
                )}

                {draft.type === 'email' && (
                  <>
                    <label className="block space-y-1">
                      <span className="text-[11px] font-medium text-zinc-600 dark:text-zinc-400">Recipient email</span>
                      <input
                        type="email"
                        value={draft.emailTo}
                        onChange={(e) => updateDraft('emailTo', e.target.value)}
                        placeholder="hello@example.com"
                        className="w-full rounded-md border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#09090B] px-2.5 py-1.5 text-xs text-zinc-950 dark:text-zinc-100 outline-none"
                      />
                    </label>
                    <label className="block space-y-1">
                      <span className="text-[11px] font-medium text-zinc-600 dark:text-zinc-400">Subject</span>
                      <input
                        type="text"
                        value={draft.emailSubject}
                        onChange={(e) => updateDraft('emailSubject', e.target.value)}
                        className="w-full rounded-md border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#09090B] px-2.5 py-1.5 text-xs text-zinc-950 dark:text-zinc-100 outline-none"
                      />
                    </label>
                    <label className="block space-y-1">
                      <span className="text-[11px] font-medium text-zinc-600 dark:text-zinc-400">Message</span>
                      <textarea
                        rows={3}
                        value={draft.emailBody}
                        onChange={(e) => updateDraft('emailBody', e.target.value)}
                        className="w-full rounded-md border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#09090B] px-2.5 py-1.5 text-xs text-zinc-950 dark:text-zinc-100 outline-none"
                      />
                    </label>
                  </>
                )}

                {draft.type === 'sms' && (
                  <>
                    <label className="block space-y-1">
                      <span className="text-[11px] font-medium text-zinc-600 dark:text-zinc-400">Phone number</span>
                      <input
                        type="tel"
                        value={draft.smsPhone}
                        onChange={(e) => updateDraft('smsPhone', e.target.value)}
                        placeholder="+15551234567"
                        className="w-full rounded-md border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#09090B] px-2.5 py-1.5 text-xs text-zinc-950 dark:text-zinc-100 outline-none"
                      />
                    </label>
                    <label className="block space-y-1">
                      <span className="text-[11px] font-medium text-zinc-600 dark:text-zinc-400">SMS body</span>
                      <textarea
                        rows={2}
                        value={draft.smsBody}
                        onChange={(e) => updateDraft('smsBody', e.target.value)}
                        className="w-full rounded-md border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#09090B] px-2.5 py-1.5 text-xs text-zinc-950 dark:text-zinc-100 outline-none"
                      />
                    </label>
                  </>
                )}

                {draft.type === 'phone' && (
                  <label className="block space-y-1">
                    <span className="text-[11px] font-medium text-zinc-600 dark:text-zinc-400">Phone number</span>
                    <input
                      type="tel"
                      value={draft.phone}
                      onChange={(e) => updateDraft('phone', e.target.value)}
                      placeholder="+15551234567"
                      className="w-full rounded-md border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#09090B] px-2.5 py-1.5 text-xs text-zinc-950 dark:text-zinc-100 outline-none"
                    />
                  </label>
                )}

                {draft.type === 'geo' && (
                  <div className="grid grid-cols-2 gap-2">
                    <label className="block space-y-1">
                      <span className="text-[11px] font-medium text-zinc-600 dark:text-zinc-400">Latitude</span>
                      <input
                        type="text"
                        inputMode="decimal"
                        value={draft.geoLat}
                        onChange={(e) => updateDraft('geoLat', e.target.value)}
                        placeholder="40.7128"
                        className="w-full rounded-md border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#09090B] px-2.5 py-1.5 text-xs font-mono text-zinc-950 dark:text-zinc-100 outline-none"
                      />
                    </label>
                    <label className="block space-y-1">
                      <span className="text-[11px] font-medium text-zinc-600 dark:text-zinc-400">Longitude</span>
                      <input
                        type="text"
                        inputMode="decimal"
                        value={draft.geoLng}
                        onChange={(e) => updateDraft('geoLng', e.target.value)}
                        placeholder="-74.0060"
                        className="w-full rounded-md border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#09090B] px-2.5 py-1.5 text-xs font-mono text-zinc-950 dark:text-zinc-100 outline-none"
                      />
                    </label>
                  </div>
                )}
              </div>
            </InspectorSection>

            <InspectorSection title="Appearance" defaultOpen>
              <div className="space-y-3">
                <div className="grid grid-cols-2 gap-2">
                  <label className="block space-y-1">
                    <span className="text-[11px] font-medium text-zinc-600 dark:text-zinc-400">Foreground</span>
                    <div className="flex items-center gap-1.5">
                      <input
                        type="color"
                        value={fgColor}
                        onChange={(e) => setFgColor(e.target.value)}
                        className="h-7 w-8 cursor-pointer rounded border border-zinc-200 dark:border-zinc-800 bg-transparent"
                      />
                      <span className="font-mono text-[11px] text-zinc-600 dark:text-zinc-400">{fgColor.toUpperCase()}</span>
                    </div>
                  </label>
                  <label className="block space-y-1">
                    <span className="text-[11px] font-medium text-zinc-600 dark:text-zinc-400">Background</span>
                    <div className="flex items-center gap-1.5">
                      <input
                        type="color"
                        value={bgColor}
                        onChange={(e) => setBgColor(e.target.value)}
                        className="h-7 w-8 cursor-pointer rounded border border-zinc-200 dark:border-zinc-800 bg-transparent"
                      />
                      <span className="font-mono text-[11px] text-zinc-600 dark:text-zinc-400">{bgColor.toUpperCase()}</span>
                    </div>
                  </label>
                </div>

                <div className="flex items-center justify-between rounded-md border border-zinc-200/80 dark:border-zinc-800/80 bg-zinc-50 dark:bg-[#09090B] px-2.5 py-1.5 text-[11px]">
                  <span className="text-zinc-600 dark:text-zinc-400">Contrast ratio</span>
                  <span
                    className={`font-mono tabular-readout font-medium ${
                      contrast >= 4.5
                        ? 'text-emerald-600 dark:text-emerald-400'
                        : contrast >= 3
                          ? 'text-amber-600 dark:text-amber-400'
                          : 'text-red-600 dark:text-red-400'
                    }`}
                  >
                    {contrast.toFixed(2)}:1 • {contrastLabel}
                  </span>
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <label className="block space-y-1">
                    <span className="text-[11px] font-medium text-zinc-600 dark:text-zinc-400">Size (px)</span>
                    <select
                      value={size}
                      onChange={(e) => setSize(Number(e.target.value))}
                      className="w-full rounded-md border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#09090B] px-2 py-1.5 text-xs font-mono text-zinc-950 dark:text-zinc-100"
                    >
                      <option value={256}>256 px</option>
                      <option value={320}>320 px</option>
                      <option value={512}>512 px</option>
                      <option value={1024}>1024 px</option>
                    </select>
                  </label>
                  <label className="block space-y-1">
                    <span className="text-[11px] font-medium text-zinc-600 dark:text-zinc-400">Error correction</span>
                    <select
                      value={ecl}
                      onChange={(e) => setEcl(e.target.value as Ecl)}
                      className="w-full rounded-md border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#09090B] px-2 py-1.5 text-xs font-mono text-zinc-950 dark:text-zinc-100"
                    >
                      <option value="L">L (7%)</option>
                      <option value="M">M (15%)</option>
                      <option value="Q">Q (25%)</option>
                      <option value="H">H (30%)</option>
                    </select>
                  </label>
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <label className="block space-y-1">
                    <span className="text-[11px] font-medium text-zinc-600 dark:text-zinc-400">Quiet margin</span>
                    <input
                      type="number"
                      min={0}
                      max={8}
                      value={margin}
                      onChange={(e) => setMargin(Math.max(0, Math.min(8, Number(e.target.value) || 0)))}
                      className="w-full rounded-md border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#09090B] px-2 py-1.5 text-xs font-mono tabular-readout text-zinc-950 dark:text-zinc-100"
                    />
                  </label>
                  <label className="block space-y-1">
                    <span className="text-[11px] font-medium text-zinc-600 dark:text-zinc-400">PNG caption</span>
                    <input
                      type="text"
                      value={label}
                      onChange={(e) => setLabel(e.target.value)}
                      placeholder="Optional label"
                      className="w-full rounded-md border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#09090B] px-2 py-1.5 text-xs text-zinc-950 dark:text-zinc-100"
                    />
                  </label>
                </div>
              </div>
            </InspectorSection>

            <InspectorSection title="Saved Presets" badge={`${presets.length}${isPro ? '' : `/${FREE_PRESET_LIMIT}`}`} defaultOpen={false}>
              <div className="flex gap-1.5">
                <input
                  type="text"
                  value={presetName}
                  onChange={(e) => setPresetName(e.target.value)}
                  placeholder="Preset name..."
                  className="flex-1 min-w-0 rounded-md border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#09090B] px-2 py-1.5 text-xs text-zinc-950 dark:text-zinc-100"
                />
                <button
                  type="button"
                  onClick={() => void handleSavePreset()}
                  className="inline-flex h-8 items-center gap-1 rounded-md bg-zinc-950 px-2.5 text-xs font-medium text-white hover:bg-zinc-800 dark:bg-white dark:text-zinc-950 dark:hover:bg-zinc-200"
                >
                  {!isPro && presets.length >= FREE_PRESET_LIMIT ? (
                    <Lock className="h-3 w-3" />
                  ) : (
                    <Save className="h-3 w-3" />
                  )}
                  Save
                </button>
              </div>
              <p className="mt-1.5 text-[11px] text-zinc-500 dark:text-zinc-400">
                Wi-Fi passwords are automatically stripped before saving presets locally.
              </p>
              {presets.length > 0 && (
                <ul className="mt-2 space-y-1">
                  {presets.map((item) => (
                    <li
                      key={item.id}
                      className="flex items-center justify-between gap-2 rounded-md border border-zinc-200/80 dark:border-zinc-800/80 px-2 py-1.5 text-xs"
                    >
                      <button
                        type="button"
                        onClick={() => loadPreset(item)}
                        className="truncate text-left font-medium text-zinc-900 hover:underline dark:text-zinc-100"
                      >
                        {item.name}
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleDeletePreset(item.id)}
                        aria-label={`Delete preset ${item.name}`}
                        className="text-zinc-400 hover:text-red-600 dark:hover:text-red-400"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </InspectorSection>
          </aside>

          <section className="workbench-canvas flex flex-col items-center justify-center rounded-xl border border-zinc-200/80 dark:border-zinc-800/80 p-6 min-h-[420px]">
            <div
              className="flex flex-col items-center rounded-xl border border-zinc-200/80 dark:border-zinc-800/80 p-5 shadow-xs"
              style={{ backgroundColor: bgColor }}
            >
              {payload ? (
                <canvas
                  ref={canvasRef}
                  className="max-w-[260px] sm:max-w-[300px] h-auto rounded"
                />
              ) : (
                <div className="flex h-[240px] w-[240px] items-center justify-center rounded border border-dashed border-zinc-300 text-center text-xs text-zinc-500">
                  Fill out the fields on the left to generate a QR code.
                </div>
              )}
              {label.trim() && payload && (
                <p
                  className="mt-2 font-mono text-xs font-semibold tracking-tight"
                  style={{ color: fgColor }}
                >
                  {label.trim()}
                </p>
              )}
            </div>

            <div className="mt-5 flex flex-wrap items-center justify-center gap-2">
              <button
                type="button"
                onClick={() => void handleDownloadPng()}
                disabled={!payload}
                className="inline-flex h-8 items-center gap-1.5 rounded-md bg-zinc-950 px-3 text-xs font-medium text-white hover:bg-zinc-800 disabled:opacity-40 dark:bg-white dark:text-zinc-950 dark:hover:bg-zinc-200"
              >
                <Download className="h-3.5 w-3.5" />
                PNG
              </button>
              <button
                type="button"
                onClick={() => void handleDownloadSvg()}
                disabled={!payload}
                className="inline-flex h-8 items-center gap-1.5 rounded-md border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#111113] px-3 text-xs font-medium text-zinc-800 hover:bg-zinc-50 disabled:opacity-40 dark:text-zinc-200 dark:hover:bg-zinc-900"
              >
                <Download className="h-3.5 w-3.5" />
                SVG
              </button>
              <button
                type="button"
                onClick={() => void handleCopyPayload()}
                disabled={!payload}
                className="inline-flex h-8 items-center gap-1.5 rounded-md border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#111113] px-3 text-xs font-medium text-zinc-800 hover:bg-zinc-50 disabled:opacity-40 dark:text-zinc-200 dark:hover:bg-zinc-900"
              >
                {copied ? <Check className="h-3.5 w-3.5 text-emerald-600" /> : <Copy className="h-3.5 w-3.5" />}
                {copied ? 'Copied' : 'Copy Payload'}
              </button>
            </div>

            {payload && (
              <div className="mt-4 w-full max-w-lg rounded-lg border border-zinc-200/80 dark:border-zinc-800/80 bg-white/90 dark:bg-[#111113]/90 p-2.5">
                <p className="font-mono text-[10px] uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
                  Encoded payload ({payload.length} chars)
                </p>
                <p className="mt-1 break-all font-mono text-[11px] text-zinc-800 dark:text-zinc-200">
                  {payload}
                </p>
              </div>
            )}
          </section>
        </div>
      ) : (
        <div className="rounded-xl border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#111113] p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-sm font-semibold text-zinc-950 dark:text-white">Local QR Scanner</h2>
              <p className="text-xs text-zinc-500 dark:text-zinc-400">
                Uses your browser&apos;s built-in BarcodeDetector API. No images or camera frames leave your device.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <input
                ref={fileInputRef}
                type="file"
                accept="image/*"
                onChange={(e) => {
                  const file = e.target.files?.[0] ?? null;
                  void handleImageScan(file);
                  e.target.value = '';
                }}
                className="hidden"
              />
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="inline-flex h-8 items-center gap-1.5 rounded-md border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#09090B] px-3 text-xs font-medium text-zinc-800 dark:text-zinc-200"
              >
                <Upload className="h-3.5 w-3.5" />
                Scan Image
              </button>
              {cameraActive ? (
                <button
                  type="button"
                  onClick={stopCamera}
                  className="inline-flex h-8 items-center gap-1.5 rounded-md border border-red-300 dark:border-red-900 bg-red-50 dark:bg-red-950/30 px-3 text-xs font-medium text-red-700 dark:text-red-300"
                >
                  <X className="h-3.5 w-3.5" />
                  Stop Camera
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => void startCameraScan()}
                  className="inline-flex h-8 items-center gap-1.5 rounded-md bg-zinc-950 px-3 text-xs font-medium text-white hover:bg-zinc-800 dark:bg-white dark:text-zinc-950 dark:hover:bg-zinc-200"
                >
                  <Camera className="h-3.5 w-3.5" />
                  Start Camera
                </button>
              )}
            </div>
          </div>

          {!scannerSupported && (
            <div className="rounded-lg border border-amber-300 dark:border-amber-900/70 bg-amber-50 dark:bg-amber-950/30 px-3 py-2 text-xs text-amber-800 dark:text-amber-300">
              Native <span className="font-mono">BarcodeDetector</span> is not supported in this browser. Live camera and image decoding require a compatible browser (such as Chrome, Edge, or Android WebView).
            </div>
          )}

          {scanError && (
            <div className="rounded-lg border border-red-300 dark:border-red-900/70 bg-red-50 dark:bg-red-950/30 px-3 py-2 text-xs text-red-700 dark:text-red-300">
              {scanError}
            </div>
          )}

          <div className={cameraActive ? 'block' : 'hidden'}>
            <video
              ref={videoRef}
              playsInline
              muted
              className="mx-auto max-h-[340px] w-full max-w-md rounded-lg border border-zinc-200 dark:border-zinc-800 bg-black object-contain"
            />
          </div>

          {scannedText && (
            <div className="rounded-lg border border-emerald-300 dark:border-emerald-900/70 bg-emerald-50/70 dark:bg-emerald-950/20 p-3 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <span className="font-mono text-[10px] uppercase tracking-wider text-emerald-700 dark:text-emerald-400">
                  Decoded QR Content
                </span>
                <button
                  type="button"
                  onClick={() => {
                    void navigator.clipboard.writeText(scannedText);
                    setCopied(true);
                    window.setTimeout(() => setCopied(false), 1600);
                  }}
                  className="inline-flex h-7 items-center gap-1 rounded border border-emerald-300 dark:border-emerald-800 px-2 text-xs text-emerald-800 dark:text-emerald-300"
                >
                  {copied ? <Check className="h-3 w-3" /> : <Copy className="h-3 w-3" />}
                  {copied ? 'Copied' : 'Copy'}
                </button>
              </div>
              <p className="break-all font-mono text-xs text-zinc-900 dark:text-zinc-100">
                {scannedText}
              </p>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
