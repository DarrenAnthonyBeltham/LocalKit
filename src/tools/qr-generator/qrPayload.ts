export type QrPayloadType = 'url' | 'text' | 'wifi' | 'email' | 'sms' | 'phone' | 'geo';

export interface QrPayloadDraft {
  type: QrPayloadType;
  url: string;
  text: string;
  wifiSsid: string;
  wifiPassword: string;
  wifiEncryption: 'WPA' | 'WEP' | 'nopass';
  wifiHidden: boolean;
  emailTo: string;
  emailSubject: string;
  emailBody: string;
  smsPhone: string;
  smsBody: string;
  phone: string;
  geoLat: string;
  geoLng: string;
}

export function escapeWifiField(value: string): string {
  return value.replace(/([\\;,:"])/g, '\\$1');
}

export function buildQrPayload(draft: QrPayloadDraft): string {
  switch (draft.type) {
    case 'url': {
      const trimmed = draft.url.trim();
      if (!trimmed) return '';
      return /^[a-zA-Z][a-zA-Z0-9+.-]*:/.test(trimmed) ? trimmed : `https://${trimmed}`;
    }
    case 'text':
      return draft.text;
    case 'wifi': {
      const ssid = escapeWifiField(draft.wifiSsid);
      if (!ssid) return '';
      const enc = draft.wifiEncryption;
      const pwd = enc === 'nopass' ? '' : escapeWifiField(draft.wifiPassword);
      const hidden = draft.wifiHidden ? 'true' : 'false';
      return `WIFI:T:${enc};S:${ssid};P:${pwd};H:${hidden};;`;
    }
    case 'email': {
      const to = draft.emailTo.trim();
      if (!to) return '';
      const params = new URLSearchParams();
      if (draft.emailSubject.trim()) params.set('subject', draft.emailSubject.trim());
      if (draft.emailBody.trim()) params.set('body', draft.emailBody.trim());
      const qs = params.toString();
      return `mailto:${to}${qs ? `?${qs}` : ''}`;
    }
    case 'sms': {
      const phone = draft.smsPhone.trim();
      if (!phone) return '';
      const body = draft.smsBody.trim();
      return `SMSTO:${phone}:${body}`;
    }
    case 'phone': {
      const phone = draft.phone.trim();
      return phone ? `tel:${phone}` : '';
    }
    case 'geo': {
      const lat = draft.geoLat.trim();
      const lng = draft.geoLng.trim();
      if (!lat || !lng) return '';
      return `geo:${lat},${lng}`;
    }
  }
}

export function stripSecretsForPreset(draft: QrPayloadDraft): QrPayloadDraft {
  return {
    ...draft,
    wifiPassword: '',
  };
}

function parseHexToRgb(hex: string): [number, number, number] {
  const clean = hex.replace('#', '').trim();
  const full =
    clean.length === 3
      ? clean
          .split('')
          .map((c) => c + c)
          .join('')
      : clean.padEnd(6, '0').slice(0, 6);
  return [
    parseInt(full.slice(0, 2), 16) || 0,
    parseInt(full.slice(2, 4), 16) || 0,
    parseInt(full.slice(4, 6), 16) || 0,
  ];
}

function relativeLuminance(rgb: [number, number, number]): number {
  const lin = rgb.map((c) => {
    const s = c / 255;
    return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
  });
  return 0.2126 * lin[0] + 0.7152 * lin[1] + 0.0722 * lin[2];
}

export function getContrastRatio(fgHex: string, bgHex: string): number {
  const l1 = relativeLuminance(parseHexToRgb(fgHex));
  const l2 = relativeLuminance(parseHexToRgb(bgHex));
  const lighter = Math.max(l1, l2);
  const darker = Math.min(l1, l2);
  return (lighter + 0.05) / (darker + 0.05);
}
