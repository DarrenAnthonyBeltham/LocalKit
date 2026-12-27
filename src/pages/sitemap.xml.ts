import type { APIRoute } from 'astro';
import { COMPARE_PAGES } from '../lib/compare-pages';
import { GUIDE_ARTICLES } from '../lib/guides-data';
import { getMonetizationConfig } from '../lib/monetization';
import { TOOLS_REGISTRY } from '../lib/tools-registry';

const staticRoutes = [
  '/',
  '/guides',
  '/about',
  '/privacy',
  '/terms',
  '/contact',
  '/teams',
  '/compare',
];

export const prerender = true;

function escapeXml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

export const GET: APIRoute = () => {
  const { siteUrl } = getMonetizationConfig();
  const compareRoutes = COMPARE_PAGES.map((page) => ({ path: `/compare/${page.slug}`, lastmod: '' }));
  const toolRoutes = TOOLS_REGISTRY.map((tool) => ({ path: tool.href, lastmod: '' }));
  const guideRoutes = GUIDE_ARTICLES.map((guide) => ({
    path: `/guides/${guide.slug}`,
    lastmod: guide.updatedAt,
  }));
  const lastmod = new Date().toISOString().slice(0, 10);

  const routeMap = new Map<string, string>();
  for (const route of staticRoutes) routeMap.set(route, lastmod);
  for (const route of [...compareRoutes, ...toolRoutes, ...guideRoutes]) {
    routeMap.set(route.path, route.lastmod || lastmod);
  }

  const entries = Array.from(routeMap.entries())
    .map(([route, routeLastmod]) => {
      const normalized = route === '/' ? '/' : route.replace(/\/+$/, '');
      const priority =
        normalized === '/'
          ? '1.0'
          : normalized.startsWith('/tools/')
            ? '0.9'
            : normalized === '/guides'
              ? '0.9'
              : normalized.startsWith('/guides/')
                ? '0.8'
                : normalized.startsWith('/compare/')
                  ? '0.8'
                  : normalized === '/compare' || normalized === '/teams'
                    ? '0.7'
                    : normalized === '/about' || normalized === '/contact'
                      ? '0.5'
                      : '0.3';
      return `  <url><loc>${escapeXml(`${siteUrl}${normalized}`)}</loc><lastmod>${routeLastmod}</lastmod><priority>${priority}</priority></url>`;
    })
    .join('\n');

  const xml = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${entries}\n</urlset>\n`;

  return new Response(xml, {
    headers: {
      'Content-Type': 'application/xml; charset=utf-8',
    },
  });
};
