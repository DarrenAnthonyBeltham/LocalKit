export interface IcsAlarm {
  minutesBefore: number;
  description?: string;
}

export interface IcsEvent {
  uid?: string;
  summary: string;
  description?: string;
  location?: string;
  start: Date | string;
  end?: Date | string;
  allDay?: boolean;
  alarm?: IcsAlarm | number;
}

function escapeIcsText(value: string): string {
  return value
    .replace(/\\/g, '\\\\')
    .replace(/\r\n|\r|\n/g, '\\n')
    .replace(/;/g, '\\;')
    .replace(/,/g, '\\,');
}

function padTwo(n: number): string {
  return String(n).padStart(2, '0');
}

function toDate(value: Date | string): Date {
  if (value instanceof Date) {
    return new Date(value.getTime());
  }
  if (/^\d{4}-\d{2}-\d{2}$/.test(value.trim())) {
    const [year, month, day] = value.trim().split('-').map(Number);
    return new Date(Date.UTC(year, month - 1, day, 0, 0, 0));
  }
  return new Date(value);
}

function formatUtcDateTime(date: Date): string {
  return (
    String(date.getUTCFullYear()).padStart(4, '0') +
    padTwo(date.getUTCMonth() + 1) +
    padTwo(date.getUTCDate()) +
    'T' +
    padTwo(date.getUTCHours()) +
    padTwo(date.getUTCMinutes()) +
    padTwo(date.getUTCSeconds()) +
    'Z'
  );
}

function formatAllDayDate(date: Date): string {
  return (
    String(date.getUTCFullYear()).padStart(4, '0') +
    padTwo(date.getUTCMonth() + 1) +
    padTwo(date.getUTCDate())
  );
}

function foldIcsLine(line: string): string {
  const encoder = new TextEncoder();
  if (encoder.encode(line).length <= 75) {
    return line;
  }

  const chunks: string[] = [];
  let current = '';
  let maxOctets = 75;

  for (const char of line) {
    const next = current + char;
    if (encoder.encode(next).length > maxOctets) {
      chunks.push(current);
      current = char;
      maxOctets = 74;
    } else {
      current = next;
    }
  }
  if (current.length > 0) {
    chunks.push(current);
  }
  return chunks.join('\r\n ');
}

function buildEventLines(event: IcsEvent, dtStamp: string): string[] {
  const startDate = toDate(event.start);
  if (Number.isNaN(startDate.getTime())) {
    throw new Error('Invalid event start date.');
  }

  const allDay = Boolean(event.allDay);
  let endDate: Date;
  if (event.end !== undefined) {
    endDate = toDate(event.end);
    if (Number.isNaN(endDate.getTime())) {
      throw new Error('Invalid event end date.');
    }
  } else {
    endDate = new Date(startDate.getTime() + (allDay ? 86400000 : 3600000));
  }

  const uid = event.uid || `${crypto.randomUUID()}@localkit.local`;
  const lines: string[] = [
    'BEGIN:VEVENT',
    `UID:${escapeIcsText(uid)}`,
    `DTSTAMP:${dtStamp}`,
  ];

  if (allDay) {
    lines.push(`DTSTART;VALUE=DATE:${formatAllDayDate(startDate)}`);
    lines.push(`DTEND;VALUE=DATE:${formatAllDayDate(endDate)}`);
  } else {
    lines.push(`DTSTART:${formatUtcDateTime(startDate)}`);
    lines.push(`DTEND:${formatUtcDateTime(endDate)}`);
  }

  lines.push(`SUMMARY:${escapeIcsText(event.summary)}`);

  if (event.description) {
    lines.push(`DESCRIPTION:${escapeIcsText(event.description)}`);
  }
  if (event.location) {
    lines.push(`LOCATION:${escapeIcsText(event.location)}`);
  }

  if (event.alarm !== undefined) {
    const minutes =
      typeof event.alarm === 'number'
        ? Math.max(0, Math.round(event.alarm))
        : Math.max(0, Math.round(event.alarm.minutesBefore));
    const alarmDesc =
      typeof event.alarm === 'object' && event.alarm.description
        ? event.alarm.description
        : event.summary;
    lines.push('BEGIN:VALARM');
    lines.push('ACTION:DISPLAY');
    lines.push(`DESCRIPTION:${escapeIcsText(alarmDesc)}`);
    lines.push(`TRIGGER:-PT${minutes}M`);
    lines.push('END:VALARM');
  }

  lines.push('END:VEVENT');
  return lines;
}

export function generateIcs(
  events: IcsEvent | readonly IcsEvent[],
  calendarName = 'LocalKit Schedule'
): string {
  const list = Array.isArray(events) ? events : [events];
  const dtStamp = formatUtcDateTime(new Date());

  const lines: string[] = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//LocalKit//Calendar Export//EN',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    `X-WR-CALNAME:${escapeIcsText(calendarName)}`,
  ];

  for (const event of list) {
    lines.push(...buildEventLines(event, dtStamp));
  }

  lines.push('END:VCALENDAR');
  return `${lines.map(foldIcsLine).join('\r\n')}\r\n`;
}

export function createIcsBlob(
  events: IcsEvent | readonly IcsEvent[],
  calendarName?: string
): Blob {
  const content = generateIcs(events, calendarName);
  const bytes = new TextEncoder().encode(content);
  return new Blob([new Uint8Array(bytes)], { type: 'text/calendar;charset=utf-8' });
}

export function downloadIcs(
  filename: string,
  events: IcsEvent | readonly IcsEvent[],
  calendarName?: string
): void {
  const safeName = filename.trim().toLowerCase().endsWith('.ics')
    ? filename.trim()
    : `${filename.trim() || 'calendar'}.ics`;
  const blob = createIcsBlob(events, calendarName);
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = safeName;
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}
