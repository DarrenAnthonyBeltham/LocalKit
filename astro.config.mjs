import { defineConfig } from 'astro/config';
import react from '@astrojs/react';
import tailwindcss from '@tailwindcss/vite';

const siteUrl = (process.env.SITE_URL || process.env.PUBLIC_SITE_URL || 'https://localkit-seven.vercel.app')
  .trim()
  .replace(/\/+$/, '');

export default defineConfig({
  site: siteUrl,
  output: 'static',
  trailingSlash: 'never',
  prefetch: {
    prefetchAll: true,
    defaultStrategy: 'hover',
  },
  integrations: [react()],
  build: {
    inlineStylesheets: 'always',
  },
  vite: {
    plugins: [tailwindcss()],
    build: {
      chunkSizeWarningLimit: 600,
      rolldownOptions: {
        output: {
          codeSplitting: {
            groups: [
              {
                name: 'vendor-react',
                test: /[\\/]node_modules[\\/](react|react-dom|scheduler)[\\/]/,
                priority: 30,
              },
              {
                name: 'vendor-icons',
                test: /[\\/]node_modules[\\/]lucide-react[\\/]/,
                priority: 25,
              },
              {
                name: 'vendor-pdf-lib',
                test: /[\\/]node_modules[\\/]pdf-lib[\\/]/,
                priority: 20,
              },
              {
                name: 'vendor-docx',
                test: /[\\/]node_modules[\\/]docx[\\/]/,
                priority: 20,
              },
              {
                name: 'vendor-pdfjs',
                test: /[\\/]node_modules[\\/]pdfjs-dist[\\/]/,
                priority: 20,
              },
            ],
          },
        },
      },
    },
    worker: {
      format: 'es',
    },
    optimizeDeps: {
      exclude: ['onnxruntime-web'],
    },
  },
});
