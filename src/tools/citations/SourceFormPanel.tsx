import { useMemo, useState, type SyntheticEvent } from 'react';
import {
  BookOpen,
  FileText,
  Globe,
  Layers,
  PlayCircle,
  Plus,
  RotateCcw,
  Save,
  Trash2,
} from 'lucide-react';
import { formatCitation } from './formatter';
import {
  createEmptyAuthor,
  SOURCE_TYPE_OPTIONS,
  type CitationSegment,
  type CitationSource,
  type CitationStyle,
  type SourceType,
} from './types';

interface SourceFormPanelProps {
  draft: CitationSource;
  isEditing: boolean;
  style: CitationStyle;
  onChange: (next: CitationSource) => void;
  onSubmit: (source: CitationSource) => void;
  onCancelEdit: () => void;
  onResetForm: () => void;
}

function renderSegments(segments: CitationSegment[]) {
  return segments.map((seg, index) =>
    seg.italic ? (
      <em key={index} className="italic">
        {seg.text}
      </em>
    ) : (
      <span key={index}>{seg.text}</span>
    )
  );
}

function SourceTypeIcon({ type }: { type: SourceType }) {
  if (type === 'journal') return <FileText className="h-3.5 w-3.5" />;
  if (type === 'book') return <BookOpen className="h-3.5 w-3.5" />;
  if (type === 'website') return <Globe className="h-3.5 w-3.5" />;
  if (type === 'conference') return <Layers className="h-3.5 w-3.5" />;
  return <PlayCircle className="h-3.5 w-3.5" />;
}

