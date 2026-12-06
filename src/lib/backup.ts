import { Capacitor } from '@capacitor/core';
import type {
  AppSettings,
  BackupPayload,
  CalendarOverride,
  CalendarYearRecord,
  SalaryRevision,
  Shift,
} from '../types';
import { isDateKey } from './dates';
import { isCalendarRecordValid } from './productionCalendar';

function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(reader.error ?? new Error('Не удалось прочитать файл'));
    reader.onload = () => {
      const result = String(reader.result ?? '');
      resolve(result.slice(result.indexOf(',') + 1));
    };
    reader.readAsDataURL(blob);
  });
}

async function saveNativeBlob(blob: Blob, filename: string): Promise<void> {
  const [{ Filesystem, Directory }, { Share }] = await Promise.all([
    import('@capacitor/filesystem'),
    import('@capacitor/share'),
  ]);
  const data = await blobToBase64(blob);
  const written = await Filesystem.writeFile({
    path: filename,
    data,
    directory: Directory.Cache,
    recursive: true,
  });
  await Share.share({
    title: filename,
    text: 'Файл приложения «Переработки»',
    files: [written.uri],
    dialogTitle: 'Сохранить или отправить файл',
  });
}

export function downloadBlob(blob: Blob, filename: string): void {
  if (Capacitor.isNativePlatform()) {
    void saveNativeBlob(blob, filename).catch((error: unknown) => {
      const message = error instanceof Error ? error.message : String(error);
      if (!/cancel|отмен/i.test(message)) {
        window.alert(`Не удалось сохранить файл: ${message}`);
      }
    });
    return;
  }
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  anchor.rel = 'noopener';
  anchor.style.display = 'none';
  document.body.appendChild(anchor);
  anchor.click();
  window.setTimeout(() => {
    anchor.remove();
    URL.revokeObjectURL(url);
  }, 1500);
}

export function downloadJson(data: unknown, filename: string): void {
  const blob = new Blob([JSON.stringify(data, null, 2)], {
    type: 'application/json;charset=utf-8',
  });
  downloadBlob(blob, filename);
}

export function buildBackupPayload(data: {
  shifts: Shift[];
  salaries: SalaryRevision[];
  overrides: CalendarOverride[];
  calendars: Record<number, CalendarYearRecord>;
  settings: AppSettings;
}): BackupPayload {
  return {
    format: 'pererabotki-backup',
    version: 1,
    exportedAt: new Date().toISOString(),
    shifts: data.shifts,
    salaries: data.salaries,
    overrides: data.overrides,
    calendars: Object.values(data.calendars),
    settings: data.settings,
  };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function validString(value: unknown): value is string {
  return typeof value === 'string';
}

function validNumber(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value);
}

function validTime(value: unknown): value is string {
  return typeof value === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(value);
}

function parseShift(value: unknown): Shift {
  if (!isRecord(value)) throw new Error('Некорректная запись смены');
  if (
    !validString(value.id) ||
    !validString(value.date) ||
    !isDateKey(value.date) ||
    !validTime(value.start) ||
    !validTime(value.end) ||
    !validNumber(value.breakMinutes) ||
    value.breakMinutes < 0 ||
    !validString(value.comment) ||
    typeof value.fullExtra !== 'boolean' ||
    !validString(value.createdAt) ||
    !validString(value.updatedAt)
  ) {
    throw new Error('В файле резервной копии повреждена запись смены');
  }
  const manualOvertimeHours =
    value.manualOvertimeHours === null
      ? null
      : validNumber(value.manualOvertimeHours)
        ? value.manualOvertimeHours
        : null;
  const manualAmount =
    value.manualAmount === null ? null : validNumber(value.manualAmount) ? value.manualAmount : null;
  if (manualOvertimeHours !== null && (manualOvertimeHours < 0 || manualOvertimeHours > 24)) {
    throw new Error('В файле резервной копии недопустимая ручная переработка');
  }
  if (manualAmount !== null && manualAmount < 0) {
    throw new Error('В файле резервной копии недопустимая сумма смены');
  }
  return {
    id: value.id,
    date: value.date,
    start: value.start,
    end: value.end,
    breakMinutes: Math.round(value.breakMinutes),
    comment: value.comment,
    fullExtra: value.fullExtra,
    manualOvertimeHours,
    manualAmount,
    createdAt: value.createdAt,
    updatedAt: value.updatedAt,
  };
}

