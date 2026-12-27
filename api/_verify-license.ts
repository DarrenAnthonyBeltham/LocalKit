import {
  buildRateLimitHeaders,
  createRequestId,
  emitStructuredLog,
  enforceRateLimit,
  extractClientIp,
  parseRuntimeConfig,
  resolveCorsPolicy,
  sha256ShortHex,
  type RuntimeEnv,
} from './_security';

export type LicenseEnv = RuntimeEnv;
export type LicensePlan = 'lifetime' | 'annual';

interface VerifiedPayload {
  status: number;
  body: Record<string, unknown>;
}

interface CachedEntry {
  expiresAtMs: number;
  payload: VerifiedPayload;
}

interface ParsedGumroadResponse {
  success: boolean;
  uses: number;
  refunded: boolean;
  chargebacked: boolean;
  subscriptionEndedAt: string | null;
  subscriptionCancelledAt: string | null;
  subscriptionFailedAt: string | null;
  email: string;
  message: string;
}

interface SignedTokenPayload {
  v: 1;
  plan: LicensePlan;
  email: string;
  keyHash: string;
  iat: number;
  exp: number;
}

interface ProductCandidate {
  id: string;
  plan: LicensePlan;
}

const MAX_PAYLOAD_BYTES = 4096;
const MAX_TOKEN_LENGTH = 2048;
const MAX_LICENSE_KEY_LENGTH = 256;
const MAX_CACHE_ENTRIES = 1000;
const IDEMPOTENCY_TTL_MS = 10 * 60 * 1000;
const REVALIDATE_CACHE_TTL_MS = 60 * 1000;
const LIFETIME_TOKEN_TTL_SECONDS = 365 * 24 * 60 * 60;
const ANNUAL_TOKEN_TTL_SECONDS = 30 * 24 * 60 * 60;
const MAX_BACKOFF_RETRIES = 2;

const idempotencyCache = new Map<string, CachedEntry>();
const inFlightIdempotency = new Map<string, Promise<VerifiedPayload>>();
const revalidateCache = new Map<string, CachedEntry>();

function pruneTimedCache(map: Map<string, CachedEntry>, nowMs: number): void {
  if (map.size < MAX_CACHE_ENTRIES) return;
  for (const [key, entry] of map.entries()) {
    if (entry.expiresAtMs <= nowMs) {
      map.delete(key);
    }
  }
  while (map.size >= MAX_CACHE_ENTRIES) {
    const oldestKey = map.keys().next().value;
    if (oldestKey === undefined) break;
    map.delete(oldestKey);
  }
}

function getCachedEntry(map: Map<string, CachedEntry>, key: string, nowMs: number): VerifiedPayload | null {
  const existing = map.get(key);
  if (!existing) return null;
  if (existing.expiresAtMs <= nowMs) {
    map.delete(key);
    return null;
  }
  return existing.payload;
}

function setCachedEntry(
  map: Map<string, CachedEntry>,
  key: string,
  payload: VerifiedPayload,
  ttlMs: number,
  nowMs: number
): void {
  pruneTimedCache(map, nowMs);
  map.set(key, {
    expiresAtMs: nowMs + ttlMs,
    payload,
  });
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}

function parseGumroadPayload(raw: unknown): ParsedGumroadResponse | null {
  if (!isPlainObject(raw)) return null;
  if (typeof raw.success !== 'boolean') return null;

  const purchase = isPlainObject(raw.purchase) ? raw.purchase : null;
  const uses = typeof raw.uses === 'number' && Number.isFinite(raw.uses) ? raw.uses : 0;
  const asNullableString = (value: unknown): string | null =>
    typeof value === 'string' && value.length > 0 ? value : null;

  return {
    success: raw.success,
    uses,
    refunded: purchase?.refunded === true,
    chargebacked: purchase?.chargebacked === true,
    subscriptionEndedAt: asNullableString(purchase?.subscription_ended_at),
    subscriptionCancelledAt: asNullableString(purchase?.subscription_cancelled_at),
    subscriptionFailedAt: asNullableString(purchase?.subscription_failed_at),
    email: typeof purchase?.email === 'string' ? purchase.email : '',
    message: typeof raw.message === 'string' ? raw.message : '',
  };
}

