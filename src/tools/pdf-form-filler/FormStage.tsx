import { useEffect, useRef, useState } from 'react';
import type { PointerEvent as ReactPointerEvent } from 'react';
import { Check, ImagePlus, Loader2, PenTool, X } from 'lucide-react';
import { computeFittedTextLayout, measureSansWidthPx } from './textLayout';
import {
  getFieldValueKey,
  type DetectedFormField,
  type FieldValueMap,
  type ImageAsset,
  type StageInteractionMode,
} from './types';

interface FormStageProps {
  docKey: string;
  pdfBytes: Uint8Array;
  pageIndex: number;
  zoom: 'fit' | '100' | '125';
  fields: DetectedFormField[];
  values: FieldValueMap;
  activeFieldId: string | null;
  interactionMode: StageInteractionMode;
  showHighlights: boolean;
  imageAssets: Map<string, ImageAsset>;
  onSelectField: (fieldId: string) => void;
  onChangeValue: (key: string, value: string | boolean) => void;
  onPlaceField: (normX: number, normY: number) => void;
  onQuickPlaceText: (normX: number, normY: number) => void;
  onRequestPhotoForField: (fieldId: string) => void;
  onRequestSignatureForField: (fieldId: string) => void;
  onUpdateFieldRect: (fieldId: string, x: number, y: number, w: number, h: number) => void;
  onDeleteField: (fieldId: string) => void;
}

interface DragState {
  kind: 'move' | 'resize';
  fieldId: string;
  startClientX: number;
  startClientY: number;
  origX: number;
  origY: number;
  origW: number;
  origH: number;
  containerW: number;
  containerH: number;
}

function clamp(val: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, val));
}

