interface Env {
  GUMROAD_PRODUCT_ID: string;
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

export const onRequestPost: PagesFunction<Env> = async (context) => {
  try {
    const body = (await context.request.json()) as { licenseKey?: string };
    const licenseKey = body.licenseKey?.trim();

    if (!licenseKey) {
      return Response.json({ valid: false, error: 'License key is required.' }, { status: 400 });
    }

    const formData = new URLSearchParams();
    formData.append('product_id', context.env.GUMROAD_PRODUCT_ID);
    formData.append('license_key', licenseKey);
    formData.append('increment_uses_count', 'true');

    const res = await fetch('https://api.gumroad.com/v2/licenses/verify', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: formData.toString(),
    });

    const data = (await res.json()) as GumroadResponse;
    const maxActivations = Number(context.env.MAX_ACTIVATIONS || '5');

    if (!data.success || data.purchase?.refunded || data.purchase?.chargebacked) {
      return Response.json({ valid: false, error: data.message || 'Invalid license key.' }, { status: 403 });
    }

    if ((data.uses || 0) > maxActivations) {
      return Response.json({ valid: false, error: 'Activation limit exceeded.' }, { status: 403 });
    }

    return Response.json({
      valid: true,
      email: data.purchase?.email || '',
      verifiedAt: new Date().toISOString(),
    });
  } catch {
    return Response.json({ valid: false, error: 'Verification service error.' }, { status: 500 });
  }
};