import { useMemo } from 'react';
import { useAppData } from '../context/AppData';
import type { Shift } from '../types';
import { createCalculator, shiftsForMonth, shiftsForYear } from '../lib/calc';
import {
  addMonths,
  currentMonthKey,
  formatDateLong,
  formatHours,
  formatMonthShort,
  formatMonthTitle,
  getGreeting,
  hourWord,
  shiftWord,
  todayKey,
} from '../lib/dates';
import { useMoney } from '../lib/useMoney';
import { PageHeader, IconAction } from './Header';
import { BarChart } from './Charts';
import { Icon } from './Icons';
import { EmptyState, Pill, SectionHeader } from './Controls';

interface DashboardProps {
  onAdd: (date?: string) => void;
  onEdit: (shift: Shift) => void;
  onNavigate: (tab: 'calendar' | 'stats' | 'history' | 'salary') => void;
  onSettings: () => void;
}

export function Dashboard({ onAdd, onEdit, onNavigate, onSettings }: DashboardProps) {
  const { shifts, salaries, calendars, overrides, settings } = useAppData();
  const { money, exact } = useMoney();
  const calculator = useMemo(
    () => createCalculator({ calendars, overrides, salaries, settings }),
    [calendars, overrides, salaries, settings],
  );
  const today = todayKey();
  const monthKey = currentMonthKey();
  const monthShifts = useMemo(() => shiftsForMonth(shifts, monthKey), [shifts, monthKey]);
  const month = calculator.aggregate(monthShifts);
  const year = Number(monthKey.slice(0, 4));
  const yearShifts = useMemo(() => shiftsForYear(shifts, year), [shifts, year]);
  const yearAgg = calculator.aggregate(yearShifts);
  const prevMonthKey = addMonths(monthKey, -1);
  const prevMonth = calculator.aggregate(shiftsForMonth(shifts, prevMonthKey));
  const salary = calculator.getMonthMeta(monthKey).salary;
  const average = month.hours > 0 ? month.amount / month.hours : 0;
  const delta =
    prevMonth.amount > 0 ? ((month.amount - prevMonth.amount) / prevMonth.amount) * 100 : null;

  const chartData = useMemo(
    () =>
      Array.from({ length: 12 }, (_, index) => {
        const key = `${year}-${String(index + 1).padStart(2, '0')}`;
        const agg = calculator.aggregate(shiftsForMonth(shifts, key));
        const meta = calculator.getMonthMeta(key);
        return { month: key, hours: agg.hours, amount: agg.amount, normHours: meta.normHours };
      }),
    [calculator, shifts, year],
  );

  const recent = useMemo(
    () =>
      [...shifts]
        .sort((a, b) => b.date.localeCompare(a.date))
        .slice(0, 3)
        .map((shift) => calculator.calcShift(shift)),
    [calculator, shifts],
  );

  const weeklyBars = useMemo(() => {
    const weekBuckets = Array.from({ length: 5 }, () => 0);
    for (const calc of monthShifts.map((shift) => calculator.calcShift(shift))) {
      const day = Number(calc.shift.date.slice(8, 10));
      const bucket = Math.min(4, Math.floor((day - 1) / 7));
      weekBuckets[bucket] += calc.overtimeHours;
    }
    return weekBuckets;
  }, [calculator, monthShifts]);
  const weekMax = Math.max(1, ...weeklyBars);

  return (
    <div className="screen dashboard">
      <PageHeader
        eyebrow={`${getGreeting()} · ${formatDateLong(today, false)}`}
        title="Обзор"
        actions={
          <>
            <IconAction icon="plus" label="Добавить смену" onClick={() => onAdd(today)} accent />
            <IconAction icon="settings" label="Настройки" onClick={onSettings} />
          </>
        }
      />

      <section className="hero-card">
        <div className="hero-card__mesh" aria-hidden="true" />
        <div className="hero-card__top">
          <div>
            <span className="hero-card__label">Заработано за переработки</span>
            <span className="hero-card__month">{formatMonthTitle(monthKey)}</span>
          </div>
          <span className="hero-card__salary-chip">
            <Icon name="wallet" size={14} />
            {salary.revision ? money(salary.total) : 'Оклад не задан'}
          </span>
        </div>
        <div className="hero-card__amount">
          {money(month.amount)}
          {delta !== null && (
            <span className={`delta ${delta >= 0 ? 'delta--up' : 'delta--down'}`}>
              <Icon name={delta >= 0 ? 'arrow-up-right' : 'arrow-down-right'} size={13} />
              {Math.abs(delta).toFixed(0)}%
            </span>
          )}
        </div>
        <div className="hero-card__meta">
          <span>
            На руки <b>{money(month.afterTax)}</b>
          </span>
          <span className="dot-separator" />
          <span>
            <b>{formatHours(month.hours)}</b> {hourWord(month.hours)}
          </span>
        </div>
        <div className="hero-card__footer">
          <div className="mini-bars" aria-hidden="true">
            {weeklyBars.map((value, index) => (
              <span key={index}>
                <i style={{ height: `${Math.max((value / weekMax) * 100, 8)}%` }} />
              </span>
            ))}
          </div>
          <button className="hero-card__cta" onClick={() => onAdd(today)}>
            <Icon name="plus" size={17} />
            Добавить смену
          </button>
        </div>
      </section>

      {!salary.revision && (
        <button className="salary-banner" onClick={() => onNavigate('salary')}>
          <span className="salary-banner__icon">
            <Icon name="wallet" size={20} />
          </span>
          <span>
            <strong>Укажите зарплату</strong>
            <small>Без оклада нельзя рассчитать стоимость переработки</small>
          </span>
          <Icon name="chevron-right" size={18} />
        </button>
      )}

      <div className="stat-grid">
        <article className="glass-card stat-card">
          <span className="stat-card__icon stat-card__icon--blue">
            <Icon name="clock" size={18} />
          </span>
          <span className="stat-card__label">Переработка за месяц</span>
          <strong className="stat-card__value">
            {formatHours(month.hours)}
            <small> ч</small>
          </strong>
          <span className="stat-card__caption">{formatMonthTitle(monthKey)}</span>
        </article>
        <article className="glass-card stat-card">
          <span className="stat-card__icon stat-card__icon--purple">
            <Icon name="gift" size={18} />
          </span>
          <span className="stat-card__label">Дополнительных смен</span>
          <strong className="stat-card__value">
            {month.additionalShiftCount}
            <small> {shiftWord(month.additionalShiftCount)}</small>
          </strong>
          <span className="stat-card__caption">выходные и праздники</span>
        </article>
        <article className="glass-card stat-card">
          <span className="stat-card__icon stat-card__icon--green">
            <Icon name="chart" size={18} />
          </span>
          <span className="stat-card__label">Средняя стоимость часа</span>
          <strong className="stat-card__value">{exact(average)}</strong>
          <span className="stat-card__caption">по фактическим часам</span>
        </article>
        <article className="glass-card stat-card">
          <span className="stat-card__icon stat-card__icon--orange">
            <Icon name="calendar" size={18} />
          </span>
          <span className="stat-card__label">Переработок за год</span>
          <strong className="stat-card__value">
            {yearAgg.overtimeShiftCount}
            <small> {shiftWord(yearAgg.overtimeShiftCount)}</small>
          </strong>
          <span className="stat-card__caption">{year} год</span>
        </article>
      </div>

      <article className="glass-card annual-card">
        <div>
          <span className="annual-card__eyebrow">Итого за {year} год</span>
          <strong>{money(yearAgg.amount)}</strong>
          <span className="annual-card__caption">
            {formatHours(yearAgg.hours)} ч переработки · на руки {money(yearAgg.afterTax)}
          </span>
        </div>
        <div className="annual-card__badge">
          <Icon name="sparkles" size={18} />
          <span>{formatMonthShort(monthKey).toUpperCase()}</span>
        </div>
      </article>

      <section className="glass-card chart-card">
        <SectionHeader
          title="Переработки по месяцам"
          subtitle={`${year} год`}
          action={
            <button className="text-button" onClick={() => onNavigate('stats')}>
              Аналитика
              <Icon name="chevron-right" size={14} />
            </button>
          }
        />
        <BarChart data={chartData} metric="hours" currency={settings.currency} />
      </section>

      <section className="recent-section">
        <SectionHeader
          title="Последние смены"
          action={
            <button className="text-button" onClick={() => onNavigate('history')}>
              Все
              <Icon name="chevron-right" size={14} />
            </button>
          }
        />
        {recent.length === 0 ? (
          <div className="glass-card">
            <EmptyState
              compact
              icon="clock"
              title="Пока нет смен"
              message="Нажмите на день в календаре или добавьте смену кнопкой «+»."
              action={
                <button className="button button--primary button--small" onClick={() => onAdd(today)}>
                  Добавить смену
                </button>
              }
            />
          </div>
        ) : (
          <div className="shift-list">
            {recent.map((calc) => (
              <button
                key={calc.shift.id}
                className={`shift-row ${calc.isFullExtra ? 'shift-row--full' : ''}`}
                onClick={() => onEdit(calc.shift)}
              >
                <span className="shift-row__date">
                  <b>{calc.day.day}</b>
                  <small>{formatMonthShort(calc.shift.date)}</small>
                </span>
                <span className="shift-row__main">
                  <strong>
                    {calc.day.isHoliday ? 'Праздник' : calc.day.isWorking ? 'Рабочий день' : 'Выходной'}
                  </strong>
                  <small>
                    {calc.shift.start}–{calc.shift.end}
                    {calc.crossesMidnight ? ' · через полночь' : ''}
                  </small>
                </span>
                <span className="shift-row__value">
                  <strong>{formatHours(calc.overtimeHours)} ч</strong>
                  <small>{money(calc.amount)}</small>
                </span>
                <Icon name="chevron-right" size={17} />
              </button>
            ))}
          </div>
        )}
      </section>

      <button className="week-note glass-card" onClick={() => onNavigate('stats')}>
        <Pill tone="blue" icon="chart">
          Неделя
        </Pill>
        <span>
          Смотрите недельную динамику и сравнение рабочих и сверхурочных часов в аналитике.
        </span>
        <Icon name="chevron-right" size={16} />
      </button>
    </div>
  );
}
