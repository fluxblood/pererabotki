import { openDB, type DBSchema, type IDBPDatabase } from 'idb';
import type {
  AppSettings,
  CalendarOverride,
  CalendarYearRecord,
  SalaryRevision,
  Shift,
} from '../types';
import { BUILTIN_CALENDARS } from '../data/calendarData';
import { buildBundledCalendarMap } from '../lib/calendar';

export const DEFAULT_SETTINGS: AppSettings = {
  id: 'main',
  currency: 'RUB',
  overtimeMultiplier: 1.5,
  fullDayHours: 8,
  taxRate: 13,
  theme: 'system',
  calendarAutoUpdate: true,
};

interface AppDB extends DBSchema {
  shifts: {
    key: string;
    value: Shift;
    indexes: { 'by-date': string };
  };
  salaries: {
    key: string;
    value: SalaryRevision;
    indexes: { 'by-effective-from': string };
  };
  overrides: {
    key: string;
    value: CalendarOverride;
  };
  calendars: {
    key: number;
    value: CalendarYearRecord;
  };
  settings: {
    key: string;
    value: AppSettings;
  };
}

let dbPromise: Promise<IDBPDatabase<AppDB>> | null = null;

function getDB(): Promise<IDBPDatabase<AppDB>> {
  if (!dbPromise) {
    dbPromise = openDB<AppDB>('pererabotki-db', 1, {
      upgrade(db) {
        const shifts = db.createObjectStore('shifts', { keyPath: 'id' });
        shifts.createIndex('by-date', 'date');
        const salaries = db.createObjectStore('salaries', { keyPath: 'id' });
        salaries.createIndex('by-effective-from', 'effectiveFrom');
        db.createObjectStore('overrides', { keyPath: 'date' });
        db.createObjectStore('calendars', { keyPath: 'year' });
        db.createObjectStore('settings', { keyPath: 'id' });
      },
      blocked() {
        console.warn('IndexedDB is blocked by another tab');
      },
      blocking() {
        dbPromise?.then((db) => db.close()).catch(() => undefined);
        dbPromise = null;
      },
    });
  }
  return dbPromise;
}

export interface LoadedData {
  shifts: Shift[];
  salaries: SalaryRevision[];
  overrides: CalendarOverride[];
  calendars: Record<number, CalendarYearRecord>;
  settings: AppSettings;
}

function mergeCalendars(records: CalendarYearRecord[]): Record<number, CalendarYearRecord> {
  const result = buildBundledCalendarMap();
  for (const record of records) {
    const existing = result[record.year];
    if (!existing || existing.fetchedAt <= record.fetchedAt) {
      result[record.year] = record;
    }
  }
  return result;
}

export async function loadAllData(): Promise<LoadedData> {
  // Ask the browser to protect IndexedDB from automatic eviction where supported.
  // iOS Safari currently treats home-screen web apps as persistent, but this is
  // still useful on desktop and Android browsers.
  try {
    if (typeof navigator !== 'undefined' && navigator.storage?.persist) {
      void navigator.storage.persist().catch(() => undefined);
    }
  } catch {
    // StorageManager is optional; IndexedDB remains fully usable without it.
  }
  const db = await getDB();
  const [shifts, salaries, overrides, calendarRecords, storedSettings] = await Promise.all([
    db.getAll('shifts'),
    db.getAll('salaries'),
    db.getAll('overrides'),
    db.getAll('calendars'),
    db.get('settings', 'main'),
  ]);

  let settings = storedSettings;
  if (!settings) {
    settings = { ...DEFAULT_SETTINGS };
    await db.put('settings', settings);
  }

  const calendars = mergeCalendars(calendarRecords);
  return {
    shifts: shifts.sort((a, b) => a.date.localeCompare(b.date)),
    salaries: salaries.sort((a, b) => a.effectiveFrom.localeCompare(b.effectiveFrom)),
    overrides: overrides.sort((a, b) => a.date.localeCompare(b.date)),
    calendars,
    settings,
  };
}

export async function putShift(shift: Shift): Promise<void> {
  const db = await getDB();
  await db.put('shifts', shift);
}

export async function removeShift(id: string): Promise<void> {
  const db = await getDB();
  await db.delete('shifts', id);
}

export async function putSalary(revision: SalaryRevision): Promise<void> {
  const db = await getDB();
  await db.put('salaries', revision);
}

export async function removeSalary(id: string): Promise<void> {
  const db = await getDB();
  await db.delete('salaries', id);
}

export async function putOverride(override: CalendarOverride): Promise<void> {
  const db = await getDB();
  await db.put('overrides', override);
}

export async function removeOverride(date: string): Promise<void> {
  const db = await getDB();
  await db.delete('overrides', date);
}

export async function putSettings(settings: AppSettings): Promise<void> {
  const db = await getDB();
  await db.put('settings', settings);
}

export async function putCalendar(record: CalendarYearRecord): Promise<void> {
  const db = await getDB();
  await db.put('calendars', record);
}

export async function writeBackupData(data: {
  shifts: Shift[];
  salaries: SalaryRevision[];
  overrides: CalendarOverride[];
  calendars: CalendarYearRecord[];
  settings: AppSettings;
}): Promise<void> {
  const db = await getDB();
  const tx = db.transaction(
    ['shifts', 'salaries', 'overrides', 'calendars', 'settings'],
    'readwrite',
  );
  await Promise.all([
    tx.objectStore('shifts').clear(),
    tx.objectStore('salaries').clear(),
    tx.objectStore('overrides').clear(),
    tx.objectStore('calendars').clear(),
    tx.objectStore('settings').clear(),
  ]);
  await Promise.all([
    ...data.shifts.map((item) => tx.objectStore('shifts').put(item)),
    ...data.salaries.map((item) => tx.objectStore('salaries').put(item)),
    ...data.overrides.map((item) => tx.objectStore('overrides').put(item)),
    ...data.calendars.map((item) => tx.objectStore('calendars').put(item)),
    tx.objectStore('settings').put(data.settings),
  ]);
  await tx.done;
}

export async function closeDatabase(): Promise<void> {
  if (dbPromise) {
    const db = await dbPromise;
    db.close();
    dbPromise = null;
  }
}

export { BUILTIN_CALENDARS };
