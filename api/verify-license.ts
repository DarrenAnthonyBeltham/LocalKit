import { verifyLicenseRequest, type LicenseEnv } from './_verify-license.js';

function getNodeEnv(): LicenseEnv {
  const proc = (globalThis as { process?: { env?: LicenseEnv } }).process;
  return {
    GUMROAD_PRODUCT_ID: proc?.env?.GUMROAD_PRODUCT_ID,
    GUMROAD_ANNUAL_PRODUCT_ID: proc?.env?.GUMROAD_ANNUAL_PRODUCT_ID,
    LICENSE_TOKEN_SECRET: proc?.env?.LICENSE_TOKEN_SECRET,
    MAX_ACTIVATIONS: proc?.env?.MAX_ACTIVATIONS,
    ALLOWED_ORIGINS: proc?.env?.ALLOWED_ORIGINS,
    LICENSE_SIGNING_SECRET: proc?.env?.LICENSE_SIGNING_SECRET,
    RATE_LIMIT_MAX_REQUESTS: proc?.env?.RATE_LIMIT_MAX_REQUESTS,
    RATE_LIMIT_WINDOW_MS: proc?.env?.RATE_LIMIT_WINDOW_MS,
    RATE_LIMIT_BURST_MAX: proc?.env?.RATE_LIMIT_BURST_MAX,
    RATE_LIMIT_BURST_WINDOW_MS: proc?.env?.RATE_LIMIT_BURST_WINDOW_MS,
    UPSTREAM_TIMEOUT_MS: proc?.env?.UPSTREAM_TIMEOUT_MS,
  };
}

export async function POST(request: Request): Promise<Response> {
  return verifyLicenseRequest(request, getNodeEnv());
}

export async function OPTIONS(request: Request): Promise<Response> {
  return verifyLicenseRequest(request, getNodeEnv());
}
