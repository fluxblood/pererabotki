export type CurrencyCode = 'RUB' | 'USD' | 'EUR' | 'KZT' | 'BYN';

export type ThemeMode = 'system' | 'light' | 'dark';

export interface Shift {
  id: string;
  /** Local calendar date on which the shift starts, YYYY-MM-DD. */
  date: string;
  /** Local start time, HH:mm. */
  start: string;
  /** Local end time, HH:mm. If it is earlier than start, the shift ends the next day. */
  end: string;
  breakMinutes: number;
  comment: string;
  fullExtra: boolean;
  /** Explicit source-level correction. null means "calculate automatically". */
  manualOvertimeHours: number | null;
  /** Explicit source-level correction. null means "calculate from hours and rate". */
  manualAmount: number | null;
  createdAt: string;
  updatedAt: string;
}

export interface SalaryRevision {
  id: string;
  /** First day of the month from which this salary is effective, YYYY-MM-DD. */
  effectiveFrom: string;
  base: number;
  bonus: number;
  comment: string;
  createdAt: string;
  updatedAt: string;
}

export type DayOverrideType = 'workday' | 'weekend' | 'holiday';

export interface CalendarOverride {
  date: string;
  type: DayOverrideType;
  shortened: boolean;
  note: string;
  updatedAt: string;
}

export type CalendarCode = '0' | '1' | '2' | '8';

export interface CalendarYearRecord {
  year: number;
  /** 365/366 characters, one per day starting January 1. */
  codes: string;
  source: string;
  fetchedAt: string;
}

export interface AppSettings {
  id: 'main';
  currency: CurrencyCode;
  overtimeMultiplier: number;
  fullDayHours: number;
  taxRate: number;
  theme: ThemeMode;
  calendarAutoUpdate: boolean;
}

export interface BackupPayload {
  format: 'pererabotki-backup';
  version: 1;
  exportedAt: string;
  shifts: Shift[];
  salaries: SalaryRevision[];
  overrides: CalendarOverride[];
  calendars: CalendarYearRecord[];
  settings: AppSettings;
}

export interface CalendarDayInfo {
  date: string;
  year: number;
  month: number;
  day: number;
  isoWeekday: number;
  isWorking: boolean;
  isHoliday: boolean;
  isShortened: boolean;
  isWeekend: boolean;
  kind: 'workday' | 'weekend' | 'holiday';
  label: string;
  source: 'api' | 'override' | 'fallback';
  hasCalendarData: boolean;
  calendarCode: CalendarCode | null;
  override: CalendarOverride | null;
}

export interface MonthSalaryInfo {
  revision: SalaryRevision | null;
  base: number;
  bonus: number;
  total: number;
}

export interface MonthMeta {
  year: number;
  month: number;
  workdays: number;
  shortenedDays: number;
  normHours: number;
  salary: MonthSalaryInfo;
  hourlyRate: number;
}

export interface ShiftCalculation {
  shift: Shift;
  day: CalendarDayInfo;
  durationMinutes: number;
  payableMinutes: number;
  overtimeMinutes: number;
  overtimeHours: number;
  hourlyRate: number;
  autoOvertimeHours: number;
  autoAmount: number;
  amount: number;
  amountAfterTax: number;
  monthMeta: MonthMeta;
  isManualOvertime: boolean;
  isManualAmount: boolean;
  isFullExtra: boolean;
  crossesMidnight: boolean;
}

export interface ShiftDraft {
  id?: string;
  date: string;
  start: string;
  end: string;
  breakMinutes: number;
  comment: string;
  fullExtra: boolean;
  manualOvertimeHours: number | null;
  manualAmount: number | null;
}

export interface SalaryDraft {
  id?: string;
  effectiveFrom: string;
  base: number;
  bonus: number;
  comment: string;
}
