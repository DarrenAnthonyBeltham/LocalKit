import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Check,
  Copy,
  Download,
  Lock,
  Redo2,
  Save,
  Trash2,
  Undo2,
} from 'lucide-react';
import { SegmentedControl } from '../../components/ui/StudioControls';
import {
  deleteRecord,
  listRecords,
  saveRecord,
  type SavedRecord,
} from '../../lib/storage';
import { getProStatus, openProModal } from '../../lib/license';
import MarkdownPreview from './MarkdownPreview';
import {
  MAX_DIFF_LINES,
  addLineNumbers,
  convertCase,
  dedupeLines,
  diffLines,
  findAndReplacePlain,
  getTextStats,
  normalizeWhitespace,
  sortLines,
  trimAndCleanLines,
  type CaseKind,
  type SortKind,
} from './textOps';

type ToolboxMode = 'transform' | 'diff' | 'markdown';

const SAMPLE_TEXT = `# Release Notes\n\nLocalKit processes every document **locally** in your browser.\n\n- Zero server uploads\n- Fast *client-side* tools\n- Safe \`Markdown\` preview\n\n> Built for everyday workflows.\n\nCheck [LocalKit](https://localkit.local) or email mailto:hello@example.com.`;

const FREE_SNIPPET_LIMIT = 1;
const MAX_HISTORY = 30;

