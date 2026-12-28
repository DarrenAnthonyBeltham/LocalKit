export const OCR_MODEL_CACHE_NAME = 'localkit-ocr-models-v1';
export const DEFAULT_OCR_MODEL_BASE_URL =
  'https://huggingface.co/monkt/paddleocr-onnx/resolve/main';
export const DEFAULT_ORT_WASM_BASE_URL =
  'https://cdn.jsdelivr.net/npm/onnxruntime-web@1.31.1/dist/';

export type PaddleScriptPack =
  | 'english'
  | 'latin'
  | 'chinese'
  | 'korean'
  | 'thai'
  | 'eslav'
  | 'arabic';

export interface PaddleModelSpec {
  pack: PaddleScriptPack;
  detPath: string;
  recPath: string;
  dictPath: string;
  recHeight: number;
}

const PACK_BY_LANG: Record<string, PaddleScriptPack> = {
  eng: 'english',
  'eng+deu+fra+spa': 'latin',
  deu: 'latin',
  fra: 'latin',
  spa: 'latin',
  ita: 'latin',
  por: 'latin',
  nld: 'latin',
  ind: 'latin',
  pol: 'latin',
  tur: 'latin',
  vie: 'latin',
  chi_sim: 'chinese',
  chi_tra: 'chinese',
  jpn: 'chinese',
  kor: 'korean',
  tha: 'thai',
  rus: 'eslav',
  ara: 'arabic',
};

export function resolvePaddleModelSpec(langCode: string): PaddleModelSpec {
  const pack = PACK_BY_LANG[langCode] ?? 'english';
  const detPath = pack === 'arabic' ? 'detection/v3/det.onnx' : 'detection/v5/det.onnx';
  return {
    pack,
    detPath,
    recPath: `languages/${pack}/rec.onnx`,
    dictPath: `languages/${pack}/dict.txt`,
    recHeight: 48,
  };
}

export function buildModelUrl(baseUrl: string, relativePath: string): string {
  const cleanBase = (baseUrl || DEFAULT_OCR_MODEL_BASE_URL).replace(/\/+$/, '');
  const cleanPath = relativePath.replace(/^\/+/, '');
  return `${cleanBase}/${cleanPath}`;
}

export async function fetchCachedBinary(
  url: string,
  onProgress?: (ratio: number) => void
): Promise<Uint8Array> {
  let cache: Cache | null = null;
  if (typeof caches !== 'undefined') {
    try {
      cache = await caches.open(OCR_MODEL_CACHE_NAME);
      const cached = await cache.match(url);
      if (cached && cached.ok) {
        onProgress?.(1);
        return new Uint8Array(await cached.arrayBuffer());
      }
    } catch {
      cache = null;
    }
  }

  const response = await fetch(url, { mode: 'cors', credentials: 'omit' });
  if (!response.ok) {
    throw new Error(`Failed to fetch OCR asset (${response.status}): ${url}`);
  }

  const contentLengthHeader = response.headers.get('content-length');
  const totalBytes = contentLengthHeader ? Number(contentLengthHeader) : 0;

  let bytes: Uint8Array;
  if (response.body && totalBytes > 0 && onProgress) {
    const reader = response.body.getReader();
    const chunks: Uint8Array[] = [];
    let received = 0;

    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      if (value) {
        chunks.push(value);
        received += value.byteLength;
        onProgress(Math.min(1, received / totalBytes));
      }
    }

    bytes = new Uint8Array(received);
    let offset = 0;
    for (const chunk of chunks) {
      bytes.set(chunk, offset);
      offset += chunk.byteLength;
    }
  } else {
    const buf = await response.arrayBuffer();
    bytes = new Uint8Array(buf);
    onProgress?.(1);
  }

  if (cache) {
    try {
      const contentType = response.headers.get('content-type') || 'application/octet-stream';
      await cache.put(
        url,
        new Response(new Uint8Array(bytes), {
          status: 200,
          headers: { 'Content-Type': contentType },
        })
      );
    } catch {}
  }

  return bytes;
}

export async function fetchCachedDictionary(url: string): Promise<string[]> {
  const bytes = await fetchCachedBinary(url);
  const raw = new TextDecoder('utf-8').decode(bytes);
  const lines = raw.replace(/\r\n/g, '\n').replace(/\r/g, '\n').split('\n');
  while (lines.length > 0 && lines[lines.length - 1] === '') {
    lines.pop();
  }
  return lines;
}