export default function FormStage({
  docKey,
  pdfBytes,
  pageIndex,
  zoom,
  fields,
  values,
  activeFieldId,
  interactionMode,
  showHighlights,
  imageAssets,
  onSelectField,
  onChangeValue,
  onPlaceField,
  onQuickPlaceText,
  onRequestPhotoForField,
  onRequestSignatureForField,
  onUpdateFieldRect,
  onDeleteField,
}: FormStageProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const stageOverlayRef = useRef<HTMLDivElement | null>(null);
  const fieldElementsRef = useRef<Map<string, HTMLElement>>(new Map());
  const dragStateRef = useRef<DragState | null>(null);

  const [renderState, setRenderState] = useState<'loading' | 'ready' | 'error'>('loading');
  const [pageAspect, setPageAspect] = useState<number>(612 / 792);
  const [overlayWidth, setOverlayWidth] = useState<number>(612);
  const [overlayHeight, setOverlayHeight] = useState<number>(792);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const controller = new AbortController();
    setRenderState('loading');

    const renderScale = zoom === '125' ? 2.1 : 1.75;
    import('./formDetector')
      .then(({ renderPageToCanvas }) =>
        renderPageToCanvas(docKey, pdfBytes, pageIndex, renderScale, canvas, controller.signal)
      )
      .then((dims) => {
        if (!controller.signal.aborted && dims.widthPt > 0 && dims.heightPt > 0) {
          setPageAspect(dims.widthPt / dims.heightPt);
          setRenderState('ready');
        }
      })
      .catch(() => {
        if (!controller.signal.aborted) {
          setRenderState('error');
        }
      });

    return () => {
      controller.abort();
    };
  }, [docKey, pdfBytes, pageIndex, zoom]);

  useEffect(() => {
    const overlay = stageOverlayRef.current;
    if (!overlay) return;
    const updateSize = () => {
      const rect = overlay.getBoundingClientRect();
      if (rect.width > 0 && rect.height > 0) {
        setOverlayWidth(rect.width);
        setOverlayHeight(rect.height);
      }
    };
    updateSize();
    if (typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(updateSize);
    observer.observe(overlay);
    return () => observer.disconnect();
  }, [renderState, zoom]);

  useEffect(() => {
    if (!activeFieldId) return;
    const target = fieldElementsRef.current.get(activeFieldId);
    if (target) {
      target.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    }
  }, [activeFieldId]);

  const pageFields = fields.filter((f) => f.pageIndex === pageIndex);
  const scaleRatio = overlayWidth / 612;

  const widthClass =
    zoom === 'fit'
      ? 'w-full max-w-[760px]'
      : zoom === '100'
        ? 'w-[680px]'
        : 'w-[860px]';

  function handleOverlayClick(event: React.MouseEvent<HTMLDivElement>) {
    if (interactionMode === 'fill') return;
    if (event.target !== event.currentTarget && event.target !== canvasRef.current) return;
    const overlay = stageOverlayRef.current;
    if (!overlay) return;
    const rect = overlay.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;
    const normX = clamp((event.clientX - rect.left) / rect.width, 0, 0.96);
    const normY = clamp((event.clientY - rect.top) / rect.height, 0, 0.96);
    onPlaceField(normX, normY);
  }

  function handleOverlayDoubleClick(event: React.MouseEvent<HTMLDivElement>) {
    if (interactionMode !== 'fill') return;
    if (event.target !== event.currentTarget && event.target !== canvasRef.current) return;
    const overlay = stageOverlayRef.current;
    if (!overlay) return;
    const rect = overlay.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;
    const normX = clamp((event.clientX - rect.left) / rect.width, 0, 0.92);
    const normY = clamp((event.clientY - rect.top) / rect.height, 0, 0.95);
    onQuickPlaceText(normX, normY);
  }

  function startPointerOp(
    event: ReactPointerEvent<HTMLButtonElement>,
    field: DetectedFormField,
    kind: 'move' | 'resize'
  ) {
    event.stopPropagation();
    const overlay = stageOverlayRef.current;
    if (!overlay) return;
    const rect = overlay.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    dragStateRef.current = {
      kind,
      fieldId: field.id,
      startClientX: event.clientX,
      startClientY: event.clientY,
      origX: field.x,
      origY: field.y,
      origW: field.w,
      origH: field.h,
      containerW: rect.width,
      containerH: rect.height,
    };
  }

  function movePointerOp(event: ReactPointerEvent<HTMLButtonElement>) {
    const op = dragStateRef.current;
    if (!op) return;
    const dx = (event.clientX - op.startClientX) / op.containerW;
    const dy = (event.clientY - op.startClientY) / op.containerH;
    if (op.kind === 'move') {
      const nextX = clamp(op.origX + dx, 0, 1 - op.origW);
      const nextY = clamp(op.origY + dy, 0, 1 - op.origH);
      onUpdateFieldRect(op.fieldId, nextX, nextY, op.origW, op.origH);
      return;
    }
    const nextW = clamp(op.origW + dx, 0.015, 1 - op.origX);
    const nextH = clamp(op.origH + dy, 0.012, 1 - op.origY);
    onUpdateFieldRect(op.fieldId, op.origX, op.origY, nextW, nextH);
  }

  function endPointerOp(event: ReactPointerEvent<HTMLButtonElement>) {
    if (!dragStateRef.current) return;
    dragStateRef.current = null;
    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId);
    }
  }

  return (
    <div className="workbench-canvas overflow-x-auto rounded-xl border border-zinc-200/80 dark:border-zinc-800/80 p-3 sm:p-5">
      <div className="mx-auto flex justify-center">
        <div
          ref={stageOverlayRef}
          onClick={handleOverlayClick}
          onDoubleClick={handleOverlayDoubleClick}
          style={{ aspectRatio: String(pageAspect) }}
          className={`relative ${widthClass} shrink-0 overflow-hidden rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white shadow-sm ${
            interactionMode !== 'fill' ? 'cursor-crosshair' : ''
          }`}
        >
          <canvas ref={canvasRef} className="pointer-events-none block h-full w-full select-none" />

          {renderState === 'loading' && (
            <div className="absolute inset-0 flex items-center justify-center bg-white/75 backdrop-blur-[1px]">
              <div className="inline-flex items-center gap-2 rounded-md border border-zinc-200 bg-white px-3 py-1.5 font-mono text-xs text-zinc-700 shadow-xs">
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                <span>Rendering page {pageIndex + 1}...</span>
              </div>
            </div>
          )}

          {renderState === 'error' && (
            <div className="absolute inset-0 flex items-center justify-center bg-zinc-50 p-4 text-center">
              <p className="font-mono text-xs text-red-600">Unable to render this PDF page.</p>
            </div>
          )}

          {pageFields.map((field) => {
            const valKey = getFieldValueKey(field);
            const rawVal = values[valKey];
            const isActive = activeFieldId === field.id;
            const isEditableBox = field.source !== 'acroform';
            const boxPxW = Math.max(16, field.w * overlayWidth);
            const boxPxH = Math.max(14, field.h * overlayHeight);
            const align = field.textAlign ?? 'left';

            let computedPx = Math.max(8, Math.min(18, (field.fontSize ?? 10.5) * scaleRatio));
            if (
              (field.kind === 'text' || field.kind === 'textarea') &&
              typeof rawVal === 'string' &&
              rawVal.trim().length > 0
            ) {
              const fitted = computeFittedTextLayout(
                rawVal,
                boxPxW,
                boxPxH,
                measureSansWidthPx,
                {
                  baseFontSizePt: (field.fontSize ?? 10.5) * scaleRatio,
                  minFontSizePt: Math.max(6, 6.5 * scaleRatio),
                  autoFit: field.autoFit ?? true,
                  multiline: field.kind === 'textarea',
                }
              );
              computedPx = fitted.fontSizePt;
            }

            const alignClass =
              align === 'center' ? 'text-center' : align === 'right' ? 'text-right' : 'text-left';

            const highlightRing = isActive
              ? 'ring-2 ring-zinc-950 border-zinc-950 bg-zinc-950/[0.03]'
              : showHighlights
                ? 'border-indigo-500/45 bg-indigo-500/[0.04] hover:border-zinc-950'
                : 'border-transparent hover:border-zinc-400/70 focus-within:border-zinc-950';

            const boxStyle = {
              left: `${field.x * 100}%`,
              top: `${field.y * 100}%`,
              width: `${field.w * 100}%`,
              height: `${field.h * 100}%`,
            };

            return (
              <div
                key={field.id}
                ref={(el) => {
                  if (el) {
                    fieldElementsRef.current.set(field.id, el);
                  } else {
                    fieldElementsRef.current.delete(field.id);
                  }
                }}
                style={boxStyle}
                title={field.label}
                onClick={(e) => {
                  e.stopPropagation();
                  onSelectField(field.id);
                }}
                className={`group absolute rounded-[2px] border transition-colors ${highlightRing} ${
                  interactionMode !== 'fill' ? 'pointer-events-none' : ''
                }`}
              >
                {field.kind === 'checkbox' && (
                  <button
                    type="button"
                    role="checkbox"
                    aria-label={field.label}
                    aria-checked={Boolean(rawVal)}
                    disabled={field.readOnly}
                    onClick={(e) => {
                      e.stopPropagation();
                      onSelectField(field.id);
                      onChangeValue(valKey, !Boolean(rawVal));
                    }}
                    className={`flex h-full w-full items-center justify-center rounded-[2px] transition-colors ${
                      Boolean(rawVal)
                        ? 'bg-zinc-950 text-white'
                        : 'bg-white/75 text-transparent hover:bg-zinc-200/70'
                    }`}
                  >
                    <Check className="h-[78%] w-[78%] stroke-[3]" />
                  </button>
                )}

                {field.kind === 'radio' && (
                  <button
                    type="button"
                    role="radio"
                    aria-label={field.label}
                    aria-checked={rawVal === field.radioValue}
                    disabled={field.readOnly}
                    onClick={(e) => {
                      e.stopPropagation();
                      onSelectField(field.id);
                      if (field.radioValue) {
                        onChangeValue(valKey, field.radioValue);
                      }
                    }}
                    className="flex h-full w-full items-center justify-center rounded-full bg-white/75 transition-colors hover:bg-zinc-200/70"
                  >
                    {rawVal === field.radioValue && (
                      <span className="h-[58%] w-[58%] rounded-full bg-zinc-950" />
                    )}
                  </button>
                )}

                {field.kind === 'text' && (
                  <input
                    type="text"
                    aria-label={field.label}
                    value={typeof rawVal === 'string' ? rawVal : ''}
                    readOnly={field.readOnly}
                    onFocus={() => onSelectField(field.id)}
                    onChange={(e) => onChangeValue(valKey, e.target.value)}
                    style={{ fontSize: `${computedPx}px` }}
                    className={`h-full w-full bg-transparent px-1 font-sans leading-none text-zinc-950 outline-none ${alignClass}`}
                  />
                )}

                {field.kind === 'textarea' && (
                  <textarea
                    aria-label={field.label}
                    value={typeof rawVal === 'string' ? rawVal : ''}
                    readOnly={field.readOnly}
                    onFocus={() => onSelectField(field.id)}
                    onChange={(e) => onChangeValue(valKey, e.target.value)}
                    style={{ fontSize: `${computedPx}px`, lineHeight: 1.16 }}
                    className={`h-full w-full resize-none overflow-hidden bg-transparent px-1 py-0.5 font-sans text-zinc-950 outline-none ${alignClass}`}
                  />
                )}

                {field.kind === 'select' && (
                  <select
                    aria-label={field.label}
                    value={typeof rawVal === 'string' ? rawVal : ''}
                    disabled={field.readOnly}
                    onFocus={() => onSelectField(field.id)}
                    onChange={(e) => onChangeValue(valKey, e.target.value)}
                    style={{ fontSize: `${computedPx}px` }}
                    className="h-full w-full bg-white/85 px-1 font-sans text-zinc-950 outline-none"
                  >
                    <option value="">Select...</option>
                    {(field.options ?? []).map((opt) => (
                      <option key={opt} value={opt}>
                        {opt}
                      </option>
                    ))}
                  </select>
                )}

                {field.kind === 'signature' && (
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onSelectField(field.id);
                      if (!(typeof rawVal === 'string' && imageAssets.get(rawVal))) {
                        onRequestSignatureForField(field.id);
                      }
                    }}
                    className="flex h-full w-full items-center justify-center p-0.5"
                  >
                    {typeof rawVal === 'string' && imageAssets.get(rawVal) ? (
                      <img
                        src={imageAssets.get(rawVal)?.previewUrl}
                        alt="Placed signature"
                        className="h-full w-full object-contain pointer-events-none select-none"
                      />
                    ) : (
                      <span className="inline-flex items-center gap-1 rounded bg-white/90 px-1.5 py-0.5 font-mono text-[10px] text-zinc-700 shadow-2xs">
                        <PenTool className="h-2.5 w-2.5" />
                        <span>Click to Sign</span>
                      </span>
                    )}
                  </button>
                )}

                {field.kind === 'image' && (
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onSelectField(field.id);
                      onRequestPhotoForField(field.id);
                    }}
                    className={`flex h-full w-full items-center justify-center overflow-hidden ${
                      typeof rawVal === 'string' && imageAssets.get(rawVal)
                        ? 'bg-white'
                        : 'bg-white/75 hover:bg-zinc-100/90'
                    }`}
                  >
                    {typeof rawVal === 'string' && imageAssets.get(rawVal) ? (
                      <img
                        src={imageAssets.get(rawVal)?.previewUrl}
                        alt={field.label}
                        className={`h-full w-full pointer-events-none select-none ${
                          (field.imageFit ?? 'cover') === 'contain'
                            ? 'object-contain'
                            : 'object-cover'
                        }`}
                      />
                    ) : (
                      <span className="inline-flex flex-col items-center gap-1 rounded bg-white/95 px-2 py-1.5 font-mono text-[10px] text-zinc-700 shadow-2xs">
                        <ImagePlus className="h-4 w-4" />
                        <span>Upload Photo</span>
                      </span>
                    )}
                  </button>
                )}

                {isEditableBox && (
                  <>
                    <div
                      className={`pointer-events-none absolute -top-5 right-0 flex items-center gap-0.5 transition-opacity ${
                        isActive
                          ? 'opacity-100'
                          : 'opacity-0 group-hover:opacity-100 group-focus-within:opacity-100'
                      }`}
                    >
                      <button
                        type="button"
                        aria-label={`Move ${field.label}`}
                        onPointerDown={(e) => startPointerOp(e, field, 'move')}
                        onPointerMove={movePointerOp}
                        onPointerUp={endPointerOp}
                        className="pointer-events-auto cursor-move rounded bg-zinc-950 px-1.5 py-0.5 font-mono text-[9px] text-white"
                      >
                        Move
                      </button>
                      <button
                        type="button"
                        aria-label={`Remove ${field.label}`}
                        onClick={(e) => {
                          e.stopPropagation();
                          onDeleteField(field.id);
                        }}
                        className="pointer-events-auto inline-flex h-4 w-4 items-center justify-center rounded bg-red-600 text-white hover:bg-red-500"
                      >
                        <X className="h-2.5 w-2.5" />
                      </button>
                    </div>

                    {isActive && (
                      <button
                        type="button"
                        aria-label={`Resize ${field.label}`}
                        onPointerDown={(e) => startPointerOp(e, field, 'resize')}
                        onPointerMove={movePointerOp}
                        onPointerUp={endPointerOp}
                        className="absolute -right-1 -bottom-1 h-2.5 w-2.5 cursor-nwse-resize rounded-xs border border-white bg-zinc-950 shadow-xs"
                      />
                    )}
                  </>
                )}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