function isTimestampReached(value: string | null): boolean {
  if (!value) return false;
  const parsedMs = Date.parse(value);
  if (!Number.isFinite(parsedMs)) return true;
  return parsedMs <= Date.now();
}

async function readBoundedText(
  request: Request,
  maxBytes: number
): Promise<{ ok: true; text: string } | { ok: false; status: 413 | 400; error: string }> {
  const declaredLength = request.headers.get('content-length');
  if (declaredLength !== null) {
    const numericLength = Number.parseInt(declaredLength, 10);
    if (Number.isFinite(numericLength) && numericLength > maxBytes) {
      return { ok: false, status: 413, error: 'Request payload too large.' };
    }
  }

  let buffer: ArrayBuffer;
  try {
    buffer = await request.arrayBuffer();
  } catch {
    return { ok: false, status: 400, error: 'Unable to read request body.' };
  }

  if (buffer.byteLength > maxBytes) {
    return { ok: false, status: 413, error: 'Request payload too large.' };
  }

  return { ok: true, text: new TextDecoder().decode(new Uint8Array(buffer)) };
}

function delayMs(ms: number): Promise<void> {
  return new Promise((resolve) => {
    setTimeout(resolve, ms);
  });
}

function computeBackoffMs(attempt: number): number {
  const base = 250 * Math.pow(2, attempt);
  const jitter = Math.floor(Math.random() * 120);
  return base + jitter;
}

function bytesToBase64Url(bytes: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < bytes.length; i += 1) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function base64UrlToBytes(input: string): Uint8Array | null {
  if (!/^[A-Za-z0-9_-]+$/.test(input)) return null;
  const padded = input.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat((4 - (input.length % 4)) % 4);
  try {
    const binary = atob(padded);
    const out = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i += 1) {
      out[i] = binary.charCodeAt(i);
    }
    return out;
  } catch {
    return null;
  }
}

async function sha256Hex(value: string): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(value));
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

async function importHmacKey(secret: string): Promise<CryptoKey> {
  return crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign', 'verify']
  );
}

async function signLicenseToken(payload: SignedTokenPayload, secret: string): Promise<string> {
  const key = await importHmacKey(secret);
  const payloadSegment = bytesToBase64Url(new TextEncoder().encode(JSON.stringify(payload)));
  const signature = await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(payloadSegment));
  return `${payloadSegment}.${bytesToBase64Url(new Uint8Array(signature))}`;
}

async function verifyLicenseToken(token: string, secret: string): Promise<SignedTokenPayload | null> {
  if (token.length > MAX_TOKEN_LENGTH) return null;
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [payloadSegment, signatureSegment] = parts;
  if (!payloadSegment || !signatureSegment) return null;

  try {
    const key = await importHmacKey(secret);
    const sigBytes = base64UrlToBytes(signatureSegment);
    const payloadBytes = base64UrlToBytes(payloadSegment);
    if (!sigBytes || !payloadBytes) return null;
    const valid = await crypto.subtle.verify(
      'HMAC',
      key,
      new Uint8Array(sigBytes),
      new TextEncoder().encode(payloadSegment)
    );
    if (!valid) return null;

    const decoded = new TextDecoder().decode(payloadBytes);
    const parsed: unknown = JSON.parse(decoded);
    if (!isPlainObject(parsed)) return null;
    if (
      parsed.v !== 1 ||
      (parsed.plan !== 'lifetime' && parsed.plan !== 'annual') ||
      typeof parsed.exp !== 'number' ||
      typeof parsed.iat !== 'number' ||
      typeof parsed.keyHash !== 'string'
    ) {
      return null;
    }
    if (Math.floor(Date.now() / 1000) >= parsed.exp) {
      return null;
    }
    return {
      v: 1,
      plan: parsed.plan,
      email: typeof parsed.email === 'string' ? parsed.email : '',
      keyHash: parsed.keyHash,
      iat: parsed.iat,
      exp: parsed.exp,
    };
  } catch {
    return null;
  }
}

