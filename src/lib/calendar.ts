import { BUILTIN_CALENDARS } from '../data/calendarData';
import type {
  CalendarDayInfo,
  CalendarOverride,
  CalendarYearRecord,
  DayOverrideType,
} from '../types';
import { dateKey, datesOfMonth, isoWeekday, parseDateKey, todayKey } from './dates';

export interface StandardWindow {
  startMinutes: number;
  endMinutes: number;
  start: string;
  end: string;
  shortened: boolean;
}

const WORK_START_MINUTES = 8 * 60;
const LATE_END_MINUTES = 17 * 60;
const FRIDAY_END_MINUTES = 16 * 60;

export function buildBundledCalendarMap(): Record<number, CalendarYearRecord> {
  return Object.fromEntries(BUILTIN_CALENDARS.map((record) => [record.year, record]));
}

export function getCodeForDate(record: CalendarYearRecord | undefined, date: string): string | null {
  if (!record) return null;
  const parsed = parseDateKey(date);
  const dayOfYear =
    Math.floor(
      (Date.UTC(parsed.getFullYear(), parsed.getMonth(), parsed.getDate()) -
        Date.UTC(parsed.getFullYear(), 0, 1)) /
        86_400_000,
    ) + 1;
  const code = record.codes[dayOfYear - 1];
  return code && ['0', '1', '2', '8'].includes(code) ? code : null;
}

export function getCalendarYear(
  calendars: Record<number, CalendarYearRecord>,
  year: number,
): CalendarYearRecord | undefined {
  return calendars[year] ?? BUILTIN_CALENDARS.find((record) => record.year === year);
}

export function getDayInfo(
  date: string,
  calendars: Record<number, CalendarYearRecord>,
  overrides: Record<string, CalendarOverride>,
): CalendarDayInfo {
  const parsed = parseDateKey(date);
  const year = parsed.getFullYear();
  const month = parsed.getMonth() + 1;
  const day = parsed.getDate();
  const weekday = isoWeekday(date);
  const record = getCalendarYear(calendars, year);
  const rawCode = getCodeForDate(record, date);
  const hasCalendarData = rawCode !== null;
  const override = overrides[date] ?? null;

  let isWorking: boolean;
  let isHoliday = false;
  let isShortened = false;
  let calendarCode: CalendarDayInfo['calendarCode'] = rawCode as CalendarDayInfo['calendarCode'];

  if (rawCode === '8') {
    isWorking = false;
    isHoliday = true;
  } else if (rawCode === '1') {
    isWorking = false;
  } else if (rawCode === '2') {
    isWorking = true;
    isShortened = true;
  } else if (rawCode === '0') {
    isWorking = true;
  } else {
    // Missing production calendar: only weekday/weekend is inferred, holidays are not guessed.
    isWorking = weekday <= 5;
  }

  if (override) {
    isWorking = override.type === 'workday';
    isHoliday = override.type === 'holiday';
    isShortened = override.type === 'workday' ? override.shortened : false;
    calendarCode = null;
  }

  const isWeekend = weekday >= 6;
  const kind: CalendarDayInfo['kind'] = isHoliday
    ? 'holiday'
    : !isWorking
      ? 'weekend'
      : 'workday';

  let label: string;
  if (isHoliday) label = 'Праздничный день';
  else if (!isWorking && isWeekend) label = 'Выходной';
  else if (!isWorking) label = 'Нерабочий день';
  else if (isShortened) label = 'Сокращённый рабочий день';
  else label = 'Рабочий день';

  return {
    date,
    year,
    month,
    day,
    isoWeekday: weekday,
    isWorking,
    isHoliday,
    isShortened,
    isWeekend,
    kind,
    label,
    source: override ? 'override' : hasCalendarData ? 'api' : 'fallback',
    hasCalendarData,
    calendarCode,
    override,
  };
}

/**
 * Standard schedule from the user's employment contract:
 * Mon–Thu 08:00–17:00, Fri 08:00–16:00. If a weekend/holiday is officially
 * made a working day, it follows the normal 08:00–17:00 full-day window (the
 * Friday 16:00 finish applies only to Friday). A shortened pre-holiday day
 * ends one hour earlier.
 */
export function getStandardWindow(day: CalendarDayInfo): StandardWindow | null {
  if (!day.isWorking) return null;
  const baseEnd = day.isoWeekday === 5 ? FRIDAY_END_MINUTES : LATE_END_MINUTES;
  const endMinutes = day.isShortened ? baseEnd - 60 : baseEnd;
  const time = (minutes: number) =>
    `${String(Math.floor(minutes / 60)).padStart(2, '0')}:${String(minutes % 60).padStart(2, '0')}`;
  return {
    startMinutes: WORK_START_MINUTES,
    endMinutes,
    start: time(WORK_START_MINUTES),
    end: time(endMinutes),
    shortened: day.isShortened,
  };
}

export function getStandardScheduleLabel(day: CalendarDayInfo): string {
  const window = getStandardWindow(day);
  if (!window) return day.isHoliday ? 'Праздник · полная смена' : 'Выходной · полная смена';
  return `${window.start}–${window.end}`;
}

export function overridesToMap(overrides: CalendarOverride[]): Record<string, CalendarOverride> {
  return Object.fromEntries(overrides.map((item) => [item.date, item]));
}

export function calendarMonthStats(
  monthKey: string,
  calendars: Record<number, CalendarYearRecord>,
  overrides: Record<string, CalendarOverride>,
): { workdays: number; shortenedDays: number; holidays: number; weekendDays: number } {
  let workdays = 0;
  let shortenedDays = 0;
  let holidays = 0;
  let weekendDays = 0;
  for (const date of datesOfMonth(monthKey)) {
    const day = getDayInfo(date, calendars, overrides);
    if (day.isWorking) {
      workdays += 1;
      if (day.isShortened) shortenedDays += 1;
    } else if (day.isHoliday) {
      holidays += 1;
    } else {
      weekendDays += 1;
    }
  }
  return { workdays, shortenedDays, holidays, weekendDays };
}

export function calendarYearStats(
  year: number,
  calendars: Record<number, CalendarYearRecord>,
  overrides: Record<string, CalendarOverride>,
): { workdays: number; shortenedDays: number; holidays: number } {
  let workdays = 0;
  let shortenedDays = 0;
  let holidays = 0;
  for (let month = 1; month <= 12; month += 1) {
    const stats = calendarMonthStats(
      `${year}-${String(month).padStart(2, '0')}`,
      calendars,
      overrides,
    );
    workdays += stats.workdays;
    shortenedDays += stats.shortenedDays;
    holidays += stats.holidays;
  }
  return { workdays, shortenedDays, holidays };
}

export function getTodayInfo(
  calendars: Record<number, CalendarYearRecord>,
  overrides: Record<string, CalendarOverride>,
): CalendarDayInfo {
  return getDayInfo(todayKey(), calendars, overrides);
}

export function overrideLabel(type: DayOverrideType): string {
  if (type === 'workday') return 'Рабочий день';
  if (type === 'holiday') return 'Праздничный день';
  return 'Выходной';
}

export function firstDayOfYear(year: number): string {
  return dateKey(year, 1, 1);
}
