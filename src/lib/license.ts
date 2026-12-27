const LICENSE_STORAGE_KEY = 'localkit_pro_license';
const AD_PASS_STORAGE_KEY = 'localkit_ad_pass';

export const AD_PASS_DAILY_LIMIT = 3;
export const AD_PASS_DURATION_MINUTES = 30;
export const LICENSE_REVALIDATE_INTERVAL_MS = 7 * 24 * 60 * 60 * 1000;

const VERIFY_FETCH_TIMEOUT_MS = 12000;
const VERIFY_THROTTLE_COOLDOWN_MS = 1500;
const REVALIDATE_BACKOFF_BASE_MS = 60 * 1000;
const REVALIDATE_BACKOFF_MAX_MS = 60 * 60 * 1000;

let revalidateInFlight: Promise<void> | null = null;
let tokenCheckedThisSession = false;
let verifyInFlight: Promise<{ ok: boolean; error?: string }> | null = null;
let lastVerifyAttemptAt = 0;
let pendingIdempotency: { key: string; idempotencyKey: string } | null = null;
let revalidateFailures = 0;
let revalidateNextRetryAt = 0;

function hasTokenFormat(token: unknown): token is string {
  if (typeof token !== 'string') return false;
  const parts = token.split('.');
  return parts.length === 2 && parts[0].length > 0 && parts[1].length > 0;
}

export type ProAccessSource = 'none' | 'license' | 'ad-pass';
export type ProLicensePlan = 'lifetime' | 'annual';

export interface ProLicenseState {
  isPro: boolean;
  source: ProAccessSource;
  plan?: ProLicensePlan;
  key: string;
  email: string;
  token?: string;
  tokenExpiresAt?: string;
  verifiedAt: string;
  expiresAt: string;
  passesUsedToday: number;
  dailyLimit: number;
}

interface StoredAdPass {
  dateKey: string;
  passesUsed: number;
  expiresAt: string;
}

interface ParsedVerifyResponse {
  valid?: boolean;
  plan?: ProLicensePlan;
  email?: string;
  verifiedAt?: string;
  token?: string;
  tokenExpiresAt?: string;
  error?: string;
}

let expiryTimerId: number | null = null;

function isPlainRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}

function parseJsonRecord(raw: string): Record<string, unknown> | null {
  try {
    const parsed: unknown = JSON.parse(raw);
    return isPlainRecord(parsed) ? parsed : null;
  } catch {
    return null;
  }
}

function readStoredLicenseRecord(): Record<string, unknown> | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = localStorage.getItem(LICENSE_STORAGE_KEY);
    if (!raw) return null;
    return parseJsonRecord(raw);
  } catch {
    return null;
  }
}

function normalizePlan(value: unknown): ProLicensePlan | undefined {
  return value === 'annual' ? 'annual' : value === 'lifetime' ? 'lifetime' : undefined;
}

async function readSafeJsonResponse(response: Response): Promise<ParsedVerifyResponse | null> {
  try {
    const raw: unknown = await response.json();
    if (!isPlainRecord(raw)) return null;
    return {
      valid: typeof raw.valid === 'boolean' ? raw.valid : undefined,
      plan: normalizePlan(raw.plan),
      email: typeof raw.email === 'string' ? raw.email : undefined,
      verifiedAt: typeof raw.verifiedAt === 'string' ? raw.verifiedAt : undefined,
      token: typeof raw.token === 'string' ? raw.token : undefined,
      tokenExpiresAt: typeof raw.tokenExpiresAt === 'string' ? raw.tokenExpiresAt : undefined,
      error: typeof raw.error === 'string' ? raw.error : undefined,
    };
  } catch {
    return null;
  }
}

async function fetchWithTimeout(
  url: string,
  init: RequestInit,
  timeoutMs: number
): Promise<Response> {
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { ...init, signal: controller.signal });
  } finally {
    window.clearTimeout(timer);
  }
}