export default function SourceFormPanel({
  draft,
  isEditing,
  style,
  onChange,
  onSubmit,
  onCancelEdit,
  onResetForm,
}: SourceFormPanelProps) {
  const [validationError, setValidationError] = useState<string | null>(null);

  const activeMeta = useMemo(
    () =>
      SOURCE_TYPE_OPTIONS.find((opt) => opt.value === draft.sourceType) ??
      SOURCE_TYPE_OPTIONS[0],
    [draft.sourceType]
  );

  const livePreview = useMemo(() => {
    const hasAnyContent =
      draft.title.trim() ||
      draft.container.trim() ||
      draft.authors.some((a) => a.firstName.trim() || a.lastName.trim());
    if (!hasAnyContent) return null;
    return formatCitation(draft, style);
  }, [draft, style]);

  function updateField<K extends keyof CitationSource>(key: K, value: CitationSource[K]) {
    if (validationError) setValidationError(null);
    onChange({
      ...draft,
      [key]: value,
    });
  }

  function updateAuthor(authorId: string, field: 'firstName' | 'lastName', value: string) {
    if (validationError) setValidationError(null);
    onChange({
      ...draft,
      authors: draft.authors.map((a) =>
        a.id === authorId ? { ...a, [field]: value } : a
      ),
    });
  }

  function addAuthorRow() {
    onChange({
      ...draft,
      authors: [...draft.authors, createEmptyAuthor()],
    });
  }

  function removeAuthorRow(authorId: string) {
    if (draft.authors.length <= 1) {
      onChange({
        ...draft,
        authors: [createEmptyAuthor()],
      });
      return;
    }
    onChange({
      ...draft,
      authors: draft.authors.filter((a) => a.id !== authorId),
    });
  }

  function handleFormSubmit(event: SyntheticEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!draft.title.trim()) {
      setValidationError('Enter a source title before adding to your bibliography.');
      return;
    }
    setValidationError(null);
    onSubmit({
      ...draft,
      updatedAt: new Date().toISOString(),
    });
  }

  const inputClass =
    'h-8 w-full rounded-md border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#09090B] px-2.5 text-xs text-zinc-950 dark:text-zinc-100 placeholder:text-zinc-400 dark:placeholder:text-zinc-500 outline-none focus:border-zinc-500 dark:focus:border-zinc-500';
  const labelClass =
    'block text-[11px] font-medium text-zinc-600 dark:text-zinc-400 mb-1';

  return (
    <aside className="rounded-xl border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#111113] shadow-xs">
      <div className="flex items-center justify-between gap-2 border-b border-zinc-200/80 dark:border-zinc-800/80 px-4 py-3">
        <div className="flex items-center gap-2">
          <h2 className="text-xs font-semibold uppercase tracking-wider text-zinc-900 dark:text-zinc-100">
            {isEditing ? 'Edit Source' : 'Add Source'}
          </h2>
          {isEditing && (
            <span className="rounded border border-indigo-500/30 bg-indigo-500/10 px-1.5 py-0.5 font-mono text-[10px] font-medium text-indigo-700 dark:text-indigo-300">
              Editing
            </span>
          )}
        </div>
        {isEditing ? (
          <button
            type="button"
            onClick={() => {
              setValidationError(null);
              onCancelEdit();
            }}
            className="inline-flex h-7 items-center gap-1 rounded-md border border-zinc-200/80 dark:border-zinc-800/80 px-2 text-[11px] font-medium text-zinc-600 hover:text-zinc-950 dark:text-zinc-400 dark:hover:text-white"
          >
            Cancel
          </button>
        ) : (
          <button
            type="button"
            onClick={() => {
              setValidationError(null);
              onResetForm();
            }}
            className="inline-flex h-7 items-center gap-1 rounded-md px-2 text-[11px] font-medium text-zinc-500 hover:bg-zinc-100 hover:text-zinc-900 dark:text-zinc-400 dark:hover:bg-zinc-800/70 dark:hover:text-white"
          >
            <RotateCcw className="h-3 w-3" />
            Clear
          </button>
        )}
      </div>

      <form onSubmit={handleFormSubmit} className="space-y-4 p-4">
        <div>
          <span className={labelClass}>Source Type</span>
          <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-3">
            {SOURCE_TYPE_OPTIONS.map((option) => {
              const active = option.value === draft.sourceType;
              return (
                <button
                  key={option.value}
                  type="button"
                  onClick={() => updateField('sourceType', option.value)}
                  className={`inline-flex h-8 items-center justify-center gap-1.5 rounded-md border px-2 text-[11px] font-medium transition-colors ${
                    active
                      ? 'border-zinc-950 bg-zinc-950 text-white dark:border-white dark:bg-white dark:text-zinc-950'
                      : 'border-zinc-200/80 bg-zinc-50/70 text-zinc-700 hover:border-zinc-300 hover:text-zinc-950 dark:border-zinc-800/80 dark:bg-[#09090B] dark:text-zinc-300 dark:hover:border-zinc-700 dark:hover:text-white'
                  }`}
                >
                  <SourceTypeIcon type={option.value} />
                  <span className="truncate">{option.shortLabel}</span>
                </button>
              );
            })}
          </div>
        </div>

        <div className="space-y-2">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-medium text-zinc-600 dark:text-zinc-400">
              Authors / Creators
            </span>
            <button
              type="button"
              onClick={addAuthorRow}
              className="inline-flex h-6 items-center gap-1 rounded border border-zinc-200/80 dark:border-zinc-800/80 bg-zinc-50 dark:bg-[#09090B] px-2 text-[11px] font-medium text-zinc-700 hover:border-zinc-300 hover:text-zinc-950 dark:text-zinc-300 dark:hover:border-zinc-700 dark:hover:text-white"
            >
              <Plus className="h-3 w-3" />
              Add Author
            </button>
          </div>

          <div className="space-y-1.5">
            {draft.authors.map((author, index) => (
              <div key={author.id} className="flex items-center gap-1.5">
                <input
                  type="text"
                  value={author.firstName}
                  onChange={(e) => updateAuthor(author.id, 'firstName', e.target.value)}
                  placeholder="First / Middle"
                  aria-label={`Author ${index + 1} first name`}
                  className={inputClass}
                />
                <input
                  type="text"
                  value={author.lastName}
                  onChange={(e) => updateAuthor(author.id, 'lastName', e.target.value)}
                  placeholder="Last or Org"
                  aria-label={`Author ${index + 1} last name`}
                  className={inputClass}
                />
                <button
                  type="button"
                  onClick={() => removeAuthorRow(author.id)}
                  aria-label={`Remove author ${index + 1}`}
                  className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-md border border-zinc-200/80 dark:border-zinc-800/80 text-zinc-500 transition-colors hover:border-rose-300 hover:bg-rose-50 hover:text-rose-600 dark:text-zinc-400 dark:hover:border-rose-900/70 dark:hover:bg-rose-950/40 dark:hover:text-rose-400"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-[minmax(0,1fr)_96px]">
          <div>
            <label htmlFor="cit-title" className={labelClass}>
              Title <span className="text-rose-500">*</span>
            </label>
            <input
              id="cit-title"
              type="text"
              value={draft.title}
              onChange={(e) => updateField('title', e.target.value)}
              placeholder="Article, book, page, or lecture title"
              className={inputClass}
            />
          </div>
          <div>
            <label htmlFor="cit-year" className={labelClass}>
              Year
            </label>
            <input
              id="cit-year"
              type="text"
              value={draft.year}
              onChange={(e) => updateField('year', e.target.value)}
              placeholder="2025"
              className={`${inputClass} font-mono`}
            />
          </div>
        </div>

        <div>
          <label htmlFor="cit-container" className={labelClass}>
            {activeMeta.containerLabel}
          </label>
          <input
            id="cit-container"
            type="text"
            value={draft.container}
            onChange={(e) => updateField('container', e.target.value)}
            placeholder={activeMeta.containerPlaceholder}
            className={inputClass}
          />
        </div>

        <div className="grid grid-cols-3 gap-2">
          <div>
            <label htmlFor="cit-volume" className={labelClass}>
              Volume
            </label>
            <input
              id="cit-volume"
              type="text"
              value={draft.volume}
              onChange={(e) => updateField('volume', e.target.value)}
              placeholder="30"
              className={`${inputClass} font-mono`}
            />
          </div>
          <div>
            <label htmlFor="cit-issue" className={labelClass}>
              Issue
            </label>
            <input
              id="cit-issue"
              type="text"
              value={draft.issue}
              onChange={(e) => updateField('issue', e.target.value)}
              placeholder="1"
              className={`${inputClass} font-mono`}
            />
          </div>
          <div>
            <label htmlFor="cit-pages" className={labelClass}>
              Pages
            </label>
            <input
              id="cit-pages"
              type="text"
              value={draft.pages}
              onChange={(e) => updateField('pages', e.target.value)}
              placeholder="12-28"
              className={`${inputClass} font-mono`}
            />
          </div>
        </div>

        <div>
          <label htmlFor="cit-publisher" className={labelClass}>
            {activeMeta.publisherLabel}
          </label>
          <input
            id="cit-publisher"
            type="text"
            value={draft.publisher}
            onChange={(e) => updateField('publisher', e.target.value)}
            placeholder={activeMeta.publisherPlaceholder}
            className={inputClass}
          />
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-[minmax(0,1fr)_140px]">
          <div>
            <label htmlFor="cit-doi-url" className={labelClass}>
              DOI or URL
            </label>
            <input
              id="cit-doi-url"
              type="text"
              value={draft.doiOrUrl}
              onChange={(e) => updateField('doiOrUrl', e.target.value)}
              placeholder="10.1145/... or https://..."
              className={inputClass}
            />
          </div>
          <div>
            <label htmlFor="cit-access-date" className={labelClass}>
              Access Date
            </label>
            <input
              id="cit-access-date"
              type="date"
              value={draft.accessDate}
              onChange={(e) => updateField('accessDate', e.target.value)}
              className={`${inputClass} font-mono`}
            />
          </div>
        </div>

        {livePreview && (
          <div className="rounded-lg border border-zinc-200/80 dark:border-zinc-800/80 bg-zinc-50/80 dark:bg-[#09090B] p-3">
            <div className="flex items-center justify-between gap-2">
              <span className="font-mono text-[10px] font-semibold uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
                Live {style.toUpperCase()} Preview
              </span>
              <span className="font-mono text-[11px] text-zinc-700 dark:text-zinc-300">
                {renderSegments(livePreview.inText)}
              </span>
            </div>
            <p className="mt-1.5 text-xs leading-relaxed text-zinc-800 dark:text-zinc-200 break-words">
              {renderSegments(livePreview.bibliography)}
            </p>
          </div>
        )}

        {validationError && (
          <p className="rounded-md border border-rose-500/30 bg-rose-500/10 px-2.5 py-2 text-xs text-rose-700 dark:text-rose-300">
            {validationError}
          </p>
        )}

        <button
          type="submit"
          className="inline-flex h-9 w-full items-center justify-center gap-1.5 rounded-md bg-indigo-600 px-3 text-xs font-medium text-white transition-colors hover:bg-indigo-700 focus-visible:outline-indigo-600"
        >
          {isEditing ? (
            <>
              <Save className="h-3.5 w-3.5" />
              Save Source Changes
            </>
          ) : (
            <>
              <Plus className="h-3.5 w-3.5" />
              Add to Bibliography
            </>
          )}
        </button>
      </form>
    </aside>
  );
}
