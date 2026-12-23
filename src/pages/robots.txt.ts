import type { APIRoute } from 'astro';
import { getMonetizationConfig } from '../lib/monetization';

export const GET: APIRoute = () => {
  const { siteUrl } = getMonetizationConfig();
  const body = `User-agent: *\nAllow: /\nDisallow: /api/\n\nUser-agent: Mediapartners-Google\nAllow: /\n\nSitemap: ${siteUrl}/sitemap.xml\n`;
  return new Response(body, {
    headers: {
      'Content-Type': 'text/plain; charset=utf-8',
    },
  });
};
