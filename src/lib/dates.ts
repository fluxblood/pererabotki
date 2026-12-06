const MONTHS_GENITIVE = [
  'января',
  'февраля',
  'марта',
  'апреля',
  'мая',
  'июня',
  'июля',
  'августа',
  'сентября',
  'октября',
  'ноября',
  'декабря',
];

const MONTHS_NOMINATIVE = [
  'Январь',
  'Февраль',
  'Март',
  'Апрель',
  'Май',
  'Июнь',
  'Июль',
  'Август',
  'Сентябрь',
  'Октябрь',
  'Ноябрь',
  'Декабрь',
];

export const WEEKDAYS_SHORT = ['Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб', 'Вс'];
export const WEEKDAYS_LONG = [
  'понедельник',
  'вторник',
  'среда',
  'четверг',
  'пятница',
  'суббота',
  'воскресенье',
];

export function pad2(value: number): string {
  return String(value).padStart(2, '0');
}

export function dateKey(year: number, month: number, day: number): string {
  return `${year}-${pad2(month)}-${pad2(day)}`;
}

export function parseDateKey(key: string): Date {
  const [year, month, day] = key.split('-').map(Number);
  return new Date(year, month - 1, day, 12, 0, 0, 0);
}

export function isDateKey(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const [year, month, day] = value.split('-').map(Number);
  const date = new Date(year, month - 1, day, 12);
  return (
    date.getFullYear() === year && date.getMonth() === month - 1 && date.getDate() === day
  );
}

export function todayKey(): string {
  const now = new Date();
  return dateKey(now.getFullYear(), now.getMonth() + 1, now.getDate());
}

export function currentMonthKey(): string {
  return todayKey().slice(0, 7);
}

export function monthFromDateKey(key: string): string {
  return key.slice(0, 7);
}

export function daysInMonth(year: number, month: number): number {
  return new Date(year, month, 0).getDate();
}

export function startOfMonthKey(monthKey: string): string {
  return `${monthKey}-01`;
}

export function endOfMonthKey(monthKey: string): string {
  const [year, month] = monthKey.split('-').map(Number);
  return dateKey(year, month, daysInMonth(year, month));
}

export function addMonths(monthKey: string, delta: number): string {
  const [year, month] = monthKey.split('-').map(Number);
  const index = year * 12 + (month - 1) + delta;
  const nextYear = Math.floor(index / 12);
  const nextMonth = (index % 12) + 1;
  return `${nextYear}-${pad2(nextMonth)}`;
}

export function monthIndex(monthKey: string): number {
  const [year, month] = monthKey.split('-').map(Number);
  return year * 12 + (month - 1);
}

export function compareMonthKeys(a: string, b: string): number {
  return monthIndex(a) - monthIndex(b);
}

export function monthsBetween(start: string, end: string): string[] {
  const result: string[] = [];
  let cursor = start;
  const endIndex = monthIndex(end);
  let guard = 0;
  while (monthIndex(cursor) <= endIndex && guard < 500) {
    result.push(cursor);
    cursor = addMonths(cursor, 1);
    guard += 1;
  }
  return result;
}

/** Monday = 1 ... Sunday = 7. */
export function isoWeekday(key: string): number {
  const jsDay = parseDateKey(key).getDay();
  return jsDay === 0 ? 7 : jsDay;
}

/** Monday = 0 ... Sunday = 6. */
export function mondayIndex(key: string): number {
  return isoWeekday(key) - 1;
}

export function daysInMonthKey(monthKey: string): number {
  const [year, month] = monthKey.split('-').map(Number);
  return daysInMonth(year, month);
}

export function datesOfMonth(monthKey: string): string[] {
  const [year, month] = monthKey.split('-').map(Number);
  return Array.from({ length: daysInMonth(year, month) }, (_, index) =>
    dateKey(year, month, index + 1),
  );
}

export function addDays(key: string, amount: number): string {
  const date = parseDateKey(key);
  date.setDate(date.getDate() + amount);
  return dateKey(date.getFullYear(), date.getMonth() + 1, date.getDate());
}

export function startOfWeekKey(key: string): string {
  return addDays(key, -mondayIndex(key));
}

