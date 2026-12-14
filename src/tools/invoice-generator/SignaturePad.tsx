import { useEffect, useRef, useState, type PointerEvent } from 'react';
import { Eraser, Lock, PenTool } from 'lucide-react';
import { openProModal } from '../../lib/license';

interface SignaturePadProps {
  isPro: boolean;
  signatureDataUrl: string;
  signatureName: string;
  onChangeSignature: (dataUrl: string) => void;
  onChangeSignatureName: (name: string) => void;
}

const CANVAS_CSS_WIDTH = 440;
const CANVAS_CSS_HEIGHT = 124;

function setupCanvasContext(canvas: HTMLCanvasElement): CanvasRenderingContext2D | null {
  const dpr = Math.max(1, Math.min(window.devicePixelRatio || 1, 2));
  if (canvas.width !== CANVAS_CSS_WIDTH * dpr || canvas.height !== CANVAS_CSS_HEIGHT * dpr) {
    canvas.width = CANVAS_CSS_WIDTH * dpr;
    canvas.height = CANVAS_CSS_HEIGHT * dpr;
  }
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.lineWidth = 2.1;
  ctx.strokeStyle = '#09090b';
  return ctx;
}

export default function SignaturePad({
  isPro,
  signatureDataUrl,
  signatureName,
  onChangeSignature,
  onChangeSignatureName,
}: SignaturePadProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const isDrawingRef = useRef(false);
  const lastPointRef = useRef<{ x: number; y: number } | null>(null);
  const lastEmittedRef = useRef<string | null>(null);
  const [hasStrokes, setHasStrokes] = useState(Boolean(signatureDataUrl));

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = setupCanvasContext(canvas);
    if (!ctx) return;

    if (lastEmittedRef.current === signatureDataUrl) {
      return;
    }
    lastEmittedRef.current = signatureDataUrl;

    if (signatureDataUrl) {
      let cancelled = false;
      const img = new window.Image();
      img.onload = () => {
        if (cancelled) return;
        ctx.clearRect(0, 0, CANVAS_CSS_WIDTH, CANVAS_CSS_HEIGHT);
        ctx.drawImage(img, 0, 0, CANVAS_CSS_WIDTH, CANVAS_CSS_HEIGHT);
      };
      img.src = signatureDataUrl;
      setHasStrokes(true);
      return () => {
        cancelled = true;
      };
    }

    ctx.clearRect(0, 0, CANVAS_CSS_WIDTH, CANVAS_CSS_HEIGHT);
    setHasStrokes(false);
  }, [signatureDataUrl]);

  function getRelativePoint(e: PointerEvent<HTMLCanvasElement>): { x: number; y: number } {
    const canvas = canvasRef.current;
    if (!canvas) return { x: 0, y: 0 };
    const rect = canvas.getBoundingClientRect();
    const scaleX = CANVAS_CSS_WIDTH / rect.width;
    const scaleY = CANVAS_CSS_HEIGHT / rect.height;
    return {
      x: (e.clientX - rect.left) * scaleX,
      y: (e.clientY - rect.top) * scaleY,
    };
  }

  function handlePointerDown(e: PointerEvent<HTMLCanvasElement>) {
    if (!isPro) {
      openProModal();
      return;
    }
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = setupCanvasContext(canvas);
    if (!ctx) return;

    canvas.setPointerCapture(e.pointerId);
    const pt = getRelativePoint(e);
    isDrawingRef.current = true;
    lastPointRef.current = pt;

    ctx.beginPath();
    ctx.moveTo(pt.x, pt.y);
    ctx.lineTo(pt.x + 0.1, pt.y + 0.1);
    ctx.stroke();
    setHasStrokes(true);
  }

  function handlePointerMove(e: PointerEvent<HTMLCanvasElement>) {
    if (!isDrawingRef.current || !isPro) return;
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    const prev = lastPointRef.current;
    if (!canvas || !ctx || !prev) return;

    const pt = getRelativePoint(e);
    ctx.beginPath();
    ctx.moveTo(prev.x, prev.y);
    ctx.lineTo(pt.x, pt.y);
    ctx.stroke();
    lastPointRef.current = pt;
  }

  function finishStroke(e: PointerEvent<HTMLCanvasElement>) {
    if (!isDrawingRef.current) return;
    const canvas = canvasRef.current;
    if (canvas && canvas.hasPointerCapture(e.pointerId)) {
      canvas.releasePointerCapture(e.pointerId);
    }
    isDrawingRef.current = false;
    lastPointRef.current = null;

    if (canvas) {
      const dataUrl = canvas.toDataURL('image/png');
      lastEmittedRef.current = dataUrl;
      onChangeSignature(dataUrl);
    }
  }

  function handleClear() {
    if (!isPro) {
      openProModal();
      return;
    }
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (ctx) {
      ctx.clearRect(0, 0, CANVAS_CSS_WIDTH, CANVAS_CSS_HEIGHT);
    }
    lastEmittedRef.current = '';
    setHasStrokes(false);
    onChangeSignature('');
  }

  return (
    <div className="space-y-2.5">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5">
          <PenTool className="h-3.5 w-3.5 text-zinc-600 dark:text-zinc-400" />
          <span className="text-xs font-medium text-zinc-700 dark:text-zinc-300">Canvas Signature</span>
          <span className="rounded border border-zinc-200/80 dark:border-zinc-700/80 bg-zinc-100 dark:bg-zinc-900 px-1.5 py-0.2 font-mono text-[10px] uppercase text-zinc-600 dark:text-zinc-400">
            Pro
          </span>
        </div>
        <button
          type="button"
          onClick={handleClear}
          disabled={!hasStrokes && isPro}
          className="inline-flex h-6 items-center gap-1 rounded border border-zinc-200/80 dark:border-zinc-800/80 px-2 text-[11px] font-medium text-zinc-600 transition-colors hover:border-zinc-300 hover:text-zinc-950 disabled:cursor-not-allowed disabled:opacity-40 dark:text-zinc-400 dark:hover:border-zinc-700 dark:hover:text-zinc-100"
        >
          <Eraser className="h-3 w-3" /> Clear
        </button>
      </div>

      <div className="relative overflow-hidden rounded-lg border border-dashed border-zinc-300 dark:border-zinc-700 bg-white">
        <canvas
          ref={canvasRef}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={finishStroke}
          onPointerCancel={finishStroke}
          className="block h-24 w-full touch-none cursor-crosshair"
        />
        <div className="pointer-events-none absolute inset-x-4 bottom-3.5 border-b border-zinc-200" />
        {!hasStrokes && isPro && (
          <div className="pointer-events-none absolute inset-0 flex items-center justify-center font-mono text-[11px] text-zinc-400">
            Draw signature with mouse or touch
          </div>
        )}
        {!isPro && (
          <button
            type="button"
            onClick={openProModal}
            className="absolute inset-0 flex flex-col items-center justify-center gap-1.5 bg-zinc-950/65 text-white backdrop-blur-[1px] transition-colors hover:bg-zinc-950/75"
          >
            <span className="inline-flex items-center gap-1.5 rounded-md bg-white px-2.5 py-1 text-xs font-semibold text-zinc-950 shadow-xs">
              <Lock className="h-3 w-3" /> Unlock Pro to Sign
            </span>
            <span className="font-mono text-[10px] text-zinc-200">Embed crisp PNG signature in PDF</span>
          </button>
        )}
      </div>

      <div>
        <label className="text-[11px] font-medium text-zinc-500 dark:text-zinc-400">Signer Label</label>
        <input
          value={signatureName}
          onChange={(e) => onChangeSignatureName(e.target.value)}
          placeholder="Authorized Signature"
          className="mt-1 w-full rounded-md border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#09090B] px-2.5 py-1.5 text-xs text-zinc-950 dark:text-zinc-100 outline-none focus:border-zinc-400 dark:focus:border-zinc-600"
        />
      </div>
    </div>
  );
}
