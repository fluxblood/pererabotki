import type {
  AppSettings,
  CalendarDayInfo,
  CalendarOverride,
  CalendarYearRecord,
  MonthMeta,
  SalaryRevision,
  Shift,
  ShiftCalculation,
} from '../types';
import {
  dateKey,
  daysInMonth,
  daysInMonthKey,
  monthFromDateKey,
  round2,
  timeToMinutes,
} from './dates';
import {
  getDayInfo,
  getStandardWindow,
  getCalendarYear,
  calendarMonthStats,
  overridesToMap,
} from './calendar';

export interface CalculatorInput {
  calendars: Record<number, CalendarYearRecord>;
  overrides: CalendarOverride[];
  salaries: SalaryRevision[];
  settings: AppSettings;
}

export interface ShiftAggregate {
  hours: number;
  amount: number;
  afterTax: number;
  shiftCount: number;
  additionalShiftCount: number;
  overtimeShiftCount: number;
  paidMinutes: number;
}

export interface Calculator {
  getDay: (date: string) => CalendarDayInfo;
  getMonthMeta: (monthKey: string) => MonthMeta;
  calcShift: (shift: Shift) => ShiftCalculation;
  aggregate: (shifts: Shift[]) => ShiftAggregate;
  hasSalaryForMonth: (monthKey: string) => boolean;
}

function emptyAggregate(): ShiftAggregate {
  return {
    hours: 0,
    amount: 0,
    afterTax: 0,
    shiftCount: 0,
    additionalShiftCount: 0,
    overtimeShiftCount: 0,
    paidMinutes: 0,
  };
}

export function aggregateCalculations(calcs: ShiftCalculation[]): ShiftAggregate {
  const result = emptyAggregate();
  for (const calc of calcs) {
    result.hours = round2(result.hours + calc.overtimeHours);
    result.amount = round2(result.amount + calc.amount);
    result.afterTax = round2(result.afterTax + calc.amountAfterTax);
    result.shiftCount += 1;
    result.paidMinutes += calc.payableMinutes;
    if (calc.overtimeHours > 0) result.overtimeShiftCount += 1;
    if (calc.isFullExtra && calc.overtimeHours > 0) result.additionalShiftCount += 1;
  }
  return result;
}