function getLocalDateKey(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function readStoredAdPass(): StoredAdPass {
  const today = getLocalDateKey();
  if (typeof window === 'undefined') {
    return { dateKey: today, passesUsed: 0, expiresAt: '' };
  }
  try {
    const raw = localStorage.getItem(AD_PASS_STORAGE_KEY);
    if (!raw) return { dateKey: today, passesUsed: 0, expiresAt: '' };
    const parsed = parseJsonRecord(raw);
    if (!parsed) return { dateKey: today, passesUsed: 0, expiresAt: '' };
    const sameDay = parsed.dateKey === today;
    const expiresAt = typeof parsed.expiresAt === 'string' ? parsed.expiresAt : '';
    const isStillActive = expiresAt ? Date.parse(expiresAt) > Date.now() : false;
    const passesUsed =
      sameDay && typeof parsed.passesUsed === 'number' && Number.isFinite(parsed.passesUsed)
        ? Math.max(0, Math.floor(parsed.passesUsed))
        : 0;
    return {
      dateKey: today,
      passesUsed,
      expiresAt: isStillActive ? expiresAt : '',
    };
  } catch {
    return { dateKey: today, passesUsed: 0, expiresAt: '' };
  }
}

function scheduleExpiryBroadcast(expiresAt: string): void {
  if (typeof window === 'undefined') return;
  if (expiryTimerId !== null) {
    window.clearTimeout(expiryTimerId);
    expiryTimerId = null;
  }
  const remainingMs = Date.parse(expiresAt) - Date.now();
  if (remainingMs <= 0) return;
  expiryTimerId = window.setTimeout(() => {
    expiryTimerId = null;
    window.dispatchEvent(new CustomEvent('pro-status-changed', { detail: getProStatus() }));
  }, remainingMs + 250);
}

export function getProStatus(): ProLicenseState {
  const adPass = readStoredAdPass();
  const baseEmpty: ProLicenseState = {
    isPro: false,
    source: 'none',
    key: '',
    email: '',
    verifiedAt: '',
    expiresAt: '',
    passesUsedToday: adPass.passesUsed,
    dailyLimit: AD_PASS_DAILY_LIMIT,
  };

  if (typeof window === 'undefined') {
    return baseEmpty;
  }

  try {
    const raw = localStorage.getItem(LICENSE_STORAGE_KEY);
    if (raw) {
      const parsed = parseJsonRecord(raw);
      if (parsed) {
        const hasValidKey = typeof parsed.key === 'string' && parsed.key.trim().length > 0;
        const tokenValue = hasTokenFormat(parsed.token) ? parsed.token : '';
        const hasValidTokenShape = tokenValue.length > 0;
        const tokenExpiresAt = typeof parsed.tokenExpiresAt === 'string' ? parsed.tokenExpiresAt : '';
        const tokenExpired =
          Boolean(tokenExpiresAt) && Date.parse(tokenExpiresAt) <= Date.now();
        if (parsed.isPro === true && (hasValidKey || hasValidTokenShape) && !tokenExpired) {
          return {
            isPro: true,
            source: 'license',
            plan: normalizePlan(parsed.plan) ?? 'lifetime',
            key: hasValidKey ? String(parsed.key).trim() : '',
            email: typeof parsed.email === 'string' ? parsed.email : '',
            token: tokenValue,
            tokenExpiresAt,
            verifiedAt: typeof parsed.verifiedAt === 'string' ? parsed.verifiedAt : '',
            expiresAt: '',
            passesUsedToday: adPass.passesUsed,
            dailyLimit: AD_PASS_DAILY_LIMIT,
          };
        }
      }
    }
  } catch {}

  if (adPass.expiresAt && Date.parse(adPass.expiresAt) > Date.now()) {
    scheduleExpiryBroadcast(adPass.expiresAt);
    return {
      isPro: true,
      source: 'ad-pass',
      key: '',
      email: '',
      verifiedAt: '',
      expiresAt: adPass.expiresAt,
      passesUsedToday: adPass.passesUsed,
      dailyLimit: AD_PASS_DAILY_LIMIT,
    };
  }

  return baseEmpty;
}

export function getRemainingAdPassesToday(): number {
  const adPass = readStoredAdPass();
  return Math.max(0, AD_PASS_DAILY_LIMIT - adPass.passesUsed);
}

export function getRemainingPassMinutes(expiresAt: string): number {
  if (!expiresAt) return 0;
  const diffMs = Date.parse(expiresAt) - Date.now();
  if (diffMs <= 0) return 0;
  return Math.max(1, Math.ceil(diffMs / 60000));
}

export function grantTemporaryAdProPass(): { ok: boolean; error?: string; state: ProLicenseState } {
  const current = readStoredAdPass();
  if (current.passesUsed >= AD_PASS_DAILY_LIMIT) {
    return {
      ok: false,
      error: `Daily limit reached (${AD_PASS_DAILY_LIMIT}/${AD_PASS_DAILY_LIMIT} ad passes used today).`,
      state: getProStatus(),
    };
  }

  const expiresAt = new Date(Date.now() + AD_PASS_DURATION_MINUTES * 60 * 1000).toISOString();
  const nextRecord: StoredAdPass = {
    dateKey: getLocalDateKey(),
    passesUsed: current.passesUsed + 1,
    expiresAt,
  };

  localStorage.setItem(AD_PASS_STORAGE_KEY, JSON.stringify(nextRecord));
  scheduleExpiryBroadcast(expiresAt);
  const state = getProStatus();
  window.dispatchEvent(new CustomEvent('pro-status-changed', { detail: state }));
  return { ok: true, state };
}

export function clearAdProPass(): void {
  const current = readStoredAdPass();
  const nextRecord: StoredAdPass = {
    dateKey: current.dateKey,
    passesUsed: current.passesUsed,
    expiresAt: '',
  };
  localStorage.setItem(AD_PASS_STORAGE_KEY, JSON.stringify(nextRecord));
  const state = getProStatus();
  window.dispatchEvent(new CustomEvent('pro-status-changed', { detail: state }));
}

function getOrCreateIdempotencyKey(trimmedLicenseKey: string): string {
  if (pendingIdempotency && pendingIdempotency.key === trimmedLicenseKey) {
    return pendingIdempotency.idempotencyKey;
  }
  const idempotencyKey =
    typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? crypto.randomUUID()
      : `${Date.now()}-${Math.random().toString(36).slice(2, 12)}`;
  pendingIdempotency = { key: trimmedLicenseKey, idempotencyKey };
  return idempotencyKey;
}

export async function verifyAndSaveLicense(licenseKey: string): Promise<{ ok: boolean; error?: string }> {
  const trimmedKey = licenseKey.trim();
  if (!trimmedKey) {
    return { ok: false, error: 'License key is required.' };
  }

  if (verifyInFlight) {
    return verifyInFlight;
  }

  const now = Date.now();
  if (now - lastVerifyAttemptAt < VERIFY_THROTTLE_COOLDOWN_MS) {
    return { ok: false, error: 'Please wait a moment before trying again.' };
  }
  lastVerifyAttemptAt = now;

  const idempotencyKey = getOrCreateIdempotencyKey(trimmedKey);

  verifyInFlight = (async () => {
    try {
      const response = await fetchWithTimeout(
        '/api/verify-license',
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'Idempotency-Key': idempotencyKey,
          },
          body: JSON.stringify({ licenseKey: trimmedKey, mode: 'activate' }),
        },
        VERIFY_FETCH_TIMEOUT_MS
      );

      if (response.status === 429) {
        const retryAfter = response.headers.get('Retry-After');
        const data = await readSafeJsonResponse(response);
        return {
          ok: false,
          error:
            data?.error ||
            (retryAfter
              ? `Too many attempts. Try again in ${retryAfter}s.`
              : 'Too many attempts. Please wait and try again.'),
        };
      }

      const data = await readSafeJsonResponse(response);
      if (!response.ok || !data?.valid) {
        if (response.status >= 400 && response.status < 500 && response.status !== 429) {
          pendingIdempotency = null;
        }
        return { ok: false, error: data?.error || 'License verification failed.' };
      }

      pendingIdempotency = null;
      const state: ProLicenseState = {
        isPro: true,
        source: 'license',
        plan: data.plan ?? 'lifetime',
        key: trimmedKey,
        email: data.email || '',
        token: data.token || '',
        tokenExpiresAt: data.tokenExpiresAt || '',
        verifiedAt: data.verifiedAt || new Date().toISOString(),
        expiresAt: '',
        passesUsedToday: readStoredAdPass().passesUsed,
        dailyLimit: AD_PASS_DAILY_LIMIT,
      };

      localStorage.setItem(LICENSE_STORAGE_KEY, JSON.stringify(state));
      window.dispatchEvent(new CustomEvent('pro-status-changed', { detail: state }));
      return { ok: true };
    } catch (error) {
      if (error instanceof Error && error.name === 'AbortError') {
        return { ok: false, error: 'License verification timed out. Please retry.' };
      }
      return { ok: false, error: 'Could not reach license server.' };
    } finally {
      verifyInFlight = null;
    }
  })();

  return verifyInFlight;
}

