import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { PointerEvent as ReactPointerEvent } from 'react';
import {
  AlertCircle,
  ChevronLeft,
  ChevronRight,
  Download,
  Eraser,
  Eye,
  FileText,
  ImagePlus,
  PenTool,
  RotateCcw,
  ScanSearch,
  Sparkles,
  Trash2,
  Upload,
  Wand2,
  X,
} from 'lucide-react';
import {
  DropOverlay,
  EmptyWorkbench,
  InspectorSection,
  SegmentedControl,
  SliderField,
} from '../../components/ui/StudioControls';
import FormStage from './FormStage';
import {
  getFieldValueKey,
  type AutoFillProfile,
  type DetectedFormField,
  type FieldTextAlign,
  type FieldValueMap,
  type ImageAsset,
  type ImageFitMode,
  type StageInteractionMode,
} from './types';

const PROFILE_STORAGE_KEY = 'localkit_form_autofill_profile';

const DEFAULT_PROFILE: AutoFillProfile = {
  fullName: 'Alex Morgan',
  email: 'alex.morgan@example.com',
  phone: '+1 (555) 234-8910',
  location: 'San Francisco, CA',
  portfolio: 'https://linkedin.com/in/alexmorgan',
  currentRole: 'Senior Product Engineer',
};

const MODE_OPTIONS: readonly { value: StageInteractionMode; label: string }[] = [
  { value: 'fill', label: 'Fill Form' },
  { value: 'add-text', label: '+ Text' },
  { value: 'add-checkbox', label: '+ Checkbox' },
  { value: 'add-date', label: '+ Date' },
  { value: 'add-signature', label: '+ Sign' },
  { value: 'add-image', label: '+ Photo' },
];

const ZOOM_OPTIONS: readonly { value: 'fit' | '100' | '125'; label: string }[] = [
  { value: 'fit', label: 'Fit' },
  { value: '100', label: '100%' },
  { value: '125', label: '125%' },
];

function getTodayDateString(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function loadSavedProfile(): AutoFillProfile {
  if (typeof window === 'undefined') return DEFAULT_PROFILE;
  try {
    const raw = localStorage.getItem(PROFILE_STORAGE_KEY);
    if (!raw) return DEFAULT_PROFILE;
    const rawParsed: unknown = JSON.parse(raw);
    if (!rawParsed || typeof rawParsed !== 'object' || Array.isArray(rawParsed)) {
      return DEFAULT_PROFILE;
    }
    const parsed = rawParsed as Partial<AutoFillProfile>;
    return {
      fullName: typeof parsed.fullName === 'string' ? parsed.fullName : DEFAULT_PROFILE.fullName,
      email: typeof parsed.email === 'string' ? parsed.email : DEFAULT_PROFILE.email,
      phone: typeof parsed.phone === 'string' ? parsed.phone : DEFAULT_PROFILE.phone,
      location: typeof parsed.location === 'string' ? parsed.location : DEFAULT_PROFILE.location,
      portfolio: typeof parsed.portfolio === 'string' ? parsed.portfolio : DEFAULT_PROFILE.portfolio,
      currentRole: typeof parsed.currentRole === 'string' ? parsed.currentRole : DEFAULT_PROFILE.currentRole,
    };
  } catch {
    return DEFAULT_PROFILE;
  }
}

function extractTrimmedSignature(
  canvas: HTMLCanvasElement
): Promise<{ bytes: Uint8Array; aspectRatio: number } | null> {
  const ctx = canvas.getContext('2d');
  if (!ctx) return Promise.resolve(null);
  const { width, height } = canvas;
  const data = ctx.getImageData(0, 0, width, height).data;

  let minX = width;
  let minY = height;
  let maxX = -1;
  let maxY = -1;

  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      if (data[(y * width + x) * 4 + 3] > 8) {
        if (x < minX) minX = x;
        if (y < minY) minY = y;
        if (x > maxX) maxX = x;
        if (y > maxY) maxY = y;
      }
    }
  }

  if (maxX < minX || maxY < minY) {
    return Promise.resolve(null);
  }

  const pad = 8;
  const cropX = Math.max(0, minX - pad);
  const cropY = Math.max(0, minY - pad);
  const cropW = Math.min(width - cropX, maxX - minX + 1 + pad * 2);
  const cropH = Math.min(height - cropY, maxY - minY + 1 + pad * 2);

  const outCanvas = document.createElement('canvas');
  outCanvas.width = Math.max(1, cropW);
  outCanvas.height = Math.max(1, cropH);
  const outCtx = outCanvas.getContext('2d');
  if (!outCtx) return Promise.resolve(null);
  outCtx.drawImage(canvas, cropX, cropY, cropW, cropH, 0, 0, cropW, cropH);

  return new Promise((resolve) => {
    outCanvas.toBlob((blob) => {
      outCanvas.width = 0;
      outCanvas.height = 0;
      if (!blob) {
        resolve(null);
        return;
      }
      blob
        .arrayBuffer()
        .then((buf) =>
          resolve({
            bytes: new Uint8Array(buf),
            aspectRatio: cropW / Math.max(1, cropH),
          })
        )
        .catch(() => resolve(null));
    }, 'image/png');
  });
}

async function decodeImageFileToAsset(
  file: File,
  options: { removeWhiteBg?: boolean; maxDimension?: number } = {}
): Promise<{ bytes: Uint8Array; format: 'png' | 'jpg'; previewUrl: string; aspectRatio: number }> {
  if (!file.type.startsWith('image/') && !/\.(png|jpe?g|webp|bmp|gif|avif)$/i.test(file.name)) {
    throw new Error('Please choose a valid JPG, PNG, or WebP image file.');
  }

  const maxDim = options.maxDimension ?? 1600;
  const removeBg = Boolean(options.removeWhiteBg);

  const bitmap = await createImageBitmap(file);
  try {
    const scale = Math.min(1, maxDim / Math.max(bitmap.width, bitmap.height, 1));
    const width = Math.max(1, Math.round(bitmap.width * scale));
    const height = Math.max(1, Math.round(bitmap.height * scale));
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Canvas unavailable.');
    ctx.drawImage(bitmap, 0, 0, width, height);

    if (removeBg) {
      const imgData = ctx.getImageData(0, 0, width, height);
      const data = imgData.data;
      for (let i = 0; i < data.length; i += 4) {
        const r = data[i];
        const g = data[i + 1];
        const b = data[i + 2];
        const lum = (r + g + b) / 3;
        if (lum > 205) {
          data[i + 3] = 0;
        } else if (lum > 165) {
          data[i + 3] = Math.round(((205 - lum) / 40) * 255);
        }
      }
      ctx.putImageData(imgData, 0, 0);
    }

    const isPngSource = file.type === 'image/png' || file.name.toLowerCase().endsWith('.png');
    const outType = removeBg || isPngSource ? 'image/png' : 'image/jpeg';
    const blob = await new Promise<Blob>((resolve, reject) => {
      canvas.toBlob(
        (res) => (res ? resolve(res) : reject(new Error('Failed to process image.'))),
        outType,
        0.92
      );
    });
    canvas.width = 0;
    canvas.height = 0;
    const bytes = new Uint8Array(await blob.arrayBuffer());
    const previewUrl = URL.createObjectURL(new Blob([bytes], { type: outType }));
    return {
      bytes,
      format: outType === 'image/jpeg' ? 'jpg' : 'png',
      previewUrl,
      aspectRatio: width / Math.max(1, height),
    };
  } finally {
    bitmap.close();
  }
}

