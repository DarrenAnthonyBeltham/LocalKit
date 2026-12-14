import { strFromU8, strToU8, unzlibSync, zlibSync } from 'fflate';
import { normalizeInvoiceData, type InvoiceData } from './types';

const MAX_INLINE_MEDIA_CHARS = 1024;
const HASH_PREFIX = 'inv=';

function bytesToBase64Url(bytes: Uint8Array): string {
  const chunkSize = 0x8000;
  const parts: string[] = [];
  for (let i = 0; i < bytes.length; i += chunkSize) {
    const slice = bytes.subarray(i, i + chunkSize);
    parts.push(String.fromCharCode(...slice));
  }
  return btoa(parts.join(''))
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/, '');
}

function base64UrlToBytes(encoded: string): Uint8Array {
  const normalized = encoded.replace(/-/g, '+').replace(/_/g, '/');
  if (!/^[A-Za-z0-9+/]*={0,2}$/.test(normalized)) {
    throw new Error('Malformed base64url payload.');
  }
  const padLength = (4 - (normalized.length % 4)) % 4;
  const padded = normalized + '='.repeat(padLength);
  const binary = atob(padded);
  const out = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    out[i] = binary.charCodeAt(i);
  }
  return out;
}

export interface ShareLinkResult {
  url: string;
  omittedMedia: boolean;
}

export function buildShareableInvoiceUrl(
  data: InvoiceData,
  origin: string,
  pathname: string
): ShareLinkResult {
  const omitLogo = data.logoDataUrl.length > MAX_INLINE_MEDIA_CHARS;
  const omitSignature = data.signatureDataUrl.length > MAX_INLINE_MEDIA_CHARS;

  const payload: InvoiceData = {
    ...data,
    logoDataUrl: omitLogo ? '' : data.logoDataUrl,
    signatureDataUrl: omitSignature ? '' : data.signatureDataUrl,
  };

  const jsonBytes = strToU8(JSON.stringify(payload));
  const compressed = zlibSync(jsonBytes, { level: 9 });
  const encoded = bytesToBase64Url(compressed);

  return {
    url: `${origin}${pathname}#${HASH_PREFIX}${encoded}`,
    omittedMedia: omitLogo || omitSignature,
  };
}

export function extractInvoiceHashToken(hash: string): string | null {
  const cleaned = hash.startsWith('#') ? hash.slice(1) : hash;
  if (!cleaned) return null;
  if (cleaned.startsWith(HASH_PREFIX)) {
    const token = cleaned.slice(HASH_PREFIX.length).trim();
    return token || null;
  }
  const params = new URLSearchParams(cleaned);
  const token = params.get('inv');
  return token ? token.trim() : null;
}

export function decodeShareableInvoiceToken(token: string): InvoiceData {
  const compressed = base64UrlToBytes(token);
  const decompressed = unzlibSync(compressed);
  const jsonText = strFromU8(decompressed);
  const parsed: unknown = JSON.parse(jsonText);
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    throw new Error('Shared invoice data is not a valid object.');
  }
  return normalizeInvoiceData(parsed);
}
