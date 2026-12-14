import {
  useEffect,
  useId,
  useRef,
  useState,
  type CSSProperties,
  type ReactNode,
} from 'react';
import { ChevronDown, Upload } from 'lucide-react';

export interface SegmentedOption<T extends string> {
  value: T;
  label: string;
  badge?: string;
  disabled?: boolean;
}

export interface SegmentedControlProps<T extends string> {
  options: readonly SegmentedOption<T>[];
  value: T;
  onChange: (value: T) => void;
  ariaLabel?: string;
  size?: 'sm' | 'md';
  className?: string;
}

export function SegmentedControl<T extends string>({
  options,
  value,
  onChange,
  ariaLabel,
  size = 'sm',
  className = '',
}: SegmentedControlProps<T>) {
  return (
    <div
      role="radiogroup"
      aria-label={ariaLabel}
      className={`inline-flex items-center rounded-lg border border-zinc-200/80 dark:border-zinc-800/80 bg-zinc-100/80 dark:bg-zinc-900/80 p-0.5 ${className}`}
    >
      {options.map((option) => {
        const isActive = option.value === value;
        const sizeClass = size === 'md' ? 'h-8 px-3 text-xs' : 'h-7 px-2.5 text-xs';
        return (
          <button
            key={option.value}
            type="button"
            role="radio"
            aria-checked={isActive}
            disabled={option.disabled}
            onClick={() => {
              if (!option.disabled) {
                onChange(option.value);
              }
            }}
            className={`inline-flex items-center justify-center gap-1.5 rounded-md font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-45 ${sizeClass} ${
              isActive
                ? 'border border-zinc-200/80 dark:border-zinc-700/80 bg-white dark:bg-[#18181B] text-zinc-950 dark:text-white shadow-xs'
                : 'border border-transparent text-zinc-600 hover:text-zinc-950 dark:text-zinc-400 dark:hover:text-zinc-100'
            }`}
          >
            <span>{option.label}</span>
            {option.badge && (
              <span className="rounded border border-zinc-200/80 dark:border-zinc-700/80 px-1 py-0.2 font-mono text-[10px] leading-tight text-zinc-500 dark:text-zinc-400">
                {option.badge}
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
}

export interface SliderFieldProps {
  label: string;
  value: number;
  min: number;
  max: number;
  step?: number;
  unit?: string;
  onChange: (value: number) => void;
  disabled?: boolean;
  hint?: string;
  formatValue?: (value: number) => string;
  className?: string;
}

function clampValue(val: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, val));
}

export function SliderField({
  label,
  value,
  min,
  max,
  step = 1,
  unit = '',
  onChange,
  disabled = false,
  hint,
  formatValue,
  className = '',
}: SliderFieldProps) {
  const inputId = useId();
  const numericId = useId();
  const formatted = formatValue ? formatValue(value) : String(value);
  const [draft, setDraft] = useState(formatted);
  const [editing, setEditing] = useState(false);

  useEffect(() => {
    if (!editing) {
      setDraft(formatValue ? formatValue(value) : String(value));
    }
  }, [value, editing, formatValue]);

  function commitDraft(raw: string) {
    const parsed = Number(raw);
    if (Number.isFinite(parsed) && raw.trim() !== '') {
      const clamped = clampValue(parsed, min, max);
      onChange(clamped);
      setDraft(formatValue ? formatValue(clamped) : String(clamped));
    } else {
      setDraft(formatValue ? formatValue(value) : String(value));
    }
    setEditing(false);
  }

  const sliderVars = {
    '--attr-min': String(min),
    '--attr-max': String(max),
    '--control-value': String(clampValue(value, min, max)),
  } as CSSProperties;

  return (
    <div className={`space-y-1.5 ${className}`}>
      <div className="flex items-center justify-between gap-2">
        <label
          htmlFor={inputId}
          className="text-xs font-medium text-zinc-700 dark:text-zinc-300"
        >
          {label}
        </label>
        <div className="flex items-center gap-1">
          <input
            id={numericId}
            type="text"
            inputMode="decimal"
            aria-label={`${label} value`}
            disabled={disabled}
            value={draft}
            onFocus={(e) => {
              setEditing(true);
              e.currentTarget.select();
            }}
            onChange={(e) => {
              const nextRaw = e.target.value;
              setDraft(nextRaw);
              const parsed = Number(nextRaw);
              if (Number.isFinite(parsed) && nextRaw.trim() !== '') {
                onChange(clampValue(parsed, min, max));
              }
            }}
            onBlur={() => commitDraft(draft)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                commitDraft(draft);
                e.currentTarget.blur();
              } else if (e.key === 'Escape') {
                setDraft(formatValue ? formatValue(value) : String(value));
                setEditing(false);
                e.currentTarget.blur();
              }
            }}
            className="w-16 rounded border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#09090B] px-1.5 py-0.5 text-right font-mono text-xs tabular-readout text-zinc-950 dark:text-zinc-100 outline-none focus:border-zinc-400 dark:focus:border-zinc-600 disabled:opacity-50"
          />
          {unit && (
            <span className="font-mono text-[11px] text-zinc-500 dark:text-zinc-400">
              {unit}
            </span>
          )}
        </div>
      </div>

      <input
        id={inputId}
        type="range"
        min={min}
        max={max}
        step={step}
        value={clampValue(value, min, max)}
        disabled={disabled}
        aria-valuetext={`${formatted}${unit ? ` ${unit}` : ''}`}
        style={sliderVars}
        onChange={(e) => onChange(Number(e.target.value))}
        className="studio-range"
      />

      {hint && (
        <p className="text-[11px] text-zinc-500 dark:text-zinc-400">{hint}</p>
      )}
    </div>
  );
}

export interface DropOverlayProps {
  active?: boolean;
  onDropFiles: (files: File[]) => void;
  acceptLabel?: string;
  title?: string;
  subtitle?: string;
  disabled?: boolean;
}

function hasDraggedFiles(event: DragEvent): boolean {
  const types = event.dataTransfer?.types;
  if (!types) return false;
  return Array.from(types).includes('Files');
}

export function DropOverlay({
  active = false,
  onDropFiles,
  acceptLabel = 'Local browser processing • 0B uploaded',
  title = 'Drop files to load into workbench',
  subtitle = 'Release anywhere in the window to import immediately',
  disabled = false,
}: DropOverlayProps) {
  const [windowDragging, setWindowDragging] = useState(false);
  const dragDepthRef = useRef(0);
  const onDropFilesRef = useRef(onDropFiles);
  onDropFilesRef.current = onDropFiles;

  useEffect(() => {
    if (disabled) {
      dragDepthRef.current = 0;
      setWindowDragging(false);
      return;
    }

    const onDragEnter = (event: DragEvent) => {
      if (!hasDraggedFiles(event)) return;
      event.preventDefault();
      dragDepthRef.current += 1;
      setWindowDragging(true);
    };

    const onDragOver = (event: DragEvent) => {
      if (!hasDraggedFiles(event)) return;
      event.preventDefault();
      if (event.dataTransfer) {
        event.dataTransfer.dropEffect = 'copy';
      }
    };

    const onDragLeave = (event: DragEvent) => {
      if (!hasDraggedFiles(event)) return;
      dragDepthRef.current = Math.max(0, dragDepthRef.current - 1);
      if (dragDepthRef.current === 0) {
        setWindowDragging(false);
      }
    };

    const onDrop = (event: DragEvent) => {
      if (!hasDraggedFiles(event)) return;
      event.preventDefault();
      dragDepthRef.current = 0;
      setWindowDragging(false);
      const dropped = event.dataTransfer?.files ? Array.from(event.dataTransfer.files) : [];
      if (dropped.length > 0) {
        onDropFilesRef.current(dropped);
      }
    };

    window.addEventListener('dragenter', onDragEnter);
    window.addEventListener('dragover', onDragOver);
    window.addEventListener('dragleave', onDragLeave);
    window.addEventListener('drop', onDrop);

    return () => {
      window.removeEventListener('dragenter', onDragEnter);
      window.removeEventListener('dragover', onDragOver);
      window.removeEventListener('dragleave', onDragLeave);
      window.removeEventListener('drop', onDrop);
    };
  }, [disabled]);

  if (!active && !windowDragging) return null;

  return (
    <div
      className="no-print fixed inset-0 z-50 flex items-center justify-center bg-zinc-950/20 p-6 backdrop-blur-xs dark:bg-black/55"
      aria-live="polite"
    >
      <div className="flex w-full max-w-md flex-col items-center rounded-xl border-2 border-dashed border-zinc-950 bg-white/95 px-6 py-10 text-center shadow-2xl dark:border-white dark:bg-[#111113]/95">
        <div className="flex h-11 w-11 items-center justify-center rounded-lg border border-zinc-200/80 dark:border-zinc-800/80 bg-zinc-100 dark:bg-zinc-900 text-zinc-950 dark:text-white">
          <Upload className="h-5 w-5" />
        </div>
        <p className="mt-4 text-sm font-semibold text-zinc-950 dark:text-white">
          {title}
        </p>
        <p className="mt-1 text-xs text-zinc-500 dark:text-zinc-400">
          {subtitle}
        </p>
        <span className="mt-4 rounded border border-zinc-200/80 dark:border-zinc-800/80 bg-zinc-50 dark:bg-[#09090B] px-2 py-0.5 font-mono text-[11px] text-zinc-600 dark:text-zinc-400">
          {acceptLabel}
        </span>
      </div>
    </div>
  );
}

export interface EmptyWorkbenchProps {
  icon?: ReactNode;
  title: string;
  description: string;
  primaryActionLabel: string;
  onPrimaryAction: () => void;
  sampleActionLabel?: string;
  onLoadSample?: () => void;
  hint?: string;
  accept?: string;
  multiple?: boolean;
  onFilesSelected?: (files: File[]) => void;
  className?: string;
}

export function EmptyWorkbench({
  icon,
  title,
  description,
  primaryActionLabel,
  onPrimaryAction,
  sampleActionLabel = 'Load Sample',
  onLoadSample,
  hint,
  accept,
  multiple = true,
  onFilesSelected,
  className = '',
}: EmptyWorkbenchProps) {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [dragging, setDragging] = useState(false);

  return (
    <div
      onDragOver={(e) => {
        if (!onFilesSelected) return;
        e.preventDefault();
        setDragging(true);
      }}
      onDragLeave={() => setDragging(false)}
      onDrop={(e) => {
        if (!onFilesSelected) return;
        e.preventDefault();
        setDragging(false);
        const files = Array.from(e.dataTransfer.files);
        if (files.length > 0) {
          onFilesSelected(files);
        }
      }}
      className={`workbench-canvas flex flex-col items-center justify-center rounded-xl border px-6 py-14 text-center transition-colors ${
        dragging
          ? 'border-zinc-950 dark:border-white'
          : 'border-zinc-200/80 dark:border-zinc-800/80'
      } ${className}`}
    >
      {onFilesSelected && (
        <input
          ref={inputRef}
          type="file"
          accept={accept}
          multiple={multiple}
          onChange={(e) => {
            const files = e.target.files ? Array.from(e.target.files) : [];
            if (files.length > 0) {
              onFilesSelected(files);
            }
            e.target.value = '';
          }}
          className="hidden"
        />
      )}

      {icon && (
        <div className="mb-4 flex h-11 w-11 items-center justify-center rounded-lg border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#111113] text-zinc-900 dark:text-zinc-100">
          {icon}
        </div>
      )}

      <h2 className="text-base font-semibold tracking-tight text-zinc-950 dark:text-white">
        {title}
      </h2>
      <p className="mt-1.5 max-w-md text-xs leading-relaxed text-zinc-600 dark:text-zinc-400">
        {description}
      </p>

      <div className="mt-6 flex flex-wrap items-center justify-center gap-2">
        <button
          type="button"
          onClick={() => {
            if (onFilesSelected && inputRef.current) {
              inputRef.current.click();
            } else {
              onPrimaryAction();
            }
          }}
          className="inline-flex h-8 items-center gap-1.5 rounded-md bg-zinc-950 px-3.5 text-xs font-medium text-white transition-colors hover:bg-zinc-800 dark:bg-white dark:text-zinc-950 dark:hover:bg-zinc-200"
        >
          {primaryActionLabel}
        </button>

        {onLoadSample && (
          <button
            type="button"
            onClick={onLoadSample}
            className="inline-flex h-8 items-center gap-1.5 rounded-md border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#111113] px-3 text-xs font-medium text-zinc-700 transition-colors hover:border-zinc-300 hover:text-zinc-950 dark:text-zinc-300 dark:hover:border-zinc-700 dark:hover:text-white"
          >
            {sampleActionLabel}
          </button>
        )}
      </div>

      {hint && (
        <p className="mt-4 font-mono text-[11px] text-zinc-500 dark:text-zinc-400">
          {hint}
        </p>
      )}
    </div>
  );
}

export interface InspectorSectionProps {
  title: string;
  badge?: string;
  defaultOpen?: boolean;
  children: ReactNode;
  action?: ReactNode;
  className?: string;
}

export function InspectorSection({
  title,
  badge,
  defaultOpen = true,
  children,
  action,
  className = '',
}: InspectorSectionProps) {
  const [open, setOpen] = useState(defaultOpen);
  const contentId = useId();

  return (
    <section
      className={`border-b border-zinc-200/80 dark:border-zinc-800/80 last:border-b-0 ${className}`}
    >
      <div className="flex items-center justify-between gap-2 px-4 py-2.5">
        <button
          type="button"
          aria-expanded={open}
          aria-controls={contentId}
          onClick={() => setOpen((prev) => !prev)}
          className="flex flex-1 items-center gap-2 text-left text-[11px] font-semibold uppercase tracking-wider text-zinc-600 hover:text-zinc-950 dark:text-zinc-400 dark:hover:text-zinc-100"
        >
          <ChevronDown
            className={`h-3.5 w-3.5 transition-transform ${open ? 'rotate-0' : '-rotate-90'}`}
          />
          <span>{title}</span>
          {badge && (
            <span className="rounded border border-zinc-200/80 dark:border-zinc-800/80 px-1.5 py-0.2 font-mono text-[10px] font-normal normal-case tracking-normal text-zinc-500 dark:text-zinc-400">
              {badge}
            </span>
          )}
        </button>
        {action}
      </div>

      {open && (
        <div id={contentId} className="px-4 pb-3.5 pt-0.5">
          {children}
        </div>
      )}
    </section>
  );
}
