import { unzipSync, zipSync } from 'fflate';

export const MAX_ZIP_ENTRIES = 500;
export const MAX_ZIP_FILE_BYTES = 50 * 1024 * 1024;
export const MAX_ZIP_TOTAL_BYTES = 150 * 1024 * 1024;

export interface ZipInputEntry {
  path: string;
  bytes: Uint8Array;
}

export interface ExtractedZipEntry {
  originalName: string;
  safeName: string;
  bytes: Uint8Array;
  compressedSize: number;
  sanitized: boolean;
}

const RESERVED_WINDOWS_NAMES = /^(con|prn|aux|nul|com[1-9]|lpt[1-9])(\..*)?$/i;

export function sanitizeArchivePath(rawPath: string): { safeName: string; sanitized: boolean } {
  const normalizedSlashes = rawPath.replace(/\\/g, '/').replace(/\0/g, '');
  const trimmedLeading = normalizedSlashes.replace(/^[a-zA-Z]:/, '').replace(/^\/+/, '');
  const segments = trimmedLeading
    .split('/')
    .map((seg) => seg.trim())
    .filter((seg) => seg.length > 0 && seg !== '.' && seg !== '..')
    .map((seg) => {
      const cleaned = seg.replace(/[<>:"|?*\x00-\x1f]/g, '_').replace(/\.+$/, '');
      const base = cleaned.length > 0 ? cleaned : 'file';
      return RESERVED_WINDOWS_NAMES.test(base) ? `_${base}` : base;
    });

  const safeName = segments.length > 0 ? segments.join('/') : 'file';
  return {
    safeName,
    sanitized: safeName !== rawPath,
  };
}

export function resolveCollisionPath(desired: string, used: Set<string>): string {
  if (!used.has(desired)) {
    used.add(desired);
    return desired;
  }
  const slashIdx = desired.lastIndexOf('/');
  const dir = slashIdx >= 0 ? desired.slice(0, slashIdx + 1) : '';
  const filename = slashIdx >= 0 ? desired.slice(slashIdx + 1) : desired;
  const dotIdx = filename.lastIndexOf('.');
  const stem = dotIdx > 0 ? filename.slice(0, dotIdx) : filename;
  const ext = dotIdx > 0 ? filename.slice(dotIdx) : '';

  let counter = 1;
  while (counter < 10000) {
    const candidate = `${dir}${stem} (${counter})${ext}`;
    if (!used.has(candidate)) {
      used.add(candidate);
      return candidate;
    }
    counter += 1;
  }
  const fallback = `${dir}${stem}-${Date.now()}${ext}`;
  used.add(fallback);
  return fallback;
}

export function createZipArchive(
  entries: readonly ZipInputEntry[],
  level: 0 | 6 | 9
): Uint8Array {
  if (entries.length === 0) {
    throw new Error('Add at least one file before creating a ZIP archive.');
  }
  const payload: Record<string, Uint8Array> = {};
  const usedPaths = new Set<string>();
  let totalBytes = 0;

  for (const entry of entries) {
    totalBytes += entry.bytes.byteLength;
    if (totalBytes > MAX_ZIP_TOTAL_BYTES) {
      throw new Error('Total input size exceeds the 150 MB local browser safety limit.');
    }
    const { safeName } = sanitizeArchivePath(entry.path);
    const uniquePath = resolveCollisionPath(safeName, usedPaths);
    payload[uniquePath] = entry.bytes;
  }

  return zipSync(payload, { level });
}

export function extractZipArchive(rawZipBytes: Uint8Array): {
  entries: ExtractedZipEntry[];
  skippedCount: number;
} {
  if (rawZipBytes.byteLength === 0) {
    throw new Error('The selected file is empty.');
  }

  const headerMeta = new Map<string, { compressedSize: number }>();
  let entryCount = 0;
  let declaredTotal = 0;
  let skippedCount = 0;
  let unsupportedError = '';

  let unzipped: Record<string, Uint8Array>;
  try {
    unzipped = unzipSync(rawZipBytes, {
      filter(file) {
        if (file.name.endsWith('/') || file.name.endsWith('\\')) {
          skippedCount += 1;
          return false;
        }
        if (file.compression !== 0 && file.compression !== 8) {
          unsupportedError = `Archive uses unsupported or encrypted compression method (${file.compression}) in "${file.name}".`;
          return false;
        }
        entryCount += 1;
        if (entryCount > MAX_ZIP_ENTRIES) {
          throw new Error(`Archive contains more than ${MAX_ZIP_ENTRIES} files (zip-bomb protection).`);
        }
        if (file.originalSize > MAX_ZIP_FILE_BYTES) {
          throw new Error(`File "${file.name}" exceeds the 50 MB per-file extraction limit.`);
        }
        declaredTotal += Math.max(0, file.originalSize);
        if (declaredTotal > MAX_ZIP_TOTAL_BYTES) {
          throw new Error('Declared uncompressed size exceeds the 150 MB extraction limit.');
        }
        headerMeta.set(file.name, { compressedSize: file.size });
        return true;
      },
    });
  } catch (err) {
    if (err instanceof Error && (err.message.includes('limit') || err.message.includes('zip-bomb'))) {
      throw err;
    }
    throw new Error('Could not read archive. The file may be corrupted, encrypted, or not a valid ZIP.');
  }

  const usedPaths = new Set<string>();
  const entries: ExtractedZipEntry[] = [];
  let actualTotal = 0;

  for (const [originalName, bytes] of Object.entries(unzipped)) {
    if (bytes.byteLength > MAX_ZIP_FILE_BYTES) {
      throw new Error(`Extracted file "${originalName}" exceeded the 50 MB safety limit.`);
    }
    actualTotal += bytes.byteLength;
    if (actualTotal > MAX_ZIP_TOTAL_BYTES) {
      throw new Error('Total extracted bytes exceeded the 150 MB safety limit.');
    }
    const { safeName, sanitized } = sanitizeArchivePath(originalName);
    const uniqueSafeName = resolveCollisionPath(safeName, usedPaths);
    entries.push({
      originalName,
      safeName: uniqueSafeName,
      bytes,
      compressedSize: headerMeta.get(originalName)?.compressedSize ?? 0,
      sanitized: sanitized || uniqueSafeName !== originalName,
    });
  }

  if (entries.length === 0 && unsupportedError) {
    throw new Error(unsupportedError);
  }

  return { entries, skippedCount };
}

export function formatByteSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}
