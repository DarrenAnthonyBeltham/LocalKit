import type { APIRoute } from 'astro';
import sharp from 'sharp';
import { COMPARE_PAGES } from '../../lib/compare-pages';
import { renderOgCardSvg } from '../../lib/og-card';
import { TOOL_CATEGORIES, TOOLS_REGISTRY } from '../../lib/tools-registry';

export const prerender = true;

interface OgCardDefinition {
  label: string;
  title: string;
  subtitle: string;
}

const cards = new Map<string, OgCardDefinition>();

cards.set('home', {
  label: 'Privacy-First Workspace',
  title: '35 local browser tools. Zero uploads.',
  subtitle:
    'PDF, image, invoice, resume, receipts, study & daily utilities — all running 100% inside your browser.',
});

for (const tool of TOOLS_REGISTRY) {
  const category = TOOL_CATEGORIES.find((item) => item.id === tool.category)?.label ?? 'Utilities';
  cards.set(`tool-${tool.slug}`, {
    label: category,
    title: tool.name,
    subtitle: tool.description,
  });
}

for (const page of COMPARE_PAGES) {
  cards.set(`compare-${page.slug}`, {
    label: 'Comparison',
    title: page.title,
    subtitle: page.subtitle,
  });
}

export function getStaticPaths() {
  return Array.from(cards.keys()).map((slug) => ({
    params: { slug },
  }));
}

export const GET: APIRoute = async ({ params }) => {
  const slug = params.slug ?? '';
  const card = cards.get(slug);
  if (!card) {
    return new Response('Not found', { status: 404 });
  }
  const svg = renderOgCardSvg(card);
  const png = await sharp(Buffer.from(svg)).png({ compressionLevel: 9 }).toBuffer();
  return new Response(new Uint8Array(png), {
    headers: {
      'Content-Type': 'image/png',
      'Cache-Control': 'public, max-age=31536000, immutable',
    },
  });
};
