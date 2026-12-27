export interface RateLimitKvBinding {
  get(key: string): Promise<string | null>;
  put(key: string, value: string, options?: { expirationTtl?: number }): Promise<void>;
}

export interface RuntimeEnv {
  GUMROAD_PRODUCT_ID?: string;
  GUMROAD_ANNUAL_PRODUCT_ID?: string;
  MAX_ACTIVATIONS?: string;
  ALLOWED_ORIGINS?: string;
  LICENSE_TOKEN_SECRET?: string;
  LICENSE_SIGNING_SECRET?: string;
  RATE_LIMIT_MAX_REQUESTS?: string;
  RATE_LIMIT_WINDOW_MS?: string;
  RATE_LIMIT_BURST_MAX?: string;
  RATE_LIMIT_BURST_WINDOW_MS?: string;
  UPSTREAM_TIMEOUT_MS?: string;
  RATE_LIMIT_KV?: RateLimitKvBinding;
}

export interface ParsedRuntimeConfig {
  gumroadProductId: string;
  gumroadAnnualProductId: string;
  maxActivations: number;
  allowedOrigins: string[];
  licenseSigningSecret: string;
  rateLimitMaxRequests: number;
  rateLimitWindowMs: number;
  rateLimitBurstMax: number;
  rateLimitBurstWindowMs: number;
  upstreamTimeoutMs: number;
  rateLimitKv?: RateLimitKvBinding;
}

export interface RateLimitDecision {
  allowed: boolean;
  limit: number;
  remaining: number;
  resetAtMs: number;
  retryAfterSeconds: number;
}

export interface StructuredLogEntry {
  level: 'info' | 'warn' | 'error';
  event: string;
  requestId: string;
  route: string;
  method: string;
  status: number;
  durationMs: number;
  clientHash?: string;
  reason?: string;
}

interface CounterBucket {
  count: number;
  resetAtMs: number;
}

const MAX_MEMORY_BUCKETS = 2000;
const memoryBuckets = new Map<string, CounterBucket>();

export function parseBoundedInt(
  raw: string | undefined,
  fallback: number,
  min: number,
  max: number
): number {
  if (!raw || !raw.trim()) return fallback;
  const parsed = Number.parseInt(raw.trim(), 10);
  if (!Number.isFinite(parsed)) return fallback;
  return Math.max(min, Math.min(max, parsed));
}

export function parseRuntimeConfig(env: RuntimeEnv): ParsedRuntimeConfig {
  const allowedOrigins = (env.ALLOWED_ORIGINS ?? '')
    .split(',')
    .map((origin) => origin.trim().replace(/\/+$/, ''))
    .filter((origin) => origin.length > 0);

  return {
    gumroadProductId: (env.GUMROAD_PRODUCT_ID ?? '').trim(),
    gumroadAnnualProductId: (env.GUMROAD_ANNUAL_PRODUCT_ID ?? '').trim(),
    maxActivations: parseBoundedInt(env.MAX_ACTIVATIONS, 5, 1, 1000),
    allowedOrigins,
    licenseSigningSecret: (env.LICENSE_TOKEN_SECRET || env.LICENSE_SIGNING_SECRET || '').trim(),
    rateLimitMaxRequests: parseBoundedInt(env.RATE_LIMIT_MAX_REQUESTS, 20, 1, 1000),
    rateLimitWindowMs: parseBoundedInt(env.RATE_LIMIT_WINDOW_MS, 60000, 1000, 3600000),
    rateLimitBurstMax: parseBoundedInt(env.RATE_LIMIT_BURST_MAX, 5, 1, 100),
    rateLimitBurstWindowMs: parseBoundedInt(env.RATE_LIMIT_BURST_WINDOW_MS, 10000, 1000, 60000),
    upstreamTimeoutMs: parseBoundedInt(env.UPSTREAM_TIMEOUT_MS, 8000, 1000, 25000),
    rateLimitKv: env.RATE_LIMIT_KV,
  };
}

export function createRequestId(request: Request): string {
  const incoming = request.headers.get('cf-ray') || request.headers.get('x-request-id');
  if (incoming && /^[A-Za-z0-9._-]{6,64}$/.test(incoming.trim())) {
    return incoming.trim();
  }
  return crypto.randomUUID();
}

export function extractClientIp(request: Request): string {
  const cfIp = request.headers.get('cf-connecting-ip')?.trim();
  if (cfIp) return cfIp;

  const forwarded = request.headers.get('x-forwarded-for');
  if (forwarded) {
    const first = forwarded.split(',')[0]?.trim();
    if (first) return first;
  }

  const realIp = request.headers.get('x-real-ip')?.trim();
  if (realIp) return realIp;

  return 'unknown';
}

export async function sha256ShortHex(input: string): Promise<string> {
  const encoded = new TextEncoder().encode(input);
  const digest = await crypto.subtle.digest('SHA-256', new Uint8Array(encoded));
  const bytes = new Uint8Array(digest);
  let hex = '';
  for (let i = 0; i < 8; i += 1) {
    hex += bytes[i].toString(16).padStart(2, '0');
  }
  return hex;
}