function parseSalary(value: unknown): SalaryRevision {
  if (!isRecord(value)) throw new Error('Некорректная запись зарплаты');
  if (
    !validString(value.id) ||
    !validString(value.effectiveFrom) ||
    !isDateKey(value.effectiveFrom) ||
    !validNumber(value.base) ||
    value.base < 0 ||
    !validNumber(value.bonus) ||
    value.bonus < 0 ||
    !validString(value.comment) ||
    !validString(value.createdAt) ||
    !validString(value.updatedAt)
  ) {
    throw new Error('В файле резервной копии повреждена запись зарплаты');
  }
  return {
    id: value.id,
    effectiveFrom: `${value.effectiveFrom.slice(0, 7)}-01`,
    base: value.base,
    bonus: value.bonus,
    comment: value.comment,
    createdAt: value.createdAt,
    updatedAt: value.updatedAt,
  };
}

function parseOverride(value: unknown): CalendarOverride {
  if (!isRecord(value)) throw new Error('Некорректная корректировка календаря');
  if (
    !validString(value.date) ||
    !isDateKey(value.date) ||
    !['workday', 'weekend', 'holiday'].includes(String(value.type)) ||
    typeof value.shortened !== 'boolean' ||
    !validString(value.note) ||
    !validString(value.updatedAt)
  ) {
    throw new Error('В файле резервной копии повреждена корректировка календаря');
  }
  return {
    date: value.date,
    type: value.type as CalendarOverride['type'],
    shortened: value.shortened,
    note: value.note,
    updatedAt: value.updatedAt,
  };
}

function parseCalendar(value: unknown): CalendarYearRecord {
  if (!isRecord(value)) throw new Error('Некорректные данные календаря');
  const record: CalendarYearRecord = {
    year: Number(value.year),
    codes: String(value.codes ?? ''),
    source: String(value.source ?? ''),
    fetchedAt: String(value.fetchedAt ?? ''),
  };
  if (!isCalendarRecordValid(record)) throw new Error('В файле повреждён производственный календарь');
  return record;
}

function parseSettings(value: unknown): AppSettings {
  if (
    !isRecord(value) ||
    value.id !== 'main' ||
    !['RUB', 'USD', 'EUR', 'KZT', 'BYN'].includes(String(value.currency)) ||
    !validNumber(value.overtimeMultiplier) ||
    value.overtimeMultiplier < 0.1 ||
    value.overtimeMultiplier > 5 ||
    !validNumber(value.fullDayHours) ||
    value.fullDayHours < 1 ||
    value.fullDayHours > 24 ||
    !validNumber(value.taxRate) ||
    value.taxRate < 0 ||
    value.taxRate > 100 ||
    !['system', 'light', 'dark'].includes(String(value.theme)) ||
    typeof value.calendarAutoUpdate !== 'boolean'
  ) {
    throw new Error('В файле повреждены настройки приложения');
  }
  return {
    id: 'main',
    currency: value.currency as AppSettings['currency'],
    overtimeMultiplier: value.overtimeMultiplier,
    fullDayHours: value.fullDayHours,
    taxRate: value.taxRate,
    theme: value.theme as AppSettings['theme'],
    calendarAutoUpdate: value.calendarAutoUpdate,
  };
}

export async function parseBackupFile(file: File): Promise<BackupPayload> {
  let raw: unknown;
  try {
    raw = JSON.parse(await file.text());
  } catch {
    throw new Error('Не удалось прочитать JSON. Выберите файл резервной копии «Переработок».');
  }
  if (!isRecord(raw) || raw.format !== 'pererabotki-backup' || raw.version !== 1) {
    throw new Error('Это не резервная копия приложения «Переработки»');
  }
  if (
    !Array.isArray(raw.shifts) ||
    !Array.isArray(raw.salaries) ||
    !Array.isArray(raw.overrides) ||
    !Array.isArray(raw.calendars) ||
    !isRecord(raw.settings)
  ) {
    throw new Error('Структура резервной копии неполная');
  }
  const shifts = raw.shifts.map(parseShift);
  const salaries = raw.salaries.map(parseSalary);
  const overrides = raw.overrides.map(parseOverride);
  const calendars = raw.calendars.map(parseCalendar);
  const settings = parseSettings(raw.settings);
  if (new Set(shifts.map((item) => item.id)).size !== shifts.length) {
    throw new Error('В резервной копии есть дубли смен');
  }
  if (new Set(shifts.map((item) => item.date)).size !== shifts.length) {
    throw new Error('В резервной копии несколько смен на одну дату');
  }
  if (new Set(salaries.map((item) => item.id)).size !== salaries.length) {
    throw new Error('В резервной копии есть дубли зарплатных записей');
  }
  if (new Set(salaries.map((item) => item.effectiveFrom.slice(0, 7))).size !== salaries.length) {
    throw new Error('В резервной копии несколько ставок на один месяц');
  }
  return {
    format: 'pererabotki-backup',
    version: 1,
    exportedAt: validString(raw.exportedAt) ? raw.exportedAt : new Date().toISOString(),
    shifts,
    salaries,
    overrides,
    calendars,
    settings,
  };
}
