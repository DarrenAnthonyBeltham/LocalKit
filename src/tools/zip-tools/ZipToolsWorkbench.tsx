import { useRef, useState } from 'react';
import { Download, FileArchive, FolderOpen, Trash2, Upload } from 'lucide-react';
import { DropOverlay, SegmentedControl } from '../../components/ui/StudioControls';
import {
  createZipArchive,
  extractZipArchive,
  formatByteSize,
  type ExtractedZipEntry,
  type ZipInputEntry,
} from './zipEngine';

type ZipMode = 'create' | 'extract';

function triggerDownload(bytes: Uint8Array, filename: string, mime: string) {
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

export default function ZipToolsWorkbench() {
  const [mode, setMode] = useState<ZipMode>('create');
  const [inputFiles, setInputFiles] = useState<ZipInputEntry[]>([]);
  const [zipName, setZipName] = useState('localkit-archive.zip');
  const [compressionLevel, setCompressionLevel] = useState<0 | 6 | 9>(6);
  const [busy, setBusy] = useState(false);

  const [archiveName, setArchiveName] = useState('');
  const [extracted, setExtracted] = useState<ExtractedZipEntry[]>([]);
  const [selectedSet, setSelectedSet] = useState<Set<string>>(new Set());
  const [skippedDirs, setSkippedDirs] = useState(0);

  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const folderInputRef = useRef<HTMLInputElement | null>(null);
  const unzipInputRef = useRef<HTMLInputElement | null>(null);

  const totalInputBytes = inputFiles.reduce((acc, f) => acc + f.bytes.byteLength, 0);

  async function addFiles(files: File[]) {
    setError('');
    setNotice('');
    try {
      const next: ZipInputEntry[] = [];
      for (const file of files) {
        const buf = new Uint8Array(await file.arrayBuffer());
        const relPath =
          (file as File & { webkitRelativePath?: string }).webkitRelativePath || file.name;
        next.push({ path: relPath, bytes: buf });
      }
      setInputFiles((prev) => [...prev, ...next]);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not read selected files.');
    }
  }

  async function handleInspectZip(file: File | null) {
    if (!file) return;
    setError('');
    setNotice('');
    setBusy(true);
    try {
      const raw = new Uint8Array(await file.arrayBuffer());
      const result = extractZipArchive(raw);
      setArchiveName(file.name);
      setExtracted(result.entries);
      setSelectedSet(new Set(result.entries.map((e) => e.safeName)));
      setSkippedDirs(result.skippedCount);
      setMode('extract');
    } catch (err) {
      setExtracted([]);
      setSelectedSet(new Set());
      setError(err instanceof Error ? err.message : 'Failed to extract archive.');
    } finally {
      setBusy(false);
    }
  }

  function handleBuildZip() {
    setError('');
    setNotice('');
    setBusy(true);
    try {
      const outBytes = createZipArchive(inputFiles, compressionLevel);
      const finalName = zipName.trim().toLowerCase().endsWith('.zip')
        ? zipName.trim()
        : `${zipName.trim() || 'archive'}.zip`;
      triggerDownload(outBytes, finalName, 'application/zip');
      setNotice(`Created ${finalName} (${formatByteSize(outBytes.byteLength)}).`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not create ZIP archive.');
    } finally {
      setBusy(false);
    }
  }

  function toggleSelection(safeName: string) {
    setSelectedSet((prev) => {
      const next = new Set(prev);
      if (next.has(safeName)) next.delete(safeName);
      else next.add(safeName);
      return next;
    });
  }

  function downloadSelectedAsZip() {
    const picked = extracted.filter((e) => selectedSet.has(e.safeName));
    if (picked.length === 0) return;
    try {
      const outBytes = createZipArchive(
        picked.map((p) => ({ path: p.safeName, bytes: p.bytes })),
        6
      );
      triggerDownload(outBytes, `selected-${archiveName || 'files.zip'}`, 'application/zip');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not package selected files.');
    }
  }

  function handleDroppedFiles(files: File[]) {
    if (mode === 'extract' && files[0]?.name.toLowerCase().endsWith('.zip')) {
      void handleInspectZip(files[0]);
      return;
    }
    setMode('create');
    void addFiles(files);
  }

  return (
    <div className="space-y-4">
      <DropOverlay
        onDropFiles={handleDroppedFiles}
        title="Drop files to ZIP or a .zip archive to extract"
        subtitle="Processed 100% locally with path-traversal and size protections"
      />

      <div className="flex flex-wrap items-center justify-between gap-3">
        <SegmentedControl<ZipMode>
          value={mode}
          onChange={setMode}
          ariaLabel="ZIP tool mode"
          options={[
            { value: 'create', label: 'Create ZIP' },
            { value: 'extract', label: 'Extract ZIP' },
          ]}
        />
        <span className="font-mono text-[11px] text-zinc-500 dark:text-zinc-400">
          Safety caps: 500 entries • 50 MB/file • 150 MB total
        </span>
      </div>

      {error && (
        <div className="rounded-lg border border-red-300 dark:border-red-900 bg-red-50 dark:bg-red-950/30 px-3 py-2 text-xs text-red-700 dark:text-red-300">
          {error}
        </div>
      )}
      {notice && (
        <div className="rounded-lg border border-emerald-300 dark:border-emerald-900 bg-emerald-50 dark:bg-emerald-950/30 px-3 py-2 text-xs text-emerald-800 dark:text-emerald-300">
          {notice}
        </div>
      )}

      {mode === 'create' ? (
        <div className="grid gap-4 lg:grid-cols-[360px_1fr]">
          <aside className="rounded-xl border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#111113] p-4 space-y-3 self-start">
            <input
              ref={fileInputRef}
              type="file"
              multiple
              className="hidden"
              onChange={(e) => {
                const files = e.target.files ? Array.from(e.target.files) : [];
                if (files.length > 0) void addFiles(files);
                e.target.value = '';
              }}
            />
            <input
              ref={(el) => {
                folderInputRef.current = el;
                if (el) {
                  el.setAttribute('webkitdirectory', '');
                }
              }}
              type="file"
              multiple
              className="hidden"
              onChange={(e) => {
                const files = e.target.files ? Array.from(e.target.files) : [];
                if (files.length > 0) void addFiles(files);
                e.target.value = '';
              }}
            />
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="inline-flex h-8 items-center justify-center gap-1.5 rounded-md border border-zinc-200/80 dark:border-zinc-800/80 bg-zinc-50 dark:bg-[#09090B] text-xs font-medium text-zinc-800 dark:text-zinc-200"
              >
                <Upload className="h-3.5 w-3.5" /> Add Files
              </button>
              <button
                type="button"
                onClick={() => folderInputRef.current?.click()}
                className="inline-flex h-8 items-center justify-center gap-1.5 rounded-md border border-zinc-200/80 dark:border-zinc-800/80 bg-zinc-50 dark:bg-[#09090B] text-xs font-medium text-zinc-800 dark:text-zinc-200"
              >
                <FolderOpen className="h-3.5 w-3.5" /> Add Folder
              </button>
            </div>

            <label className="block space-y-1">
              <span className="text-[11px] font-medium text-zinc-600 dark:text-zinc-400">Archive filename</span>
              <input type="text" value={zipName} onChange={(e) => setZipName(e.target.value)} className="w-full rounded-md border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#09090B] px-2.5 py-1.5 font-mono text-xs text-zinc-950 dark:text-white" />
            </label>

            <label className="block space-y-1">
              <span className="text-[11px] font-medium text-zinc-600 dark:text-zinc-400">Compression level</span>
              <select
                value={compressionLevel}
                onChange={(e) => setCompressionLevel(Number(e.target.value) as 0 | 6 | 9)}
                className="w-full rounded-md border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#09090B] px-2 py-1.5 text-xs text-zinc-950 dark:text-white"
              >
                <option value={0}>0 — Store only (fastest)</option>
                <option value={6}>6 — Balanced (recommended)</option>
                <option value={9}>9 — Maximum compression</option>
              </select>
            </label>

            <button
              type="button"
              onClick={handleBuildZip}
              disabled={inputFiles.length === 0 || busy}
              className="inline-flex h-9 w-full items-center justify-center gap-1.5 rounded-md bg-zinc-950 text-xs font-medium text-white hover:bg-zinc-800 disabled:opacity-40 dark:bg-white dark:text-zinc-950 dark:hover:bg-zinc-200"
            >
              <Download className="h-3.5 w-3.5" />
              {busy ? 'Building...' : 'Build & Download ZIP'}
            </button>

            {inputFiles.length > 0 && (
              <button
                type="button"
                onClick={() => setInputFiles([])}
                className="inline-flex h-8 w-full items-center justify-center gap-1 rounded-md border border-zinc-200/80 dark:border-zinc-800/80 text-xs text-zinc-600 dark:text-zinc-400"
              >
                Clear Queue
              </button>
            )}
          </aside>

          <section className="rounded-xl border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#111113] p-4">
            <div className="mb-3 flex items-center justify-between text-xs">
              <span className="font-mono text-[10px] uppercase tracking-wider text-zinc-500">
                Queued Files ({inputFiles.length})
              </span>
              <span className="font-mono text-[11px] tabular-readout text-zinc-500">
                {formatByteSize(totalInputBytes)}
              </span>
            </div>
            {inputFiles.length === 0 ? (
              <div className="workbench-canvas rounded-lg border border-dashed border-zinc-300 dark:border-zinc-700 py-14 text-center text-xs text-zinc-500">
                <FileArchive className="mx-auto mb-2 h-6 w-6 opacity-60" />
                Drop files anywhere or click Add Files / Add Folder.
              </div>
            ) : (
              <ul className="divide-y divide-zinc-200/70 dark:divide-zinc-800/70 max-h-[420px] overflow-auto">
                {inputFiles.map((file, idx) => (
                  <li key={`${file.path}-${idx}`} className="flex items-center justify-between gap-3 py-2 text-xs">
                    <span className="truncate font-mono text-zinc-900 dark:text-zinc-100">{file.path}</span>
                    <div className="flex items-center gap-2 shrink-0">
                      <span className="font-mono text-[11px] text-zinc-500 tabular-readout">
                        {formatByteSize(file.bytes.byteLength)}
                      </span>
                      <button
                        type="button"
                        onClick={() => setInputFiles((prev) => prev.filter((_, i) => i !== idx))}
                        aria-label={`Remove ${file.path}`}
                        className="text-zinc-400 hover:text-red-500"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>
      ) : (
        <section className="rounded-xl border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#111113] p-4 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <input
              ref={unzipInputRef}
              type="file"
              accept=".zip,application/zip"
              className="hidden"
              onChange={(e) => {
                const file = e.target.files?.[0] ?? null;
                void handleInspectZip(file);
                e.target.value = '';
              }}
            />
            <button
              type="button"
              onClick={() => unzipInputRef.current?.click()}
              className="inline-flex h-8 items-center gap-1.5 rounded-md bg-zinc-950 px-3 text-xs font-medium text-white dark:bg-white dark:text-zinc-950"
            >
              <Upload className="h-3.5 w-3.5" /> Open .zip Archive
            </button>
            {extracted.length > 0 && (
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-mono text-[11px] text-zinc-500">
                  {archiveName} • {extracted.length} files
                  {skippedDirs > 0 ? ` (${skippedDirs} dirs skipped)` : ''}
                </span>
                <button
                  type="button"
                  onClick={downloadSelectedAsZip}
                  disabled={selectedSet.size === 0}
                  className="inline-flex h-8 items-center gap-1.5 rounded-md border border-zinc-200/80 dark:border-zinc-800/80 px-2.5 text-xs font-medium disabled:opacity-40"
                >
                  <Download className="h-3.5 w-3.5" /> Download Selected ({selectedSet.size})
                </button>
              </div>
            )}
          </div>

          {extracted.length === 0 ? (
            <div className="workbench-canvas rounded-lg border border-dashed border-zinc-300 dark:border-zinc-700 py-14 text-center text-xs text-zinc-500">
              Select a local .zip archive to inspect and extract safely in memory.
            </div>
          ) : (
            <div
              tabIndex={0}
              role="region"
              aria-label="ZIP archive contents"
              className="table-scroll-region overflow-auto rounded-lg border border-zinc-200/80 dark:border-zinc-800/80 max-h-[460px]"
            >
              <table className="w-full text-xs">
                <thead className="sticky top-0 bg-zinc-50 dark:bg-[#09090B] border-b border-zinc-200/80 dark:border-zinc-800/80 text-left font-mono text-[10px] uppercase tracking-wider text-zinc-500">
                  <tr>
                    <th className="px-3 py-2 w-8">
                      <input
                        type="checkbox"
                        checked={selectedSet.size === extracted.length}
                        onChange={(e) =>
                          setSelectedSet(
                            e.target.checked ? new Set(extracted.map((x) => x.safeName)) : new Set()
                          )
                        }
                        aria-label="Select all entries"
                      />
                    </th>
                    <th className="px-3 py-2">Sanitized Path</th>
                    <th className="px-3 py-2">Size</th>
                    <th className="px-3 py-2 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-zinc-200/60 dark:divide-zinc-800/60">
                  {extracted.map((entry) => {
                    const flatName = entry.safeName.split('/').pop() || entry.safeName;
                    return (
                      <tr key={entry.safeName}>
                        <td className="px-3 py-2">
                          <input
                            type="checkbox"
                            checked={selectedSet.has(entry.safeName)}
                            onChange={() => toggleSelection(entry.safeName)}
                            aria-label={`Select ${entry.safeName}`}
                          />
                        </td>
                        <td className="px-3 py-2 font-mono">
                          <span className="text-zinc-900 dark:text-zinc-100">{entry.safeName}</span>
                          {entry.sanitized && (
                            <span className="ml-2 rounded bg-amber-100 dark:bg-amber-950/50 px-1.5 py-0.5 text-[10px] text-amber-800 dark:text-amber-300">
                              sanitized
                            </span>
                          )}
                        </td>
                        <td className="px-3 py-2 font-mono text-[11px] tabular-readout text-zinc-500">
                          {formatByteSize(entry.bytes.byteLength)}
                        </td>
                        <td className="px-3 py-2 text-right">
                          <button
                            type="button"
                            onClick={() => triggerDownload(entry.bytes, flatName, 'application/octet-stream')}
                            className="inline-flex h-7 items-center gap-1 rounded border border-zinc-200/80 dark:border-zinc-800/80 px-2 text-[11px] hover:bg-zinc-50 dark:hover:bg-zinc-900"
                          >
                            <Download className="h-3 w-3" /> Save
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </section>
      )}
    </div>
  );
}
