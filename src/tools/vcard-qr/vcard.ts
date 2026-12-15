import type { VCardContact } from './types';

function escapeVCardValue(value: string): string {
  return value
    .replace(/\\/g, '\\\\')
    .replace(/\r\n|\r|\n/g, '\\n')
    .replace(/;/g, '\\;')
    .replace(/,/g, '\\,');
}

export function normalizeUrl(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) return '';
  if (/^[a-zA-Z][a-zA-Z\d+\-.]*:\/\//.test(trimmed)) {
    return trimmed;
  }
  return `https://${trimmed}`;
}

export function displayUrl(raw: string): string {
  return raw.trim().replace(/^https?:\/\//i, '').replace(/\/+$/, '');
}

function splitNameParts(fullName: string): {
  family: string;
  given: string;
  middle: string;
} {
  const tokens = fullName.trim().split(/\s+/).filter(Boolean);
  if (tokens.length === 0) {
    return { family: '', given: '', middle: '' };
  }
  if (tokens.length === 1) {
    return { family: '', given: tokens[0], middle: '' };
  }
  if (tokens.length === 2) {
    return { family: tokens[1], given: tokens[0], middle: '' };
  }
  return {
    given: tokens[0],
    middle: tokens.slice(1, -1).join(' '),
    family: tokens[tokens.length - 1],
  };
}

export function hasAnyContactData(contact: VCardContact): boolean {
  return Boolean(
    contact.fullName.trim() ||
      contact.jobTitle.trim() ||
      contact.company.trim() ||
      contact.phone.trim() ||
      contact.email.trim() ||
      contact.website.trim() ||
      contact.socialUrl.trim() ||
      contact.address.trim() ||
      contact.bioNote.trim()
  );
}

export function buildVCard30(contact: VCardContact): string {
  const name = contact.fullName.trim() || 'LocalKit Contact';
  const parts = splitNameParts(name);
  const lines: string[] = [
    'BEGIN:VCARD',
    'VERSION:3.0',
    `N:${escapeVCardValue(parts.family)};${escapeVCardValue(parts.given)};${escapeVCardValue(parts.middle)};;`,
    `FN:${escapeVCardValue(name)}`,
  ];

  if (contact.company.trim()) {
    lines.push(`ORG:${escapeVCardValue(contact.company.trim())}`);
  }
  if (contact.jobTitle.trim()) {
    lines.push(`TITLE:${escapeVCardValue(contact.jobTitle.trim())}`);
  }
  if (contact.phone.trim()) {
    lines.push(`TEL;TYPE=CELL,VOICE:${contact.phone.trim()}`);
  }
  if (contact.email.trim()) {
    lines.push(`EMAIL;TYPE=INTERNET,WORK:${contact.email.trim()}`);
  }
  if (contact.website.trim()) {
    lines.push(`URL:${normalizeUrl(contact.website)}`);
  }
  if (contact.socialUrl.trim()) {
    const normalizedSocial = normalizeUrl(contact.socialUrl);
    lines.push(`URL;TYPE=Profile:${normalizedSocial}`);
  }
  if (contact.address.trim()) {
    lines.push(`ADR;TYPE=WORK:;;${escapeVCardValue(contact.address.trim())};;;;`);
  }
  if (contact.bioNote.trim()) {
    lines.push(`NOTE:${escapeVCardValue(contact.bioNote.trim())}`);
  }

  lines.push('END:VCARD');
  return lines.join('\r\n');
}

export function slugifyContactFilename(contact: VCardContact): string {
  const base = (contact.fullName.trim() || contact.company.trim() || 'contact')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return base || 'contact';
}

export interface WcagContrastResult {
  ratio: number;
  ratioLabel: string;
  level: 'AAA' | 'AA' | 'WARN';
  isInverted: boolean;
  summary: string;
}

export function normalizeHexColor(value: string, fallback: string): string {
  const cleaned = value.trim();
  if (/^#[0-9a-fA-F]{6}$/.test(cleaned)) {
    return cleaned.toLowerCase();
  }
  if (/^#[0-9a-fA-F]{3}$/.test(cleaned)) {
    const r = cleaned[1];
    const g = cleaned[2];
    const b = cleaned[3];
    return `#${r}${r}${g}${g}${b}${b}`.toLowerCase();
  }
  return fallback;
}

function hexToRgb(hex: string): { r: number; g: number; b: number } {
  const normalized = normalizeHexColor(hex, '#09090b');
  return {
    r: parseInt(normalized.slice(1, 3), 16),
    g: parseInt(normalized.slice(3, 5), 16),
    b: parseInt(normalized.slice(5, 7), 16),
  };
}

function relativeLuminance(hex: string): number {
  const { r, g, b } = hexToRgb(hex);
  const channel = (val: number) => {
    const srgb = val / 255;
    return srgb <= 0.03928 ? srgb / 12.92 : Math.pow((srgb + 0.055) / 1.055, 2.4);
  };
  return 0.2126 * channel(r) + 0.7152 * channel(g) + 0.0722 * channel(b);
}

export function evaluateQrContrast(fgHex: string, bgHex: string): WcagContrastResult {
  const lumFg = relativeLuminance(fgHex);
  const lumBg = relativeLuminance(bgHex);
  const lighter = Math.max(lumFg, lumBg);
  const darker = Math.min(lumFg, lumBg);
  const ratio = (lighter + 0.05) / (darker + 0.05);
  const isInverted = lumFg > lumBg;

  let level: 'AAA' | 'AA' | 'WARN' = 'WARN';
  let summary = 'Low contrast may fail older camera scanners.';

  if (isInverted) {
    level = 'WARN';
    summary = 'Inverted colors (light modules on dark background) can fail some QR scanners.';
  } else if (ratio >= 7) {
    level = 'AAA';
    summary = 'Optimal contrast for fast camera detection in print & screens.';
  } else if (ratio >= 4.5) {
    level = 'AA';
    summary = 'Good contrast for reliable QR scanning.';
  }

  return {
    ratio,
    ratioLabel: `${ratio.toFixed(1)}:1`,
    level,
    isInverted,
    summary,
  };
}
