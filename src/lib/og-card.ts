export interface OgCardInput {
  label: string;
  title: string;
  subtitle: string;
}

const FONT_STACK = "Inter, 'Helvetica Neue', Helvetica, Arial, 'DejaVu Sans', sans-serif";
const MONO_STACK = "'JetBrains Mono', Menlo, Consolas, monospace";

function escapeXml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function wrapText(text: string, maxChars: number): string[] {
  const words = text.trim().split(/\s+/).filter(Boolean);
  const lines: string[] = [];
  let current = '';
  for (const word of words) {
    const candidate = current ? `${current} ${word}` : word;
    if (candidate.length <= maxChars) {
      current = candidate;
      continue;
    }
    if (current) lines.push(current);
    current = word;
  }
  if (current) lines.push(current);
  return lines;
}

function clampLines(lines: string[], maxLines: number): string[] {
  if (lines.length <= maxLines) return lines;
  const clamped = lines.slice(0, maxLines);
  const last = clamped[maxLines - 1] ?? '';
  clamped[maxLines - 1] = `${last.replace(/[\s,.;:—–-]+$/g, '')}…`;
  return clamped;
}

export function renderOgCardSvg({ label, title, subtitle }: OgCardInput): string {
  let titleSize = 42;
  let titleLines: string[] = [];
  let matched = false;
  for (const size of [72, 64, 56, 48, 42]) {
    const maxChars = Math.floor(1020 / (size * 0.56));
    const lines = wrapText(title, maxChars);
    if (lines.length <= 3) {
      titleSize = size;
      titleLines = lines;
      matched = true;
      break;
    }
  }
  if (!matched) {
    titleSize = 42;
    titleLines = clampLines(wrapText(title, Math.floor(1020 / (42 * 0.56))), 3);
  }

  const subtitleLines = clampLines(wrapText(subtitle, 72), 2);
  const titleLineHeight = Math.round(titleSize * 1.12);
  const subtitleLineHeight = 40;
  const blockHeight =
    titleLines.length * titleLineHeight + (subtitleLines.length > 0 ? 18 + subtitleLines.length * subtitleLineHeight : 0);
  const contentTop = 166;
  const contentArea = 330;
  const offset = Math.max(0, (contentArea - blockHeight) / 2);
  const titleTop = contentTop + offset;
  const titleBaselines = titleLines.map(
    (_, index) => titleTop + titleSize * 0.84 + index * titleLineHeight
  );
  const subtitleTop = titleTop + titleLines.length * titleLineHeight + 18;
  const subtitleBaselines = subtitleLines.map(
    (_, index) => subtitleTop + 28 * 0.84 + index * subtitleLineHeight
  );

  const labelText = escapeXml(label.toUpperCase());
  const titleSvg = titleLines
    .map(
      (line, index) =>
        `<text x="72" y="${Math.round(titleBaselines[index] ?? titleTop)}" font-family="${FONT_STACK}" font-size="${titleSize}" font-weight="700" letter-spacing="-1.5" fill="#FAFAFA">${escapeXml(line)}</text>`
    )
    .join('\n  ');
  const subtitleSvg = subtitleLines
    .map(
      (line, index) =>
        `<text x="72" y="${Math.round(subtitleBaselines[index] ?? subtitleTop)}" font-family="${FONT_STACK}" font-size="28" fill="#A1A1AA">${escapeXml(line)}</text>`
    )
    .join('\n  ');

  return `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="630" viewBox="0 0 1200 630">
  <rect width="1200" height="630" fill="#09090B"/>
  <circle cx="1090" cy="40" r="230" fill="#6366F1" opacity="0.12"/>
  <circle cx="1160" cy="620" r="170" fill="#6366F1" opacity="0.07"/>
  <rect x="24" y="24" width="1152" height="582" rx="20" fill="none" stroke="#1F1F23" stroke-width="2"/>
  <rect x="72" y="58" width="48" height="48" rx="10" fill="#18181B" stroke="#27272A" stroke-width="2"/>
  <text x="96" y="90" text-anchor="middle" font-family="${MONO_STACK}" font-size="20" font-weight="700" fill="#FAFAFA">LK</text>
  <text x="136" y="92" font-family="${FONT_STACK}" font-size="26" font-weight="600" fill="#FAFAFA">LocalKit</text>
  <text x="272" y="91" font-family="${MONO_STACK}" font-size="19" letter-spacing="3" fill="#818CF8">${labelText}</text>
  <rect x="72" y="140" width="56" height="6" rx="3" fill="#6366F1"/>
  ${titleSvg}
  ${subtitleSvg}
  <line x1="72" y1="520" x2="1128" y2="520" stroke="#27272A" stroke-width="2"/>
  <text x="72" y="570" font-family="${FONT_STACK}" font-size="24" fill="#A1A1AA">100% in-browser · zero uploads · no signup</text>
  <text x="1128" y="570" text-anchor="end" font-family="${FONT_STACK}" font-size="24" font-weight="600" fill="#818CF8">localkit</text>
</svg>`;
}
