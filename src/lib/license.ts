const LICENSE_STORAGE_KEY = 'localkit_pro_license';

export interface ProLicenseState {
  isPro: boolean;
  key: string;
  email: string;
  verifiedAt: string;
}

export function getProStatus(): ProLicenseState {
  if (typeof window === 'undefined') {
    return { isPro: false, key: '', email: '', verifiedAt: '' };
  }
  try {
    const raw = localStorage.getItem(LICENSE_STORAGE_KEY);
    if (!raw) return { isPro: false, key: '', email: '', verifiedAt: '' };
    const parsed = JSON.parse(raw) as ProLicenseState;
    return parsed.isPro ? parsed : { isPro: false, key: '', email: '', verifiedAt: '' };
  } catch {
    return { isPro: false, key: '', email: '', verifiedAt: '' };
  }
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
    key: licenseKey.trim(),
    email: data.email || '',
    verifiedAt: data.verifiedAt || new Date().toISOString(),
  };

  localStorage.setItem(LICENSE_STORAGE_KEY, JSON.stringify(state));
  window.dispatchEvent(new CustomEvent('pro-status-changed', { detail: state }));
  return { ok: true };
}

export function clearLicense(): void {
  localStorage.removeItem(LICENSE_STORAGE_KEY);
  window.dispatchEvent(
    new CustomEvent('pro-status-changed', {
      detail: { isPro: false, key: '', email: '', verifiedAt: '' },
    })
  );
}

export function openProModal(): void {
  window.dispatchEvent(new CustomEvent('open-pro-modal'));
}