async function checkGumroadProductWithRetry(
  productId: string,
  licenseKey: string,
  incrementUses: boolean,
  isRevalidate: boolean,
  timeoutMs: number
): Promise<
  | { ok: true; payload: ParsedGumroadResponse }
  | { ok: false; status: 502 | 504; error: string }
> {
  const formData = new URLSearchParams();
  formData.append('product_id', productId);
  formData.append('license_key', licenseKey);
  formData.append('increment_uses_count', incrementUses ? 'true' : 'false');
  const formBody = formData.toString();
  const maxAttempts = MAX_BACKOFF_RETRIES + 1;

  for (let attempt = 0; attempt < maxAttempts; attempt += 1) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);

    try {
      const response = await fetch('https://api.gumroad.com/v2/licenses/verify', {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: formBody,
        signal: controller.signal,
      });
      clearTimeout(timer);

      const isTransientRetryable =
        response.status === 429 || response.status === 503 || (isRevalidate && response.status >= 500);
      if (isTransientRetryable && attempt < maxAttempts - 1) {
        await delayMs(computeBackoffMs(attempt));
        continue;
      }

      if (response.status >= 500) {
        return { ok: false, status: 502, error: 'Upstream verification unavailable.' };
      }

      let upstreamJson: unknown;
      try {
        upstreamJson = await response.json();
      } catch {
        return { ok: false, status: 502, error: 'Invalid response from verification provider.' };
      }

      const parsed = parseGumroadPayload(upstreamJson);
      if (!parsed) {
        return { ok: false, status: 502, error: 'Unexpected verification provider response.' };
      }

      return { ok: true, payload: parsed };
    } catch (error) {
      clearTimeout(timer);
      const isAbort = error instanceof Error && error.name === 'AbortError';
      if (isRevalidate && attempt < maxAttempts - 1) {
        await delayMs(computeBackoffMs(attempt));
        continue;
      }
      if (isAbort) {
        return { ok: false, status: 504, error: 'Upstream license verification timed out.' };
      }
      return { ok: false, status: 502, error: 'Upstream verification unavailable.' };
    }
  }

  return { ok: false, status: 502, error: 'Upstream verification unavailable.' };
}

