import { useMemo, useState } from 'react';
import { useAppData } from '../context/AppData';
import type { Shift, ShiftCalculation } from '../types';
import { createCalculator } from '../lib/calc';
import {
  formatDateShort,
  formatDateLong,
  formatHours,
  formatMonthTitle,
  formatTimeRange,
  isoWeekday,
  WEEKDAYS_LONG,
  WEEKDAYS_SHORT,
} from '../lib/dates';
import { useMoney } from '../lib/useMoney';
import { buildReportRows, exportCsv, exportPdf, exportXlsx, reportMetaForPeriod } from '../lib/exports';
import { PageHeader, IconAction } from './Header';
import { Icon } from './Icons';
import { EmptyState, InlineNotice, Pill, SectionHeader } from './Controls';
import { useToast } from './Toast';

type TypeFilter = 'all' | 'workday' | 'weekend' | 'holiday' | 'full';

interface HistoryScreenProps {
  onAdd: (date?: string) => void;
  onEdit: (shift: Shift) => void;
  onSettings: () => void;
}

export function HistoryScreen({ onAdd, onEdit, onSettings }: HistoryScreenProps) {
  const { shifts, salaries, calendars, overrides, settings } = useAppData();
  const { money } = useMoney();
  const { showToast } = useToast();
  const [query, setQuery] = useState('');
  const [typeFilter, setTypeFilter] = useState<TypeFilter>('all');
  const [dateStart, setDateStart] = useState('');
  const [dateEnd, setDateEnd] = useState('');
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [exporting, setExporting] = useState<'csv' | 'xlsx' | 'pdf' | null>(null);

  const calculator = useMemo(
    () => createCalculator({ calendars, overrides, salaries, settings }),
    [calendars, overrides, salaries, settings],
  );

  const rangeInvalid = Boolean(dateStart && dateEnd && dateStart > dateEnd);

  const calculations = useMemo(() => {
    const search = query.trim().toLowerCase();
    return shifts
      .map((shift) => calculator.calcShift(shift))
      .filter((calc) => {
        if (rangeInvalid) return false;
        if (dateStart && calc.shift.date < dateStart) return false;
        if (dateEnd && calc.shift.date > dateEnd) return false;
        if (typeFilter === 'workday' && !calc.day.isWorking) return false;
        if (typeFilter === 'weekend' && calc.day.kind !== 'weekend') return false;
        if (typeFilter === 'holiday' && !calc.day.isHoliday) return false;
        if (typeFilter === 'full' && !calc.isFullExtra) return false;
        if (search) {
          const haystack = [
            calc.shift.comment,
            calc.shift.date,
            formatDateShort(calc.shift.date),
            WEEKDAYS_LONG[isoWeekday(calc.shift.date) - 1],
            calc.day.label,
            calc.shift.start,
            calc.shift.end,
          ]
            .join(' ')
            .toLowerCase();
          if (!haystack.includes(search)) return false;
        }
        return true;
      })
      .sort((a, b) => b.shift.date.localeCompare(a.shift.date));
  }, [calculator, dateEnd, dateStart, query, rangeInvalid, shifts, typeFilter]);

  const aggregate = calculator.aggregate(calculations.map((calc) => calc.shift));
  const groups = useMemo(() => {
    const map = new Map<string, ShiftCalculation[]>();
    for (const calc of calculations) {
      const key = calc.shift.date.slice(0, 7);
      const group = map.get(key) ?? [];
      group.push(calc);
      map.set(key, group);
    }
    return [...map.entries()];
  }, [calculations]);

  const hasFilters =
    Boolean(query) || typeFilter !== 'all' || Boolean(dateStart) || Boolean(dateEnd);

  const resetFilters = () => {
    setQuery('');
    setTypeFilter('all');
    setDateStart('');
    setDateEnd('');
  };

  const makeMeta = () => {
    const sorted = [...calculations].sort((a, b) => a.shift.date.localeCompare(b.shift.date));
    const start = dateStart || sorted[0]?.shift.date || '';
    const end = dateEnd || sorted[sorted.length - 1]?.shift.date || start;
    const label =
      hasFilters
        ? `${start ? formatDateShort(start) : 'Начало'} — ${end ? formatDateShort(end) : 'сегодня'} · ${
            calculations.length
          } смен`
        : 'Все смены';
    return reportMetaForPeriod(start, end || start, label, settings.currency, settings.taxRate);
  };

  const runExport = async (format: 'csv' | 'xlsx' | 'pdf') => {
    if (calculations.length === 0) return;
    setExporting(format);
    try {
      const rows = buildReportRows(calculations);
      const meta = makeMeta();
      if (format === 'csv') exportCsv(rows, meta);
      if (format === 'xlsx') await exportXlsx(rows, meta);
      if (format === 'pdf') await exportPdf(rows, meta);
      showToast(format === 'pdf' ? 'PDF-отчёт сформирован' : 'Файл сформирован');
    } catch (error) {
      console.error(error);
      showToast(
        error instanceof Error ? error.message : 'Не удалось сформировать файл',
        'error',
      );
    } finally {
      setExporting(null);
    }
  };

  return (
    <div className="screen history-screen">
      <PageHeader
        eyebrow={`${shifts.length} смен в истории`}
        title="История"
        actions={
          <>
            <IconAction icon="plus" label="Добавить смену" onClick={() => onAdd()} accent />
            <IconAction icon="settings" label="Настройки" onClick={onSettings} />
          </>
        }
      />

      <section className="glass-card history-summary">
        <div>
          <span>Найдено смен</span>
          <strong>{calculations.length}</strong>
        </div>
        <div>
          <span>Часов</span>
          <strong>{formatHours(aggregate.hours)} ч</strong>
        </div>
        <div>
          <span>Сумма</span>
          <strong>{money(aggregate.amount)}</strong>
        </div>
        <div>
          <span>На руки</span>
          <strong>{money(aggregate.afterTax)}</strong>
        </div>
      </section>

      <section className="glass-card filters-card">
        <div className="search-field">
          <Icon name="history" size={18} />
          <input
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Поиск по комментарию или дате"
            inputMode="search"
            aria-label="Поиск смен"
          />
          {query && (
            <button className="search-field__clear" onClick={() => setQuery('')} aria-label="Очистить поиск">
              <Icon name="close" size={15} />
            </button>
          )}
        </div>
        <div className="filter-row">
          <div className="filter-chips">
            {(
              [
                ['all', 'Все'],
                ['workday', 'Рабочие'],
                ['weekend', 'Выходные'],
                ['holiday', 'Праздники'],
                ['full', 'Полные'],
              ] as [TypeFilter, string][]
            ).map(([value, label]) => (
              <button
                key={value}
                className={`filter-chip ${typeFilter === value ? 'is-active' : ''}`}
                onClick={() => setTypeFilter(value)}
              >
                {label}
              </button>
            ))}
          </div>
          <button
            className={`filter-toggle ${filtersOpen || dateStart || dateEnd ? 'is-active' : ''}`}
            onClick={() => setFiltersOpen((open) => !open)}
            aria-label="Фильтр по датам"
          >
            <Icon name="calendar" size={18} />
            <span>Даты</span>
          </button>
        </div>
        {filtersOpen && (
          <div className="date-filters">
            <label>
              <span>С даты</span>
              <input
                className="input"
                type="date"
                value={dateStart}
                onChange={(event) => setDateStart(event.target.value)}
              />
            </label>
            <label>
              <span>По дату</span>
              <input
                className="input"
                type="date"
                value={dateEnd}
                onChange={(event) => setDateEnd(event.target.value)}
              />
            </label>
          </div>
        )}
        {rangeInvalid && (
          <InlineNotice tone="error" icon="alert">
            Начальная дата не может быть позже конечной.
          </InlineNotice>
        )}
        {hasFilters && (
          <button className="link-button filters-reset" onClick={resetFilters}>
            Сбросить фильтры
          </button>
        )}
      </section>

      <section className="export-card glass-card">
        <SectionHeader
          title="Экспорт отчёта"
          subtitle={
            calculations.length > 0
              ? `Будет выгружено ${calculations.length} смен`
              : 'Сначала добавьте смены'
          }
        />
        <div className="export-buttons">
          <button
            className="export-button"
            onClick={() => runExport('xlsx')}
            disabled={exporting !== null || calculations.length === 0}
          >
            <span className="export-button__icon export-button__icon--xlsx"><Icon name="file" size={20} /></span>
            <span>
              <strong>{exporting === 'xlsx' ? 'Готовим…' : 'Excel'}</strong>
              <small>XLSX</small>
            </span>
          </button>
          <button
            className="export-button"
            onClick={() => runExport('csv')}
            disabled={exporting !== null || calculations.length === 0}
          >
            <span className="export-button__icon export-button__icon--csv"><Icon name="download" size={20} /></span>
            <span>
              <strong>{exporting === 'csv' ? 'Готовим…' : 'CSV'}</strong>
              <small>для таблиц</small>
            </span>
          </button>
          <button
            className="export-button"
            onClick={() => runExport('pdf')}
            disabled={exporting !== null || calculations.length === 0}
          >
            <span className="export-button__icon export-button__icon--pdf"><Icon name="file" size={20} /></span>
            <span>
              <strong>{exporting === 'pdf' ? 'Готовим…' : 'PDF'}</strong>
              <small>отчёт</small>
            </span>
          </button>
        </div>
        <p className="export-note">
          В отчёт входят дата, время, часы переработки, ставка, сумма до и после НДФЛ.
        </p>
      </section>

      {calculations.length === 0 ? (
        <div className="glass-card">
          <EmptyState
            icon="history"
            title={hasFilters ? 'Ничего не найдено' : 'История пока пуста'}
            message={
              hasFilters
                ? 'Измените фильтры или поисковый запрос.'
                : 'Добавьте первую смену — она появится здесь и в календаре.'
            }
            action={
              hasFilters ? (
                <button className="button button--glass button--small" onClick={resetFilters}>
                  Сбросить фильтры
                </button>
              ) : (
                <button className="button button--primary button--small" onClick={() => onAdd()}>
                  Добавить смену
                </button>
              )
            }
          />
        </div>
      ) : (
        <div className="history-groups">
          {groups.map(([month, items]) => {
            const groupAgg = calculator.aggregate(items.map((item) => item.shift));
            return (
              <section key={month} className="history-group">
                <div className="history-group__head">
                  <h2>{formatMonthTitle(month)}</h2>
                  <span>
                    {formatHours(groupAgg.hours)} ч · {money(groupAgg.amount)}
                  </span>
                </div>
                <div className="shift-list glass-card shift-list--flat">
                  {items.map((calc) => (
                    <button key={calc.shift.id} className="history-row" onClick={() => onEdit(calc.shift)}>
                      <span className={`history-row__date history-row__date--${calc.day.kind}`}>
                        <b>{calc.day.day}</b>
                        <small>{WEEKDAYS_SHORT[isoWeekday(calc.shift.date) - 1]}</small>
                      </span>
                      <span className="history-row__main">
                        <span className="history-row__title">
                          <strong>{formatTimeRange(calc.shift.start, calc.shift.end)}</strong>
                          {calc.crossesMidnight && <Pill tone="purple">ночь</Pill>}
                          {calc.isManualOvertime && <Pill tone="orange">ручная</Pill>}
                          {calc.isFullExtra && <Pill tone="purple">полная</Pill>}
                        </span>
                        <small>
                          {formatDateLong(calc.shift.date, true).split(',')[1]?.trim()}
                          {calc.shift.breakMinutes > 0 ? ` · перерыв ${calc.shift.breakMinutes} мин` : ''}
                          {calc.shift.comment ? ` · ${calc.shift.comment}` : ''}
                        </small>
                      </span>
                      <span className="history-row__value">
                        <strong>{formatHours(calc.overtimeHours)} ч</strong>
                        <small>{money(calc.amount)}</small>
                      </span>
                      <Icon name="chevron-right" size={16} />
                    </button>
                  ))}
                </div>
              </section>
            );
          })}
        </div>
      )}
    </div>
  );
}
