import type { APIRoute } from 'astro';
import { getMonetizationConfig } from '../lib/monetization';

export const prerender = true;

export const GET: APIRoute = () => {
  const { adsenseClient } = getMonetizationConfig();
  const publisherId = adsenseClient.replace(/^ca-/i, '');
  const body = publisherId
    ? `google.com, ${publisherId}, DIRECT, f08c47fec0942fa0\n`
    : '';

  return new Response(body, {
    headers: {
      'Content-Type': 'text/plain; charset=utf-8',
    },
  });
};
