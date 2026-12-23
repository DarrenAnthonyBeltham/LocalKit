export interface LicenseEnv {
  GUMROAD_PRODUCT_ID?: string;
  GUMROAD_ANNUAL_PRODUCT_ID?: string;
  LICENSE_TOKEN_SECRET?: string;
  MAX_ACTIVATIONS?: string;
}

export type LicensePlan = 'lifetime' | 'annual';

interface GumroadResponse {
  success: boolean;
  uses?: number;
  purchase?: {
    refunded?: boolean;
    chargebacked?: boolean;
    subscription_ended_at?: string | null;
    subscription_cancelled_at?: string | null;
    subscription_failed_at?: string | null;
    email?: string;
  };
  message?: string;
}

interface SignedTokenPayload {
  v: 1;
  plan: LicensePlan;
  email: string;
  keyHash: string;
  iat: number;
  exp: number;
}

const LIFETIME_TOKEN_TTL_SECONDS = 365 * 24 * 60 * 60;
const ANNUAL_TOKEN_TTL_SECONDS = 30 * 24 * 60 * 60;

function bytesToBase64Url(bytes: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < bytes.length; i += 1) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function base64UrlToBytes(input: string): Uint8Array {
  const normalized = input.replace(/-/g, '+').replace(/_/g, '/');
  const padding = normalized.length % 4 === 0 ? '' : '='.repeat(4 - (normalized.length % 4));
  const binary = atob(normalized + padding);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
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
  const signature = await crypto.subtle.sign(
    'HMAC',
    key,
    new TextEncoder().encode(payloadSegment)
  );
  return `${payloadSegment}.${bytesToBase64Url(new Uint8Array(signature))}`;
}

