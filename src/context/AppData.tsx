import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import type {
  AppSettings,
  BackupPayload,
  CalendarOverride,
  CalendarYearRecord,
  SalaryDraft,
  SalaryRevision,
  Shift,
  ShiftDraft,
} from '../types';
import {
  loadAllData,
  putCalendar,
  putOverride,
  putSalary,
  putSettings,
  putShift,
  removeOverride,
  removeSalary,
  removeShift,
  writeBackupData,
  type LoadedData,
} from '../db/database';
import { fetchProductionCalendar, isCalendarStale } from '../lib/productionCalendar';
import { monthFromDateKey, startOfMonthKey } from '../lib/dates';
import { BUILTIN_CALENDARS } from '../data/calendarData';

interface AppDataContextValue {
  ready: boolean;
  error: string | null;
  shifts: Shift[];
  salaries: SalaryRevision[];
  overrides: CalendarOverride[];
  calendars: Record<number, CalendarYearRecord>;
  settings: AppSettings;
  saveShift: (draft: ShiftDraft) => Promise<Shift>;
  deleteShift: (id: string) => Promise<void>;
  saveSalary: (draft: SalaryDraft) => Promise<SalaryRevision>;
  deleteSalary: (id: string) => Promise<void>;
  updateSettings: (patch: Partial<Omit<AppSettings, 'id'>>) => Promise<void>;
  saveCalendarOverride: (override: CalendarOverride) => Promise<void>;
  resetCalendarOverride: (date: string) => Promise<void>;
  ensureCalendarYear: (year: number, force?: boolean) => Promise<CalendarYearRecord>;
  refreshCalendars: () => Promise<number>;
  restoreBackup: (payload: BackupPayload) => Promise<void>;
  retryLoad: () => void;
}

const AppDataContext = createContext<AppDataContextValue | null>(null);

