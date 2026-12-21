export interface LocalDateParts {
  year: number;
  month: number;
  day: number;
}

export function isLeapYear(year: number): boolean {
  return (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
}

export function daysInMonth(year: number, month1To12: number): number {
  const days = [31, isLeapYear(year) ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
  return days[month1To12 - 1] ?? 30;
}

export function parseLocalDate(isoDate: string): LocalDateParts | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(isoDate.trim());
  if (!m) return null;
  const year = Number(m[1]);
  const month = Number(m[2]);
  const day = Number(m[3]);
  if (month < 1 || month > 12) return null;
  const maxDay = daysInMonth(year, month);
  if (day < 1 || day > maxDay) return null;
  return { year, month, day };
}

export function formatLocalDate(parts: LocalDateParts): string {
  return `${String(parts.year).padStart(4, '0')}-${String(parts.month).padStart(2, '0')}-${String(parts.day).padStart(2, '0')}`;
}

export function todayLocalDate(): string {
  const now = new Date();
  return formatLocalDate({
    year: now.getFullYear(),
    month: now.getMonth() + 1,
    day: now.getDate(),
  });
}

function toUtcDayNumber(parts: LocalDateParts): number {
  return Math.floor(Date.UTC(parts.year, parts.month - 1, parts.day) / 86400000);
}

function fromUtcDayNumber(dayNum: number): LocalDateParts {
  const d = new Date(dayNum * 86400000);
  return {
    year: d.getUTCFullYear(),
    month: d.getUTCMonth() + 1,
    day: d.getUTCDate(),
  };
}

export function weekdayOfLocalDate(parts: LocalDateParts): number {
  return new Date(Date.UTC(parts.year, parts.month - 1, parts.day)).getUTCDay();
}

export interface AgeResult {
  years: number;
  months: number;
  days: number;
  totalDays: number;
  nextBirthdayDate: string;
  daysUntilNextBirthday: number;
}

export function computeExactAge(birthIso: string, asOfIso: string): AgeResult | null {
  const birth = parseLocalDate(birthIso);
  const asOf = parseLocalDate(asOfIso);
  if (!birth || !asOf) return null;

  const birthNum = toUtcDayNumber(birth);
  const asOfNum = toUtcDayNumber(asOf);
  if (asOfNum < birthNum) return null;

  let years = asOf.year - birth.year;
  let months = asOf.month - birth.month;
  let days = asOf.day - birth.day;

  if (days < 0) {
    months -= 1;
    const prevMonthYear = asOf.month === 1 ? asOf.year - 1 : asOf.year;
    const prevMonth = asOf.month === 1 ? 12 : asOf.month - 1;
    days += daysInMonth(prevMonthYear, prevMonth);
  }
  if (months < 0) {
    years -= 1;
    months += 12;
  }

  let nextYear = asOf.year;
  const candidateDayThisYear = Math.min(birth.day, daysInMonth(nextYear, birth.month));
  let nextCandidate: LocalDateParts = {
    year: nextYear,
    month: birth.month,
    day: candidateDayThisYear,
  };
  if (toUtcDayNumber(nextCandidate) < asOfNum) {
    nextYear += 1;
    nextCandidate = {
      year: nextYear,
      month: birth.month,
      day: Math.min(birth.day, daysInMonth(nextYear, birth.month)),
    };
  }

  return {
    years,
    months,
    days,
    totalDays: asOfNum - birthNum,
    nextBirthdayDate: formatLocalDate(nextCandidate),
    daysUntilNextBirthday: toUtcDayNumber(nextCandidate) - asOfNum,
  };
}

export interface DateDiffResult {
  signedDays: number;
  absDays: number;
  weeks: number;
  remainingDaysAfterWeeks: number;
  businessDays: number;
  excludedHolidays: number;
  yearsApprox: number;
  monthsApprox: number;
  daysRemainder: number;
}

export function computeDateDiff(
  startIso: string,
  endIso: string,
  weekendDays: readonly number[],
  holidaySet: ReadonlySet<string>
): DateDiffResult | null {
  const start = parseLocalDate(startIso);
  const end = parseLocalDate(endIso);
  if (!start || !end) return null;

  const startNum = toUtcDayNumber(start);
  const endNum = toUtcDayNumber(end);
  const signedDays = endNum - startNum;
  const absDays = Math.abs(signedDays);
  const lowNum = Math.min(startNum, endNum);
  const highNum = Math.max(startNum, endNum);

  const weekendSet = new Set(weekendDays);
  let businessDays = 0;
  let excludedHolidays = 0;

  if (highNum - lowNum <= 40000) {
    for (let d = lowNum; d < highNum; d += 1) {
      const parts = fromUtcDayNumber(d);
      const wd = weekdayOfLocalDate(parts);
      if (weekendSet.has(wd)) continue;
      if (holidaySet.has(formatLocalDate(parts))) {
        excludedHolidays += 1;
        continue;
      }
      businessDays += 1;
    }
  }

  const orderedStart = signedDays >= 0 ? start : end;
  const orderedEnd = signedDays >= 0 ? end : start;
  let years = orderedEnd.year - orderedStart.year;
  let months = orderedEnd.month - orderedStart.month;
  let days = orderedEnd.day - orderedStart.day;
  if (days < 0) {
    months -= 1;
    const prevYear = orderedEnd.month === 1 ? orderedEnd.year - 1 : orderedEnd.year;
    const prevMonth = orderedEnd.month === 1 ? 12 : orderedEnd.month - 1;
    days += daysInMonth(prevYear, prevMonth);
  }
  if (months < 0) {
    years -= 1;
    months += 12;
  }

  return {
    signedDays,
    absDays,
    weeks: Math.floor(absDays / 7),
    remainingDaysAfterWeeks: absDays % 7,
    businessDays,
    excludedHolidays,
    yearsApprox: years,
    monthsApprox: months,
    daysRemainder: days,
  };
}

export interface AddDurationResult {
  resultDate: string;
  weekdayName: string;
  clampedNote: string | null;
}

const WEEKDAY_NAMES = [
  'Sunday',
  'Monday',
  'Tuesday',
  'Wednesday',
  'Thursday',
  'Friday',
  'Saturday',
];

export function addDurationToDate(
  startIso: string,
  years: number,
  months: number,
  weeks: number,
  days: number,
  sign: 1 | -1
): AddDurationResult | null {
  const start = parseLocalDate(startIso);
  if (!start) return null;

  const totalMonths = sign * (Math.trunc(years) * 12 + Math.trunc(months));
  const rawMonthIndex = start.year * 12 + (start.month - 1) + totalMonths;
  const targetYear = Math.floor(rawMonthIndex / 12);
  const targetMonth = (rawMonthIndex % 12 + 12) % 12 + 1;
  const maxDay = daysInMonth(targetYear, targetMonth);
  const clamped = start.day > maxDay;
  const targetDay = clamped ? maxDay : start.day;

  const baseDayNum = toUtcDayNumber({ year: targetYear, month: targetMonth, day: targetDay });
  const deltaDays = sign * (Math.trunc(weeks) * 7 + Math.trunc(days));
  const finalParts = fromUtcDayNumber(baseDayNum + deltaDays);

  const clampedNote = clamped
    ? `Day ${start.day} clamped to ${targetDay} for ${targetYear}-${String(targetMonth).padStart(2, '0')} before applying day/week offset.`
    : null;

  return {
    resultDate: formatLocalDate(finalParts),
    weekdayName: WEEKDAY_NAMES[weekdayOfLocalDate(finalParts)] ?? '',
    clampedNote,
  };
}
