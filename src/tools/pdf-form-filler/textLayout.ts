export interface FittedTextLayout {
  fontSizePt: number;
  lines: string[];
  lineHeightPt: number;
}

export function wrapLinesByWidth(
  text: string,
  maxWidthPt: number,
  measureWidth: (str: string, fontSizePt: number) => number,
  fontSizePt: number
): string[] {
  const safeMax = Math.max(12, maxWidthPt);
  const paragraphs = text.split(/\r?\n/);
  const lines: string[] = [];

  for (const para of paragraphs) {
    const trimmed = para.trimEnd();
    if (!trimmed) {
      lines.push('');
      continue;
    }

    const words = trimmed.split(/\s+/);
    let current = '';

    for (const word of words) {
      const candidate = current ? `${current} ${word}` : word;
      if (measureWidth(candidate, fontSizePt) <= safeMax) {
        current = candidate;
        continue;
      }

      if (current) {
        lines.push(current);
        current = '';
      }

      if (measureWidth(word, fontSizePt) <= safeMax) {
        current = word;
      } else {
        let chunk = '';
        for (const ch of word) {
          const nextChunk = chunk + ch;
          if (measureWidth(nextChunk, fontSizePt) <= safeMax || !chunk) {
            chunk = nextChunk;
          } else {
            lines.push(chunk);
            chunk = ch;
          }
        }
        current = chunk;
      }
    }

    if (current) {
      lines.push(current);
    }
  }

  return lines;
}

export function computeFittedTextLayout(
  text: string,
  boxWidthPt: number,
  boxHeightPt: number,
  measureWidth: (str: string, fontSizePt: number) => number,
  options: {
    baseFontSizePt?: number;
    minFontSizePt?: number;
    autoFit?: boolean;
    multiline?: boolean;
  } = {}
): FittedTextLayout {
  const baseSize = Math.max(7, Math.min(18, options.baseFontSizePt ?? 10.5));
  const minSize = Math.max(6, Math.min(baseSize, options.minFontSizePt ?? 6.5));
  const autoFit = options.autoFit ?? true;
  const multiline = options.multiline ?? true;
  const usableW = Math.max(10, boxWidthPt - 6);
  const usableH = Math.max(8, boxHeightPt - 4);

  if (!text.trim()) {
    return {
      fontSizePt: baseSize,
      lines: [''],
      lineHeightPt: baseSize * 1.18,
    };
  }

  if (!autoFit) {
    const lines = multiline
      ? wrapLinesByWidth(text, usableW, measureWidth, baseSize)
      : [text.replace(/\r?\n/g, ' ')];
    return {
      fontSizePt: baseSize,
      lines,
      lineHeightPt: baseSize * 1.18,
    };
  }

  let chosenSize = baseSize;
  let chosenLines: string[] = [];

  for (let size = baseSize; size >= minSize; size -= 0.5) {
    const lineHeight = size * 1.16;
    if (!multiline) {
      const single = text.replace(/\r?\n/g, ' ');
      if (measureWidth(single, size) <= usableW && lineHeight <= usableH + 2) {
        chosenSize = size;
        chosenLines = [single];
        break;
      }
    } else {
      const lines = wrapLinesByWidth(text, usableW, measureWidth, size);
      if (lines.length * lineHeight <= usableH + 1) {
        chosenSize = size;
        chosenLines = lines;
        break;
      }
    }
    chosenSize = size;
    chosenLines = multiline
      ? wrapLinesByWidth(text, usableW, measureWidth, size)
      : [text.replace(/\r?\n/g, ' ')];
  }

  return {
    fontSizePt: chosenSize,
    lines: chosenLines,
    lineHeightPt: chosenSize * 1.16,
  };
}

let measureCanvasCtx: CanvasRenderingContext2D | null = null;

export function measureSansWidthPx(text: string, fontSizePx: number): number {
  if (typeof document === 'undefined') {
    return text.length * fontSizePx * 0.52;
  }
  if (!measureCanvasCtx) {
    const c = document.createElement('canvas');
    measureCanvasCtx = c.getContext('2d');
  }
  if (!measureCanvasCtx) {
    return text.length * fontSizePx * 0.52;
  }
  measureCanvasCtx.font = `${fontSizePx}px Inter, ui-sans-serif, system-ui, sans-serif`;
  return measureCanvasCtx.measureText(text).width;
}
