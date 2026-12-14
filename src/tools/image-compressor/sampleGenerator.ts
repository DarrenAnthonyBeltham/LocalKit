export async function generateSampleImageFile(): Promise<File> {
  const width = 1600;
  const height = 1066;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Canvas 2D context is unavailable.');
  }

  const bgGrad = ctx.createLinearGradient(0, 0, width, height);
  bgGrad.addColorStop(0, '#f4f4f5');
  bgGrad.addColorStop(0.55, '#e4e4e7');
  bgGrad.addColorStop(1, '#d4d4d8');
  ctx.fillStyle = bgGrad;
  ctx.fillRect(0, 0, width, height);

  ctx.strokeStyle = 'rgba(24, 24, 27, 0.08)';
  ctx.lineWidth = 1;
  for (let x = 0; x <= width; x += 40) {
    ctx.beginPath();
    ctx.moveTo(x + 0.5, 0);
    ctx.lineTo(x + 0.5, height);
    ctx.stroke();
  }
  for (let y = 0; y <= height; y += 40) {
    ctx.beginPath();
    ctx.moveTo(0, y + 0.5);
    ctx.lineTo(width, y + 0.5);
    ctx.stroke();
  }

  ctx.fillStyle = '#09090b';
  ctx.fillRect(80, 80, 1440, 2);
  ctx.fillRect(80, 984, 1440, 2);

  const heroGrad = ctx.createRadialGradient(1120, 420, 40, 1120, 460, 420);
  heroGrad.addColorStop(0, '#ffffff');
  heroGrad.addColorStop(0.28, '#e4e4e7');
  heroGrad.addColorStop(0.62, '#52525b');
  heroGrad.addColorStop(0.88, '#18181b');
  heroGrad.addColorStop(1, '#09090b');
  ctx.fillStyle = heroGrad;
  ctx.beginPath();
  ctx.arc(1120, 460, 310, 0, Math.PI * 2);
  ctx.fill();

  ctx.strokeStyle = 'rgba(255, 255, 255, 0.35)';
  ctx.lineWidth = 1.5;
  for (let r = 36; r <= 300; r += 24) {
    ctx.beginPath();
    ctx.arc(1120, 460, r, 0, Math.PI * 2);
    ctx.stroke();
  }

  ctx.strokeStyle = '#09090b';
  ctx.lineWidth = 2;
  ctx.strokeRect(80, 130, 620, 360);

  const panelGrad = ctx.createLinearGradient(80, 130, 700, 490);
  panelGrad.addColorStop(0, '#09090b');
  panelGrad.addColorStop(0.5, '#27272a');
  panelGrad.addColorStop(1, '#18181b');
  ctx.fillStyle = panelGrad;
  ctx.fillRect(80, 130, 620, 360);

  ctx.fillStyle = '#fafafa';
  ctx.font = '700 68px Inter, system-ui, sans-serif';
  ctx.fillText('SWISS', 120, 240);
  ctx.fillText('OPTICS 01', 120, 316);

  ctx.fillStyle = '#a1a1aa';
  ctx.font = '500 20px "JetBrains Mono", monospace';
  ctx.fillText('1600 x 1066 PX  •  CALIBRATION SPECIMEN', 120, 372);
  ctx.fillText('MICRO-DETAIL + GRADIENT BANDING TEST', 120, 404);

  const accentPalette = ['#09090b', '#3f3f46', '#71717a', '#a1a1aa', '#d4d4d8', '#ef4444', '#f59e0b', '#10b981', '#0ea5e9'];
  accentPalette.forEach((hex, idx) => {
    const sx = 120 + idx * 60;
    ctx.fillStyle = hex;
    ctx.fillRect(sx, 434, 52, 24);
  });

  const stripX = 80;
  const stripY = 530;
  const stripW = 620;
  const stripH = 110;
  const colorGrad = ctx.createLinearGradient(stripX, stripY, stripX + stripW, stripY);
  colorGrad.addColorStop(0, '#09090b');
  colorGrad.addColorStop(0.2, '#dc2626');
  colorGrad.addColorStop(0.4, '#ea580c');
  colorGrad.addColorStop(0.6, '#eab308');
  colorGrad.addColorStop(0.8, '#16a34a');
  colorGrad.addColorStop(1, '#0284c7');
  ctx.fillStyle = colorGrad;
  ctx.fillRect(stripX, stripY, stripW, stripH);

  ctx.fillStyle = 'rgba(9, 9, 11, 0.85)';
  ctx.fillRect(stripX, stripY + 76, 280, 34);
  ctx.fillStyle = '#fafafa';
  ctx.font = '500 15px "JetBrains Mono", monospace';
  ctx.fillText('CHROMA GRADIENT RAMP', stripX + 14, stripY + 98);

  const fineX = 80;
  const fineY = 678;
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(fineX, fineY, 620, 266);
  ctx.strokeStyle = '#18181b';
  ctx.lineWidth = 1.5;
  ctx.strokeRect(fineX, fineY, 620, 266);

  for (let i = 0; i < 60; i += 1) {
    const x = fineX + 24 + i * 4;
    ctx.fillStyle = i % 2 === 0 ? '#09090b' : '#ffffff';
    ctx.fillRect(x, fineY + 24, 2, 110);
  }

  for (let row = 0; row < 12; row += 1) {
    for (let col = 0; col < 24; col += 1) {
      ctx.fillStyle = (row + col) % 2 === 0 ? '#18181b' : '#e4e4e7';
      ctx.fillRect(fineX + 300 + col * 12, fineY + 24 + row * 9, 12, 9);
    }
  }

  ctx.fillStyle = '#09090b';
  ctx.font = '600 18px "JetBrains Mono", monospace';
  ctx.fillText('200% LOUPE RESOLUTION TARGET', fineX + 24, fineY + 178);
  ctx.font = '400 14px "JetBrains Mono", monospace';
  ctx.fillStyle = '#3f3f46';
  ctx.fillText('ABCDEFGHIJKLMNOPQRSTUVWXYZ 0123456789', fineX + 24, fineY + 208);
  ctx.font = '400 11px "JetBrains Mono", monospace';
  ctx.fillText('Sharp edges reveal JPEG chroma subsampling & PNG quantization banding.', fineX + 24, fineY + 234);

  ctx.fillStyle = '#09090b';
  ctx.font = '600 14px "JetBrains Mono", monospace';
  ctx.fillText('LOCALKIT • ARCHITECTURAL TEST CHART v2.4', 80, 62);
  ctx.fillText('0B UPLOADED • CLIENT CANVAS RENDER', 1152, 62);
  ctx.fillText('ZOOM 200% TO INSPECT MICRO-ARTIFACTS', 80, 1022);
  ctx.fillText('3:2 • 1.71 MP', 1378, 1022);

  for (let i = 0; i < 16; i += 1) {
    const shade = Math.round((i / 15) * 255);
    ctx.fillStyle = `rgb(${shade}, ${shade}, ${shade})`;
    ctx.fillRect(760 + i * 47.5, 836, 47.5, 108);
  }
  ctx.strokeStyle = '#09090b';
  ctx.lineWidth = 1.5;
  ctx.strokeRect(760, 836, 760, 108);

  const blob = await new Promise<Blob | null>((resolve) =>
    canvas.toBlob(resolve, 'image/png')
  );
  if (!blob) {
    throw new Error('Failed to generate procedural sample image.');
  }
  const bytes = new Uint8Array(await blob.arrayBuffer());
  return new File([new Uint8Array(bytes)], 'swiss-optics-specimen.png', {
    type: 'image/png',
    lastModified: Date.now(),
  });
}
