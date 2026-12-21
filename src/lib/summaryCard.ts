export interface SummaryCardMetric {
  label: string;
  value: string;
  accent?: 'default' | 'positive' | 'negative' | 'muted';
}

export interface SummaryCardRow {
  left: string;
  middle?: string;
  right: string;
  highlight?: 'default' | 'positive' | 'negative';
}

export interface SummaryCardOptions {
  title: string;
  subtitle: string;
  badge?: string;
  metrics?: readonly SummaryCardMetric[];
  rows?: readonly SummaryCardRow[];
  footer?: string;
  filename: string;
}

function truncateText(ctx: CanvasRenderingContext2D, text: string, maxWidth: number): string {
  if (ctx.measureText(text).width <= maxWidth) return text;
  let cut = text;
  while (cut.length > 3 && ctx.measureText(`${cut}...`).width > maxWidth) {
    cut = cut.slice(0, -1);
  }
  return `${cut}...`;
}

export async function exportSummaryCardPng(options: SummaryCardOptions): Promise<void> {
  const scale = 2;
  const width = 920;
  const padX = 48;
  const headerH = 136;
  const metrics = options.metrics ?? [];
  const rows = options.rows ?? [];
  const metricsH = metrics.length > 0 ? 96 : 0;
  const rowsHeaderGap = rows.length > 0 ? 22 : 0;
  const rowH = 42;
  const rowsH = rows.length * rowH;
  const footerH = 72;
  const height = headerH + metricsH + rowsHeaderGap + rowsH + footerH;

  const canvas = document.createElement('canvas');
  canvas.width = width * scale;
  canvas.height = height * scale;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas 2D context unavailable.');

  ctx.scale(scale, scale);

  ctx.fillStyle = '#FAFAFA';
  ctx.fillRect(0, 0, width, height);

  ctx.strokeStyle = '#E4E4E7';
  ctx.lineWidth = 1.5;
  ctx.strokeRect(20, 20, width - 40, height - 40);

  ctx.fillStyle = '#09090B';
  ctx.font = '700 26px Inter, system-ui, sans-serif';
  const maxTitleW = options.badge ? width - padX * 2 - 170 : width - padX * 2;
  ctx.fillText(truncateText(ctx, options.title, maxTitleW), padX, 66);

  if (options.badge) {
    ctx.font = '600 11px "JetBrains Mono", monospace';
    const badgeW = Math.min(160, ctx.measureText(options.badge).width + 20);
    const badgeX = width - padX - badgeW;
    ctx.fillStyle = '#18181B';
    ctx.fillRect(badgeX, 46, badgeW, 24);
    ctx.fillStyle = '#FFFFFF';
    ctx.fillText(truncateText(ctx, options.badge, badgeW - 12), badgeX + 10, 62);
  }

  ctx.fillStyle = '#52525B';
  ctx.font = '400 13px "JetBrains Mono", monospace';
  ctx.fillText(truncateText(ctx, options.subtitle, width - padX * 2), padX, 98);

  ctx.strokeStyle = '#E4E4E7';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(padX, 118);
  ctx.lineTo(width - padX, 118);
  ctx.stroke();

  let cursorY = headerH;

  if (metrics.length > 0) {
    const gap = 14;
    const cols = Math.min(4, metrics.length);
    const cardW = (width - padX * 2 - gap * (cols - 1)) / cols;
    metrics.slice(0, cols).forEach((m, idx) => {
      const mx = padX + idx * (cardW + gap);
      const my = cursorY;
      ctx.fillStyle = '#FFFFFF';
      ctx.strokeStyle = '#E4E4E7';
      ctx.lineWidth = 1;
      ctx.fillRect(mx, my, cardW, 74);
      ctx.strokeRect(mx, my, cardW, 74);

      ctx.fillStyle = '#71717A';
      ctx.font = '600 10px "JetBrains Mono", monospace';
      ctx.fillText(truncateText(ctx, m.label.toUpperCase(), cardW - 24), mx + 12, my + 24);

      ctx.fillStyle =
        m.accent === 'positive'
          ? '#059669'
          : m.accent === 'negative'
            ? '#DC2626'
            : m.accent === 'muted'
              ? '#52525B'
              : '#09090B';
      ctx.font = '700 19px "JetBrains Mono", monospace';
      ctx.fillText(truncateText(ctx, m.value, cardW - 24), mx + 12, my + 54);
    });
    cursorY += metricsH;
  }

  if (rows.length > 0) {
    cursorY += rowsHeaderGap;
    rows.forEach((row, idx) => {
      const ry = cursorY + idx * rowH;
      if (idx % 2 === 1) {
        ctx.fillStyle = '#F4F4F5';
        ctx.fillRect(padX, ry - 18, width - padX * 2, rowH - 4);
      }

      ctx.fillStyle = '#09090B';
      ctx.font = '600 14px Inter, system-ui, sans-serif';
      const leftMaxW = row.middle ? 340 : 540;
      ctx.fillText(truncateText(ctx, row.left, leftMaxW), padX + 10, ry + 8);

      if (row.middle) {
        ctx.fillStyle = '#71717A';
        ctx.font = '400 12px "JetBrains Mono", monospace';
        ctx.fillText(truncateText(ctx, row.middle, 230), 410, ry + 8);
      }

      ctx.fillStyle =
        row.highlight === 'positive'
          ? '#059669'
          : row.highlight === 'negative'
            ? '#DC2626'
            : '#18181B';
      ctx.font = '700 14px "JetBrains Mono", monospace';
      const rText = truncateText(ctx, row.right, 220);
      const rW = ctx.measureText(rText).width;
      ctx.fillText(rText, width - padX - 10 - rW, ry + 8);
    });
    cursorY += rowsH;
  }

  ctx.strokeStyle = '#E4E4E7';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(padX, height - 54);
  ctx.lineTo(width - padX, height - 54);
  ctx.stroke();

  ctx.fillStyle = '#71717A';
  ctx.font = '400 12px "JetBrains Mono", monospace';
  ctx.fillText(
    options.footer || 'LocalKit • processed locally in your browser',
    padX,
    height - 30
  );

  const blob = await new Promise<Blob>((resolve, reject) => {
    canvas.toBlob(
      (res) => (res ? resolve(res) : reject(new Error('Failed to render PNG summary card.'))),
      'image/png'
    );
  });
  canvas.width = 0;
  canvas.height = 0;

  const safeName =
    options.filename
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9._-]+/g, '-')
      .replace(/^-+|-+$/g, '') || 'localkit-summary';
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = safeName.endsWith('.png') ? safeName : `${safeName}.png`;
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}