function downloadTextFile(content: string, filename: string, mime: string) {
  const bytes = new TextEncoder().encode(content);
  const blob = new Blob([new Uint8Array(bytes)], { type: mime });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export default function TextToolboxWorkbench() {
  const [mode, setMode] = useState<ToolboxMode>('transform');
  const [text, setText] = useState('');
  const [history, setHistory] = useState<string[]>(['']);
  const [historyIndex, setHistoryIndex] = useState(0);

  const [findText, setFindText] = useState('');
  const [replaceText, setReplaceText] = useState('');
  const [caseSensitive, setCaseSensitive] = useState(false);

  const [diffLeft, setDiffLeft] = useState('alpha\nbeta\ngamma\ndelta');
  const [diffRight, setDiffRight] = useState('alpha\nbeta updated\ngamma\nepsilon');

  const [snippets, setSnippets] = useState<SavedRecord[]>([]);
  const [snippetName, setSnippetName] = useState('');
  const [isPro, setIsPro] = useState(false);
  const [copied, setCopied] = useState(false);
  const [notice, setNotice] = useState('');

  const refreshSnippets = useCallback(async () => {
    try {
      const items = await listRecords('text-snippets');
      setSnippets(items);
    } catch {}
  }, []);

  useEffect(() => {
    setIsPro(getProStatus().isPro);
    void refreshSnippets();
    const onPro = () => setIsPro(getProStatus().isPro);
    window.addEventListener('pro-status-changed', onPro);
    return () => window.removeEventListener('pro-status-changed', onPro);
  }, [refreshSnippets]);

  const stats = useMemo(() => getTextStats(text), [text]);
  const diffRes = useMemo(() => diffLines(diffLeft, diffRight), [diffLeft, diffRight]);

  function commitText(next: string) {
    if (next === text) return;
    const sliced = history.slice(0, historyIndex + 1);
    sliced.push(next);
    const trimmed = sliced.length > MAX_HISTORY ? sliced.slice(sliced.length - MAX_HISTORY) : sliced;
    setHistory(trimmed);
    setHistoryIndex(trimmed.length - 1);
    setText(next);
  }

  function handleUndo() {
    if (historyIndex <= 0) return;
    const nextIdx = historyIndex - 1;
    setHistoryIndex(nextIdx);
    setText(history[nextIdx]);
  }

  function handleRedo() {
    if (historyIndex >= history.length - 1) return;
    const nextIdx = historyIndex + 1;
    setHistoryIndex(nextIdx);
    setText(history[nextIdx]);
  }

  async function handleSaveSnippet() {
    if (!text.trim()) return;
    if (!isPro && snippets.length >= FREE_SNIPPET_LIMIT) {
      openProModal();
      return;
    }
    const record: SavedRecord = {
      id: `snippet-${Date.now()}`,
      category: 'text-snippets',
      name: snippetName.trim() || `Snippet ${new Date().toLocaleDateString()}`,
      updatedAt: new Date().toISOString(),
      payload: { text },
    };
    await saveRecord(record);
    setSnippetName('');
    setNotice('Snippet saved locally.');
    window.setTimeout(() => setNotice(''), 2200);
    await refreshSnippets();
  }

  async function handleDeleteSnippet(id: string) {
    await deleteRecord(id);
    await refreshSnippets();
  }

  async function handleCopy() {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1400);
    } catch {}
  }

  const caseButtons: { kind: CaseKind; label: string }[] = [
    { kind: 'upper', label: 'UPPER' },
    { kind: 'lower', label: 'lower' },
    { kind: 'title', label: 'Title Case' },
    { kind: 'sentence', label: 'Sentence' },
    { kind: 'camel', label: 'camelCase' },
    { kind: 'snake', label: 'snake_case' },
    { kind: 'kebab', label: 'kebab-case' },
    { kind: 'constant', label: 'CONSTANT' },
  ];

  const sortButtons: { kind: SortKind; label: string }[] = [
    { kind: 'az', label: 'Sort A–Z' },
    { kind: 'za', label: 'Sort Z–A' },
    { kind: 'numeric', label: 'Numeric' },
    { kind: 'length', label: 'By Length' },
    { kind: 'reverse', label: 'Reverse' },
  ];

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <SegmentedControl<ToolboxMode>
          value={mode}
          onChange={setMode}
          ariaLabel="Text toolbox mode"
          options={[
            { value: 'transform', label: 'Counter & Transform' },
            { value: 'diff', label: 'Line Diff' },
            { value: 'markdown', label: 'Markdown Preview' },
          ]}
        />
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => commitText(SAMPLE_TEXT)}
            className="inline-flex h-8 items-center rounded-md border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#111113] px-2.5 text-xs font-medium text-zinc-700 dark:text-zinc-300"
          >
            Load Sample
          </button>
          <button
            type="button"
            onClick={() => void handleCopy()}
            disabled={!text}
            className="inline-flex h-8 items-center gap-1 rounded-md border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#111113] px-2.5 text-xs font-medium text-zinc-700 disabled:opacity-40 dark:text-zinc-300"
          >
            {copied ? <Check className="h-3.5 w-3.5 text-emerald-600" /> : <Copy className="h-3.5 w-3.5" />}
            Copy
          </button>
          <button
            type="button"
            onClick={() => downloadTextFile(text, 'localkit-text.txt', 'text/plain;charset=utf-8')}
            disabled={!text}
            className="inline-flex h-8 items-center gap-1 rounded-md bg-zinc-950 px-2.5 text-xs font-medium text-white disabled:opacity-40 dark:bg-white dark:text-zinc-950"
          >
            <Download className="h-3.5 w-3.5" />
            .txt
          </button>
          <button
            type="button"
            onClick={() => downloadTextFile(text, 'localkit-notes.md', 'text/markdown;charset=utf-8')}
            disabled={!text}
            className="inline-flex h-8 items-center gap-1 rounded-md border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#111113] px-2.5 text-xs font-medium text-zinc-700 disabled:opacity-40 dark:text-zinc-300"
          >
            <Download className="h-3.5 w-3.5" />
            .md
          </button>
        </div>
      </div>

      {notice && (
        <div className="rounded-lg border border-emerald-300 dark:border-emerald-900 bg-emerald-50 dark:bg-emerald-950/30 px-3 py-1.5 text-xs text-emerald-800 dark:text-emerald-300">
          {notice}
        </div>
      )}

      {mode === 'transform' && (
        <div className="grid gap-4 lg:grid-cols-[1fr_340px]">
          <section className="rounded-xl border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#111113] p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={handleUndo}
                  disabled={historyIndex <= 0}
                  className="inline-flex h-7 items-center gap-1 rounded border border-zinc-200/80 dark:border-zinc-800/80 px-2 text-xs disabled:opacity-40"
                >
                  <Undo2 className="h-3 w-3" /> Undo
                </button>
                <button
                  type="button"
                  onClick={handleRedo}
                  disabled={historyIndex >= history.length - 1}
                  className="inline-flex h-7 items-center gap-1 rounded border border-zinc-200/80 dark:border-zinc-800/80 px-2 text-xs disabled:opacity-40"
                >
                  <Redo2 className="h-3 w-3" /> Redo
                </button>
              </div>
              <span className="font-mono text-[10px] text-zinc-500">
                Count mode: {stats.countMode === 'grapheme' ? 'Grapheme clusters' : 'UTF-16 code units'}
              </span>
            </div>

            <textarea
              rows={13}
              value={text}
              onChange={(e) => commitText(e.target.value)}
              placeholder="Paste or type text to analyze and transform locally..."
              className="w-full rounded-lg border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#09090B] p-3 font-mono text-xs leading-relaxed text-zinc-950 dark:text-zinc-100 outline-none focus:border-zinc-500"
            />

            <div className="grid grid-cols-3 sm:grid-cols-6 gap-2">
              {[
                { label: 'Words', value: stats.words },
                { label: 'Chars', value: stats.characters },
                { label: 'No Spaces', value: stats.charactersNoSpaces },
                { label: 'Lines', value: stats.lines },
                { label: 'Sentences', value: stats.sentences },
                { label: 'Paragraphs', value: stats.paragraphs },
              ].map((s) => (
                <div key={s.label} className="rounded-lg border border-zinc-200/80 dark:border-zinc-800/80 bg-zinc-50 dark:bg-[#09090B] p-2">
                  <p className="font-mono text-[10px] uppercase text-zinc-500">{s.label}</p>
                  <p className="font-mono text-sm font-semibold tabular-readout text-zinc-950 dark:text-white">
                    {s.value.toLocaleString()}
                  </p>
                </div>
              ))}
            </div>
            <p className="font-mono text-[10px] text-zinc-500">
              Approx. reading time at 225 WPM: {stats.readingTimeMinutes < 1 ? '< 1 min' : `${Math.ceil(stats.readingTimeMinutes)} min`}
            </p>
          </section>

          <aside className="space-y-4">
            <div className="rounded-xl border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#111113] p-4 space-y-3">
              <h2 className="font-mono text-[10px] uppercase tracking-wider text-zinc-500">Case Converter</h2>
              <div className="flex flex-wrap gap-1.5">
                {caseButtons.map((b) => (
                  <button
                    key={b.kind}
                    type="button"
                    onClick={() => commitText(convertCase(text, b.kind))}
                    className="rounded border border-zinc-200/80 dark:border-zinc-800/80 px-2 py-1 font-mono text-[11px] text-zinc-700 hover:border-zinc-400 dark:text-zinc-300"
                  >
                    {b.label}
                  </button>
                ))}
              </div>

              <h2 className="pt-2 font-mono text-[10px] uppercase tracking-wider text-zinc-500 border-t border-zinc-200/80 dark:border-zinc-800/80">
                Line Tools
              </h2>
              <div className="flex flex-wrap gap-1.5">
                {sortButtons.map((b) => (
                  <button
                    key={b.kind}
                    type="button"
                    onClick={() => commitText(sortLines(text, b.kind))}
                    className="rounded border border-zinc-200/80 dark:border-zinc-800/80 px-2 py-1 text-[11px] text-zinc-700 hover:border-zinc-400 dark:text-zinc-300"
                  >
                    {b.label}
                  </button>
                ))}
                <button
                  type="button"
                  onClick={() => commitText(dedupeLines(text, caseSensitive))}
                  className="rounded border border-zinc-200/80 dark:border-zinc-800/80 px-2 py-1 text-[11px] text-zinc-700 hover:border-zinc-400 dark:text-zinc-300"
                >
                  Dedupe Lines
                </button>
                <button
                  type="button"
                  onClick={() => commitText(trimAndCleanLines(text, true))}
                  className="rounded border border-zinc-200/80 dark:border-zinc-800/80 px-2 py-1 text-[11px] text-zinc-700 hover:border-zinc-400 dark:text-zinc-300"
                >
                  Trim &amp; Drop Empty
                </button>
                <button
                  type="button"
                  onClick={() => commitText(normalizeWhitespace(text))}
                  className="rounded border border-zinc-200/80 dark:border-zinc-800/80 px-2 py-1 text-[11px] text-zinc-700 hover:border-zinc-400 dark:text-zinc-300"
                >
                  Collapse Spaces
                </button>
                <button
                  type="button"
                  onClick={() => commitText(addLineNumbers(text))}
                  className="rounded border border-zinc-200/80 dark:border-zinc-800/80 px-2 py-1 text-[11px] text-zinc-700 hover:border-zinc-400 dark:text-zinc-300"
                >
                  Number Lines
                </button>
              </div>

              <h2 className="pt-2 font-mono text-[10px] uppercase tracking-wider text-zinc-500 border-t border-zinc-200/80 dark:border-zinc-800/80">
                Find &amp; Replace (Plain Text)
              </h2>
              <div className="space-y-2">
                <input type="text" value={findText} onChange={(e) => setFindText(e.target.value)} placeholder="Find..." className="w-full rounded border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#09090B] px-2 py-1 text-xs text-zinc-950 dark:text-white" />
                <input type="text" value={replaceText} onChange={(e) => setReplaceText(e.target.value)} placeholder="Replace with..." className="w-full rounded border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#09090B] px-2 py-1 text-xs text-zinc-950 dark:text-white" />
                <div className="flex items-center justify-between">
                  <label className="flex items-center gap-1.5 text-[11px] text-zinc-600 dark:text-zinc-400">
                    <input type="checkbox" checked={caseSensitive} onChange={(e) => setCaseSensitive(e.target.checked)} />
                    Case sensitive
                  </label>
                  <button
                    type="button"
                    onClick={() => commitText(findAndReplacePlain(text, findText, replaceText, caseSensitive))}
                    disabled={!findText}
                    className="rounded bg-zinc-950 px-2.5 py-1 text-[11px] font-medium text-white disabled:opacity-40 dark:bg-white dark:text-zinc-950"
                  >
                    Replace All
                  </button>
                </div>
              </div>
            </div>

            <div className="rounded-xl border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#111113] p-4 space-y-2.5">
              <div className="flex items-center justify-between">
                <h2 className="font-mono text-[10px] uppercase tracking-wider text-zinc-500">
                  Saved Snippets
                </h2>
                <span className="font-mono text-[10px] text-zinc-500">
                  {snippets.length}{isPro ? '' : `/${FREE_SNIPPET_LIMIT}`}
                </span>
              </div>
              <div className="flex gap-1.5">
                <input type="text" value={snippetName} onChange={(e) => setSnippetName(e.target.value)} placeholder="Snippet title..." className="flex-1 min-w-0 rounded border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#09090B] px-2 py-1 text-xs text-zinc-950 dark:text-white" />
                <button
                  type="button"
                  onClick={() => void handleSaveSnippet()}
                  className="inline-flex h-7 items-center gap-1 rounded bg-zinc-950 px-2 text-xs text-white dark:bg-white dark:text-zinc-950"
                >
                  {!isPro && snippets.length >= FREE_SNIPPET_LIMIT ? (
                    <Lock className="h-3 w-3" />
                  ) : (
                    <Save className="h-3 w-3" />
                  )}
                  Save
                </button>
              </div>
              {snippets.length > 0 && (
                <ul className="space-y-1">
                  {snippets.map((s) => (
                    <li key={s.id} className="flex items-center justify-between gap-2 rounded border border-zinc-200/80 dark:border-zinc-800/80 px-2 py-1 text-xs">
                      <button
                        type="button"
                        onClick={() => {
                          const p = s.payload as { text?: string };
                          if (typeof p.text === 'string') commitText(p.text);
                        }}
                        className="truncate text-left font-medium hover:underline"
                      >
                        {s.name}
                      </button>
                      <button type="button" onClick={() => void handleDeleteSnippet(s.id)} aria-label={`Delete ${s.name}`}>
                        <Trash2 className="h-3 w-3 text-zinc-400 hover:text-red-500" />
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </aside>
        </div>
      )}

      {mode === 'diff' && (
        <div className="space-y-4">
          <div className="grid gap-3 md:grid-cols-2">
            <label className="block space-y-1">
              <span className="font-mono text-[10px] uppercase tracking-wider text-zinc-500">Original Text</span>
              <textarea rows={7} value={diffLeft} onChange={(e) => setDiffLeft(e.target.value)} className="w-full rounded-lg border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#09090B] p-2.5 font-mono text-xs text-zinc-950 dark:text-zinc-100" />
            </label>
            <label className="block space-y-1">
              <span className="font-mono text-[10px] uppercase tracking-wider text-zinc-500">Modified Text</span>
              <textarea rows={7} value={diffRight} onChange={(e) => setDiffRight(e.target.value)} className="w-full rounded-lg border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#09090B] p-2.5 font-mono text-xs text-zinc-950 dark:text-zinc-100" />
            </label>
          </div>

          <div className="rounded-xl border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#111113] overflow-hidden">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-zinc-200/80 dark:border-zinc-800/80 px-3 py-2 text-xs">
              <span className="font-mono text-[11px]">
                <span className="text-emerald-600 dark:text-emerald-400">+{diffRes.added} added</span>
                {' • '}
                <span className="text-red-600 dark:text-red-400">−{diffRes.removed} removed</span>
              </span>
              {diffRes.truncated && (
                <span className="font-mono text-[10px] text-amber-600 dark:text-amber-400">
                  Capped at {MAX_DIFF_LINES} lines per side for responsiveness.
                </span>
              )}
            </div>
            <div className="max-h-[420px] overflow-auto p-2 font-mono text-xs space-y-0.5">
              {diffRes.entries.map((entry, idx) => (
                <div
                  key={idx}
                  className={`rounded px-2 py-0.5 whitespace-pre-wrap break-all ${
                    entry.type === 'add'
                      ? 'bg-emerald-50 text-emerald-900 dark:bg-emerald-950/40 dark:text-emerald-200'
                      : entry.type === 'remove'
                        ? 'bg-red-50 text-red-900 dark:bg-red-950/40 dark:text-red-200'
                        : 'text-zinc-700 dark:text-zinc-300'
                  }`}
                >
                  <span className="inline-block w-4 select-none opacity-60">
                    {entry.type === 'add' ? '+' : entry.type === 'remove' ? '−' : ' '}
                  </span>
                  {entry.line || ' '}
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {mode === 'markdown' && (
        <div className="grid gap-4 lg:grid-cols-2">
          <div className="rounded-xl border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#111113] p-4 space-y-2">
            <h2 className="font-mono text-[10px] uppercase tracking-wider text-zinc-500">
              Markdown Source
            </h2>
            <textarea
              rows={16}
              value={text}
              onChange={(e) => commitText(e.target.value)}
              placeholder="# Heading\n\nWrite Markdown here. Raw HTML is always displayed safely as text."
              className="w-full rounded-lg border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#09090B] p-3 font-mono text-xs text-zinc-950 dark:text-zinc-100"
            />
          </div>
          <div className="rounded-xl border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#111113] p-4 space-y-2 overflow-auto">
            <div className="flex items-center justify-between">
              <h2 className="font-mono text-[10px] uppercase tracking-wider text-zinc-500">
                Safe Subset Preview (No Raw HTML)
              </h2>
            </div>
            <MarkdownPreview source={text} />
          </div>
        </div>
      )}
    </div>
  );
}
