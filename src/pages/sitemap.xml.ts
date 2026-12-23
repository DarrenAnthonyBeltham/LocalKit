import type { APIRoute } from 'astro';
import { COMPARE_PAGES } from '../lib/compare-pages';
import { getMonetizationConfig } from '../lib/monetization';
import { TOOLS_REGISTRY } from '../lib/tools-registry';

const staticRoutes = [
  '/',
  '/about',
  '/privacy',
  '/terms',
  '/contact',
  '/teams',
  '/compare',
];

export const GET: APIRoute = () => {
  const { siteUrl } = getMonetizationConfig();
  const compareRoutes = COMPARE_PAGES.map((page) => `/compare/${page.slug}`);
  const toolRoutes = TOOLS_REGISTRY.map((tool) => tool.href);
  const allRoutes = Array.from(new Set([...staticRoutes, ...compareRoutes, ...toolRoutes]));
  const lastmod = new Date().toISOString().slice(0, 10);

  const entries = allRoutes
    .map((route) => {
      const normalized = route === '/' ? '/' : route.replace(/\/+$/, '');
      const priority =
        normalized === '/'
          ? '1.0'
          : normalized.startsWith('/tools/')
            ? '0.9'
            : normalized.startsWith('/compare/')
              ? '0.8'
              : normalized === '/compare' || normalized === '/teams'
                ? '0.7'
                : normalized === '/about' || normalized === '/contact'
                  ? '0.5'
                  : '0.3';
      return `  <url><loc>${siteUrl}${normalized}</loc><lastmod>${lastmod}</lastmod><priority>${priority}</priority></url>`;
    })
    .join('\n');

  const xml = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${entries}\n</urlset>\n`;

  return new Response(xml, {
    headers: {
      'Content-Type': 'application/xml; charset=utf-8',
    },
  });
};