export function clearLicense(): void {
  pendingIdempotency = null;
  localStorage.removeItem(LICENSE_STORAGE_KEY);
  window.dispatchEvent(new CustomEvent('pro-status-changed', { detail: getProStatus() }));
}

export async function verifyStoredToken(): Promise<boolean> {
  if (typeof window === 'undefined') return false;

  const stored = readStoredLicenseRecord();
  if (!stored) {
    clearLicense();
    return false;
  }
  if (stored.isPro !== true) return false;

  const tokenValue = hasTokenFormat(stored.token) ? stored.token : '';
  const hasValidTokenShape = tokenValue.length > 0;
  const hasValidKey = typeof stored.key === 'string' && stored.key.trim().length > 0;

  if (!hasValidTokenShape && !hasValidKey) {
    clearLicense();
    return false;
  }

  if (!hasValidTokenShape) {
    return true;
  }

  try {
    const response = await fetchWithTimeout(
      '/api/verify-license',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ token: stored.token, mode: 'verify-token' }),
      },
      VERIFY_FETCH_TIMEOUT_MS
    );

    if (response.status === 403) {
      clearLicense();
      return false;
    }

    if (response.status === 400 || !response.ok) {
      return true;
    }

    const data = await readSafeJsonResponse(response);
    if (!data) return true;

    if (data.valid === false) {
      clearLicense();
      return false;
    }

    if (data.valid === true) {
      tokenCheckedThisSession = true;
      const synced: ProLicenseState = {
        isPro: true,
        source: 'license',
        plan: data.plan ?? normalizePlan(stored.plan) ?? 'lifetime',
        key: hasValidKey ? String(stored.key).trim() : '',
        email: data.email || (typeof stored.email === 'string' ? stored.email : ''),
        token: tokenValue,
        tokenExpiresAt:
          data.tokenExpiresAt || (typeof stored.tokenExpiresAt === 'string' ? stored.tokenExpiresAt : ''),
        verifiedAt:
          (typeof stored.verifiedAt === 'string' ? stored.verifiedAt : '') ||
          data.verifiedAt ||
          new Date().toISOString(),
        expiresAt: '',
        passesUsedToday: readStoredAdPass().passesUsed,
        dailyLimit: AD_PASS_DAILY_LIMIT,
      };
      localStorage.setItem(LICENSE_STORAGE_KEY, JSON.stringify(synced));
      return true;
    }
    return true;
  } catch {
    return true;
  }
}