function resolveAutoFillMatch(fieldLabel: string, profile: AutoFillProfile): string | null {
  const q = fieldLabel.toLowerCase();
  if (q.includes('email') || q.includes('e-mail')) return profile.email;
  if (q.includes('phone') || q.includes('mobile') || q.includes('tel')) return profile.phone;
  if (
    q.includes('portfolio') ||
    q.includes('linkedin') ||
    q.includes('website') ||
    q.includes('github') ||
    q.includes('url')
  ) {
    return profile.portfolio;
  }
  if (
    q.includes('location') ||
    q.includes('city') ||
    q.includes('address') ||
    q.includes('country')
  ) {
    return profile.location;
  }
  if (
    q.includes('position') ||
    q.includes('role') ||
    q.includes('job title') ||
    q.includes('applying')
  ) {
    return profile.currentRole;
  }
  if (q.includes('date') || q.includes('signed')) {
    return getTodayDateString();
  }
  if (q.includes('full name') || q === 'name' || q.includes('applicant name')) {
    return profile.fullName;
  }
  return null;
}

export default function FormFillerWorkbench() {
  const [docKey, setDocKey] = useState<string>('');
  const [fileName, setFileName] = useState<string>('');
  const [pdfBytes, setPdfBytes] = useState<Uint8Array | null>(null);
  const [pageCount, setPageCount] = useState<number>(0);
  const [activePageIndex, setActivePageIndex] = useState<number>(0);
  const [fields, setFields] = useState<DetectedFormField[]>([]);
  const [initialValues, setInitialValues] = useState<FieldValueMap>({});
  const [values, setValues] = useState<FieldValueMap>({});
  const [acroCount, setAcroCount] = useState<number>(0);
  const [detectedCount, setDetectedCount] = useState<number>(0);
  const [activeFieldId, setActiveFieldId] = useState<string | null>(null);
  const [interactionMode, setInteractionMode] = useState<StageInteractionMode>('fill');
  const [zoom, setZoom] = useState<'fit' | '100' | '125'>('fit');
  const [showHighlights, setShowHighlights] = useState<boolean>(true);
  const [pageFilter, setPageFilter] = useState<'current' | 'all'>('current');
  const [flattenOnExport, setFlattenOnExport] = useState<boolean>(true);
  const [profile, setProfile] = useState<AutoFillProfile>(DEFAULT_PROFILE);
  const [currentSignature, setCurrentSignature] = useState<ImageAsset | null>(null);
  const [currentPhoto, setCurrentPhoto] = useState<ImageAsset | null>(null);
  const [imageAssets, setImageAssets] = useState<Map<string, ImageAsset>>(() => new Map());
  const [removeSigPaperBg, setRemoveSigPaperBg] = useState<boolean>(true);
  const [padHasInk, setPadHasInk] = useState<boolean>(false);
  const [loading, setLoading] = useState<boolean>(false);
  const [exporting, setExporting] = useState<boolean>(false);
  const [errorBanner, setErrorBanner] = useState<string>('');
  const [statusNotice, setStatusNotice] = useState<string>('');

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const jsonInputRef = useRef<HTMLInputElement | null>(null);
  const photoInputRef = useRef<HTMLInputElement | null>(null);
  const sigUploadInputRef = useRef<HTMLInputElement | null>(null);
  const pendingPhotoTargetFieldRef = useRef<string | null>(null);
  const sigPadRef = useRef<HTMLCanvasElement | null>(null);
  const padDrawingRef = useRef<boolean>(false);
  const padLastPtRef = useRef<{ x: number; y: number } | null>(null);
  const createdUrlsRef = useRef<string[]>([]);

  useEffect(() => {
    setProfile(loadSavedProfile());
    return () => {
      void import('./formDetector').then((m) => m.releaseDetectorDocuments());
      for (const url of createdUrlsRef.current) {
        URL.revokeObjectURL(url);
      }
      createdUrlsRef.current = [];
    };
  }, []);

  useEffect(() => {
    try {
      localStorage.setItem(PROFILE_STORAGE_KEY, JSON.stringify(profile));
    } catch {}
  }, [profile]);

  function flashStatus(msg: string) {
    setStatusNotice(msg);
    window.setTimeout(() => {
      setStatusNotice((prev) => (prev === msg ? '' : prev));
    }, 3000);
  }

  async function loadPdfBytes(bytes: Uint8Array, name: string) {
    setErrorBanner('');
    setStatusNotice('');
    setLoading(true);
    const nextKey = crypto.randomUUID();
    try {
      const { analyzePdfForm, releaseDetectorDocuments } = await import('./formDetector');
      await releaseDetectorDocuments();
      const analysis = await analyzePdfForm(nextKey, bytes);
      setDocKey(nextKey);
      setFileName(name);
      setPdfBytes(bytes);
      setPageCount(analysis.pageCount);
      setActivePageIndex(0);
      setFields(analysis.fields);
      setInitialValues(analysis.initialValues);
      setValues({ ...analysis.initialValues });
      setAcroCount(analysis.acroCount);
      setDetectedCount(analysis.detectedCount);
      setActiveFieldId(analysis.fields[0]?.id ?? null);
      setInteractionMode('fill');
      flashStatus(
        `Detected ${analysis.fields.length} interactive ${
          analysis.fields.length === 1 ? 'field' : 'fields'
        }.`
      );
    } catch (err) {
      setErrorBanner(
        err instanceof Error ? err.message : 'Unable to parse PDF form. Please verify the file.'
      );
    } finally {
      setLoading(false);
    }
  }

  async function handleIncomingFiles(rawFiles: File[]) {
    if (rawFiles.length === 0) return;
    const pdf = rawFiles.find(
      (f) => f.type === 'application/pdf' || f.name.toLowerCase().endsWith('.pdf')
    );
    if (pdf) {
      const bytes = new Uint8Array(await pdf.arrayBuffer());
      await loadPdfBytes(bytes, pdf.name);
      return;
    }

    const img = rawFiles.find((f) => f.type.startsWith('image/'));
    if (img && pdfBytes) {
      await handleUploadPhotoFile(img, activeFieldId);
      return;
    }

    setErrorBanner('Please select or drop a valid PDF (.pdf) form.');
  }

  async function handleLoadSampleAcroForm() {
    const { createSampleJobApplicationPdf } = await import('./sampleJobForm');
    const bytes = await createSampleJobApplicationPdf();
    await loadPdfBytes(bytes, 'sample-job-application.pdf');
  }

  async function handleLoadSampleFlatForm() {
    const { createSampleFlatJobFormPdf } = await import('./sampleJobForm');
    const bytes = await createSampleFlatJobFormPdf();
    await loadPdfBytes(bytes, 'sample-flat-intake-form.pdf');
  }

  async function handleRescanFlatFields() {
    if (!pdfBytes || !docKey || loading) return;
    setErrorBanner('');
    setLoading(true);
    try {
      const { rescanFlatFieldsForPdf } = await import('./formDetector');
      const discovered = await rescanFlatFieldsForPdf(docKey, pdfBytes, fields);
      if (discovered.length === 0) {
        flashStatus('No additional flat fields or cells found.');
        return;
      }
      setFields((prev) => [...prev, ...discovered]);
      setValues((prev) => {
        const next = { ...prev };
        for (const item of discovered) {
          next[item.id] = item.kind === 'checkbox' ? false : '';
        }
        return next;
      });
      setDetectedCount((prev) => prev + discovered.length);
      flashStatus(`Added ${discovered.length} newly detected fields.`);
    } catch {
      setErrorBanner('Flat field scan failed on this document.');
    } finally {
      setLoading(false);
    }
  }

  function handleChangeValue(key: string, value: string | boolean) {
    setValues((prev) => ({ ...prev, [key]: value }));
  }

  function handleAutoFill() {
    let filledCount = 0;
    const next = { ...values };
    for (const field of fields) {
      if (field.kind !== 'text' && field.kind !== 'textarea') continue;
      const valKey = getFieldValueKey(field);
      const matched = resolveAutoFillMatch(field.label || field.acroName || '', profile);
      if (matched && !(typeof next[valKey] === 'string' && String(next[valKey]).trim())) {
        next[valKey] = matched;
        filledCount += 1;
      }
    }
    setValues(next);
    flashStatus(
      filledCount > 0
        ? `Auto-filled ${filledCount} matching ${filledCount === 1 ? 'field' : 'fields'}.`
        : 'All matching fields already contain values.'
    );
  }

  function handleResetValues() {
    setValues({ ...initialValues });
    flashStatus('Reset fields to original PDF values.');
  }

  const commitPadSignature = useCallback(async () => {
    const canvas = sigPadRef.current;
    if (!canvas) return;
    const extracted = await extractTrimmedSignature(canvas);
    if (!extracted) return;

    const blob = new Blob([new Uint8Array(extracted.bytes)], { type: 'image/png' });
    const previewUrl = URL.createObjectURL(blob);
    createdUrlsRef.current.push(previewUrl);
    const id = crypto.randomUUID();
    const asset: ImageAsset = {
      id,
      bytes: extracted.bytes,
      format: 'png',
      previewUrl,
      aspectRatio: extracted.aspectRatio,
    };

    setImageAssets((prev) => {
      const next = new Map(prev);
      next.set(id, asset);
      return next;
    });
    setCurrentSignature(asset);
  }, []);

  async function handleUploadSignatureFile(file: File | undefined) {
    if (!file) return;
    setErrorBanner('');
    try {
      const decoded = await decodeImageFileToAsset(file, {
        removeWhiteBg: removeSigPaperBg,
        maxDimension: 900,
      });
      createdUrlsRef.current.push(decoded.previewUrl);
      const id = crypto.randomUUID();
      const asset: ImageAsset = { id, ...decoded };
      setImageAssets((prev) => {
        const next = new Map(prev);
        next.set(id, asset);
        return next;
      });
      setCurrentSignature(asset);
      if (activeField && activeField.kind === 'signature') {
        handleChangeValue(getFieldValueKey(activeField), id);
        flashStatus('Applied uploaded signature to selected line.');
      } else {
        setInteractionMode('add-signature');
        flashStatus('Signature image ready — click on PDF to place.');
      }
    } catch (err) {
      setErrorBanner(err instanceof Error ? err.message : 'Unable to read signature image.');
    }
  }

  async function handleUploadPhotoFile(file: File | undefined, targetFieldId: string | null) {
    if (!file) return;
    setErrorBanner('');
    try {
      const decoded = await decodeImageFileToAsset(file, {
        removeWhiteBg: false,
        maxDimension: 1400,
      });
      createdUrlsRef.current.push(decoded.previewUrl);
      const id = crypto.randomUUID();
      const asset: ImageAsset = { id, ...decoded };
      setImageAssets((prev) => {
        const next = new Map(prev);
        next.set(id, asset);
        return next;
      });
      setCurrentPhoto(asset);

      const targetField = targetFieldId
        ? fields.find((f) => f.id === targetFieldId && f.kind === 'image')
        : fields.find((f) => f.pageIndex === activePageIndex && f.kind === 'image');

      if (targetField) {
        handleChangeValue(getFieldValueKey(targetField), id);
        setActiveFieldId(targetField.id);
        flashStatus(`Inserted photo into "${targetField.label}".`);
      } else {
        setInteractionMode('add-image');
        flashStatus('Photo ready — click anywhere on the PDF to place.');
      }
    } catch (err) {
      setErrorBanner(err instanceof Error ? err.message : 'Unable to load photo image.');
    }
  }

  function handleRequestPhotoForField(fieldId: string) {
    const field = fields.find((f) => f.id === fieldId);
    if (!field) return;
    const key = getFieldValueKey(field);
    const hasAssigned = typeof values[key] === 'string' && Boolean(values[key]);
    if (!hasAssigned && currentPhoto) {
      handleChangeValue(key, currentPhoto.id);
      flashStatus(`Inserted photo into "${field.label}".`);
      return;
    }
    pendingPhotoTargetFieldRef.current = fieldId;
    photoInputRef.current?.click();
  }

  function handleRequestSignatureForField(fieldId: string) {
    const field = fields.find((f) => f.id === fieldId);
    if (!field) return;
    if (currentSignature) {
      handleChangeValue(getFieldValueKey(field), currentSignature.id);
      flashStatus('Placed signature above line.');
      return;
    }
    setErrorBanner('Draw or upload a signature in the Signature section first, then click the line.');
  }

  function getPadCoords(event: ReactPointerEvent<HTMLCanvasElement>) {
    const canvas = event.currentTarget;
    const rect = canvas.getBoundingClientRect();
    return {
      x: ((event.clientX - rect.left) * canvas.width) / Math.max(1, rect.width),
      y: ((event.clientY - rect.top) * canvas.height) / Math.max(1, rect.height),
    };
  }

  function handlePadDown(event: ReactPointerEvent<HTMLCanvasElement>) {
    event.preventDefault();
    event.currentTarget.setPointerCapture(event.pointerId);
    const pt = getPadCoords(event);
    const ctx = event.currentTarget.getContext('2d');
    if (!ctx) return;
    padDrawingRef.current = true;
    padLastPtRef.current = pt;
    ctx.strokeStyle = '#09090B';
    ctx.fillStyle = '#09090B';
    ctx.lineWidth = 3.2;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.arc(pt.x, pt.y, 1.6, 0, Math.PI * 2);
    ctx.fill();
    setPadHasInk(true);
  }

  function handlePadMove(event: ReactPointerEvent<HTMLCanvasElement>) {
    if (!padDrawingRef.current || !padLastPtRef.current) return;
    const pt = getPadCoords(event);
    const ctx = event.currentTarget.getContext('2d');
    if (!ctx) return;
    ctx.strokeStyle = '#09090B';
    ctx.lineWidth = 3.2;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(padLastPtRef.current.x, padLastPtRef.current.y);
    ctx.lineTo(pt.x, pt.y);
    ctx.stroke();
    padLastPtRef.current = pt;
  }

  function handlePadUp(event: ReactPointerEvent<HTMLCanvasElement>) {
    if (!padDrawingRef.current) return;
    padDrawingRef.current = false;
    padLastPtRef.current = null;
    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId);
    }
    void commitPadSignature();
  }

  function clearPad() {
    const canvas = sigPadRef.current;
    const ctx = canvas?.getContext('2d');
    if (canvas && ctx) {
      ctx.clearRect(0, 0, canvas.width, canvas.height);
    }
    setPadHasInk(false);
    setCurrentSignature(null);
  }

  function handlePlaceManualField(normX: number, normY: number) {
    if (interactionMode === 'fill') return;

    if (interactionMode === 'add-image') {
      if (!currentPhoto) {
        pendingPhotoTargetFieldRef.current = null;
        photoInputRef.current?.click();
        return;
      }
      const w = 0.16;
      const h = Math.min(0.28, Math.max(0.08, (w / Math.max(0.4, currentPhoto.aspectRatio)) * 0.72));
      const newField: DetectedFormField = {
        id: `manual-img-${crypto.randomUUID().slice(0, 6)}`,
        pageIndex: activePageIndex,
        kind: 'image',
        source: 'manual',
        label: 'Photo',
        x: Math.min(1 - w, Math.max(0, normX - w / 2)),
        y: Math.min(1 - h, Math.max(0, normY - h / 2)),
        w,
        h,
        imageFit: 'cover',
      };
      setFields((prev) => [...prev, newField]);
      setValues((prev) => ({ ...prev, [newField.id]: currentPhoto.id }));
      setActiveFieldId(newField.id);
      setInteractionMode('fill');
      return;
    }

    if (interactionMode === 'add-signature') {
      if (!currentSignature) {
        setErrorBanner('Draw or upload a signature first before placing it on the form.');
        return;
      }
      const w = 0.24;
      const h = Math.min(0.18, Math.max(0.04, (w / Math.max(0.4, currentSignature.aspectRatio)) * 0.72));
      const newField: DetectedFormField = {
        id: `manual-sig-${crypto.randomUUID().slice(0, 6)}`,
        pageIndex: activePageIndex,
        kind: 'signature',
        source: 'manual',
        label: 'Signature',
        x: Math.min(1 - w, Math.max(0, normX - w / 2)),
        y: Math.min(1 - h, Math.max(0, normY - h / 2)),
        w,
        h,
      };
      setFields((prev) => [...prev, newField]);
      setValues((prev) => ({ ...prev, [newField.id]: currentSignature.id }));
      setActiveFieldId(newField.id);
      setInteractionMode('fill');
      return;
    }

    if (interactionMode === 'add-checkbox') {
      const w = 0.024;
      const h = 0.019;
      const newField: DetectedFormField = {
        id: `manual-cb-${crypto.randomUUID().slice(0, 6)}`,
        pageIndex: activePageIndex,
        kind: 'checkbox',
        source: 'manual',
        label: `Checkbox ${fields.filter((f) => f.kind === 'checkbox').length + 1}`,
        x: Math.min(1 - w, Math.max(0, normX - w / 2)),
        y: Math.min(1 - h, Math.max(0, normY - h / 2)),
        w,
        h,
      };
      setFields((prev) => [...prev, newField]);
      setValues((prev) => ({ ...prev, [newField.id]: true }));
      setActiveFieldId(newField.id);
      setInteractionMode('fill');
      return;
    }

    const isDate = interactionMode === 'add-date';
    const w = isDate ? 0.2 : 0.28;
    const h = 0.032;
    const newField: DetectedFormField = {
      id: `manual-txt-${crypto.randomUUID().slice(0, 6)}`,
      pageIndex: activePageIndex,
      kind: isDate ? 'text' : 'textarea',
      source: 'manual',
      label: isDate ? 'Date' : `Custom Text ${fields.filter((f) => f.source === 'manual').length + 1}`,
      x: Math.min(1 - w, Math.max(0, normX - w / 2)),
      y: Math.min(1 - h, Math.max(0, normY - h / 2)),
      w,
      h,
      fontSize: 10.5,
      autoFit: true,
      textAlign: 'left',
    };
    setFields((prev) => [...prev, newField]);
    setValues((prev) => ({ ...prev, [newField.id]: isDate ? getTodayDateString() : '' }));
    setActiveFieldId(newField.id);
    setInteractionMode('fill');
  }

  function handleQuickPlaceText(normX: number, normY: number) {
    const w = 0.24;
    const h = 0.036;
    const newField: DetectedFormField = {
      id: `manual-txt-${crypto.randomUUID().slice(0, 6)}`,
      pageIndex: activePageIndex,
      kind: 'textarea',
      source: 'manual',
      label: `Custom Cell ${fields.filter((f) => f.source === 'manual').length + 1}`,
      x: Math.min(1 - w, Math.max(0, normX)),
      y: Math.min(1 - h, Math.max(0, normY - h / 2)),
      w,
      h,
      fontSize: 10.5,
      autoFit: true,
      textAlign: 'left',
    };
    setFields((prev) => [...prev, newField]);
    setValues((prev) => ({ ...prev, [newField.id]: '' }));
    setActiveFieldId(newField.id);
  }

  function handleUpdateFieldRect(
    fieldId: string,
    nextX: number,
    nextY: number,
    nextW: number,
    nextH: number
  ) {
    setFields((prev) =>
      prev.map((f) =>
        f.id === fieldId ? { ...f, x: nextX, y: nextY, w: nextW, h: nextH } : f
      )
    );
  }

  function handleUpdateFieldStyle(
    fieldId: string,
    patch: Partial<Pick<DetectedFormField, 'kind' | 'fontSize' | 'autoFit' | 'textAlign' | 'imageFit'>>
  ) {
    setFields((prev) =>
      prev.map((f) => (f.id === fieldId ? { ...f, ...patch } : f))
    );
  }

  function handleDeleteField(fieldId: string) {
    setFields((prev) => prev.filter((f) => f.id !== fieldId));
    if (activeFieldId === fieldId) {
      setActiveFieldId(null);
    }
  }

  async function handleExportPdf() {
    if (!pdfBytes || exporting) return;
    setErrorBanner('');
    setExporting(true);
    try {
      const { buildFilledFormPdf, downloadFilledPdf } = await import('./formExporter');
      const outBytes = await buildFilledFormPdf(pdfBytes, fields, values, imageAssets, {
        flatten: flattenOnExport,
      });
      const stem = fileName.replace(/\.pdf$/i, '') || 'application-form';
      downloadFilledPdf(outBytes, `${stem}-filled.pdf`);
      flashStatus('Filled PDF downloaded.');
    } catch {
      setErrorBanner('Failed to compile filled PDF.');
    } finally {
      setExporting(false);
    }
  }

  function handleExportFormJson() {
    const payload = JSON.stringify({ fileName, values, exportedAt: new Date().toISOString() }, null, 2);
    const bytes = new TextEncoder().encode(payload);
    const blob = new Blob([new Uint8Array(bytes)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${(fileName.replace(/\.pdf$/i, '') || 'form')}-values.json`;
    a.click();
    URL.revokeObjectURL(url);
    flashStatus('Form values JSON exported.');
  }

  async function handleImportFormJson(file: File | undefined) {
    if (!file) return;
    try {
      const parsed = JSON.parse(await file.text()) as { values?: FieldValueMap };
      if (!parsed.values || typeof parsed.values !== 'object') {
        throw new Error('Invalid form JSON.');
      }
      setValues((prev) => ({ ...prev, ...parsed.values }));
      flashStatus('Imported form values from JSON.');
    } catch {
      setErrorBanner('Invalid form JSON file.');
    }
  }

  const activeField = useMemo(
    () => fields.find((f) => f.id === activeFieldId) ?? null,
    [fields, activeFieldId]
  );

  const sidebarItems = useMemo(() => {
    const visibleFields =
      pageFilter === 'current'
        ? fields.filter((f) => f.pageIndex === activePageIndex)
        : fields;

    const seenKeys = new Set<string>();
    const grouped: Array<{ key: string; field: DetectedFormField; radioOptions?: DetectedFormField[] }> = [];

    for (const field of visibleFields) {
      const valKey = getFieldValueKey(field);
      if (field.kind === 'radio' && field.groupName) {
        if (seenKeys.has(valKey)) continue;
        seenKeys.add(valKey);
        const options = visibleFields.filter(
          (f) => f.kind === 'radio' && f.groupName === field.groupName
        );
        grouped.push({ key: valKey, field, radioOptions: options });
      } else {
        if (seenKeys.has(valKey) && field.source === 'acroform') continue;
        seenKeys.add(valKey);
        grouped.push({ key: valKey, field });
      }
    }
    return grouped;
  }, [fields, pageFilter, activePageIndex]);

  const filledCount = useMemo(() => {
    let count = 0;
    const checkedKeys = new Set<string>();
    for (const field of fields) {
      const key = getFieldValueKey(field);
      if (checkedKeys.has(key)) continue;
      checkedKeys.add(key);
      const val = values[key];
      if (typeof val === 'boolean') {
        if (val) count += 1;
      } else if (typeof val === 'string' && val.trim().length > 0) {
        count += 1;
      }
    }
    return { filled: count, total: checkedKeys.size };
  }, [fields, values]);

  return (
    <div className="space-y-4">
      <DropOverlay
        onDropFiles={(dropped) => void handleIncomingFiles(dropped)}
        acceptLabel="PDF Forms (.pdf) or Photos (JPG/PNG) • 100% local"
        title="Drop PDF form or photo to load"
        subtitle="PDF forms auto-detect fields, tables, and photo boxes locally"
      />

      <input
        ref={fileInputRef}
        type="file"
        accept="application/pdf,.pdf"
        onChange={(e) => {
          const picked = e.target.files ? Array.from(e.target.files) : [];
          e.target.value = '';
          void handleIncomingFiles(picked);
        }}
        className="hidden"
      />

      <input
        ref={photoInputRef}
        type="file"
        accept="image/*"
        onChange={(e) => {
          const picked = e.target.files?.[0];
          const targetId = pendingPhotoTargetFieldRef.current;
          pendingPhotoTargetFieldRef.current = null;
          e.target.value = '';
          void handleUploadPhotoFile(picked, targetId);
        }}
        className="hidden"
      />

      <input
        ref={sigUploadInputRef}
        type="file"
        accept="image/*"
        onChange={(e) => {
          const picked = e.target.files?.[0];
          e.target.value = '';
          void handleUploadSignatureFile(picked);
        }}
        className="hidden"
      />

      {errorBanner && (
        <div
          role="alert"
          className="flex items-start justify-between gap-3 rounded-lg border border-red-500/30 bg-red-500/10 px-3.5 py-2.5 text-xs text-red-700 dark:text-red-300"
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

      {!pdfBytes ? (
        <div className="space-y-4">
          <EmptyWorkbench
            icon={<FileText className="h-5 w-5" />}
            title="Drop any PDF application form"
            description="Automatically detects fillable text inputs, checkboxes, table cells, photo boxes, and signature lines so you can type, check boxes, insert photos, sign, and export a flattened PDF."
            primaryActionLabel="Upload PDF Form"
            onPrimaryAction={() => fileInputRef.current?.click()}
            sampleActionLabel="Load Sample Job Form"
            onLoadSample={() => void handleLoadSampleAcroForm()}
            accept="application/pdf,.pdf"
            multiple={false}
            onFilesSelected={(picked) => void handleIncomingFiles(picked)}
            hint="Zero uploads • Works offline with AcroForm & flat PDFs"
          />

          <div className="flex flex-wrap items-center justify-center gap-2">
            <button
              type="button"
              onClick={() => void handleLoadSampleFlatForm()}
              className="inline-flex h-8 items-center gap-1.5 rounded-md border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#111113] px-3 text-xs font-medium text-zinc-700 transition-colors hover:border-zinc-400 hover:text-zinc-950 dark:text-zinc-300 dark:hover:border-zinc-600 dark:hover:text-white"
            >
              <ScanSearch className="h-3.5 w-3.5" />
              <span>Try Flat Form Auto-Detection Sample</span>
            </button>
          </div>
        </div>
      ) : (
        <div className="grid gap-4 lg:grid-cols-[360px_minmax(0,1fr)] lg:items-start">
          <aside className="rounded-xl border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#111113] overflow-hidden">
            <div className="border-b border-zinc-200/80 dark:border-zinc-800/80 p-3.5 space-y-2.5">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="truncate text-xs font-semibold text-zinc-950 dark:text-white">
                    {fileName}
                  </p>
                  <div className="mt-1 flex flex-wrap items-center gap-1.5 font-mono text-[10px] tabular-readout text-zinc-500 dark:text-zinc-400">
                    <span>{acroCount} AcroForm</span>
                    <span>•</span>
                    <span>{detectedCount} Auto-Detected</span>
                    <span>•</span>
                    <span>
                      {filledCount.filled}/{filledCount.total} filled
                    </span>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="inline-flex h-7 shrink-0 items-center gap-1 rounded-md border border-zinc-200/80 dark:border-zinc-800/80 px-2 text-[11px] font-medium text-zinc-700 hover:border-zinc-400 dark:text-zinc-300 dark:hover:border-zinc-600"
                >
                  <Upload className="h-3 w-3" />
                  <span>Open</span>
                </button>
              </div>

              <div className="flex flex-wrap gap-1.5">
                <button
                  type="button"
                  onClick={() => void handleRescanFlatFields()}
                  disabled={loading}
                  className="inline-flex h-7 flex-1 items-center justify-center gap-1 rounded-md border border-zinc-200/80 dark:border-zinc-800/80 bg-zinc-50 dark:bg-[#09090B] px-2 text-[11px] font-medium text-zinc-700 hover:border-zinc-400 dark:text-zinc-300 dark:hover:border-zinc-600 disabled:opacity-50"
                >
                  <ScanSearch className="h-3 w-3" />
                  <span>Re-scan Flat Fields</span>
                </button>
                <button
                  type="button"
                  onClick={handleResetValues}
                  className="inline-flex h-7 items-center justify-center gap-1 rounded-md border border-zinc-200/80 dark:border-zinc-800/80 bg-zinc-50 dark:bg-[#09090B] px-2.5 text-[11px] font-medium text-zinc-700 hover:border-zinc-400 dark:text-zinc-300 dark:hover:border-zinc-600"
                >
                  <RotateCcw className="h-3 w-3" />
                  <span>Reset</span>
                </button>
              </div>

              {statusNotice && (
                <p role="status" className="font-mono text-[11px] text-emerald-600 dark:text-emerald-400">
                  {statusNotice}
                </p>
              )}
            </div>

            <InspectorSection
              title="Detected Form Fields"
              badge={String(sidebarItems.length)}
              action={
                <SegmentedControl
                  value={pageFilter}
                  onChange={setPageFilter}
                  size="sm"
                  ariaLabel="Filter fields by page"
                  options={[
                    { value: 'current', label: `P.${activePageIndex + 1}` },
                    { value: 'all', label: 'All' },
                  ]}
                />
              }
            >
              {sidebarItems.length === 0 ? (
                <p className="py-2 text-xs text-zinc-500 dark:text-zinc-400">
                  No fields detected on this page. Double-click anywhere on the PDF or use{' '}
                  <span className="font-mono">+ Text</span> / <span className="font-mono">+ Photo</span>.
                </p>
              ) : (
                <div className="max-h-72 space-y-2.5 overflow-y-auto pr-1">
                  {sidebarItems.map(({ key, field, radioOptions }) => {
                    const val = values[key];
                    const isActive = activeFieldId === field.id;

                    if (field.kind === 'checkbox') {
                      return (
                        <label
                          key={field.id}
                          onClick={() => {
                            setActivePageIndex(field.pageIndex);
                            setActiveFieldId(field.id);
                          }}
                          className={`flex cursor-pointer items-center justify-between gap-2 rounded-lg border px-2.5 py-2 text-xs transition-colors ${
                            isActive
                              ? 'border-zinc-950 bg-zinc-50 dark:border-white dark:bg-zinc-900'
                              : 'border-zinc-200/80 dark:border-zinc-800/80 hover:border-zinc-300 dark:hover:border-zinc-700'
                          }`}
                        >
                          <span className="min-w-0 truncate font-medium text-zinc-800 dark:text-zinc-200">
                            {field.label}
                          </span>
                          <input
                            type="checkbox"
                            checked={Boolean(val)}
                            disabled={field.readOnly}
                            onChange={(e) => handleChangeValue(key, e.target.checked)}
                            className="h-4 w-4 accent-zinc-950 dark:accent-white"
                          />
                        </label>
                      );
                    }

                    if (field.kind === 'radio' && radioOptions) {
                      return (
                        <div
                          key={key}
                          className="rounded-lg border border-zinc-200/80 dark:border-zinc-800/80 p-2.5"
                        >
                          <p className="text-[11px] font-medium text-zinc-600 dark:text-zinc-400">
                            {field.label.split(':')[0]}
                          </p>
                          <div className="mt-1.5 flex flex-wrap gap-1.5">
                            {radioOptions.map((opt) => {
                              const selected = val === opt.radioValue;
                              return (
                                <button
                                  key={opt.id}
                                  type="button"
                                  onClick={() => {
                                    setActivePageIndex(opt.pageIndex);
                                    setActiveFieldId(opt.id);
                                    if (opt.radioValue) {
                                      handleChangeValue(key, opt.radioValue);
                                    }
                                  }}
                                  className={`rounded-md border px-2.5 py-1 text-xs font-medium transition-colors ${
                                    selected
                                      ? 'border-zinc-950 bg-zinc-950 text-white dark:border-white dark:bg-white dark:text-zinc-950'
                                      : 'border-zinc-200/80 dark:border-zinc-800/80 text-zinc-700 dark:text-zinc-300'
                                  }`}
                                >
                                  {opt.radioValue}
                                </button>
                              );
                            })}
                          </div>
                        </div>
                      );
                    }

                    if (field.kind === 'signature' || field.kind === 'image') {
                      const assignedAsset = typeof val === 'string' ? imageAssets.get(val) : undefined;
                      return (
                        <div
                          key={field.id}
                          onClick={() => {
                            setActivePageIndex(field.pageIndex);
                            setActiveFieldId(field.id);
                          }}
                          className={`flex items-center justify-between gap-2 rounded-lg border px-2.5 py-2 text-xs ${
                            isActive
                              ? 'border-zinc-950 bg-zinc-50 dark:border-white dark:bg-zinc-900'
                              : 'border-zinc-200/80 dark:border-zinc-800/80'
                          }`}
                        >
                          <span className="min-w-0 truncate font-medium text-zinc-700 dark:text-zinc-300">
                            {field.label}
                          </span>
                          <div className="flex shrink-0 items-center gap-1">
                            {field.kind === 'image' ? (
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  pendingPhotoTargetFieldRef.current = field.id;
                                  photoInputRef.current?.click();
                                }}
                                className="rounded border border-zinc-200/80 dark:border-zinc-700 px-2 py-0.5 text-[10px] font-medium text-zinc-700 hover:border-zinc-400 dark:text-zinc-300"
                              >
                                {assignedAsset ? 'Replace' : 'Upload'}
                              </button>
                            ) : (
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  handleRequestSignatureForField(field.id);
                                }}
                                className="rounded border border-zinc-200/80 dark:border-zinc-700 px-2 py-0.5 text-[10px] font-medium text-zinc-700 hover:border-zinc-400 dark:text-zinc-300"
                              >
                                {assignedAsset ? 'Re-stamp' : 'Sign'}
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                handleDeleteField(field.id);
                              }}
                              aria-label={`Remove ${field.label}`}
                              className="text-zinc-400 hover:text-red-500"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        </div>
                      );
                    }

                    return (
                      <div
                        key={field.id}
                        onClick={() => {
                          setActivePageIndex(field.pageIndex);
                          setActiveFieldId(field.id);
                        }}
                        className={`rounded-lg border p-2 transition-colors ${
                          isActive
                            ? 'border-zinc-950 bg-zinc-50/70 dark:border-white dark:bg-zinc-900/50'
                            : 'border-zinc-200/80 dark:border-zinc-800/80'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <label className="truncate text-[11px] font-medium text-zinc-600 dark:text-zinc-400">
                            {field.label}
                          </label>
                          {field.source !== 'acroform' && (
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                handleDeleteField(field.id);
                              }}
                              aria-label={`Remove ${field.label}`}
                              className="text-zinc-400 hover:text-red-500"
                            >
                              <Trash2 className="h-3 w-3" />
                            </button>
                          )}
                        </div>

                        {field.kind === 'select' ? (
                          <select
                            value={typeof val === 'string' ? val : ''}
                            disabled={field.readOnly}
                            onChange={(e) => handleChangeValue(key, e.target.value)}
                            className="mt-1 w-full rounded-md border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#09090B] px-2 py-1 text-xs text-zinc-950 dark:text-zinc-100 outline-none"
                          >
                            <option value="">Select...</option>
                            {(field.options ?? []).map((opt) => (
                              <option key={opt} value={opt}>
                                {opt}
                              </option>
                            ))}
                          </select>
                        ) : field.kind === 'textarea' ? (
                          <textarea
                            rows={2}
                            value={typeof val === 'string' ? val : ''}
                            readOnly={field.readOnly}
                            onChange={(e) => handleChangeValue(key, e.target.value)}
                            className="mt-1 w-full rounded-md border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#09090B] px-2 py-1 text-xs text-zinc-950 dark:text-zinc-100 outline-none"
                          />
                        ) : (
                          <input
                            type="text"
                            value={typeof val === 'string' ? val : ''}
                            readOnly={field.readOnly}
                            onChange={(e) => handleChangeValue(key, e.target.value)}
                            className="mt-1 w-full rounded-md border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#09090B] px-2 py-1 text-xs text-zinc-950 dark:text-zinc-100 outline-none"
                          />
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </InspectorSection>

            {activeField && (activeField.kind === 'text' || activeField.kind === 'textarea') && (
              <InspectorSection title="Selected Field Layout">
                <div className="space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="truncate text-[11px] font-medium text-zinc-600 dark:text-zinc-400">
                      {activeField.label}
                    </span>
                    {activeField.source !== 'acroform' && (
                      <SegmentedControl<'text' | 'textarea'>
                        value={activeField.kind === 'textarea' ? 'textarea' : 'text'}
                        onChange={(nextKind) =>
                          handleUpdateFieldStyle(activeField.id, { kind: nextKind })
                        }
                        size="sm"
                        ariaLabel="Field line mode"
                        options={[
                          { value: 'text', label: '1-Line' },
                          { value: 'textarea', label: 'Wrap' },
                        ]}
                      />
                    )}
                  </div>

                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] text-zinc-500 dark:text-zinc-400">Align</span>
                    <SegmentedControl<FieldTextAlign>
                      value={activeField.textAlign ?? 'left'}
                      onChange={(align) =>
                        handleUpdateFieldStyle(activeField.id, { textAlign: align })
                      }
                      size="sm"
                      ariaLabel="Text alignment"
                      options={[
                        { value: 'left', label: 'Left' },
                        { value: 'center', label: 'Center' },
                        { value: 'right', label: 'Right' },
                      ]}
                    />
                  </div>

                  <SliderField
                    label="Base Font Size"
                    value={activeField.fontSize ?? 10.5}
                    min={7}
                    max={16}
                    step={0.5}
                    unit="pt"
                    onChange={(size) =>
                      handleUpdateFieldStyle(activeField.id, { fontSize: size })
                    }
                  />

                  <label className="flex cursor-pointer items-center gap-2 text-xs text-zinc-700 dark:text-zinc-300">
                    <input
                      type="checkbox"
                      checked={activeField.autoFit ?? true}
                      onChange={(e) =>
                        handleUpdateFieldStyle(activeField.id, { autoFit: e.target.checked })
                      }
                      className="h-3.5 w-3.5 accent-zinc-950 dark:accent-white"
                    />
                    <span>Auto-shrink text to fit inside cell neatly</span>
                  </label>
                </div>
              </InspectorSection>
            )}

            {activeField && activeField.kind === 'image' && (
              <InspectorSection title="Selected Photo Layout">
                <div className="space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] text-zinc-500 dark:text-zinc-400">Photo Fit</span>
                    <SegmentedControl<ImageFitMode>
                      value={activeField.imageFit ?? 'cover'}
                      onChange={(fit) =>
                        handleUpdateFieldStyle(activeField.id, { imageFit: fit })
                      }
                      size="sm"
                      ariaLabel="Photo fit mode"
                      options={[
                        { value: 'cover', label: 'Fill Box' },
                        { value: 'contain', label: 'Fit Inside' },
                      ]}
                    />
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      pendingPhotoTargetFieldRef.current = activeField.id;
                      photoInputRef.current?.click();
                    }}
                    className="inline-flex h-8 w-full items-center justify-center gap-1.5 rounded-md bg-zinc-950 text-xs font-medium text-white hover:bg-zinc-800 dark:bg-white dark:text-zinc-950 dark:hover:bg-zinc-200"
                  >
                    <ImagePlus className="h-3.5 w-3.5" />
                    <span>Choose Photo</span>
                  </button>
                </div>
              </InspectorSection>
            )}

            <InspectorSection title="Photo Upload" defaultOpen={false}>
              <div className="space-y-2">
                {currentPhoto && (
                  <div className="flex items-center gap-2.5 rounded-lg border border-zinc-200/80 dark:border-zinc-800/80 bg-zinc-50 dark:bg-[#09090B] p-2">
                    <img
                      src={currentPhoto.previewUrl}
                      alt="Uploaded photo preview"
                      className="h-12 w-10 rounded border border-zinc-200 object-cover"
                    />
                    <div className="min-w-0 flex-1 text-[11px] text-zinc-600 dark:text-zinc-400">
                      {interactionMode === 'add-image'
                        ? 'Click anywhere on the PDF page to drop this photo.'
                        : 'Photo ready. Click a detected photo box or click Place, then click the PDF.'}
                    </div>
                  </div>
                )}
                <div className="flex gap-1.5">
                  <button
                    type="button"
                    onClick={() => {
                      pendingPhotoTargetFieldRef.current =
                        activeField?.kind === 'image' ? activeField.id : null;
                      photoInputRef.current?.click();
                    }}
                    className="inline-flex h-8 flex-1 items-center justify-center gap-1.5 rounded-md border border-zinc-200/80 dark:border-zinc-800/80 bg-zinc-50 dark:bg-[#09090B] px-2.5 text-xs font-medium text-zinc-700 hover:border-zinc-400 hover:text-zinc-950 dark:text-zinc-300 dark:hover:border-zinc-600 dark:hover:text-white"
                  >
                    <ImagePlus className="h-3.5 w-3.5" />
                    <span>{currentPhoto ? 'Change Photo' : 'Upload Photo'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setInteractionMode('add-image');
                      flashStatus('Click anywhere on the PDF page to place your photo.');
                    }}
                    disabled={!currentPhoto}
                    className="inline-flex h-8 items-center justify-center rounded-md bg-zinc-950 px-3 text-xs font-medium text-white hover:bg-zinc-800 disabled:opacity-45 dark:bg-white dark:text-zinc-950 dark:hover:bg-zinc-200"
                  >
                    Place
                  </button>
                </div>
              </div>
            </InspectorSection>

            <InspectorSection title="Signature" defaultOpen={false}>
              <div className="space-y-2.5">
                <div className="overflow-hidden rounded-lg border border-dashed border-zinc-300 dark:border-zinc-700 bg-white">
                  <canvas
                    ref={sigPadRef}
                    width={440}
                    height={130}
                    onPointerDown={handlePadDown}
                    onPointerMove={handlePadMove}
                    onPointerUp={handlePadUp}
                    onPointerCancel={handlePadUp}
                    className="block h-24 w-full touch-none cursor-crosshair"
                  />
                </div>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={clearPad}
                    disabled={!padHasInk}
                    className="inline-flex h-7 items-center gap-1 rounded-md border border-zinc-200/80 dark:border-zinc-800/80 px-2.5 text-[11px] font-medium text-zinc-600 hover:text-zinc-950 disabled:opacity-45 dark:text-zinc-400 dark:hover:text-white"
                  >
                    <Eraser className="h-3 w-3" />
                    <span>Clear</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setInteractionMode('add-signature')}
                    disabled={!currentSignature}
                    className="inline-flex h-7 flex-1 items-center justify-center gap-1 rounded-md bg-zinc-950 px-2.5 text-[11px] font-medium text-white hover:bg-zinc-800 disabled:opacity-45 dark:bg-white dark:text-zinc-950 dark:hover:bg-zinc-200"
                  >
                    <PenTool className="h-3 w-3" />
                    <span>Click PDF to Place</span>
                  </button>
                </div>

                <div className="border-t border-zinc-200/80 dark:border-zinc-800/80 pt-2 space-y-1.5">
                  <label className="flex cursor-pointer items-center gap-2 text-[11px] text-zinc-600 dark:text-zinc-400">
                    <input
                      type="checkbox"
                      checked={removeSigPaperBg}
                      onChange={(e) => setRemoveSigPaperBg(e.target.checked)}
                      className="h-3 w-3 accent-zinc-950 dark:accent-white"
                    />
                    <span>Remove white paper background on upload</span>
                  </label>
                  <button
                    type="button"
                    onClick={() => sigUploadInputRef.current?.click()}
                    className="inline-flex h-7 w-full items-center justify-center gap-1.5 rounded-md border border-zinc-200/80 dark:border-zinc-800/80 bg-zinc-50 dark:bg-[#09090B] px-2.5 text-[11px] font-medium text-zinc-700 hover:border-zinc-400 dark:text-zinc-300 dark:hover:border-zinc-600"
                  >
                    <Upload className="h-3 w-3" />
                    <span>Upload Signature Image (PNG/JPG)</span>
                  </button>
                </div>
              </div>
            </InspectorSection>

            <InspectorSection title="Quick Auto-Fill Profile" defaultOpen={false}>
              <div className="space-y-2">
                <input
                  value={profile.fullName}
                  onChange={(e) => setProfile((p) => ({ ...p, fullName: e.target.value }))}
                  placeholder="Full Name"
                  className="w-full rounded-md border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#09090B] px-2.5 py-1.5 text-xs outline-none"
                />
                <input
                  value={profile.email}
                  onChange={(e) => setProfile((p) => ({ ...p, email: e.target.value }))}
                  placeholder="Email Address"
                  className="w-full rounded-md border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#09090B] px-2.5 py-1.5 text-xs outline-none"
                />
                <div className="grid grid-cols-2 gap-1.5">
                  <input
                    value={profile.phone}
                    onChange={(e) => setProfile((p) => ({ ...p, phone: e.target.value }))}
                    placeholder="Phone"
                    className="w-full rounded-md border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#09090B] px-2.5 py-1.5 text-xs outline-none"
                  />
                  <input
                    value={profile.location}
                    onChange={(e) => setProfile((p) => ({ ...p, location: e.target.value }))}
                    placeholder="City / Location"
                    className="w-full rounded-md border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#09090B] px-2.5 py-1.5 text-xs outline-none"
                  />
                </div>
                <input
                  value={profile.currentRole}
                  onChange={(e) => setProfile((p) => ({ ...p, currentRole: e.target.value }))}
                  placeholder="Target Position / Role"
                  className="w-full rounded-md border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#09090B] px-2.5 py-1.5 text-xs outline-none"
                />
                <input
                  value={profile.portfolio}
                  onChange={(e) => setProfile((p) => ({ ...p, portfolio: e.target.value }))}
                  placeholder="Portfolio / LinkedIn URL"
                  className="w-full rounded-md border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#09090B] px-2.5 py-1.5 text-xs outline-none"
                />
                <button
                  type="button"
                  onClick={handleAutoFill}
                  className="inline-flex h-8 w-full items-center justify-center gap-1.5 rounded-md bg-zinc-950 text-xs font-medium text-white hover:bg-zinc-800 dark:bg-white dark:text-zinc-950 dark:hover:bg-zinc-200"
                >
                  <Wand2 className="h-3.5 w-3.5" />
                  <span>Auto-Fill Matching Fields</span>
                </button>
              </div>
            </InspectorSection>

            <InspectorSection title="Export Filled PDF">
              <div className="space-y-2.5">
                <label className="flex cursor-pointer items-center gap-2 text-xs text-zinc-700 dark:text-zinc-300">
                  <input
                    type="checkbox"
                    checked={flattenOnExport}
                    onChange={(e) => setFlattenOnExport(e.target.checked)}
                    className="h-3.5 w-3.5 accent-zinc-950 dark:accent-white"
                  />
                  <span>Flatten fields into PDF (lock values)</span>
                </label>

                <button
                  type="button"
                  onClick={() => void handleExportPdf()}
                  disabled={exporting}
                  className="inline-flex h-9 w-full items-center justify-center gap-1.5 rounded-md bg-zinc-950 text-xs font-semibold text-white transition-colors hover:bg-zinc-800 disabled:opacity-50 dark:bg-white dark:text-zinc-950 dark:hover:bg-zinc-200"
                >
                  <Download className="h-3.5 w-3.5" />
                  <span>{exporting ? 'Exporting PDF...' : 'Download Filled PDF'}</span>
                </button>

                <div className="flex gap-1.5 pt-1">
                  <button
                    type="button"
                    onClick={handleExportFormJson}
                    className="inline-flex h-7 flex-1 items-center justify-center gap-1 rounded-md border border-zinc-200/80 dark:border-zinc-800/80 px-2 text-[11px] font-medium text-zinc-600 hover:border-zinc-400 hover:text-zinc-950 dark:text-zinc-400 dark:hover:border-zinc-600 dark:hover:text-white"
                  >
                    <span>Export JSON</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => jsonInputRef.current?.click()}
                    className="inline-flex h-7 flex-1 items-center justify-center gap-1 rounded-md border border-zinc-200/80 dark:border-zinc-800/80 px-2 text-[11px] font-medium text-zinc-600 hover:border-zinc-400 hover:text-zinc-950 dark:text-zinc-400 dark:hover:border-zinc-600 dark:hover:text-white"
                  >
                    <span>Import JSON</span>
                  </button>
                  <input
                    ref={jsonInputRef}
                    type="file"
                    accept="application/json"
                    onChange={(e) => {
                      const picked = e.target.files?.[0];
                      e.target.value = '';
                      void handleImportFormJson(picked);
                    }}
                    className="hidden"
                  />
                </div>
              </div>
            </InspectorSection>
          </aside>

          <div className="space-y-3 min-w-0">
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#111113] px-3 py-2">
              <div className="flex flex-wrap items-center gap-2">
                <SegmentedControl
                  value={interactionMode}
                  onChange={setInteractionMode}
                  size="sm"
                  ariaLabel="Form interaction mode"
                  options={MODE_OPTIONS}
                />
                {interactionMode !== 'fill' ? (
                  <span className="inline-flex items-center gap-1 font-mono text-[11px] text-zinc-600 dark:text-zinc-400">
                    <Sparkles className="h-3 w-3" />
                    <span>Click anywhere on page to place</span>
                  </span>
                ) : (
                  <span className="hidden xl:inline font-mono text-[10px] text-zinc-500 dark:text-zinc-400">
                    Double-click any blank spot to add a cell
                  </span>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => setShowHighlights((prev) => !prev)}
                  className={`inline-flex h-7 items-center gap-1 rounded-md border px-2 text-xs font-medium transition-colors ${
                    showHighlights
                      ? 'border-zinc-950 bg-zinc-950 text-white dark:border-white dark:bg-white dark:text-zinc-950'
                      : 'border-zinc-200/80 dark:border-zinc-800/80 text-zinc-600 dark:text-zinc-400'
                  }`}
                >
                  <Eye className="h-3 w-3" />
                  <span>Highlights</span>
                </button>

                <SegmentedControl
                  value={zoom}
                  onChange={setZoom}
                  size="sm"
                  ariaLabel="Zoom level"
                  options={ZOOM_OPTIONS}
                />

                {pageCount > 1 && (
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      disabled={activePageIndex === 0}
                      onClick={() => setActivePageIndex((i) => Math.max(0, i - 1))}
                      aria-label="Previous page"
                      className="inline-flex h-7 w-7 items-center justify-center rounded-md border border-zinc-200/80 dark:border-zinc-800/80 text-zinc-600 hover:text-zinc-950 disabled:opacity-40 dark:text-zinc-400 dark:hover:text-white"
                    >
                      <ChevronLeft className="h-3.5 w-3.5" />
                    </button>
                    <span className="px-1 font-mono text-xs tabular-readout text-zinc-600 dark:text-zinc-400">
                      {activePageIndex + 1}/{pageCount}
                    </span>
                    <button
                      type="button"
                      disabled={activePageIndex >= pageCount - 1}
                      onClick={() => setActivePageIndex((i) => Math.min(pageCount - 1, i + 1))}
                      aria-label="Next page"
                      className="inline-flex h-7 w-7 items-center justify-center rounded-md border border-zinc-200/80 dark:border-zinc-800/80 text-zinc-600 hover:text-zinc-950 disabled:opacity-40 dark:text-zinc-400 dark:hover:text-white"
                    >
                      <ChevronRight className="h-3.5 w-3.5" />
                    </button>
                  </div>
                )}
              </div>
            </div>

            <FormStage
              docKey={docKey}
              pdfBytes={pdfBytes}
              pageIndex={activePageIndex}
              zoom={zoom}
              fields={fields}
              values={values}
              activeFieldId={activeFieldId}
              interactionMode={interactionMode}
              showHighlights={showHighlights}
              imageAssets={imageAssets}
              onSelectField={setActiveFieldId}
              onChangeValue={handleChangeValue}
              onPlaceField={handlePlaceManualField}
              onQuickPlaceText={handleQuickPlaceText}
              onRequestPhotoForField={handleRequestPhotoForField}
              onRequestSignatureForField={handleRequestSignatureForField}
              onUpdateFieldRect={handleUpdateFieldRect}
              onDeleteField={handleDeleteField}
            />
          </div>
        </div>
      )}
    </div>
  );
}
