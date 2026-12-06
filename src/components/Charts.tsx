import { useEffect, useMemo, useState } from 'react';
import { formatHours, formatMonthShort, formatMonthTitle } from '../lib/dates';
import { formatMoneyCompact } from '../lib/money';
import type { CurrencyCode } from '../types';

export interface ChartDatum {
  month: string;
  hours: number;
  amount: number;
  normHours?: number;
}

interface BarChartProps {
  data: ChartDatum[];
  metric: 'hours' | 'amount';
  currency: CurrencyCode;
  emptyLabel?: string;
  selectedMonth?: string;
  onSelectMonth?: (month: string) => void;
}

export function BarChart({
  data,
  metric,
  currency,
  emptyLabel = 'Добавьте смены — график построится автоматически',
  selectedMonth,
  onSelectMonth,
}: BarChartProps) {
  const initial = useMemo(() => {
    const current = data.find((item) => item[metric] > 0);
    return selectedMonth ?? current?.month ?? data[data.length - 1]?.month ?? '';
  }, [data, metric, selectedMonth]);
  const [internalSelected, setInternalSelected] = useState(initial);

  useEffect(() => {
    if (selectedMonth) {
      setInternalSelected(selectedMonth);
      return;
    }
    setInternalSelected((previous) => {
      if (data.some((item) => item.month === previous)) return previous;
      const current = data.find((item) => item[metric] > 0);
      return current?.month ?? data[data.length - 1]?.month ?? '';
    });
  }, [data, metric, selectedMonth]);

  const selectedKey = selectedMonth ?? internalSelected;
  const selected = data.find((item) => item.month === selectedKey) ?? data[0];
  const max = Math.max(1, ...data.map((item) => item[metric]));
  const hasData = data.some((item) => item[metric] > 0);

  const formatValue = (value: number) =>
    metric === 'hours' ? `${formatHours(value)} ч` : formatMoneyCompact(value, currency);

  const select = (month: string) => {
    setInternalSelected(month);
    onSelectMonth?.(month);
  };

  return (
    <div className={`bar-chart bar-chart--${metric}`}>
      <div className="bar-chart__head">
        <div className="bar-chart__legend">
          <span className={`legend-dot legend-dot--${metric}`} />
          {metric === 'hours' ? 'Часы переработки' : 'Заработок'}
        </div>
        {selected && (
          <div className="bar-chart__selected">
            <span>{formatMonthTitle(selected.month)}</span>
            <strong>{formatValue(selected[metric])}</strong>
          </div>
        )}
      </div>
      <div className="bar-chart__plot" style={{ '--grid-max': `${max}` } as React.CSSProperties}>
        <div className="bar-chart__grid" aria-hidden="true">
          <span />
          <span />
          <span />
        </div>
        <div className="bar-chart__bars" role="group" aria-label="График по месяцам">
          {data.map((item) => {
            const value = item[metric];
            const ratio = value / max;
            return (
              <button
                type="button"
                key={item.month}
                className={`bar-chart__bar ${selected?.month === item.month ? 'is-selected' : ''} ${value > 0 ? 'has-value' : ''}`}
                onClick={() => select(item.month)}
                aria-label={`${formatMonthTitle(item.month)}: ${formatValue(value)}`}
                title={`${formatMonthTitle(item.month)} — ${formatValue(value)}`}
              >
                <span className="bar-chart__value">{value > 0 ? formatValue(value) : ''}</span>
                <span
                  className="bar-chart__fill"
                  style={{ height: value > 0 ? `${Math.max(ratio * 100, 5)}%` : '2px' }}
                />
                <span className="bar-chart__label">{formatMonthShort(item.month)}</span>
              </button>
            );
          })}
        </div>
      </div>
      {!hasData && <p className="chart-empty">{emptyLabel}</p>}
    </div>
  );
}

interface ComparisonChartProps {
  data: ChartDatum[];
}

export function ComparisonChart({ data }: ComparisonChartProps) {
  const hasData = data.some((item) => (item.hours ?? 0) > 0);
  const max = Math.max(1, ...data.map((item) => (item.normHours ?? 0) + item.hours));
  return (
    <div className="comparison-chart">
      <div className="comparison-chart__legend">
        <span>
          <i className="legend-dot legend-dot--norm" /> Рабочие часы
        </span>
        <span>
          <i className="legend-dot legend-dot--hours" /> Переработка
        </span>
      </div>
      <div className="comparison-chart__rows">
        {data.map((item) => {
          const norm = item.normHours ?? 0;
          return (
            <div className="comparison-row" key={item.month}>
              <span className="comparison-row__month">{formatMonthShort(item.month)}</span>
              <div className="comparison-row__track" aria-hidden="true">
                <span
                  className="comparison-row__norm"
                  style={{ width: `${(norm / max) * 100}%` }}
                />
                <span
                  className="comparison-row__overtime"
                  style={{ width: `${(item.hours / max) * 100}%` }}
                />
              </div>
              <span className="comparison-row__value">
                {formatHours(item.hours)}
                <small> ч</small>
              </span>
            </div>
          );
        })}
      </div>
      {!hasData && <p className="chart-empty">За выбранный период переработок нет</p>}
      <p className="chart-footnote">
        Рабочие часы рассчитаны по производственному календарю: рабочие дни × 8 ч минус
        сокращённые предпраздничные часы.
      </p>
    </div>
  );
}