async function verifyLicenseToken(
  token: string,
  secret: string
): Promise<SignedTokenPayload | null> {
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [payloadSegment, signatureSegment] = parts;
  if (!payloadSegment || !signatureSegment) return null;

  try {
    const key = await importHmacKey(secret);
    const sigBytes = base64UrlToBytes(signatureSegment);
    const valid = await crypto.subtle.verify(
      'HMAC',
      key,
      new Uint8Array(sigBytes),
      new TextEncoder().encode(payloadSegment)
    );
    if (!valid) return null;

    const decoded = new TextDecoder().decode(base64UrlToBytes(payloadSegment));
    const parsed = JSON.parse(decoded) as Partial<SignedTokenPayload>;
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

interface ProductCandidate {
  id: string;
  plan: LicensePlan;
}

async function checkGumroadProduct(
  productId: string,
  licenseKey: string,
  incrementUses: boolean
): Promise<{ ok: boolean; status: number; data: GumroadResponse }> {
  const formData = new URLSearchParams();
  formData.append('product_id', productId);
  formData.append('license_key', licenseKey);
  formData.append('increment_uses_count', incrementUses ? 'true' : 'false');

  const res = await fetch('https://api.gumroad.com/v2/licenses/verify', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: formData.toString(),
  });

  if (res.status >= 500) {
    return { ok: false, status: res.status, data: { success: false } };
  }

  const data = (await res.json()) as GumroadResponse;
  return { ok: res.ok && Boolean(data.success), status: res.status, data };
}

function isTimestampReached(value: string | null | undefined): boolean {
  if (!value) return false;
  const parsedMs = Date.parse(value);
  if (!Number.isFinite(parsedMs)) return true;
  return parsedMs <= Date.now();
}

function isTokenFormatValid(token: string): boolean {
  const parts = token.split('.');
  return parts.length === 2 && parts[0].length > 0 && parts[1].length > 0;
}

function jsonNoStore(data: unknown, status = 200): Response {
  return Response.json(data, {
    status,
    headers: { 'Cache-Control': 'no-store' },
  });
}

export async function verifyLicenseRequest(request: Request, env: LicenseEnv): Promise<Response> {
  try {
    let body: {
      licenseKey?: string;
      token?: string;
      mode?: 'activate' | 'revalidate' | 'verify-token';
    };
    try {
      const parsed = (await request.json()) as unknown;
      if (!parsed || typeof parsed !== 'object') {
        return jsonNoStore({ valid: false, error: 'Invalid request body.' }, 400);
      }
      body = parsed as {
        licenseKey?: string;
        token?: string;
        mode?: 'activate' | 'revalidate' | 'verify-token';
      };
    } catch {
      return jsonNoStore({ valid: false, error: 'Invalid JSON body.' }, 400);
    }

    if (typeof body.token === 'string' && body.token.length > 2048) {
      return jsonNoStore({ valid: false, error: 'Invalid license token.' }, 400);
    }
    if (typeof body.licenseKey === 'string' && body.licenseKey.length > 256) {
      return jsonNoStore({ valid: false, error: 'Invalid license key.' }, 400);
    }

    const secret = env.LICENSE_TOKEN_SECRET?.trim() || '';

    if (body.mode === 'verify-token') {
      if (!secret) {
        return jsonNoStore({ valid: false, error: 'Token verification unavailable.' }, 400);
      }
      if (!body.token || !isTokenFormatValid(body.token)) {
        return jsonNoStore({ valid: false, error: 'Invalid or expired license token.' }, 403);
      }
      const verified = await verifyLicenseToken(body.token, secret);
      if (!verified) {
        return jsonNoStore({ valid: false, error: 'Invalid or expired license token.' }, 403);
      }
      return jsonNoStore({
        valid: true,
        plan: verified.plan,
        email: verified.email,
        token: body.token,
        tokenExpiresAt: new Date(verified.exp * 1000).toISOString(),
        verifiedAt: new Date().toISOString(),
      });
    }

    const licenseKey = body.licenseKey?.trim();
    const isRevalidate = body.mode === 'revalidate';

    if (!licenseKey) {
      return jsonNoStore({ valid: false, error: 'License key is required.' }, 400);
    }

    const candidates: ProductCandidate[] = [];
    if (env.GUMROAD_PRODUCT_ID?.trim()) {
      candidates.push({ id: env.GUMROAD_PRODUCT_ID.trim(), plan: 'lifetime' });
    }
    if (env.GUMROAD_ANNUAL_PRODUCT_ID?.trim()) {
      candidates.push({ id: env.GUMROAD_ANNUAL_PRODUCT_ID.trim(), plan: 'annual' });
    }

    if (candidates.length === 0) {
      return jsonNoStore(
        { valid: false, error: 'License product configuration is missing.' },
        500
      );
    }

    let matchedPlan: LicensePlan | null = null;
    let matchedData: GumroadResponse | null = null;
    let lastError = 'Invalid license key.';

    for (const candidate of candidates) {
      const check = await checkGumroadProduct(candidate.id, licenseKey, !isRevalidate);
      if (check.status >= 500) {
        return jsonNoStore({ valid: false, error: 'Upstream verification unavailable.' }, 502);
      }
      if (check.data.success) {
        matchedPlan = candidate.plan;
        matchedData = check.data;
        break;
      }
      if (check.data.message) {
        lastError = check.data.message;
      }
    }

    if (!matchedPlan || !matchedData) {
      return jsonNoStore({ valid: false, error: lastError }, 403);
    }

    const purchase = matchedData.purchase;
    if (purchase?.refunded || purchase?.chargebacked) {
      return jsonNoStore({ valid: false, error: 'This license was refunded or revoked.' }, 403);
    }

    if (matchedPlan === 'annual') {
      if (
        isTimestampReached(purchase?.subscription_ended_at) ||
        isTimestampReached(purchase?.subscription_cancelled_at) ||
        isTimestampReached(purchase?.subscription_failed_at)
      ) {
        return jsonNoStore(
          { valid: false, error: 'This annual subscription is no longer active.' },
          403
        );
      }
    }

    const maxActivations = Number(env.MAX_ACTIVATIONS || '5');
    if (!isRevalidate && (matchedData.uses || 0) > maxActivations) {
      return jsonNoStore({ valid: false, error: 'Activation limit exceeded.' }, 403);
    }

    const nowMs = Date.now();
    const nowSeconds = Math.floor(nowMs / 1000);
    const email = purchase?.email || '';
    const ttlSeconds = matchedPlan === 'annual' ? ANNUAL_TOKEN_TTL_SECONDS : LIFETIME_TOKEN_TTL_SECONDS;
    const tokenExpSeconds = nowSeconds + ttlSeconds;
    const tokenExpiresAt = new Date(tokenExpSeconds * 1000).toISOString();

    let token = '';
    if (secret) {
      const keyHash = await sha256Hex(licenseKey);
      token = await signLicenseToken(
        {
          v: 1,
          plan: matchedPlan,
          email,
          keyHash,
          iat: nowSeconds,
          exp: tokenExpSeconds,
        },
        secret
      );
    }

    return jsonNoStore({
      valid: true,
      plan: matchedPlan,
      email,
      token,
      tokenExpiresAt: token ? tokenExpiresAt : '',
      verifiedAt: new Date(nowMs).toISOString(),
    });
  } catch {
    return jsonNoStore({ valid: false, error: 'Verification service error.' }, 500);
  }
}
