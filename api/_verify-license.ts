export interface LicenseEnv {
  GUMROAD_PRODUCT_ID?: string;
  MAX_ACTIVATIONS?: string;
}

interface GumroadResponse {
  success: boolean;
  uses?: number;
  purchase?: {
    refunded?: boolean;
    chargebacked?: boolean;
    email?: string;
  };
  message?: string;
}

export async function verifyLicenseRequest(request: Request, env: LicenseEnv): Promise<Response> {
  try {
    const body = (await request.json()) as {
      licenseKey?: string;
      mode?: 'activate' | 'revalidate';
    };
    const licenseKey = body.licenseKey?.trim();
    const isRevalidate = body.mode === 'revalidate';

    if (!licenseKey) {
      return Response.json({ valid: false, error: 'License key is required.' }, { status: 400 });
    }

    if (!env.GUMROAD_PRODUCT_ID) {
      return Response.json(
        { valid: false, error: 'License product configuration is missing.' },
        { status: 500 }
      );
    }

    const formData = new URLSearchParams();
    formData.append('product_id', env.GUMROAD_PRODUCT_ID);
    formData.append('license_key', licenseKey);
    formData.append('increment_uses_count', isRevalidate ? 'false' : 'true');

    const res = await fetch('https://api.gumroad.com/v2/licenses/verify', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: formData.toString(),
    });

    if (res.status >= 500) {
      return Response.json({ valid: false, error: 'Upstream verification unavailable.' }, { status: 502 });
    }

    const data = (await res.json()) as GumroadResponse;
    const maxActivations = Number(env.MAX_ACTIVATIONS || '5');

    if (!data.success || data.purchase?.refunded || data.purchase?.chargebacked) {
      return Response.json(
        { valid: false, error: data.message || 'Invalid license key.' },
        { status: 403 }
      );
    }

    if (!isRevalidate && (data.uses || 0) > maxActivations) {
      return Response.json(
        { valid: false, error: 'Activation limit exceeded.' },
        { status: 403 }
      );
    }

    return Response.json({
      valid: true,
      email: data.purchase?.email || '',
      verifiedAt: new Date().toISOString(),
    });
  } catch {
    return Response.json({ valid: false, error: 'Verification service error.' }, { status: 500 });
  }
}
