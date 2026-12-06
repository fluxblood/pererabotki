import { useMemo, useState } from 'react';
import { useAppData } from '../context/AppData';
import { createCalculator, shiftsForRange } from '../lib/calc';
import {
  addDays,
  addMonths,
  currentMonthKey,
  endOfMonthKey,
  formatDateShort,
  formatHours,
  formatMonthTitle,
  monthsBetween,
  startOfMonthKey,
  todayKey,
  weekRange,
} from '../lib/dates';
import { useMoney } from '../lib/useMoney';
import { PageHeader, IconAction } from './Header';
import { BarChart, ComparisonChart } from './Charts';
import { Icon } from './Icons';
import { EmptyState, InlineNotice, SegmentedControl, SectionHeader } from './Controls';

type Period = 'month' | 'quarter' | 'half' | 'year' | 'custom';

interface StatsScreenProps {
  onAdd: (date?: string) => void;
  onSettings: () => void;
}

function periodBounds(
  period: Exclude<Period, 'custom'>,
  anchorMonth: string,
): { start: string; end: string; label: string; prevStart: string; prevEnd: string } {
  const [year, month] = anchorMonth.split('-').map(Number);
  if (period === 'month') {
    return {
      start: startOfMonthKey(anchorMonth),
      end: endOfMonthKey(anchorMonth),
      label: formatMonthTitle(anchorMonth),
      prevStart: startOfMonthKey(addMonths(anchorMonth, -1)),
      prevEnd: endOfMonthKey(addMonths(anchorMonth, -1)),
    };
  }
  if (period === 'quarter') {
    const quarter = Math.floor((month - 1) / 3);
    const startMonth = `${year}-${String(quarter * 3 + 1).padStart(2, '0')}`;
    const endMonth = `${year}-${String(quarter * 3 + 3).padStart(2, '0')}`;
    const prevStartMonth = addMonths(startMonth, -3);
    const prevEndMonth = addMonths(endMonth, -3);
    return {
      start: startOfMonthKey(startMonth),
      end: endOfMonthKey(endMonth),
      label: `${['I', 'II', 'III', 'IV'][quarter]} квартал ${year}`,
      prevStart: startOfMonthKey(prevStartMonth),
      prevEnd: endOfMonthKey(prevEndMonth),
    };
  }
  if (period === 'half') {
    const half = month <= 6 ? 0 : 1;
    const startMonth = `${year}-${half === 0 ? '01' : '07'}`;
    const endMonth = `${year}-${half === 0 ? '06' : '12'}`;
    const prevStartMonth = addMonths(startMonth, -6);
    const prevEndMonth = addMonths(endMonth, -6);
    return {
      start: startOfMonthKey(startMonth),
      end: endOfMonthKey(endMonth),
      label: `${half === 0 ? 'I' : 'II'} полугодие ${year}`,
      prevStart: startOfMonthKey(prevStartMonth),
      prevEnd: endOfMonthKey(prevEndMonth),
    };
  }
  return {
    start: `${year}-01-01`,
    end: `${year}-12-31`,
    label: `${year} год`,
    prevStart: `${year - 1}-01-01`,
    prevEnd: `${year - 1}-12-31`,
  };
}

