import { verifyLicenseRequest, type LicenseEnv } from './_verify-license';

function getNodeEnv(): LicenseEnv {
  const proc = (globalThis as { process?: { env?: LicenseEnv } }).process;
  return {
    GUMROAD_PRODUCT_ID: proc?.env?.GUMROAD_PRODUCT_ID,
    MAX_ACTIVATIONS: proc?.env?.MAX_ACTIVATIONS,
  };
}

export async function POST(request: Request): Promise<Response> {
  return verifyLicenseRequest(request, getNodeEnv());
}
