import type { CalendarYearRecord } from '../types';

export const ISDAYOFF_ENDPOINT = 'https://isdayoff.ru/api/getdata';

export function expectedYearLength(year: number): number {
  const leap = (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
  return leap ? 366 : 365;
}

export function isCalendarRecordValid(record: CalendarYearRecord): boolean {
  return (
    Number.isInteger(record.year) &&
    record.codes.length === expectedYearLength(record.year) &&
    /^[0128]+$/.test(record.codes)
  );
}

export async function fetchProductionCalendar(
  year: number,
  signal?: AbortSignal,
): Promise<CalendarYearRecord> {
  const url = `${ISDAYOFF_ENDPOINT}?year=${year}&cc=ru&pre=1&holiday=1`;
  const response = await fetch(url, {
    method: 'GET',
    cache: 'no-store',
    signal,
    headers: { Accept: 'text/plain' },
  });
  if (!response.ok) {
    throw new Error(
      response.status === 404
        ? `Производственный календарь на ${year} год ещё не опубликован`
        : `Сервис календаря ответил ошибкой ${response.status}`,
    );
  }
  const codes = (await response.text()).trim();
  const expected = expectedYearLength(year);
  if (codes.length !== expected || !/^[0128]+$/.test(codes)) {
    throw new Error(`Некорректный ответ календаря для ${year} года`);
  }
  return {
    year,
    codes,
    source: 'isdayoff.ru',
    fetchedAt: new Date().toISOString(),
  };
}

export function isCalendarStale(record: CalendarYearRecord | undefined, days = 7): boolean {
  if (!record) return true;
  const fetched = Date.parse(record.fetchedAt);
  if (!Number.isFinite(fetched)) return true;
  return Date.now() - fetched > days * 86_400_000;
}