export function StatsScreen({ onAdd, onSettings }: StatsScreenProps) {
  const { shifts, salaries, calendars, overrides, settings } = useAppData();
  const { money, exact } = useMoney();
  const [period, setPeriod] = useState<Period>('year');
  const [anchorMonth, setAnchorMonth] = useState(currentMonthKey());
  const [customStart, setCustomStart] = useState(`${new Date().getFullYear()}-01-01`);
  const [customEnd, setCustomEnd] = useState(todayKey());

  const calculator = useMemo(
    () => createCalculator({ calendars, overrides, salaries, settings }),
    [calendars, overrides, salaries, settings],
  );

  const customInvalid = period === 'custom' && (!customStart || !customEnd || customStart > customEnd);
  const bounds = useMemo(() => {
    if (period === 'custom') {
      return {
        start: customStart || todayKey(),
        end: customEnd || todayKey(),
        label: customInvalid
          ? 'Проверьте период'
          : `${formatDateShort(customStart)} — ${formatDateShort(customEnd)}`,
        prevStart: '',
        prevEnd: '',
      };
    }
    return periodBounds(period, anchorMonth);
  }, [period, anchorMonth, customStart, customEnd, customInvalid]);

  const periodShifts = useMemo(
    () => (customInvalid ? [] : shiftsForRange(shifts, bounds.start, bounds.end)),
    [bounds.end, bounds.start, customInvalid, shifts],
  );
  const aggregate = calculator.aggregate(periodShifts);
  const average = aggregate.hours > 0 ? aggregate.amount / aggregate.hours : 0;
  const previousAggregate = useMemo(() => {
    if (!bounds.prevStart || !bounds.prevEnd) return null;
    return calculator.aggregate(shiftsForRange(shifts, bounds.prevStart, bounds.prevEnd));
  }, [bounds.prevEnd, bounds.prevStart, calculator, shifts]);
  const delta =
    previousAggregate && previousAggregate.amount > 0
      ? ((aggregate.amount - previousAggregate.amount) / previousAggregate.amount) * 100
      : null;

  const monthKeys = useMemo(() => {
    if (customInvalid) return [];
    const start = bounds.start.slice(0, 7);
    const end = bounds.end.slice(0, 7);
    return monthsBetween(start, end);
  }, [bounds.end, bounds.start, customInvalid]);

  const monthlyData = useMemo(
    () =>
      monthKeys.map((month) => {
        const monthShifts = periodShifts.filter((shift) => shift.date.startsWith(month));
        const agg = calculator.aggregate(monthShifts);
        return {
          month,
          hours: agg.hours,
          amount: agg.amount,
          normHours: calculator.getMonthMeta(month).normHours,
        };
      }),
    [calculator, monthKeys, periodShifts],
  );

  const busiest = useMemo(() => {
    const candidates = monthlyData.filter((item) => item.hours > 0);
    if (candidates.length === 0) return null;
    return candidates.reduce((best, item) => (item.hours > best.hours ? item : best), candidates[0]);
  }, [monthlyData]);

  const week = weekRange(todayKey());
  const weekAgg = useMemo(
    () => calculator.aggregate(shiftsForRange(shifts, week.start, week.end)),
    [calculator, shifts, week.end, week.start],
  );

  const changePeriod = (direction: number) => {
    const step = period === 'month' ? 1 : period === 'quarter' ? 3 : period === 'half' ? 6 : 12;
    setAnchorMonth((current) => addMonths(current, direction * step));
  };

  const customDuration = useMemo(() => {
    if (customInvalid) return 0;
    let count = 0;
    let cursor = customStart;
    while (cursor <= customEnd && count < 1000) {
      count += 1;
      cursor = addDays(cursor, 1);
    }
    return count;
  }, [customEnd, customInvalid, customStart]);

  const prevPeriodLabel = useMemo(() => {
    if (period === 'month') return formatMonthTitle(addMonths(anchorMonth, -1));
    if (period === 'quarter') return 'предыдущий квартал';
    if (period === 'half') return 'предыдущее полугодие';
    if (period === 'year') return 'прошлый год';
    return 'предыдущий период';
  }, [anchorMonth, period]);

  return (
    <div className="screen stats-screen">
      <PageHeader
        eyebrow="Аналитика переработок"
        title="Статистика"
        actions={
          <>
            <IconAction icon="plus" label="Добавить смену" onClick={() => onAdd(todayKey())} accent />
            <IconAction icon="settings" label="Настройки" onClick={onSettings} />
          </>
        }
      />

      <section className="glass-card period-card">
        <SegmentedControl
          ariaLabel="Период статистики"
          value={period}
          onChange={setPeriod}
          options={[
            { value: 'month', label: 'Месяц' },
            { value: 'quarter', label: 'Квартал' },
            { value: 'half', label: '6 мес.' },
            { value: 'year', label: 'Год' },
            { value: 'custom', label: 'Период' },
          ]}
        />
        {period === 'custom' ? (
          <div className="custom-period">
            <label>
              <span>С</span>
              <input
                type="date"
                className="input input--date"
                value={customStart}
                onChange={(event) => setCustomStart(event.target.value)}
              />
            </label>
            <label>
              <span>По</span>
              <input
                type="date"
                className="input input--date"
                value={customEnd}
                onChange={(event) => setCustomEnd(event.target.value)}
              />
            </label>
          </div>
        ) : (
          <div className="period-nav">
            <button
              className="icon-button icon-button--soft"
              onClick={() => changePeriod(-1)}
              aria-label="Предыдущий период"
            >
              <Icon name="chevron-left" size={20} />
            </button>
            <div>
              <strong>{bounds.label}</strong>
              <span>
                {period === 'year'
                  ? 'январь — декабрь'
                  : period === 'half'
                    ? 'шесть месяцев'
                    : period === 'quarter'
                      ? 'три месяца'
                      : 'один месяц'}
              </span>
            </div>
            <button
              className="icon-button icon-button--soft"
              onClick={() => changePeriod(1)}
              aria-label="Следующий период"
            >
              <Icon name="chevron-right" size={20} />
            </button>
          </div>
        )}
        {customInvalid && (
          <InlineNotice tone="error" icon="alert">
            Дата начала должна быть раньше даты окончания.
          </InlineNotice>
        )}
      </section>

      <section className="glass-card analytics-hero">
        <div className="analytics-hero__top">
          <span>Заработано за период</span>
          {delta !== null && (
            <span className={`delta ${delta >= 0 ? 'delta--up' : 'delta--down'}`}>
              <Icon name={delta >= 0 ? 'arrow-up-right' : 'arrow-down-right'} size={13} />
              {Math.abs(delta).toFixed(0)}% · {prevPeriodLabel}
            </span>
          )}
        </div>
        <strong className="analytics-hero__amount">{money(aggregate.amount)}</strong>
        <div className="analytics-hero__split">
          <div>
            <span>Переработка</span>
            <b>{formatHours(aggregate.hours)} ч</b>
          </div>
          <div>
            <span>После НДФЛ</span>
            <b>{money(aggregate.afterTax)}</b>
          </div>
          <div>
            <span>Средний час</span>
            <b>{exact(average)}</b>
          </div>
        </div>
      </section>

      <div className="stat-grid stat-grid--compact">
        <article className="glass-card stat-card">
          <span className="stat-card__icon stat-card__icon--blue"><Icon name="clock" size={18} /></span>
          <span className="stat-card__label">Переработок</span>
          <strong className="stat-card__value">
            {aggregate.overtimeShiftCount}
            <small> смен</small>
          </strong>
          <span className="stat-card__caption">за выбранный период</span>
        </article>
        <article className="glass-card stat-card">
          <span className="stat-card__icon stat-card__icon--purple"><Icon name="gift" size={18} /></span>
          <span className="stat-card__label">Дополнительных дней</span>
          <strong className="stat-card__value">
            {aggregate.additionalShiftCount}
            <small> дн.</small>
          </strong>
          <span className="stat-card__caption">выходные и праздники</span>
        </article>
        <article className="glass-card stat-card">
          <span className="stat-card__icon stat-card__icon--orange"><Icon name="sparkles" size={18} /></span>
          <span className="stat-card__label">Самый загруженный</span>
          <strong className="stat-card__value stat-card__value--small">
            {busiest ? formatMonthTitle(busiest.month).split(' ')[0] : '—'}
          </strong>
          <span className="stat-card__caption">
            {busiest ? `${formatHours(busiest.hours)} ч · ${money(busiest.amount)}` : 'нет данных'}
          </span>
        </article>
        <article className="glass-card stat-card">
          <span className="stat-card__icon stat-card__icon--green"><Icon name="calendar" size={18} /></span>
          <span className="stat-card__label">Средняя стоимость часа</span>
          <strong className="stat-card__value">{exact(average)}</strong>
          <span className="stat-card__caption">фактическая</span>
        </article>
      </div>

      <section className="glass-card week-card">
        <div className="week-card__head">
          <span className="week-card__icon"><Icon name="calendar" size={18} /></span>
          <div>
            <span>Текущая неделя</span>
            <strong>{formatDateShort(week.start)} — {formatDateShort(week.end)}</strong>
          </div>
        </div>
        <div className="week-card__metrics">
          <div><span>Часы</span><b>{formatHours(weekAgg.hours)} ч</b></div>
          <div><span>Смен</span><b>{weekAgg.overtimeShiftCount}</b></div>
          <div><span>Сумма</span><b>{money(weekAgg.amount)}</b></div>
        </div>
      </section>

      {periodShifts.length === 0 && !customInvalid ? (
        <div className="glass-card">
          <EmptyState
            icon="chart"
            title="За этот период данных нет"
            message="Добавьте смену или выберите другой период. Статистика пересчитывается автоматически."
            action={
              <button className="button button--primary button--small" onClick={() => onAdd(bounds.start)}>
                Добавить смену
              </button>
            }
          />
        </div>
      ) : (
        <>
          <section className="glass-card chart-card">
            <SectionHeader
              title="Часы переработки"
              subtitle="Сравнение переработок по месяцам"
              action={<span className="chart-total">{formatHours(aggregate.hours)} ч</span>}
            />
            <BarChart data={monthlyData} metric="hours" currency={settings.currency} />
          </section>

          <section className="glass-card chart-card">
            <SectionHeader
              title="Заработок по месяцам"
              subtitle={bounds.label}
              action={<span className="chart-total">{money(aggregate.amount)}</span>}
            />
            <BarChart data={monthlyData} metric="amount" currency={settings.currency} />
          </section>

          <section className="glass-card chart-card">
            <SectionHeader
              title="Рабочие и дополнительные часы"
              subtitle="Норматив по производственному календарю"
            />
            <ComparisonChart data={monthlyData} />
          </section>
        </>
      )}

      <div className="stats-footer-note">
        <Icon name="info" size={16} />
        <span>
          {period === 'custom'
            ? `Произвольный период: ${customDuration} дн.`
            : 'Все суммы рассчитаны по зарплате, действовавшей в соответствующем месяце.'}
        </span>
      </div>
    </div>
  );
}