export async function verifyLicenseRequest(request: Request, env: LicenseEnv): Promise<Response> {
  const startedAt = Date.now();
  const requestId = createRequestId(request);
  const config = parseRuntimeConfig(env);
  const cors = resolveCorsPolicy(request, config.allowedOrigins, 'POST, OPTIONS');
  const commonHeaders: Record<string, string> = {
    ...cors.headers,
    'X-Request-Id': requestId,
  };

  const finish = (
    body: Record<string, unknown>,
    status: number,
    extraHeaders: Record<string, string>,
    level: 'info' | 'warn' | 'error',
    event: string,
    clientHash?: string,
    reason?: string
  ): Response => {
    emitStructuredLog({
      level,
      event,
      requestId,
      route: '/api/verify-license',
      method: request.method,
      status,
      durationMs: Date.now() - startedAt,
      clientHash,
      reason,
    });
    return new Response(JSON.stringify(body), {
      status,
      headers: {
        'Content-Type': 'application/json; charset=utf-8',
        ...commonHeaders,
        ...extraHeaders,
      },
    });
  };

  if (!cors.allowed) {
    return finish(
      { valid: false, error: 'Origin not allowed.' },
      403,
      {},
      'warn',
      'cors_rejected',
      undefined,
      'origin_not_allowed'
    );
  }

  if (request.method === 'OPTIONS') {
    return new Response(null, { status: 204, headers: commonHeaders });
  }

  if (request.method !== 'POST') {
    return finish(
      { valid: false, error: 'Method not allowed.' },
      405,
      { Allow: 'POST, OPTIONS' },
      'warn',
      'method_not_allowed',
      undefined,
      'invalid_method'
    );
  }

  const clientIp = extractClientIp(request);
  const clientHash = await sha256ShortHex(clientIp);

  const burstLimit = await enforceRateLimit(
    `burst:${clientHash}`,
    config.rateLimitBurstMax,
    config.rateLimitBurstWindowMs,
    undefined,
    startedAt
  );
  if (!burstLimit.allowed) {
    return finish(
      { valid: false, error: 'Too many requests in a short burst. Please wait and retry.' },
      429,
      buildRateLimitHeaders(burstLimit),
      'warn',
      'rate_limited_burst',
      clientHash,
      'burst_limit_exceeded'
    );
  }

  const windowLimit = await enforceRateLimit(
    `win:${clientHash}`,
    config.rateLimitMaxRequests,
    config.rateLimitWindowMs,
    config.rateLimitKv,
    startedAt
  );
  const rateHeaders = buildRateLimitHeaders(windowLimit);
  if (!windowLimit.allowed) {
    return finish(
      { valid: false, error: 'Rate limit exceeded. Please try again later.' },
      429,
      rateHeaders,
      'warn',
      'rate_limited_window',
      clientHash,
      'window_limit_exceeded'
    );
  }

  const contentType = request.headers.get('content-type')?.toLowerCase() ?? '';
  if (!contentType.includes('application/json')) {
    return finish(
      { valid: false, error: 'Content-Type must be application/json.' },
      415,
      rateHeaders,
      'warn',
      'invalid_content_type',
      clientHash,
      'unsupported_media_type'
    );
  }

  const rawBodyResult = await readBoundedText(request, MAX_PAYLOAD_BYTES);
  if (!rawBodyResult.ok) {
    return finish(
      { valid: false, error: rawBodyResult.error },
      rawBodyResult.status,
      rateHeaders,
      'warn',
      'invalid_payload_size',
      clientHash,
      rawBodyResult.status === 413 ? 'payload_too_large' : 'body_read_error'
    );
  }

  let parsedBody: unknown;
  try {
    parsedBody = JSON.parse(rawBodyResult.text);
  } catch {
    return finish(
      { valid: false, error: 'Malformed JSON payload.' },
      400,
      rateHeaders,
      'warn',
      'invalid_json',
      clientHash,
      'json_parse_failed'
    );
  }

  if (!isPlainObject(parsedBody)) {
    return finish(
      { valid: false, error: 'Request payload must be a JSON object.' },
      400,
      rateHeaders,
      'warn',
      'invalid_payload_shape',
      clientHash,
      'non_object_payload'
    );
  }

  const rawToken = parsedBody.token;
  if (typeof rawToken === 'string' && rawToken.length > MAX_TOKEN_LENGTH) {
    return finish(
      { valid: false, error: 'Invalid license token.' },
      400,
      rateHeaders,
      'warn',
      'invalid_token_length',
      clientHash,
      'token_too_long'
    );
  }

  const rawMode = parsedBody.mode;
  if (
    rawMode !== undefined &&
    rawMode !== 'activate' &&
    rawMode !== 'revalidate' &&
    rawMode !== 'verify-token'
  ) {
    return finish(
      { valid: false, error: 'Invalid verification mode.' },
      400,
      rateHeaders,
      'warn',
      'invalid_mode',
      clientHash,
      'unsupported_mode'
    );
  }

  if (rawMode === 'verify-token') {
    if (!config.licenseSigningSecret) {
      return finish(
        { valid: false, error: 'Token verification unavailable.' },
        400,
        rateHeaders,
        'error',
        'missing_token_secret',
        clientHash,
        'license_signing_secret_unset'
      );
    }
    const token = typeof rawToken === 'string' ? rawToken.trim() : '';
    const claims = token ? await verifyLicenseToken(token, config.licenseSigningSecret) : null;
    if (!claims) {
      return finish(
        { valid: false, error: 'Invalid or expired license token.' },
        403,
        rateHeaders,
        'warn',
        'invalid_token',
        clientHash,
        'token_verification_failed'
      );
    }
    return finish(
      {
        valid: true,
        plan: claims.plan,
        email: claims.email,
        token,
        tokenExpiresAt: new Date(claims.exp * 1000).toISOString(),
        verifiedAt: new Date().toISOString(),
      },
      200,
      rateHeaders,
      'info',
      'license_token_verified',
      clientHash
    );
  }

  const rawLicenseKey = parsedBody.licenseKey;
  if (typeof rawLicenseKey !== 'string') {
    return finish(
      { valid: false, error: 'License key is required.' },
      400,
      rateHeaders,
      'warn',
      'missing_license_key',
      clientHash,
      'license_key_not_string'
    );
  }

  const licenseKey = rawLicenseKey.trim();
  if (
    licenseKey.length < 4 ||
    licenseKey.length > MAX_LICENSE_KEY_LENGTH ||
    /[\r\n\0]/.test(licenseKey)
  ) {
    return finish(
      { valid: false, error: 'License key format is invalid.' },
      400,
      rateHeaders,
      'warn',
      'invalid_license_key_format',
      clientHash,
      'license_key_bounds'
    );
  }

  const isRevalidate = rawMode === 'revalidate';
  const keyHash = await sha256Hex(licenseKey);

  const keyRateLimit = await enforceRateLimit(
    `key:${await sha256ShortHex(`${config.gumroadProductId}:${licenseKey}`)}`,
    Math.max(10, Math.floor(config.rateLimitMaxRequests / 2)),
    config.rateLimitWindowMs,
    config.rateLimitKv,
    startedAt
  );
  if (!keyRateLimit.allowed) {
    return finish(
      { valid: false, error: 'Too many verification attempts for this license key.' },
      429,
      buildRateLimitHeaders(keyRateLimit),
      'warn',
      'rate_limited_key',
      clientHash,
      'key_limit_exceeded'
    );
  }

  if (isRevalidate) {
    const cached = getCachedEntry(revalidateCache, keyHash, Date.now());
    if (cached) {
      return finish(
        cached.body,
        cached.status,
        { ...rateHeaders, 'X-Cache': 'HIT' },
        'info',
        'license_revalidate_cache_hit',
        clientHash
      );
    }
  }

  const candidates: ProductCandidate[] = [];
  if (config.gumroadProductId) {
    candidates.push({ id: config.gumroadProductId, plan: 'lifetime' });
  }
  if (config.gumroadAnnualProductId) {
    candidates.push({ id: config.gumroadAnnualProductId, plan: 'annual' });
  }
  if (candidates.length === 0) {
    return finish(
      { valid: false, error: 'License product configuration is missing.' },
      500,
      rateHeaders,
      'error',
      'missing_product_config',
      clientHash,
      'gumroad_product_id_unset'
    );
  }

  const rawIdempotencyKey = request.headers.get('idempotency-key')?.trim() ?? '';
  const hasValidIdempotencyKey =
    rawIdempotencyKey.length >= 8 &&
    rawIdempotencyKey.length <= 128 &&
    /^[A-Za-z0-9._:-]+$/.test(rawIdempotencyKey);
  const compositeIdempotencyKey = hasValidIdempotencyKey
    ? `${rawMode ?? 'activate'}:${keyHash}:${rawIdempotencyKey}`
    : '';

  if (compositeIdempotencyKey) {
    const cachedIdempotent = getCachedEntry(idempotencyCache, compositeIdempotencyKey, Date.now());
    if (cachedIdempotent) {
      return finish(
        cachedIdempotent.body,
        cachedIdempotent.status,
        { ...rateHeaders, 'Idempotency-Replayed': 'true' },
        'info',
        'license_idempotency_replay',
        clientHash
      );
    }

    const existingFlight = inFlightIdempotency.get(compositeIdempotencyKey);
    if (existingFlight) {
      const coalesced = await existingFlight;
      return finish(
        coalesced.body,
        coalesced.status,
        { ...rateHeaders, 'Idempotency-Replayed': 'true' },
        'info',
        'license_idempotency_coalesced',
        clientHash
      );
    }
  }

  const executeVerification = async (): Promise<VerifiedPayload> => {
    let matchedPlan: LicensePlan | null = null;
    let matchedData: ParsedGumroadResponse | null = null;
    let lastError = 'Invalid license key.';

    for (const candidate of candidates) {
      const check = await checkGumroadProductWithRetry(
        candidate.id,
        licenseKey,
        !isRevalidate,
        isRevalidate,
        config.upstreamTimeoutMs
      );
      if (!check.ok) {
        return { status: check.status, body: { valid: false, error: check.error } };
      }
      if (check.payload.success) {
        matchedPlan = candidate.plan;
        matchedData = check.payload;
        break;
      }
      if (check.payload.message) {
        lastError = check.payload.message;
      }
    }

    if (!matchedPlan || !matchedData) {
      return { status: 403, body: { valid: false, error: lastError } };
    }

    if (matchedData.refunded || matchedData.chargebacked) {
      return {
        status: 403,
        body: { valid: false, error: 'This license was refunded or revoked.' },
      };
    }

    if (
      matchedPlan === 'annual' &&
      (isTimestampReached(matchedData.subscriptionEndedAt) ||
        isTimestampReached(matchedData.subscriptionCancelledAt) ||
        isTimestampReached(matchedData.subscriptionFailedAt))
    ) {
      return {
        status: 403,
        body: { valid: false, error: 'This annual subscription is no longer active.' },
      };
    }

    if (!isRevalidate && matchedData.uses > config.maxActivations) {
      return {
        status: 403,
        body: { valid: false, error: 'Activation limit exceeded.' },
      };
    }

    const nowMs = Date.now();
    const nowSeconds = Math.floor(nowMs / 1000);
    const ttlSeconds = matchedPlan === 'annual' ? ANNUAL_TOKEN_TTL_SECONDS : LIFETIME_TOKEN_TTL_SECONDS;
    const tokenExpSeconds = nowSeconds + ttlSeconds;
    const tokenExpiresAt = new Date(tokenExpSeconds * 1000).toISOString();

    let token = '';
    if (config.licenseSigningSecret) {
      token = await signLicenseToken(
        {
          v: 1,
          plan: matchedPlan,
          email: matchedData.email,
          keyHash,
          iat: nowSeconds,
          exp: tokenExpSeconds,
        },
        config.licenseSigningSecret
      );
    }

    return {
      status: 200,
      body: {
        valid: true,
        plan: matchedPlan,
        email: matchedData.email,
        token,
        tokenExpiresAt: token ? tokenExpiresAt : '',
        verifiedAt: new Date(nowMs).toISOString(),
      },
    };
  };

  let resultPromise: Promise<VerifiedPayload>;
  if (compositeIdempotencyKey) {
    resultPromise = executeVerification();
    inFlightIdempotency.set(compositeIdempotencyKey, resultPromise);
  } else {
    resultPromise = executeVerification();
  }

  let outcome: VerifiedPayload;
  try {
    outcome = await resultPromise;
  } catch {
    outcome = {
      status: 500,
      body: { valid: false, error: 'Verification service error.' },
    };
  } finally {
    if (compositeIdempotencyKey) {
      inFlightIdempotency.delete(compositeIdempotencyKey);
    }
  }

  const nowMs = Date.now();
  if (compositeIdempotencyKey && outcome.status < 500) {
    setCachedEntry(idempotencyCache, compositeIdempotencyKey, outcome, IDEMPOTENCY_TTL_MS, nowMs);
  }
  if (outcome.status === 200) {
    setCachedEntry(revalidateCache, keyHash, outcome, REVALIDATE_CACHE_TTL_MS, nowMs);
  }

  const logLevel: 'info' | 'warn' | 'error' =
    outcome.status >= 500 ? 'error' : outcome.status >= 400 ? 'warn' : 'info';

  return finish(
    outcome.body,
    outcome.status,
    rateHeaders,
    logLevel,
    outcome.status === 200 ? 'license_verified' : 'license_rejected',
    clientHash,
    outcome.status === 200 ? undefined : String(outcome.body.error ?? 'verification_failed')
  );
}

export function resetVerifyLicenseCachesForTest(): void {
  idempotencyCache.clear();
  inFlightIdempotency.clear();
  revalidateCache.clear();
}