export function resolveCorsPolicy(
  request: Request,
  allowedOrigins: string[],
  allowedMethods: string
): { allowed: boolean; headers: Record<string, string> } {
  const baseHeaders: Record<string, string> = {
    'Vary': 'Origin',
    'Cache-Control': 'no-store, private',
    'X-Content-Type-Options': 'nosniff',
    'X-Frame-Options': 'DENY',
    'Referrer-Policy': 'strict-origin-when-cross-origin',
  };

  const originHeader = request.headers.get('origin')?.trim().replace(/\/+$/, '');
  if (!originHeader) {
    return { allowed: true, headers: baseHeaders };
  }

  let requestOrigin = '';
  try {
    requestOrigin = new URL(request.url).origin.replace(/\/+$/, '');
  } catch {
    requestOrigin = '';
  }

  const isSameOrigin = Boolean(requestOrigin && originHeader === requestOrigin);
  const isAllowlisted = allowedOrigins.includes(originHeader);

  if (!isSameOrigin && !isAllowlisted) {
    return { allowed: false, headers: baseHeaders };
  }

  return {
    allowed: true,
    headers: {
      ...baseHeaders,
      'Access-Control-Allow-Origin': originHeader,
      'Access-Control-Allow-Methods': allowedMethods,
      'Access-Control-Allow-Headers': 'Content-Type, Idempotency-Key, Authorization',
      'Access-Control-Max-Age': '600',
    },
  };
}

function pruneMemoryBuckets(nowMs: number): void {
  if (memoryBuckets.size < MAX_MEMORY_BUCKETS) return;
  for (const [key, bucket] of memoryBuckets.entries()) {
    if (bucket.resetAtMs <= nowMs) {
      memoryBuckets.delete(key);
    }
  }
  while (memoryBuckets.size >= MAX_MEMORY_BUCKETS) {
    const oldestKey = memoryBuckets.keys().next().value;
    if (oldestKey === undefined) break;
    memoryBuckets.delete(oldestKey);
  }
}

function consumeMemoryLimit(
  key: string,
  maxRequests: number,
  windowMs: number,
  nowMs: number
): RateLimitDecision {
  pruneMemoryBuckets(nowMs);
  const existing = memoryBuckets.get(key);
  if (!existing || existing.resetAtMs <= nowMs) {
    const resetAtMs = nowMs + windowMs;
    memoryBuckets.set(key, { count: 1, resetAtMs });
    return {
      allowed: true,
      limit: maxRequests,
      remaining: Math.max(0, maxRequests - 1),
      resetAtMs,
      retryAfterSeconds: 0,
    };
  }

  if (existing.count >= maxRequests) {
    const retryAfterSeconds = Math.max(1, Math.ceil((existing.resetAtMs - nowMs) / 1000));
    return {
      allowed: false,
      limit: maxRequests,
      remaining: 0,
      resetAtMs: existing.resetAtMs,
      retryAfterSeconds,
    };
  }

  existing.count += 1;
  return {
    allowed: true,
    limit: maxRequests,
    remaining: Math.max(0, maxRequests - existing.count),
    resetAtMs: existing.resetAtMs,
    retryAfterSeconds: 0,
  };
}

async function consumeKvLimit(
  kv: RateLimitKvBinding,
  key: string,
  maxRequests: number,
  windowMs: number,
  nowMs: number
): Promise<RateLimitDecision> {
  const windowBucket = Math.floor(nowMs / windowMs);
  const resetAtMs = (windowBucket + 1) * windowMs;
  const kvKey = `rl:${key}:${windowBucket}`;
  const raw = await kv.get(kvKey);
  const currentCount = raw ? Number.parseInt(raw, 10) : 0;
  const safeCount = Number.isFinite(currentCount) && currentCount > 0 ? currentCount : 0;

  if (safeCount >= maxRequests) {
    return {
      allowed: false,
      limit: maxRequests,
      remaining: 0,
      resetAtMs,
      retryAfterSeconds: Math.max(1, Math.ceil((resetAtMs - nowMs) / 1000)),
    };
  }

  const nextCount = safeCount + 1;
  const ttlSeconds = Math.max(60, Math.ceil(windowMs / 1000) + 10);
  await kv.put(kvKey, String(nextCount), { expirationTtl: ttlSeconds });

  return {
    allowed: true,
    limit: maxRequests,
    remaining: Math.max(0, maxRequests - nextCount),
    resetAtMs,
    retryAfterSeconds: 0,
  };
}

export async function enforceRateLimit(
  key: string,
  maxRequests: number,
  windowMs: number,
  kv?: RateLimitKvBinding,
  nowMs = Date.now()
): Promise<RateLimitDecision> {
  if (kv) {
    try {
      return await consumeKvLimit(kv, key, maxRequests, windowMs, nowMs);
    } catch {
      return consumeMemoryLimit(key, maxRequests, windowMs, nowMs);
    }
  }
  return consumeMemoryLimit(key, maxRequests, windowMs, nowMs);
}

export function buildRateLimitHeaders(decision: RateLimitDecision): Record<string, string> {
  const headers: Record<string, string> = {
    'X-RateLimit-Limit': String(decision.limit),
    'X-RateLimit-Remaining': String(decision.remaining),
    'X-RateLimit-Reset': String(Math.ceil(decision.resetAtMs / 1000)),
  };
  if (!decision.allowed && decision.retryAfterSeconds > 0) {
    headers['Retry-After'] = String(decision.retryAfterSeconds);
  }
  return headers;
}

export function emitStructuredLog(entry: StructuredLogEntry): void {
  const payload = JSON.stringify({
    timestamp: new Date().toISOString(),
    service: 'localkit-api',
    ...entry,
  });
  if (entry.level === 'error') {
    console.error(payload);
  } else if (entry.level === 'warn') {
    console.warn(payload);
  } else {
    console.log(payload);
  }
}

export function resetSecurityCachesForTest(): void {
  memoryBuckets.clear();
}
