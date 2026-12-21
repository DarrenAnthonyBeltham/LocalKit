const LICENSE_STORAGE_KEY = 'localkit_pro_license';
const AD_PASS_STORAGE_KEY = 'localkit_ad_pass';

export const AD_PASS_DAILY_LIMIT = 3;
export const AD_PASS_DURATION_MINUTES = 30;
export const LICENSE_REVALIDATE_INTERVAL_MS = 7 * 24 * 60 * 60 * 1000;

let revalidateInFlight: Promise<void> | null = null;

export type ProAccessSource = 'none' | 'license' | 'ad-pass';

export interface ProLicenseState {
  isPro: boolean;
  source: ProAccessSource;
  key: string;
  email: string;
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
      if (parsed.isPro) {
        return {
          isPro: true,
          source: 'license',
          key: parsed.key || '',
          email: parsed.email || '',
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
    email?: string;
    verifiedAt?: string;
    error?: string;
  };

  if (!response.ok || !data.valid) {
    return { ok: false, error: data.error || 'License verification failed.' };
  }

  const state: ProLicenseState = {
    isPro: true,
    source: 'license',
    key: licenseKey.trim(),
    email: data.email || '',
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

export async function revalidateStoredLicenseIfDue(): Promise<void> {
  if (typeof window === 'undefined') return;
  if (revalidateInFlight) return revalidateInFlight;

  const status = getProStatus();
  if (!status.isPro || status.source !== 'license' || !status.key.trim()) return;

  const lastVerifiedMs = status.verifiedAt ? Date.parse(status.verifiedAt) : 0;
  if (Number.isFinite(lastVerifiedMs) && Date.now() - lastVerifiedMs < LICENSE_REVALIDATE_INTERVAL_MS) {
    return;
  }

  revalidateInFlight = (async () => {
    try {
      const response = await fetch('/api/verify-license', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ licenseKey: status.key, mode: 'revalidate' }),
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
        email?: string;
        verifiedAt?: string;
      };

      if (data.valid === false) {
        clearLicense();
        return;
      }

      if (data.valid === true) {
        const refreshed: ProLicenseState = {
          ...status,
          email: data.email || status.email,
          verifiedAt: data.verifiedAt || new Date().toISOString(),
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