export function createCalculator(input: CalculatorInput): Calculator {
  const overrides = overridesToMap(input.overrides);
  const sortedSalaries = [...input.salaries].sort((a, b) => {
    const byDate = a.effectiveFrom.localeCompare(b.effectiveFrom);
    if (byDate !== 0) return byDate;
    return a.updatedAt.localeCompare(b.updatedAt);
  });
  const dayCache = new Map<string, CalendarDayInfo>();
  const monthCache = new Map<string, MonthMeta>();

  const getDay = (date: string): CalendarDayInfo => {
    const cached = dayCache.get(date);
    if (cached) return cached;
    const day = getDayInfo(date, input.calendars, overrides);
    dayCache.set(date, day);
    return day;
  };

  const getMonthMeta = (monthKey: string): MonthMeta => {
    const cached = monthCache.get(monthKey);
    if (cached) return cached;
    const [year, month] = monthKey.split('-').map(Number);
    const lastDay = dateKey(year, month, daysInMonth(year, month));
    let revision: SalaryRevision | null = null;
    for (const item of sortedSalaries) {
      if (item.effectiveFrom <= lastDay) revision = item;
    }
    const base = revision?.base ?? 0;
    const bonus = revision?.bonus ?? 0;
    const total = round2(base + bonus);
    const stats = calendarMonthStats(monthKey, input.calendars, overrides);
    const workdays = stats.workdays;
    /*
     * The rate is the published "cost of one overtime hour": it is rounded to
     * kopecks exactly as in the formula shown to the user. Shift totals then
     * multiply this stored rate, so the screen, the report and the arithmetic
     * always agree (for example 784.09 × 20 = 15 681.80).
     */
    const hourlyRate = workdays > 0 ? round2((total / workdays / 8) * input.settings.overtimeMultiplier) : 0;
    const meta: MonthMeta = {
      year,
      month,
      workdays,
      shortenedDays: stats.shortenedDays,
      normHours: Math.max(0, workdays * 8 - stats.shortenedDays),
      salary: { revision, base, bonus, total },
      hourlyRate,
    };
    monthCache.set(monthKey, meta);
    return meta;
  };

  const calcShift = (shift: Shift): ShiftCalculation => {
    const day = getDay(shift.date);
    const monthMeta = getMonthMeta(monthFromDateKey(shift.date));
    const startMinutes = timeToMinutes(shift.start);
    let endMinutes = timeToMinutes(shift.end);
    const crossesMidnight = endMinutes < startMinutes;
    if (crossesMidnight) endMinutes += 1440;
    const rawDuration = Math.max(0, endMinutes - startMinutes);
    const breakMinutes = Math.max(0, Math.min(shift.breakMinutes, rawDuration));
    const payableMinutes = Math.max(0, rawDuration - breakMinutes);
    const fullDayMinutes = Math.max(1, input.settings.fullDayHours) * 60;

    let autoOvertimeMinutes = 0;
    if (rawDuration > 0) {
      if (!day.isWorking) {
        autoOvertimeMinutes = Math.max(payableMinutes, fullDayMinutes);
      } else if (shift.fullExtra) {
        autoOvertimeMinutes = Math.max(payableMinutes, fullDayMinutes);
      } else {
        const window = getStandardWindow(day);
        if (window) {
          const normalOverlap = Math.max(
            0,
            Math.min(endMinutes, window.endMinutes) - Math.max(startMinutes, window.startMinutes),
          );
          const normalPaid = Math.max(0, normalOverlap - breakMinutes);
          autoOvertimeMinutes = Math.max(0, payableMinutes - normalPaid);
        } else {
          autoOvertimeMinutes = payableMinutes;
        }
      }
    }

    const manualOvertimeMinutes =
      shift.manualOvertimeHours === null
        ? null
        : Math.max(0, Math.round(shift.manualOvertimeHours * 60));
    const overtimeMinutes = manualOvertimeMinutes ?? autoOvertimeMinutes;
    const autoOvertimeHours = round2(autoOvertimeMinutes / 60);
    const overtimeHours =
      manualOvertimeMinutes === null
        ? autoOvertimeHours
        : round2(Math.max(0, shift.manualOvertimeHours ?? 0));
    const hourlyRate = monthMeta.hourlyRate;
    const autoAmount = round2(autoOvertimeHours * hourlyRate);
    const calculatedAmount =
      manualOvertimeMinutes === null
        ? round2(overtimeHours * hourlyRate)
        : round2(overtimeHours * hourlyRate);
    const amount = shift.manualAmount === null ? calculatedAmount : round2(shift.manualAmount);
    const amountAfterTax = round2(amount * (1 - Math.min(100, Math.max(0, input.settings.taxRate)) / 100));

    return {
      shift,
      day,
      durationMinutes: rawDuration,
      payableMinutes,
      overtimeMinutes,
      overtimeHours,
      hourlyRate,
      autoOvertimeHours,
      autoAmount,
      amount,
      amountAfterTax,
      monthMeta,
      isManualOvertime: manualOvertimeMinutes !== null,
      isManualAmount: shift.manualAmount !== null,
      isFullExtra: !day.isWorking || shift.fullExtra,
      crossesMidnight,
    };
  };

  const aggregate = (shifts: Shift[]): ShiftAggregate => {
    if (shifts.length === 0) return emptyAggregate();
    return aggregateCalculations(shifts.map(calcShift));
  };

  return {
    getDay,
    getMonthMeta,
    calcShift,
    aggregate,
    hasSalaryForMonth: (monthKey: string) => getMonthMeta(monthKey).salary.revision !== null,
  };
}

export function monthWorkdaysForYear(
  year: number,
  calendars: Record<number, CalendarYearRecord>,
  overrides: CalendarOverride[],
): { month: string; workdays: number; normHours: number }[] {
  const map = overridesToMap(overrides);
  return Array.from({ length: 12 }, (_, index) => {
    const monthKey = `${year}-${String(index + 1).padStart(2, '0')}`;
    const stats = calendarMonthStats(monthKey, calendars, map);
    return {
      month: monthKey,
      workdays: stats.workdays,
      normHours: Math.max(0, stats.workdays * 8 - stats.shortenedDays),
    };
  });
}

export function shiftsForMonth(shifts: Shift[], monthKey: string): Shift[] {
  return shifts.filter((shift) => shift.date.startsWith(monthKey));
}

export function shiftsForYear(shifts: Shift[], year: number): Shift[] {
  return shifts.filter((shift) => shift.date.startsWith(`${year}-`));
}

export function shiftsForRange(shifts: Shift[], start: string, end: string): Shift[] {
  return shifts.filter((shift) => shift.date >= start && shift.date <= end);
}

export function monthDayCount(monthKey: string): number {
  return daysInMonthKey(monthKey);
}

export function calendarYearForDate(
  date: string,
  calendars: Record<number, CalendarYearRecord>,
): CalendarYearRecord | undefined {
  return getCalendarYear(calendars, Number(date.slice(0, 4)));
}