export function weekRange(key: string): { start: string; end: string } {
  const start = startOfWeekKey(key);
  return { start, end: addDays(start, 6) };
}

export function compareDateKeys(a: string, b: string): number {
  return a.localeCompare(b);
}

export function isBetweenKeys(value: string, start: string, end: string): boolean {
  return value >= start && value <= end;
}

export function formatDateLong(key: string, includeWeekday = true): string {
  const date = parseDateKey(key);
  const base = `${date.getDate()} ${MONTHS_GENITIVE[date.getMonth()]} ${date.getFullYear()}`;
  return includeWeekday ? `${base}, ${WEEKDAYS_LONG[isoWeekday(key) - 1]}` : base;
}

export function formatDateShort(key: string): string {
  const [year, month, day] = key.split('-');
  return `${day}.${month}.${year}`;
}

export function formatDayMonth(key: string): string {
  const date = parseDateKey(key);
  return `${date.getDate()} ${MONTHS_GENITIVE[date.getMonth()]}`;
}

export function formatMonthTitle(monthKey: string): string {
  const [year, month] = monthKey.split('-').map(Number);
  return `${MONTHS_NOMINATIVE[month - 1]} ${year}`;
}

export function formatMonthShort(monthKey: string): string {
  const month = Number(monthKey.split('-')[1]);
  return MONTHS_GENITIVE[month - 1].slice(0, 3);
}

export function monthName(month: number): string {
  return MONTHS_NOMINATIVE[month - 1] ?? '';
}

export function parseTime(time: string): { hours: number; minutes: number } | null {
  const match = /^(\d{2}):(\d{2})$/.exec(time);
  if (!match) return null;
  const hours = Number(match[1]);
  const minutes = Number(match[2]);
  if (hours > 23 || minutes > 59) return null;
  return { hours, minutes };
}

export function timeToMinutes(time: string): number {
  const parsed = parseTime(time);
  if (!parsed) return 0;
  return parsed.hours * 60 + parsed.minutes;
}

export function minutesToTime(totalMinutes: number): string {
  const normalized = ((Math.round(totalMinutes) % 1440) + 1440) % 1440;
  return `${pad2(Math.floor(normalized / 60))}:${pad2(normalized % 60)}`;
}

export function formatTimeRange(start: string, end: string): string {
  return `${start}–${end}`;
}

export function formatHours(value: number, maxDigits = 2): string {
  return new Intl.NumberFormat('ru-RU', {
    minimumFractionDigits: value % 1 === 0 ? 0 : 1,
    maximumFractionDigits: maxDigits,
  }).format(value);
}

export function formatNumber(value: number, maxDigits = 2): string {
  return new Intl.NumberFormat('ru-RU', { maximumFractionDigits: maxDigits }).format(value);
}

export function formatPercent(value: number, maxDigits = 0): string {
  return `${new Intl.NumberFormat('ru-RU', { maximumFractionDigits: maxDigits }).format(value)}%`;
}

export function pluralize(count: number, one: string, few: string, many: string): string {
  const abs = Math.abs(Math.round(count));
  const mod10 = abs % 10;
  const mod100 = abs % 100;
  if (mod10 === 1 && mod100 !== 11) return one;
  if (mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14)) return few;
  return many;
}

export function hourWord(count: number): string {
  return pluralize(count, 'час', 'часа', 'часов');
}

export function shiftWord(count: number): string {
  return pluralize(count, 'смена', 'смены', 'смен');
}

export function dayWord(count: number): string {
  return pluralize(count, 'день', 'дня', 'дней');
}

export function workingDayWord(count: number): string {
  return pluralize(count, 'рабочий день', 'рабочих дня', 'рабочих дней');
}

export function holidayWord(count: number): string {
  return pluralize(count, 'праздничный день', 'праздничных дня', 'праздничных дней');
}

export function round2(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

export function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

export function getGreeting(): string {
  const hour = new Date().getHours();
  if (hour < 5) return 'Доброй ночи';
  if (hour < 12) return 'Доброе утро';
  if (hour < 18) return 'Добрый день';
  return 'Добрый вечер';
}

export function shortYear(year: number): string {
  return String(year).slice(2);
}
