import { healthCheckRequest, type HealthEnv } from './_health';

function getNodeEnv(): HealthEnv {
  const proc = (globalThis as { process?: { env?: HealthEnv } }).process;
  return {
    GUMROAD_PRODUCT_ID: proc?.env?.GUMROAD_PRODUCT_ID,
    ALLOWED_ORIGINS: proc?.env?.ALLOWED_ORIGINS,
    LICENSE_SIGNING_SECRET: proc?.env?.LICENSE_SIGNING_SECRET,
  };
}

export async function GET(request: Request): Promise<Response> {
  return healthCheckRequest(request, getNodeEnv());
}

export async function HEAD(request: Request): Promise<Response> {
  return healthCheckRequest(request, getNodeEnv());
}

export async function OPTIONS(request: Request): Promise<Response> {
  return healthCheckRequest(request, getNodeEnv());
}
