import { useEffect, useMemo, useState } from 'react';
import { useAppData } from '../context/AppData';
import type { DayOverrideType, Shift, ShiftCalculation } from '../types';
import {
  addDays,
  clamp,
  formatDateLong,
  formatHours,
  formatNumber,
  parseTime,
  timeToMinutes,
} from '../lib/dates';
import { createCalculator } from '../lib/calc';
import { getStandardScheduleLabel } from '../lib/calendar';
import { useMoney } from '../lib/useMoney';
import { Sheet, ConfirmDialog } from './Sheet';
import { Field, InlineNotice, Pill, Toggle } from './Controls';
import { Icon } from './Icons';
import { useToast } from './Toast';

interface ShiftEditorProps {
  open: boolean;
  date: string;
  shiftId?: string | null;
  onClose: () => void;
}

function defaultTimes(date: string): { start: string; end: string; breakMinutes: number } {
  const weekday = new Date(Number(date.slice(0, 4)), Number(date.slice(5, 7)) - 1, Number(date.slice(8, 10))).getDay();
  if (weekday === 0 || weekday === 6) return { start: '09:00', end: '17:00', breakMinutes: 0 };
  if (weekday === 5) return { start: '08:00', end: '16:00', breakMinutes: 0 };
  return { start: '08:00', end: '17:00', breakMinutes: 0 };
}

function parseOptionalNumber(value: string): number | null {
  if (value.trim() === '') return null;
  const normalized = value.replace(',', '.').replace(/\s/g, '');
  const parsed = Number(normalized);
  return Number.isFinite(parsed) ? parsed : null;
}