function makeId(): string {
  if (typeof crypto !== 'undefined' && 'randomUUID' in crypto) return crypto.randomUUID();
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

function sortShifts(items: Shift[]): Shift[] {
  return [...items].sort((a, b) => a.date.localeCompare(b.date));
}

function sortSalaries(items: SalaryRevision[]): SalaryRevision[] {
  return [...items].sort((a, b) => a.effectiveFrom.localeCompare(b.effectiveFrom));
}

function sortOverrides(items: CalendarOverride[]): CalendarOverride[] {
  return [...items].sort((a, b) => a.date.localeCompare(b.date));
}

function mergeCalendars(records: CalendarYearRecord[]): Record<number, CalendarYearRecord> {
  return Object.fromEntries(records.map((record) => [record.year, record]));
}

export function AppDataProvider({ children }: { children: ReactNode }) {
  const [data, setData] = useState<LoadedData | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loadToken, setLoadToken] = useState(0);
  const dataRef = useRef<LoadedData | null>(null);
  const calendarRequests = useRef(new Map<number, Promise<CalendarYearRecord>>());

  dataRef.current = data;

  useEffect(() => {
    let cancelled = false;
    setError(null);
    loadAllData()
      .then((loaded) => {
        if (!cancelled) setData(loaded);
      })
      .catch((loadError: unknown) => {
        console.error(loadError);
        if (!cancelled) {
          setError(
            'Не удалось открыть хранилище данных. Проверьте, что в Safari разрешено хранение данных, и перезагрузите приложение.',
          );
        }
      });
    return () => {
      cancelled = true;
    };
  }, [loadToken]);

  const ensureCalendarYear = useCallback(
    async (year: number, force = false): Promise<CalendarYearRecord> => {
      const current = dataRef.current;
      const existing = current?.calendars[year];
      if (!force && existing && !isCalendarStale(existing)) return existing;
      const inFlight = calendarRequests.current.get(year);
      if (inFlight) return inFlight;

      const request = (async () => {
        const record = await fetchProductionCalendar(year);
        await putCalendar(record);
        setData((previous) =>
          previous
            ? {
                ...previous,
                calendars: { ...previous.calendars, [year]: record },
              }
            : previous,
        );
        return record;
      })().finally(() => {
        calendarRequests.current.delete(year);
      });
      calendarRequests.current.set(year, request);
      return request;
    },
    [],
  );

  const refreshCalendars = useCallback(async (): Promise<number> => {
    const year = new Date().getFullYear();
    let updated = 0;
    const errors: string[] = [];
    for (const target of [year, year + 1]) {
      try {
        await ensureCalendarYear(target, true);
        updated += 1;
      } catch (refreshError) {
        errors.push(refreshError instanceof Error ? refreshError.message : String(refreshError));
      }
    }
    if (updated === 0 && errors.length > 0) throw new Error(errors[0]);
    return updated;
  }, [ensureCalendarYear]);

  useEffect(() => {
    if (!data?.settings.calendarAutoUpdate) return;
    const checkCalendar = () => {
      if (typeof navigator !== 'undefined' && !navigator.onLine) return;
      const year = new Date().getFullYear();
      void ensureCalendarYear(year).catch(() => undefined);
      void ensureCalendarYear(year + 1).catch(() => undefined);
    };
    checkCalendar();
    const interval = window.setInterval(checkCalendar, 6 * 60 * 60 * 1000);
    const onVisibilityChange = () => {
      if (document.visibilityState === 'visible') checkCalendar();
    };
    document.addEventListener('visibilitychange', onVisibilityChange);
    window.addEventListener('online', checkCalendar);
    return () => {
      window.clearInterval(interval);
      document.removeEventListener('visibilitychange', onVisibilityChange);
      window.removeEventListener('online', checkCalendar);
    };
  }, [data?.settings.calendarAutoUpdate, ensureCalendarYear]);

  const saveShift = useCallback(
    async (draft: ShiftDraft): Promise<Shift> => {
      const current = dataRef.current;
      if (!current) throw new Error('Данные ещё не загружены');
      const existing = draft.id ? current.shifts.find((item) => item.id === draft.id) : undefined;
      if (!draft.start || !draft.end) throw new Error('Укажите время начала и окончания');
      if (draft.start === draft.end) throw new Error('Время начала и окончания не должно совпадать');
      if (!Number.isFinite(draft.breakMinutes) || draft.breakMinutes < 0) {
        throw new Error('Перерыв не может быть отрицательным');
      }
      const duplicate = current.shifts.find(
        (item) => item.date === draft.date && item.id !== draft.id,
      );
      if (duplicate) throw new Error('На эту дату уже есть смена. Откройте её для редактирования.');
      const now = new Date().toISOString();
      const shift: Shift = {
        id: existing?.id ?? draft.id ?? makeId(),
        date: draft.date,
        start: draft.start,
        end: draft.end,
        breakMinutes: Math.round(Math.max(0, draft.breakMinutes)),
        comment: draft.comment.trim(),
        fullExtra: draft.fullExtra,
        manualOvertimeHours:
          draft.manualOvertimeHours === null || !Number.isFinite(draft.manualOvertimeHours)
            ? null
            : Math.max(0, draft.manualOvertimeHours),
        manualAmount:
          draft.manualAmount === null || !Number.isFinite(draft.manualAmount)
            ? null
            : Math.max(0, draft.manualAmount),
        createdAt: existing?.createdAt ?? now,
        updatedAt: now,
      };
      await putShift(shift);
      setData((previous) =>
        previous
          ? {
              ...previous,
              shifts: sortShifts(
                existing
                  ? previous.shifts.map((item) => (item.id === shift.id ? shift : item))
                  : [...previous.shifts, shift],
              ),
            }
          : previous,
      );
      return shift;
    },
    [],
  );

  const deleteShift = useCallback(async (id: string): Promise<void> => {
    await removeShift(id);
    setData((previous) =>
      previous ? { ...previous, shifts: previous.shifts.filter((item) => item.id !== id) } : previous,
    );
  }, []);

  const saveSalary = useCallback(async (draft: SalaryDraft): Promise<SalaryRevision> => {
    const current = dataRef.current;
    if (!current) throw new Error('Данные ещё не загружены');
    const existing = draft.id ? current.salaries.find((item) => item.id === draft.id) : undefined;
    if (!Number.isFinite(draft.base) || draft.base < 0) throw new Error('Оклад указан неверно');
    if (!Number.isFinite(draft.bonus) || draft.bonus < 0) throw new Error('Премия указана неверно');
    const effectiveFrom = draft.effectiveFrom.length === 7 ? startOfMonthKey(draft.effectiveFrom) : draft.effectiveFrom;
    if (!/^\d{4}-\d{2}-\d{2}$/.test(effectiveFrom)) throw new Error('Укажите месяц начала действия');
    const duplicate = current.salaries.find(
      (item) => item.effectiveFrom === effectiveFrom && item.id !== draft.id,
    );
    if (duplicate) {
      throw new Error('На этот месяц уже есть запись зарплаты. Откройте её для редактирования.');
    }
    const now = new Date().toISOString();
    const revision: SalaryRevision = {
      id: existing?.id ?? draft.id ?? makeId(),
      effectiveFrom,
      base: Math.max(0, draft.base),
      bonus: Math.max(0, draft.bonus),
      comment: draft.comment.trim(),
      createdAt: existing?.createdAt ?? now,
      updatedAt: now,
    };
    await putSalary(revision);
    setData((previous) =>
      previous
        ? {
            ...previous,
            salaries: sortSalaries(
              existing
                ? previous.salaries.map((item) => (item.id === revision.id ? revision : item))
                : [...previous.salaries, revision],
            ),
          }
        : previous,
    );
    return revision;
  }, []);

  const deleteSalary = useCallback(async (id: string): Promise<void> => {
    await removeSalary(id);
    setData((previous) =>
      previous
        ? { ...previous, salaries: previous.salaries.filter((item) => item.id !== id) }
        : previous,
    );
  }, []);

  const updateSettings = useCallback(
    async (patch: Partial<Omit<AppSettings, 'id'>>): Promise<void> => {
      const current = dataRef.current;
      if (!current) throw new Error('Данные ещё не загружены');
      const next: AppSettings = { ...current.settings, ...patch, id: 'main' };
      await putSettings(next);
      setData((previous) => (previous ? { ...previous, settings: next } : previous));
    },
    [],
  );

  const saveCalendarOverride = useCallback(async (override: CalendarOverride): Promise<void> => {
    const next = { ...override, updatedAt: new Date().toISOString() };
    await putOverride(next);
    setData((previous) =>
      previous
        ? {
            ...previous,
            overrides: sortOverrides([
              ...previous.overrides.filter((item) => item.date !== next.date),
              next,
            ]),
          }
        : previous,
    );
  }, []);

  const resetCalendarOverride = useCallback(async (date: string): Promise<void> => {
    await removeOverride(date);
    setData((previous) =>
      previous
        ? { ...previous, overrides: previous.overrides.filter((item) => item.date !== date) }
        : previous,
    );
  }, []);

  const restoreBackup = useCallback(async (payload: BackupPayload): Promise<void> => {
    await writeBackupData({
      shifts: payload.shifts,
      salaries: payload.salaries,
      overrides: payload.overrides,
      calendars: payload.calendars,
      settings: payload.settings,
    });
    const merged = mergeCalendars([...BUILTIN_CALENDARS, ...payload.calendars]);
    setData({
      shifts: sortShifts(payload.shifts),
      salaries: sortSalaries(payload.salaries),
      overrides: sortOverrides(payload.overrides),
      calendars: merged,
      settings: payload.settings,
    });
  }, []);

  const retryLoad = useCallback(() => {
    setData(null);
    setLoadToken((token) => token + 1);
  }, []);

  const value = useMemo<AppDataContextValue>(
    () => ({
      ready: data !== null,
      error,
      shifts: data?.shifts ?? [],
      salaries: data?.salaries ?? [],
      overrides: data?.overrides ?? [],
      calendars: data?.calendars ?? {},
      settings: data?.settings ?? {
        id: 'main',
        currency: 'RUB',
        overtimeMultiplier: 1.5,
        fullDayHours: 8,
        taxRate: 13,
        theme: 'system',
        calendarAutoUpdate: true,
      },
      saveShift,
      deleteShift,
      saveSalary,
      deleteSalary,
      updateSettings,
      saveCalendarOverride,
      resetCalendarOverride,
      ensureCalendarYear,
      refreshCalendars,
      restoreBackup,
      retryLoad,
    }),
    [
      data,
      error,
      saveShift,
      deleteShift,
      saveSalary,
      deleteSalary,
      updateSettings,
      saveCalendarOverride,
      resetCalendarOverride,
      ensureCalendarYear,
      refreshCalendars,
      restoreBackup,
      retryLoad,
    ],
  );

  return <AppDataContext.Provider value={value}>{children}</AppDataContext.Provider>;
}

export function useAppData(): AppDataContextValue {
  const value = useContext(AppDataContext);
  if (!value) throw new Error('useAppData must be used inside AppDataProvider');
  return value;
}

export function monthOfSalary(revision: SalaryRevision): string {
  return monthFromDateKey(revision.effectiveFrom);
}
