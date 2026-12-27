import {
  createRequestId,
  emitStructuredLog,
  parseRuntimeConfig,
  resolveCorsPolicy,
  type RuntimeEnv,
} from './_security';

export type HealthEnv = RuntimeEnv;

export function healthCheckRequest(request: Request, env: HealthEnv): Response {
  const startedAt = Date.now();
  const requestId = createRequestId(request);
  const config = parseRuntimeConfig(env);
  const cors = resolveCorsPolicy(request, config.allowedOrigins, 'GET, HEAD, OPTIONS');
  const headers: Record<string, string> = {
    ...cors.headers,
    'X-Request-Id': requestId,
  };

  if (!cors.allowed) {
    emitStructuredLog({
      level: 'warn',
      event: 'health_cors_rejected',
      requestId,
      route: '/api/health',
      method: request.method,
      status: 403,
      durationMs: Date.now() - startedAt,
      reason: 'origin_not_allowed',
    });
    return new Response(JSON.stringify({ status: 'error', error: 'Origin not allowed.' }), {
      status: 403,
      headers: {
        'Content-Type': 'application/json; charset=utf-8',
        ...headers,
      },
    });
  }

  if (request.method === 'OPTIONS') {
    return new Response(null, { status: 204, headers });
  }

  if (request.method !== 'GET' && request.method !== 'HEAD') {
    emitStructuredLog({
      level: 'warn',
      event: 'health_method_not_allowed',
      requestId,
      route: '/api/health',
      method: request.method,
      status: 405,
      durationMs: Date.now() - startedAt,
      reason: 'invalid_method',
    });
    return new Response(JSON.stringify({ status: 'error', error: 'Method not allowed.' }), {
      status: 405,
      headers: {
        'Content-Type': 'application/json; charset=utf-8',
        Allow: 'GET, HEAD, OPTIONS',
        ...headers,
      },
    });
  }

  const licenseConfigured = config.gumroadProductId.length > 0;
  const jwtSigningConfigured = config.licenseSigningSecret.length > 0;
  const body = {
    status: licenseConfigured ? 'ok' : 'degraded',
    service: 'localkit',
    timestamp: new Date().toISOString(),
    checks: {
      licenseConfigConfigured: licenseConfigured,
      jwtSigningConfigured,
      distributedRateLimitConfigured: Boolean(config.rateLimitKv),
    },
  };

  emitStructuredLog({
    level: 'info',
    event: 'health_check',
    requestId,
    route: '/api/health',
    method: request.method,
    status: 200,
    durationMs: Date.now() - startedAt,
  });

  if (request.method === 'HEAD') {
    return new Response(null, {
      status: 200,
      headers: {
        'Content-Type': 'application/json; charset=utf-8',
        ...headers,
      },
    });
  }

  return new Response(JSON.stringify(body), {
    status: 200,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      ...headers,
    },
  });
}