export function ShiftEditor({ open, date: initialDate, shiftId, onClose }: ShiftEditorProps) {
  const { shifts, calendars, overrides, salaries, settings, saveShift, deleteShift, saveCalendarOverride, resetCalendarOverride } =
    useAppData();
  const { money, exact, symbol } = useMoney();
  const { showToast } = useToast();
  const initialShift = useMemo(
    () => shifts.find((item) => item.id === shiftId) ?? null,
    [shifts, shiftId],
  );

  const [date, setDate] = useState(initialDate);
  const [start, setStart] = useState('08:00');
  const [end, setEnd] = useState('17:00');
  const [breakMinutes, setBreakMinutes] = useState(0);
  const [comment, setComment] = useState('');
  const [fullExtra, setFullExtra] = useState(false);
  const [manualOvertimeInput, setManualOvertimeInput] = useState('');
  const [manualAmountInput, setManualAmountInput] = useState('');
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const [deletingOpen, setDeletingOpen] = useState(false);
  const [overrideType, setOverrideType] = useState<'auto' | DayOverrideType>('auto');
  const [overrideShortened, setOverrideShortened] = useState(false);
  const [overrideNote, setOverrideNote] = useState('');
  const [overrideSaving, setOverrideSaving] = useState(false);

  const calculator = useMemo(
    () => createCalculator({ calendars, overrides, salaries, settings }),
    [calendars, overrides, salaries, settings],
  );

  useEffect(() => {
    if (!open) return;
    const source = initialShift;
    setDate(source?.date ?? initialDate);
    if (source) {
      setStart(source.start);
      setEnd(source.end);
      setBreakMinutes(source.breakMinutes);
      setComment(source.comment);
      setFullExtra(source.fullExtra);
      setManualOvertimeInput(
        source.manualOvertimeHours === null ? '' : String(source.manualOvertimeHours).replace('.', ','),
      );
      setManualAmountInput(
        source.manualAmount === null ? '' : String(source.manualAmount).replace('.', ','),
      );
    } else {
      const defaults = defaultTimes(initialDate);
      setStart(defaults.start);
      setEnd(defaults.end);
      setBreakMinutes(defaults.breakMinutes);
      setComment('');
      setFullExtra(false);
      setManualOvertimeInput('');
      setManualAmountInput('');
    }
    setError('');
    setDeletingOpen(false);
    const existingOverride = overrides.find((item) => item.date === (source?.date ?? initialDate));
    setOverrideType(existingOverride?.type ?? 'auto');
    setOverrideShortened(existingOverride?.shortened ?? false);
    setOverrideNote(existingOverride?.note ?? '');
    // Only reset the form when the sheet opens or navigates to another shift.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, initialDate, shiftId]);

  const day = calculator.getDay(date);
  const monthMeta = calculator.getMonthMeta(date.slice(0, 7));
  const manualOvertimeHours = parseOptionalNumber(manualOvertimeInput);
  const manualAmount = parseOptionalNumber(manualAmountInput);

  const previewShift: Shift = {
    id: initialShift?.id ?? 'preview',
    date,
    start,
    end,
    breakMinutes: clamp(Math.round(breakMinutes), 0, 23 * 60 + 59),
    comment,
    fullExtra,
    manualOvertimeHours,
    manualAmount,
    createdAt: '',
    updatedAt: '',
  };
  const calc: ShiftCalculation = calculator.calcShift(previewShift);
  const crossesMidnight =
    parseTime(start) && parseTime(end) ? timeToMinutes(end) < timeToMinutes(start) : false;
  const fullDayLabel = `${formatHours(settings.fullDayHours)} ч`;
  const dayOverride = overrides.find((item) => item.date === date) ?? null;

  const onDateChange = (nextDate: string) => {
    if (!nextDate) return;
    setDate(nextDate);
    setError('');
    const nextOverride = overrides.find((item) => item.date === nextDate);
    setOverrideType(nextOverride?.type ?? 'auto');
    setOverrideShortened(nextOverride?.shortened ?? false);
    setOverrideNote(nextOverride?.note ?? '');
    if (!initialShift) {
      const defaults = defaultTimes(nextDate);
      setStart(defaults.start);
      setEnd(defaults.end);
    }
  };

  const submit = async () => {
    setError('');
    if (!date) {
      setError('Выберите дату');
      return;
    }
    if (!parseTime(start) || !parseTime(end)) {
      setError('Укажите корректное время начала и окончания');
      return;
    }
    if (start === end) {
      setError('Время начала и окончания не должно совпадать');
      return;
    }
    if (!Number.isFinite(breakMinutes) || breakMinutes < 0) {
      setError('Перерыв не может быть отрицательным');
      return;
    }
    if (manualOvertimeHours !== null && (manualOvertimeHours < 0 || manualOvertimeHours > 24)) {
      setError('Ручная переработка должна быть от 0 до 24 часов');
      return;
    }
    if (manualAmount !== null && manualAmount < 0) {
      setError('Сумма не может быть отрицательной');
      return;
    }
    const startMinutes = timeToMinutes(start);
    let endMinutes = timeToMinutes(end);
    if (endMinutes < startMinutes) endMinutes += 1440;
    if (breakMinutes >= endMinutes - startMinutes) {
      setError('Перерыв должен быть меньше продолжительности смены');
      return;
    }
    setSaving(true);
    try {
      await saveShift({
        id: initialShift?.id,
        date,
        start,
        end,
        breakMinutes,
        comment,
        // Non-working days are made full shifts by the calendar itself. Do not
        // persist an implicit flag: if the day is later corrected to a working
        // day, the shift must be recalculated using the normal schedule.
        fullExtra,
        manualOvertimeHours,
        manualAmount,
      });
      showToast(initialShift ? 'Смена обновлена' : 'Смена добавлена');
      onClose();
    } catch (saveError) {
      setError(saveError instanceof Error ? saveError.message : 'Не удалось сохранить смену');
    } finally {
      setSaving(false);
    }
  };

  const confirmDelete = async () => {
    if (!initialShift) return;
    setSaving(true);
    try {
      await deleteShift(initialShift.id);
      showToast('Смена удалена');
      setDeletingOpen(false);
      onClose();
    } catch (deleteError) {
      showToast(
        deleteError instanceof Error ? deleteError.message : 'Не удалось удалить смену',
        'error',
      );
    } finally {
      setSaving(false);
    }
  };

  const applyCalendarOverride = async () => {
    setOverrideSaving(true);
    try {
      if (overrideType === 'auto') {
        if (dayOverride) await resetCalendarOverride(date);
        showToast('Корректировка календаря сброшена', 'info');
      } else {
        await saveCalendarOverride({
          date,
          type: overrideType,
          shortened: overrideType === 'workday' ? overrideShortened : false,
          note: overrideNote,
          updatedAt: new Date().toISOString(),
        });
        showToast('Тип дня сохранён в календаре');
      }
    } catch (overrideError) {
      showToast(
        overrideError instanceof Error ? overrideError.message : 'Не удалось изменить календарь',
        'error',
      );
    } finally {
      setOverrideSaving(false);
    }
  };

  return (
    <>
      <Sheet
        open={open}
        onClose={onClose}
        eyebrow={initialShift ? 'Редактирование смены' : 'Новая смена'}
        title={formatDateLong(date, true)}
        footer={
          <div className="button-row">
            {initialShift && (
              <button
                className="button button--icon-danger"
                type="button"
                onClick={() => setDeletingOpen(true)}
                aria-label="Удалить смену"
              >
                <Icon name="trash" size={20} />
              </button>
            )}
            <button className="button button--primary button--grow" onClick={submit} disabled={saving}>
              {saving ? 'Сохраняем…' : initialShift ? 'Сохранить изменения' : 'Добавить смену'}
            </button>
          </div>
        }
      >
        <div className="shift-editor">
          <div className={`day-banner day-banner--${day.kind}`}>
            <div className="day-banner__main">
              <span className="day-banner__icon">
                <Icon
                  name={day.isHoliday ? 'sparkles' : day.isWorking ? 'briefcase' : 'clock'}
                  size={20}
                />
              </span>
              <div>
                <strong>{day.label}</strong>
                <p>
                  {day.isWorking
                    ? `Норматив ${getStandardScheduleLabel(day)}`
                    : `Полная смена — ${fullDayLabel} переработки`}
                </p>
              </div>
            </div>
            <Pill tone={day.isHoliday ? 'orange' : day.isWorking ? 'blue' : 'purple'}>
              {day.isHoliday ? 'Праздник' : day.isWorking ? 'Рабочий' : 'Выходной'}
            </Pill>
          </div>

          <div className="form-grid">
            <Field label="Дата">
              <input
                className="input"
                type="date"
                value={date}
                max="2100-12-31"
                onChange={(event) => onDateChange(event.target.value)}
              />
            </Field>
            <Field label="Перерыв">
              <div className="input-with-suffix">
                <input
                  className="input"
                  inputMode="numeric"
                  type="number"
                  min={0}
                  max={1440}
                  step={5}
                  value={breakMinutes}
                  onChange={(event) => setBreakMinutes(Number(event.target.value))}
                />
                <span>мин</span>
              </div>
              <div className="quick-chips">
                {[0, 30, 45, 60, 90].map((value) => (
                  <button
                    key={value}
                    type="button"
                    className={`quick-chip ${breakMinutes === value ? 'is-active' : ''}`}
                    onClick={() => setBreakMinutes(value)}
                  >
                    {value === 0 ? 'Без перерыва' : `${value} мин`}
                  </button>
                ))}
              </div>
            </Field>
          </div>

          <div className="time-range-card">
            <label className="time-field">
              <span>Начало</span>
              <input
                className="time-input"
                type="time"
                value={start}
                onChange={(event) => setStart(event.target.value)}
              />
            </label>
            <span className="time-range-card__arrow">
              <Icon name="chevron-right" size={19} />
            </span>
            <label className="time-field">
              <span>Окончание</span>
              <input
                className="time-input"
                type="time"
                value={end}
                onChange={(event) => setEnd(event.target.value)}
              />
            </label>
          </div>
          {crossesMidnight && (
            <div className="night-hint">
              <Icon name="moon" size={15} />
              Смена переходит через полночь и закончится {formatDateLong(addDays(date, 1), false)}.
              Часы не удвоятся.
            </div>
          )}

          {day.isWorking ? (
            <Toggle
              checked={fullExtra}
              onChange={setFullExtra}
              label="Считать полной дополнительной сменой"
              description={`Вся смена будет считаться переработкой, минимум ${fullDayLabel}.`}
            />
          ) : (
            <div className="static-toggle">
              <div>
                <strong>Полная дополнительная смена</strong>
                <span>
                  {day.isHoliday ? 'Праздничный' : 'Выходной'} день учитывается как минимум{' '}
                  {fullDayLabel}.
                </span>
              </div>
              <span className="static-toggle__check">
                <Icon name="check" size={15} />
              </span>
            </div>
          )}

          <Field
            label="Комментарий"
            hint="Например: закрытие месяца, срочный проект"
          >
            <textarea
              className="input textarea"
              rows={2}
              value={comment}
              maxLength={240}
              placeholder="Необязательно"
              onChange={(event) => setComment(event.target.value)}
            />
          </Field>

          <div className="preview-card">
            <div className="preview-card__top">
              <div>
                <span className="preview-card__eyebrow">Переработка за смену</span>
                <strong className="preview-card__hours">
                  {formatHours(calc.overtimeHours)} <small>ч</small>
                </strong>
              </div>
              <div className="preview-card__money">
                <span>К оплате</span>
                <strong>{money(calc.amount)}</strong>
                <small>на руки {money(calc.amountAfterTax)}</small>
              </div>
            </div>
            <div className="preview-card__breakdown">
              <span>
                Ставка <b>{exact(calc.hourlyRate)}</b>/ч
              </span>
              <span>
                {monthMeta.salary.revision
                  ? `${money(monthMeta.salary.total)} ÷ ${monthMeta.workdays} дн. ÷ 8 × ${formatNumber(settings.overtimeMultiplier, 2)} = ${exact(calc.hourlyRate)}/ч`
                  : 'Зарплата не задана'}
              </span>
            </div>
            <div className="preview-card__breakdown">
              <span>
                {exact(calc.hourlyRate)} × {formatHours(calc.overtimeHours)} ч
              </span>
              <span>{calc.isManualAmount ? 'Сумма задана вручную' : `= ${money(calc.amount)}`}</span>
            </div>
            {calc.isManualOvertime && <Pill tone="orange">Часы скорректированы вручную</Pill>}
            {calc.isManualAmount && <Pill tone="orange">Сумма скорректирована вручную</Pill>}
            {!monthMeta.salary.revision && (
              <InlineNotice tone="warning" icon="alert">
                Укажите зарплату в разделе «Зарплата», чтобы рассчитать стоимость переработки.
              </InlineNotice>
            )}
          </div>

          <details className="disclosure">
            <summary>
              <span>
                <Icon name="sliders" size={18} />
                Ручная корректировка расчёта
              </span>
              <Icon name="chevron-down" size={18} />
            </summary>
            <div className="disclosure__body">
              <p className="disclosure__hint">
                Оставьте поля пустыми для автоматического расчёта. Значения сохраняются в исходной
                смене и не меняются при обновлении настроек.
              </p>
              <div className="form-grid">
                <Field label="Часы переработки" hint="Не более 24 ч">
                  <div className="input-with-suffix">
                    <input
                      className="input"
                      inputMode="decimal"
                      placeholder={`Авто: ${formatHours(calc.autoOvertimeHours)}`}
                      value={manualOvertimeInput}
                      onChange={(event) => setManualOvertimeInput(event.target.value)}
                    />
                    <span>ч</span>
                  </div>
                </Field>
                <Field label="Сумма за смену" hint="Включая надбавку">
                  <div className="input-with-suffix">
                    <input
                      className="input"
                      inputMode="decimal"
                      placeholder="Авто"
                      value={manualAmountInput}
                      onChange={(event) => setManualAmountInput(event.target.value)}
                    />
                    <span>{symbol}</span>
                  </div>
                </Field>
              </div>
            </div>
          </details>

          <details className="disclosure">
            <summary>
              <span>
                <Icon name="calendar" size={18} />
                Производственный календарь
              </span>
              <Icon name="chevron-down" size={18} />
            </summary>
            <div className="disclosure__body">
              <p className="disclosure__hint">
                Если день перенесли или он особенный, скорректируйте тип дня. Это повлияет на
                расчёт переработки, но не изменит данные смены.
              </p>
              <div className="override-types">
                {[
                  { value: 'auto', label: 'Как в календаре' },
                  { value: 'workday', label: 'Рабочий' },
                  { value: 'weekend', label: 'Выходной' },
                  { value: 'holiday', label: 'Праздник' },
                ].map((option) => (
                  <button
                    key={option.value}
                    type="button"
                    className={`quick-chip ${overrideType === option.value ? 'is-active' : ''}`}
                    onClick={() => setOverrideType(option.value as 'auto' | DayOverrideType)}
                  >
                    {option.label}
                  </button>
                ))}
              </div>
              {overrideType === 'workday' && (
                <Toggle
                  checked={overrideShortened}
                  onChange={setOverrideShortened}
                  label="Сокращённый день"
                  description="Рабочий день короче на один час."
                />
              )}
              <Field label="Примечание к корректировке">
                <input
                  className="input"
                  value={overrideNote}
                  maxLength={120}
                  placeholder="Например: перенос выходного"
                  onChange={(event) => setOverrideNote(event.target.value)}
                />
              </Field>
              <button
                type="button"
                className="button button--glass button--full"
                onClick={applyCalendarOverride}
                disabled={overrideSaving}
              >
                {overrideSaving ? 'Сохраняем…' : 'Применить к календарю'}
              </button>
              {dayOverride && (
                <p className="disclosure__hint">
                  Сейчас: {dayOverride.type === 'workday' ? 'рабочий' : dayOverride.type === 'holiday' ? 'праздничный' : 'выходной'} день
                  {dayOverride.shortened ? ', сокращённый' : ''}.{' '}
                  <button
                    type="button"
                    className="link-button"
                    onClick={async () => {
                      await resetCalendarOverride(date);
                      setOverrideType('auto');
                      setOverrideShortened(false);
                      setOverrideNote('');
                      showToast('Корректировка сброшена', 'info');
                    }}
                  >
                    Сбросить
                  </button>
                </p>
              )}
            </div>
          </details>

          {error && (
            <InlineNotice tone="error" icon="alert">
              {error}
            </InlineNotice>
          )}
        </div>
      </Sheet>

      <ConfirmDialog
        open={deletingOpen}
        title="Удалить смену?"
        message={`Смена за ${formatDateLong(date, false)} будет удалена вместе с расчётом. Это действие нельзя отменить.`}
        onClose={() => setDeletingOpen(false)}
        onConfirm={confirmDelete}
      />
    </>
  );
}
