const LICENSE_STORAGE_KEY = 'localkit_pro_license';
const AD_PASS_STORAGE_KEY = 'localkit_ad_pass';

export const AD_PASS_DAILY_LIMIT = 3;
export const AD_PASS_DURATION_MINUTES = 30;
export const LICENSE_REVALIDATE_INTERVAL_MS = 7 * 24 * 60 * 60 * 1000;

let revalidateInFlight: Promise<void> | null = null;
let tokenCheckedThisSession = false;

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

let expiryTimerId: number | null = null;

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
    const parsed = JSON.parse(raw) as Partial<StoredAdPass>;
    const sameDay = parsed.dateKey === today;
    const expiresAt = typeof parsed.expiresAt === 'string' ? parsed.expiresAt : '';
    const isStillActive = expiresAt ? Date.parse(expiresAt) > Date.now() : false;
    return {
      dateKey: today,
      passesUsed: sameDay && typeof parsed.passesUsed === 'number' ? Math.max(0, parsed.passesUsed) : 0,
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
      const parsed = JSON.parse(raw) as Partial<ProLicenseState>;
      const hasValidKey = typeof parsed.key === 'string' && parsed.key.trim().length > 0;
      const hasValidTokenShape = hasTokenFormat(parsed.token);
      const tokenExpired =
        Boolean(parsed.tokenExpiresAt) &&
        Date.parse(String(parsed.tokenExpiresAt)) <= Date.now();
      if (parsed.isPro && (hasValidKey || hasValidTokenShape) && !tokenExpired) {
        return {
          isPro: true,
          source: 'license',
          plan: parsed.plan === 'annual' ? 'annual' : 'lifetime',
          key: hasValidKey ? String(parsed.key).trim() : '',
          email: parsed.email || '',
          token: hasValidTokenShape ? parsed.token : '',
          tokenExpiresAt: parsed.tokenExpiresAt || '',
          verifiedAt: parsed.verifiedAt || '',
          expiresAt: '',
          passesUsedToday: adPass.passesUsed,
          dailyLimit: AD_PASS_DAILY_LIMIT,
        };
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

export async function verifyAndSaveLicense(licenseKey: string): Promise<{ ok: boolean; error?: string }> {
  const response = await fetch('/api/verify-license', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ licenseKey }),
  });

  const data = (await response.json()) as {
    valid: boolean;
    plan?: ProLicensePlan;
    email?: string;
    token?: string;
    tokenExpiresAt?: string;
    verifiedAt?: string;
    error?: string;
  };

  if (!response.ok || !data.valid) {
    return { ok: false, error: data.error || 'License verification failed.' };
  }

  const state: ProLicenseState = {
    isPro: true,
    source: 'license',
    plan: data.plan === 'annual' ? 'annual' : 'lifetime',
    key: licenseKey.trim(),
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
}

export function clearLicense(): void {
  localStorage.removeItem(LICENSE_STORAGE_KEY);
  window.dispatchEvent(new CustomEvent('pro-status-changed', { detail: getProStatus() }));
}

