import { zipSync } from 'fflate';

const FAVICON_TARGETS = [
  { size: 16, filename: 'favicon-16x16.png' },
  { size: 32, filename: 'favicon-32x32.png' },
  { size: 180, filename: 'apple-touch-icon-180x180.png' },
  { size: 512, filename: 'android-chrome-512x512.png' },
] as const;

export async function createFaviconPackZip(sourceFile: File): Promise<Blob> {
  const bitmap = await createImageBitmap(sourceFile);
  try {
    const entries: Record<string, Uint8Array> = {};
    const side = Math.min(bitmap.width, bitmap.height);
    const sx = Math.max(0, Math.floor((bitmap.width - side) / 2));
    const sy = Math.max(0, Math.floor((bitmap.height - side) / 2));

    for (const target of FAVICON_TARGETS) {
      const canvas = document.createElement('canvas');
      canvas.width = target.size;
      canvas.height = target.size;
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        throw new Error('Canvas 2D context is unavailable.');
      }
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = 'high';
      ctx.clearRect(0, 0, target.size, target.size);
      ctx.drawImage(bitmap, sx, sy, side, side, 0, 0, target.size, target.size);

      const pngBlob = await new Promise<Blob | null>((resolve) =>
        canvas.toBlob(resolve, 'image/png')
      );
      if (!pngBlob) {
        throw new Error(`Failed to encode ${target.filename}.`);
      }
      entries[target.filename] = new Uint8Array(await pngBlob.arrayBuffer());
    }

    const manifestJson = JSON.stringify(
      {
        icons: [
          { src: '/favicon-16x16.png', sizes: '16x16', type: 'image/png' },
          { src: '/favicon-32x32.png', sizes: '32x32', type: 'image/png' },
          { src: '/apple-touch-icon-180x180.png', sizes: '180x180', type: 'image/png' },
          { src: '/android-chrome-512x512.png', sizes: '512x512', type: 'image/png' },
        ],
      },
      null,
      2
    );
    entries['site.webmanifest'] = new TextEncoder().encode(manifestJson);

    const zipped = zipSync(entries);
    return new Blob([new Uint8Array(zipped)], { type: 'application/zip' });
  } finally {
    bitmap.close();
  }
}
