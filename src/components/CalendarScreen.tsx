import { useEffect, useMemo, useRef, useState } from 'react';
import { useAppData } from '../context/AppData';
import type { Shift } from '../types';
import { createCalculator, shiftsForMonth } from '../lib/calc';
import {
  addMonths,
  currentMonthKey,
  datesOfMonth,
  formatDateLong,
  formatHours,
  formatMonthTitle,
  formatPercent,
  mondayIndex,
  monthName,
  todayKey,
  WEEKDAYS_SHORT,
  holidayWord,
  workingDayWord,
} from '../lib/dates';
import { getCalendarYear } from '../lib/calendar';
import { useMoney } from '../lib/useMoney';
import { PageHeader, IconAction } from './Header';
import { Icon } from './Icons';
import { InlineNotice, Pill, SectionHeader, Spinner } from './Controls';
import { Sheet } from './Sheet';
import { useToast } from './Toast';

interface CalendarScreenProps {
  onAdd: (date: string) => void;
  onEdit: (shift: Shift) => void;
  onSettings: () => void;
}

export function CalendarScreen({ onAdd, onEdit, onSettings }: CalendarScreenProps) {
  const { shifts, salaries, calendars, overrides, settings, ensureCalendarYear } = useAppData();
  const { money, exact } = useMoney();
  const { showToast } = useToast();
  const [monthKey, setMonthKey] = useState(currentMonthKey());
  const [pickerOpen, setPickerOpen] = useState(false);
  const [pickerYear, setPickerYear] = useState(Number(currentMonthKey().slice(0, 4)));
  const [loadingCalendar, setLoadingCalendar] = useState(false);
  const [calendarError, setCalendarError] = useState('');
  const touchStart = useRef<{ x: number; y: number } | null>(null);
  const didSwipe = useRef(false);

  const calculator = useMemo(
    () => createCalculator({ calendars, overrides, salaries, settings }),
    [calendars, overrides, salaries, settings],
  );
  const year = Number(monthKey.slice(0, 4));
  const calendarRecord = getCalendarYear(calendars, year);
  const monthShifts = useMemo(() => shiftsForMonth(shifts, monthKey), [shifts, monthKey]);
  const monthAgg = calculator.aggregate(monthShifts);
  const meta = calculator.getMonthMeta(monthKey);
  const today = todayKey();

  const shiftMap = useMemo(() => {
    const map = new Map<string, ReturnType<typeof calculator.calcShift>>();
    for (const shift of monthShifts) map.set(shift.date, calculator.calcShift(shift));
    return map;
  }, [calculator, monthShifts]);

  const cells = useMemo(() => {
    const days = datesOfMonth(monthKey);
    const leading = mondayIndex(days[0]);
    const result: (string | null)[] = Array.from({ length: leading }, () => null);
    result.push(...days);
    while (result.length % 7 !== 0) result.push(null);
    return result;
  }, [monthKey]);

  useEffect(() => {
    if (calendarRecord || !settings.calendarAutoUpdate) return;
    if (typeof navigator !== 'undefined' && !navigator.onLine) return;
    let cancelled = false;
    setLoadingCalendar(true);
    setCalendarError('');
    ensureCalendarYear(year)
      .catch((error: unknown) => {
        if (!cancelled) {
          setCalendarError(error instanceof Error ? error.message : 'Не удалось загрузить календарь');
        }
      })
      .finally(() => {
        if (!cancelled) setLoadingCalendar(false);
      });
    return () => {
      cancelled = true;
    };
  }, [calendarRecord, ensureCalendarYear, settings.calendarAutoUpdate, year]);

  useEffect(() => {
    setPickerYear(year);
  }, [year]);

  const changeMonth = (delta: number) => {
    setMonthKey((current) => addMonths(current, delta));
    setCalendarError('');
  };

  const goToday = () => {
    setMonthKey(currentMonthKey());
    setCalendarError('');
  };

  const loadCalendar = async () => {
    setLoadingCalendar(true);
    setCalendarError('');
    try {
      await ensureCalendarYear(year, true);
      showToast(`Календарь на ${year} год обновлён`);
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Не удалось загрузить календарь';
      setCalendarError(message);
      showToast(message, 'error');
    } finally {
      setLoadingCalendar(false);
    }
  };

  const onTouchStart = (event: React.TouchEvent) => {
    const touch = event.touches[0];
    touchStart.current = { x: touch.clientX, y: touch.clientY };
    didSwipe.current = false;
  };

  const onTouchEnd = (event: React.TouchEvent) => {
    if (!touchStart.current) return;
    const touch = event.changedTouches[0];
    const dx = touch.clientX - touchStart.current.x;
    const dy = touch.clientY - touchStart.current.y;
    touchStart.current = null;
    if (Math.abs(dx) > 52 && Math.abs(dx) > Math.abs(dy) * 1.2) {
      didSwipe.current = true;
      changeMonth(dx < 0 ? 1 : -1);
      window.setTimeout(() => {
        didSwipe.current = false;
      }, 350);
    }
  };

  const onDayClick = (date: string) => {
    if (didSwipe.current) return;
    const shift = shiftMap.get(date);
    if (shift) onEdit(shift.shift);
    else onAdd(date);
  };

  const holidayCount = useMemo(
    () => datesOfMonth(monthKey).filter((date) => calculator.getDay(date).isHoliday).length,
    [calculator, monthKey],
  );
  const workdays = meta.workdays;
  const extraShare = workdays * 8 > 0 ? (monthAgg.hours / (workdays * 8)) * 100 : 0;

  return (
    <div className="screen calendar-screen">
      <PageHeader
        eyebrow={`${year} · календарь РФ`}
        title="Календарь"
        actions={
          <>
            <IconAction icon="plus" label="Добавить смену" onClick={() => onAdd(today)} accent />
            <IconAction icon="settings" label="Настройки" onClick={onSettings} />
          </>
        }
      />

      <section className="glass-card calendar-card">
        <div className="calendar-toolbar">
          <button
            className="icon-button icon-button--soft"
            onClick={() => changeMonth(-1)}
            aria-label="Предыдущий месяц"
          >
            <Icon name="chevron-left" size={21} />
          </button>
          <button className="calendar-toolbar__title" onClick={() => setPickerOpen(true)}>
            <strong>{formatMonthTitle(monthKey)}</strong>
            <span>
              {monthKey === currentMonthKey() ? 'Текущий месяц' : 'Открыть другой месяц'}
              <Icon name="chevron-down" size={13} />
            </span>
          </button>
          <button
            className="icon-button icon-button--soft"
            onClick={() => changeMonth(1)}
            aria-label="Следующий месяц"
          >
            <Icon name="chevron-right" size={21} />
          </button>
        </div>

        {monthKey !== currentMonthKey() && (
          <button className="today-link" onClick={goToday}>
            <Icon name="calendar" size={14} /> Вернуться к текущему месяцу
          </button>
        )}

        <div className="calendar-weekdays" aria-hidden="true">
          {WEEKDAYS_SHORT.map((day, index) => (
            <span key={day} className={index >= 5 ? 'is-weekend' : ''}>
              {day}
            </span>
          ))}
        </div>

        <div
          className="calendar-grid"
          onTouchStart={onTouchStart}
          onTouchEnd={onTouchEnd}
          role="grid"
          aria-label={`Календарь на ${formatMonthTitle(monthKey)}`}
        >
          {cells.map((date, index) => {
            if (!date) return <span className="calendar-cell calendar-cell--empty" key={`empty-${index}`} />;
            const day = calculator.getDay(date);
            const calc = shiftMap.get(date);
            const hours = calc?.overtimeHours ?? 0;
            const hasShift = Boolean(calc);
            const fullExtra = Boolean(calc?.isFullExtra && hours > 0);
            const overtime = hasShift && hours > 0 && !fullExtra;
            const classes = [
              'calendar-cell',
              day.isWorking ? 'is-working' : 'is-off',
              day.isWeekend ? 'is-weekend' : '',
              day.isHoliday ? 'is-holiday' : '',
              day.isShortened ? 'is-shortened' : '',
              date === today ? 'is-today' : '',
              hasShift ? 'has-shift' : '',
              overtime ? 'is-overtime' : '',
              fullExtra ? 'is-full-extra' : '',
              day.override ? 'has-override' : '',
            ]
              .filter(Boolean)
              .join(' ');
            return (
              <button
                key={date}
                className={classes}
                onClick={() => onDayClick(date)}
                role="gridcell"
                aria-label={`${formatDateLong(date)}. ${day.label}. ${
                  hasShift ? `Переработка ${formatHours(hours)} часа, ${money(calc?.amount ?? 0)}` : 'Смены нет'
                }`}
              >
                <span className="calendar-cell__top">
                  <span className="calendar-cell__number">{day.day}</span>
                  {day.override && <span className="calendar-cell__override-dot" title="Ручная корректировка" />}
                </span>
                {hasShift ? (
                  <span className="calendar-cell__hours">
                    {hours > 0 ? formatHours(hours) : '0'}
                    <small> ч</small>
                  </span>
                ) : (
                  <span className="calendar-cell__empty-label">
                    {day.isHoliday ? 'праздник' : !day.isWorking ? 'выходной' : ''}
                  </span>
                )}
                {calc?.isManualOvertime && <span className="calendar-cell__manual" title="Ручная корректировка" />}
              </button>
            );
          })}
        </div>

        <div className="calendar-legend">
          <span><i className="legend-dot legend-dot--hours" /> с переработкой</span>
          <span><i className="legend-dot legend-dot--full" /> полная смена</span>
          <span><i className="legend-dot legend-dot--holiday" /> праздник</span>
          <span><i className="legend-dot legend-dot--empty" /> без смены</span>
        </div>
        <p className="calendar-swipe-hint">Свайп влево или вправо переключает месяц</p>
      </section>

      {!calendarRecord && (
        <div className="glass-card calendar-alert">
          <InlineNotice tone="warning" icon="cloud-off">
            <strong>Календарь на {year} год не загружен.</strong>{' '}
            Праздники и переносы не учитываются — только будни и выходные. Загрузите официальный
            производственный календарь.
          </InlineNotice>
          <button className="button button--glass button--small" onClick={loadCalendar} disabled={loadingCalendar}>
            {loadingCalendar ? <Spinner size={15} /> : <Icon name="refresh" size={16} />}
            {loadingCalendar ? 'Загружаем…' : 'Загрузить календарь'}
          </button>
          {calendarError && <p className="calendar-alert__error">{calendarError}</p>}
        </div>
      )}

      <section className="glass-card month-summary">
        <SectionHeader
          title="Итоги месяца"
          subtitle={`${workdays} ${workingDayWord(workdays)} · ${holidayCount} ${holidayWord(holidayCount)}`}
          action={<Pill tone="blue">{money(meta.salary.total)}</Pill>}
        />
        <div className="summary-row">
          <div>
            <span>Переработка</span>
            <strong>{formatHours(monthAgg.hours)} ч</strong>
          </div>
          <div>
            <span>Заработано</span>
            <strong>{money(monthAgg.amount)}</strong>
          </div>
          <div>
            <span>Доп. смен</span>
            <strong>{monthAgg.additionalShiftCount}</strong>
          </div>
        </div>
        <div className="month-summary__rate">
          <span>
            Ставка часа <b>{exact(meta.hourlyRate)}</b>
          </span>
          <span>
            {formatPercent(extraShare, 1)} от нормы часов
          </span>
        </div>
        <div className="progress-track" aria-hidden="true">
          <span style={{ width: `${Math.min(100, Math.max(2, extraShare))}%` }} />
        </div>
        <p className="calendar-note">
          Норматив: Пн–Чт 08:00–17:00, Пт 08:00–16:00. Всё до и после — переработка. Выходные и
          праздники считаются полной дополнительной сменой.
        </p>
      </section>

      <Sheet
        open={pickerOpen}
        title="Выберите месяц"
        onClose={() => setPickerOpen(false)}
        className="month-picker-sheet"
      >
        <div className="picker-year">
          <button
            className="icon-button icon-button--soft"
            onClick={() => setPickerYear((item) => item - 1)}
            aria-label="Предыдущий год"
          >
            <Icon name="chevron-left" size={20} />
          </button>
          <strong>{pickerYear}</strong>
          <button
            className="icon-button icon-button--soft"
            onClick={() => setPickerYear((item) => item + 1)}
            aria-label="Следующий год"
          >
            <Icon name="chevron-right" size={20} />
          </button>
        </div>
        <div className="month-picker-grid">
          {Array.from({ length: 12 }, (_, index) => {
            const value = `${pickerYear}-${String(index + 1).padStart(2, '0')}`;
            const selected = value === monthKey;
            const isCurrent = value === currentMonthKey();
            return (
              <button
                key={value}
                className={`month-picker__item ${selected ? 'is-selected' : ''} ${isCurrent ? 'is-current' : ''}`}
                onClick={() => {
                  setMonthKey(value);
                  setPickerOpen(false);
                }}
              >
                {monthName(index + 1)}
              </button>
            );
          })}
        </div>
      </Sheet>
    </div>
  );
}