function scheduleRevalidateBackoff(): void {
  revalidateFailures = Math.min(revalidateFailures + 1, 6);
  const backoff = Math.min(
    REVALIDATE_BACKOFF_MAX_MS,
    REVALIDATE_BACKOFF_BASE_MS * Math.pow(2, revalidateFailures - 1)
  );
  revalidateNextRetryAt = Date.now() + backoff;
}

export async function revalidateStoredLicenseIfDue(): Promise<void> {
  if (typeof window === 'undefined') return;
  if (revalidateInFlight) return revalidateInFlight;
  if (Date.now() < revalidateNextRetryAt) return;

  const initial = readStoredLicenseRecord();
  if (!initial || initial.isPro !== true) return;

  const initialKey = typeof initial.key === 'string' ? initial.key.trim() : '';
  const initialHasToken = hasTokenFormat(initial.token);
  if (!initialKey && !initialHasToken) {
    clearLicense();
    return;
  }

  revalidateInFlight = (async () => {
    try {
      if (initialHasToken && !tokenCheckedThisSession) {
        const tokenOk = await verifyStoredToken();
        if (!tokenOk) {
          return;
        }
        revalidateFailures = 0;
        revalidateNextRetryAt = 0;
      }

      const stored = readStoredLicenseRecord();
      if (!stored || stored.isPro !== true) return;
      const storedKey = typeof stored.key === 'string' ? stored.key.trim() : '';
      const hasValidKey = storedKey.length > 0;
      if (!hasValidKey) return;

      const tokenExpiresAt = typeof stored.tokenExpiresAt === 'string' ? stored.tokenExpiresAt : '';
      const tokenExpired = Boolean(tokenExpiresAt) && Date.parse(tokenExpiresAt) <= Date.now();
      const verifiedAt = typeof stored.verifiedAt === 'string' ? stored.verifiedAt : '';
      const lastVerifiedMs = verifiedAt ? Date.parse(verifiedAt) : 0;
      if (
        !tokenExpired &&
        Number.isFinite(lastVerifiedMs) &&
        Date.now() - lastVerifiedMs < LICENSE_REVALIDATE_INTERVAL_MS
      ) {
        return;
      }

      const headers: Record<string, string> = {
        'Content-Type': 'application/json',
      };
      if (hasTokenFormat(stored.token)) {
        headers.Authorization = `Bearer ${stored.token}`;
      }

      const response = await fetchWithTimeout(
        '/api/verify-license',
        {
          method: 'POST',
          headers,
          body: JSON.stringify({
            licenseKey: storedKey,
            token: hasTokenFormat(stored.token) ? stored.token : '',
            mode: 'revalidate',
          }),
        },
        VERIFY_FETCH_TIMEOUT_MS
      );

      if (response.status === 403) {
        revalidateFailures = 0;
        revalidateNextRetryAt = 0;
        clearLicense();
        return;
      }

      if (!response.ok) {
        scheduleRevalidateBackoff();
        return;
      }

      const data = await readSafeJsonResponse(response);
      if (!data) {
        scheduleRevalidateBackoff();
        return;
      }

      if (data.valid === false) {
        revalidateFailures = 0;
        revalidateNextRetryAt = 0;
        clearLicense();
        return;
      }

      if (data.valid === true) {
        revalidateFailures = 0;
        revalidateNextRetryAt = 0;
        tokenCheckedThisSession = Boolean(data.token) || tokenCheckedThisSession;
        const storedEmail = typeof stored.email === 'string' ? stored.email : '';
        const storedToken = hasTokenFormat(stored.token) ? stored.token : '';
        const storedPlan = normalizePlan(stored.plan) ?? 'lifetime';
        const refreshed: ProLicenseState = {
          isPro: true,
          source: 'license',
          plan: data.plan ?? storedPlan,
          key: storedKey,
          email: data.email || storedEmail,
          token: data.token || storedToken,
          tokenExpiresAt: data.tokenExpiresAt || tokenExpiresAt,
          verifiedAt: data.verifiedAt || new Date().toISOString(),
          expiresAt: '',
          passesUsedToday: readStoredAdPass().passesUsed,
          dailyLimit: AD_PASS_DAILY_LIMIT,
        };
        localStorage.setItem(LICENSE_STORAGE_KEY, JSON.stringify(refreshed));
        window.dispatchEvent(new CustomEvent('pro-status-changed', { detail: refreshed }));
      }
    } catch {
      scheduleRevalidateBackoff();
      return;
    } finally {
      revalidateInFlight = null;
    }
  })();

  return revalidateInFlight;
}

export function openProModal(): void {
  window.dispatchEvent(new CustomEvent('open-pro-modal'));
}