export async function verifyStoredToken(): Promise<boolean> {
  if (typeof window === 'undefined') return false;

  let stored: Partial<ProLicenseState> | null = null;
  try {
    const raw = localStorage.getItem(LICENSE_STORAGE_KEY);
    if (!raw) return false;
    stored = JSON.parse(raw) as Partial<ProLicenseState>;
  } catch {
    clearLicense();
    return false;
  }

  if (!stored?.isPro) return false;

  const hasValidTokenShape = hasTokenFormat(stored.token);
  const hasValidKey = typeof stored.key === 'string' && stored.key.trim().length > 0;

  if (!hasValidTokenShape && !hasValidKey) {
    clearLicense();
    return false;
  }

  if (!hasValidTokenShape) {
    return true;
  }

  try {
    const response = await fetch('/api/verify-license', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ token: stored.token, mode: 'verify-token' }),
    });

    if (response.status === 403) {
      clearLicense();
      return false;
    }

    if (response.status === 400 || !response.ok) {
      return true;
    }

    const data = (await response.json()) as {
      valid?: boolean;
      plan?: ProLicensePlan;
      email?: string;
      tokenExpiresAt?: string;
      verifiedAt?: string;
    };

    if (data.valid === false) {
      clearLicense();
      return false;
    }

    if (data.valid === true) {
      tokenCheckedThisSession = true;
      const synced: ProLicenseState = {
        isPro: true,
        source: 'license',
        plan: data.plan === 'annual' ? 'annual' : stored.plan === 'annual' ? 'annual' : 'lifetime',
        key: hasValidKey ? String(stored.key).trim() : '',
        email: data.email || stored.email || '',
        token: stored.token,
        tokenExpiresAt: data.tokenExpiresAt || stored.tokenExpiresAt || '',
        verifiedAt: stored.verifiedAt || data.verifiedAt || new Date().toISOString(),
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

export async function revalidateStoredLicenseIfDue(): Promise<void> {
  if (typeof window === 'undefined') return;
  if (revalidateInFlight) return revalidateInFlight;

  let stored: Partial<ProLicenseState> | null = null;
  try {
    const raw = localStorage.getItem(LICENSE_STORAGE_KEY);
    if (raw) {
      stored = JSON.parse(raw) as Partial<ProLicenseState>;
    }
  } catch {
    return;
  }

  if (!stored?.isPro) return;

  const hasValidKey = typeof stored.key === 'string' && stored.key.trim().length > 0;
  const hasValidTokenShape = hasTokenFormat(stored.token);
  if (!hasValidKey && !hasValidTokenShape) {
    clearLicense();
    return;
  }

  revalidateInFlight = (async () => {
    try {
      if (hasValidTokenShape && !tokenCheckedThisSession) {
        const tokenOk = await verifyStoredToken();
        if (!tokenOk) {
          return;
        }
      }

      if (!hasValidKey) {
        return;
      }

      const tokenExpired =
        Boolean(stored.tokenExpiresAt) &&
        Date.parse(String(stored.tokenExpiresAt)) <= Date.now();
      const lastVerifiedMs = stored.verifiedAt ? Date.parse(stored.verifiedAt) : 0;
      if (
        !tokenExpired &&
        Number.isFinite(lastVerifiedMs) &&
        Date.now() - lastVerifiedMs < LICENSE_REVALIDATE_INTERVAL_MS
      ) {
        return;
      }

      const response = await fetch('/api/verify-license', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          licenseKey: stored.key,
          token: stored.token || '',
          mode: 'revalidate',
        }),
      });

      if (response.status === 403) {
        clearLicense();
        return;
      }

      if (!response.ok) {
        return;
      }

      const data = (await response.json()) as {
        valid?: boolean;
        plan?: ProLicensePlan;
        email?: string;
        token?: string;
        tokenExpiresAt?: string;
        verifiedAt?: string;
      };

      if (data.valid === false) {
        clearLicense();
        return;
      }

      if (data.valid === true) {
        tokenCheckedThisSession = Boolean(data.token);
        const refreshed: ProLicenseState = {
          isPro: true,
          source: 'license',
          plan: data.plan === 'annual' ? 'annual' : stored.plan === 'annual' ? 'annual' : 'lifetime',
          key: String(stored.key).trim(),
          email: data.email || stored.email || '',
          token: data.token || stored.token || '',
          tokenExpiresAt: data.tokenExpiresAt || stored.tokenExpiresAt || '',
          verifiedAt: data.verifiedAt || new Date().toISOString(),
          expiresAt: '',
          passesUsedToday: readStoredAdPass().passesUsed,
          dailyLimit: AD_PASS_DAILY_LIMIT,
        };
        localStorage.setItem(LICENSE_STORAGE_KEY, JSON.stringify(refreshed));
        window.dispatchEvent(new CustomEvent('pro-status-changed', { detail: refreshed }));
      }
    } catch {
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
