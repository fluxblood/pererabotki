import { useEffect, useMemo, useState } from 'react';
import { useAppData, monthOfSalary } from '../context/AppData';
import type { SalaryDraft, SalaryRevision } from '../types';
import { createCalculator } from '../lib/calc';
import {
  currentMonthKey,
  formatHours,
  formatMonthTitle,
  formatNumber,
  round2,
  startOfMonthKey,
  workingDayWord,
} from '../lib/dates';
import { useMoney } from '../lib/useMoney';
import { PageHeader, IconAction } from './Header';
import { Icon } from './Icons';
import { EmptyState, Field, InlineNotice, Pill } from './Controls';
import { ConfirmDialog, Sheet } from './Sheet';
import { useToast } from './Toast';

interface SalaryScreenProps {
  onSettings: () => void;
}

function parseMoneyInput(value: string): number {
  return Number(value.replace(/\s/g, '').replace(',', '.')) || 0;
}

export function SalaryScreen({ onSettings }: SalaryScreenProps) {
  const { salaries, calendars, overrides, settings, saveSalary, deleteSalary } = useAppData();
  const { money, exact, afterTax, symbol } = useMoney();
  const { showToast } = useToast();
  const [editorOpen, setEditorOpen] = useState(false);
  const [editing, setEditing] = useState<SalaryRevision | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<SalaryRevision | null>(null);
  const [baseInput, setBaseInput] = useState('');
  const [bonusInput, setBonusInput] = useState('');
  const [monthInput, setMonthInput] = useState(currentMonthKey());
  const [comment, setComment] = useState('');
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  const calculator = useMemo(
    () => createCalculator({ calendars, overrides, salaries, settings }),
    [calendars, overrides, salaries, settings],
  );
  const currentMonth = currentMonthKey();
  const currentMeta = calculator.getMonthMeta(currentMonth);
  const currentRevision = currentMeta.salary.revision;
  const activeRevisionId = currentRevision?.id ?? null;
  const reversed = useMemo(
    () => [...salaries].sort((a, b) => b.effectiveFrom.localeCompare(a.effectiveFrom)),
    [salaries],
  );
  const totalPreview = parseMoneyInput(baseInput) + parseMoneyInput(bonusInput);

  const openNew = () => {
    setEditing(null);
    setMonthInput(currentMonth);
    setBaseInput(currentRevision ? String(currentRevision.base) : '');
    setBonusInput(currentRevision ? String(currentRevision.bonus) : '');
    setComment('');
    setError('');
    setEditorOpen(true);
  };

  const openEdit = (revision: SalaryRevision) => {
    setEditing(revision);
    setMonthInput(revision.effectiveFrom.slice(0, 7));
    setBaseInput(String(revision.base));
    setBonusInput(String(revision.bonus));
    setComment(revision.comment);
    setError('');
    setEditorOpen(true);
  };

  useEffect(() => {
    if (!editorOpen || !editing) return;
    setMonthInput(editing.effectiveFrom.slice(0, 7));
    setBaseInput(String(editing.base));
    setBonusInput(String(editing.bonus));
    setComment(editing.comment);
  }, [editorOpen, editing]);

  const submit = async () => {
    setError('');
    const base = parseMoneyInput(baseInput);
    const bonus = parseMoneyInput(bonusInput);
    if (!monthInput) {
      setError('Выберите месяц начала действия');
      return;
    }
    if (!Number.isFinite(base) || base < 0) {
      setError('Оклад указан неверно');
      return;
    }
    if (!Number.isFinite(bonus) || bonus < 0) {
      setError('Премия указана неверно');
      return;
    }
    const draft: SalaryDraft = {
      id: editing?.id,
      effectiveFrom: startOfMonthKey(monthInput),
      base,
      bonus,
      comment,
    };
    setSaving(true);
    try {
      await saveSalary(draft);
      showToast(editing ? 'Зарплата обновлена' : 'Зарплата добавлена');
      setEditorOpen(false);
      setEditing(null);
    } catch (saveError) {
      setError(saveError instanceof Error ? saveError.message : 'Не удалось сохранить зарплату');
    } finally {
      setSaving(false);
    }
  };

  const confirmDelete = async () => {
    if (!deleteTarget) return;
    setSaving(true);
    try {
      await deleteSalary(deleteTarget.id);
      showToast('Запись зарплаты удалена', 'info');
      setDeleteTarget(null);
      setEditorOpen(false);
      setEditing(null);
    } catch (deleteError) {
      showToast(
        deleteError instanceof Error ? deleteError.message : 'Не удалось удалить запись',
        'error',
      );
    } finally {
      setSaving(false);
    }
  };

  const editingFuture = editing ? editing.effectiveFrom.slice(0, 7) > currentMonth : false;
  const previewMeta = monthInput ? calculator.getMonthMeta(monthInput) : null;
  const previewRate =
    previewMeta && previewMeta.workdays > 0
      ? round2((totalPreview / previewMeta.workdays / 8) * settings.overtimeMultiplier)
      : 0;

  return (
    <div className="screen salary-screen">
      <PageHeader
        eyebrow="Оклад, премия и история ставок"
        title="Зарплата"
        actions={
          <>
            <IconAction icon="plus" label="Добавить зарплату" onClick={openNew} accent />
            <IconAction icon="settings" label="Настройки" onClick={onSettings} />
          </>
        }
      />

      {currentRevision ? (
        <section className="salary-hero">
          <div className="salary-hero__orb" aria-hidden="true" />
          <div className="salary-hero__top">
            <span>Действует: {formatMonthTitle(monthOfSalary(currentRevision))}</span>
            <Pill tone="green" icon="check">
              Активна
            </Pill>
          </div>
          <strong className="salary-hero__amount">{money(currentMeta.salary.total)}</strong>
          <span className="salary-hero__net">на руки ≈ {money(afterTax(currentMeta.salary.total))}</span>
          <div className="salary-hero__breakdown">
            <div>
              <span>Оклад</span>
              <b>{money(currentMeta.salary.base)}</b>
            </div>
            <div>
              <span>Премия</span>
              <b>{money(currentMeta.salary.bonus)}</b>
            </div>
            <div>
              <span>НДФЛ {settings.taxRate}%</span>
              <b>{money(currentMeta.salary.total - afterTax(currentMeta.salary.total))}</b>
            </div>
          </div>
        </section>
      ) : (
        <button className="glass-card salary-empty" onClick={openNew}>
          <span className="salary-empty__icon">
            <Icon name="wallet" size={28} />
          </span>
          <strong>Добавьте зарплату</strong>
          <p>Укажите оклад и премию — приложение рассчитает стоимость часа переработки.</p>
          <span className="button button--primary button--small">
            <Icon name="plus" size={16} /> Добавить запись
          </span>
        </button>
      )}

      <section className="glass-card salary-formula">
        <div className="salary-formula__head">
          <span className="salary-formula__icon"><Icon name="chart" size={19} /></span>
          <div>
            <strong>Формула расчёта</strong>
            <span>Коэффициент × {formatNumber(settings.overtimeMultiplier, 2)} к нормативной ставке</span>
          </div>
        </div>
        <div className="salary-formula__expression">
          <span>(Оклад + премия)</span>
          <i>÷</i>
          <span>рабочие дни</span>
          <i>÷</i>
          <span>8 ч</span>
          <i>×</i>
          <span>{formatNumber(settings.overtimeMultiplier, 2)}</span>
        </div>
        <div className="salary-formula__result">
          <span>Текущая ставка часа</span>
          <strong>{exact(currentMeta.hourlyRate)}</strong>
        </div>
        <p>
          В текущем месяце {currentMeta.workdays} {workingDayWord(currentMeta.workdays)}. Норма
          часов — {formatHours(currentMeta.normHours)} ч. Ставка округляется до копеек, затем
          умножается на часы переработки. Все данные пересчитываются автоматически.
        </p>
      </section>

      <section className="salary-history">
        <div className="section-header">
          <div>
            <h2>История зарплаты</h2>
            <p>Каждая запись действует со своего месяца и не меняет прошлые расчёты</p>
          </div>
          <button className="text-button" onClick={openNew}>
            <Icon name="plus" size={15} /> Добавить
          </button>
        </div>
        {reversed.length === 0 ? (
          <div className="glass-card">
            <EmptyState
              compact
              icon="briefcase"
              title="История пуста"
              message="Добавьте оклад и премию, чтобы начать расчёт."
            />
          </div>
        ) : (
          <div className="salary-timeline">
            {reversed.map((revision) => {
              const month = monthOfSalary(revision);
              const meta = calculator.getMonthMeta(month);
              const isFuture = month > currentMonth;
              const isActive = revision.id === activeRevisionId;
              return (
                <button
                  key={revision.id}
                  className={`salary-history-row ${isActive ? 'is-active' : ''}`}
                  onClick={() => openEdit(revision)}
                >
                  <span className={`salary-history-row__dot ${isActive ? 'is-active' : isFuture ? 'is-future' : ''}`} />
                  <span className="salary-history-row__main">
                    <span className="salary-history-row__title">
                      <strong>{formatMonthTitle(month)}</strong>
                      {isActive && <Pill tone="green">действует</Pill>}
                      {isFuture && <Pill tone="blue">будущая</Pill>}
                      {!isActive && !isFuture && <Pill>архив</Pill>}
                    </span>
                    <small>
                      Оклад {money(revision.base)} · премия {money(revision.bonus)}
                      {revision.comment ? ` · ${revision.comment}` : ''}
                    </small>
                  </span>
                  <span className="salary-history-row__value">
                    <strong>{money(revision.base + revision.bonus)}</strong>
                    <small>{meta.workdays} дн. · {exact(meta.hourlyRate)}/ч</small>
                  </span>
                  <Icon name="chevron-right" size={16} />
                </button>
              );
            })}
          </div>
        )}
      </section>

      <div className="salary-note">
        <Icon name="shield" size={17} />
        <span>
          Изменение зарплаты с нового месяца не затрагивает уже сохранённые смены. Приложение
          выбирает ставку по дате каждой смены.
        </span>
      </div>

      <Sheet
        open={editorOpen}
        title={editing ? 'Изменить зарплату' : 'Новая зарплата'}
        eyebrow={editing ? formatMonthTitle(monthOfSalary(editing)) : 'История ставок'}
        onClose={() => {
          setEditorOpen(false);
          setEditing(null);
        }}
        footer={
          <div className="button-row">
            {editing && (
              <button
                className="button button--icon-danger"
                onClick={() => setDeleteTarget(editing)}
                aria-label="Удалить запись"
              >
                <Icon name="trash" size={20} />
              </button>
            )}
            <button className="button button--primary button--grow" onClick={submit} disabled={saving}>
              {saving ? 'Сохраняем…' : editing ? 'Сохранить изменения' : 'Добавить зарплату'}
            </button>
          </div>
        }
      >
        <div className="salary-editor">
          {editingFuture && (
            <InlineNotice tone="info" icon="info">
              Эта ставка начнёт действовать в выбранном месяце и не изменит прошлые расчёты.
            </InlineNotice>
          )}
          <Field label="Месяц начала действия" hint="Ставка применяется к сменам с этого месяца">
            <input
              className="input input--date"
              type="month"
              value={monthInput}
              onChange={(event) => setMonthInput(event.target.value)}
            />
          </Field>
          <div className="form-grid">
            <Field label="Оклад">
              <div className="input-with-suffix">
                <input
                  className="input"
                  inputMode="decimal"
                  value={baseInput}
                  placeholder="0"
                  onChange={(event) => setBaseInput(event.target.value)}
                />
                <span>{symbol}</span>
              </div>
            </Field>
            <Field label="Ежемесячная премия">
              <div className="input-with-suffix">
                <input
                  className="input"
                  inputMode="decimal"
                  value={bonusInput}
                  placeholder="0"
                  onChange={(event) => setBonusInput(event.target.value)}
                />
                <span>{symbol}</span>
              </div>
            </Field>
          </div>
          <Field label="Комментарий" hint="Необязательно">
            <input
              className="input"
              value={comment}
              maxLength={160}
              placeholder="Например: индексация"
              onChange={(event) => setComment(event.target.value)}
            />
          </Field>
          <div className="salary-preview">
            <div>
              <span>Оклад + премия</span>
              <strong>{money(totalPreview)}</strong>
            </div>
            <div>
              <span>Ставка часа в {monthInput ? formatMonthTitle(monthInput) : 'месяце'}</span>
              <strong>{exact(previewRate)}</strong>
            </div>
            <p>
              {previewMeta?.workdays ?? 0}{' '}
              {workingDayWord(previewMeta?.workdays ?? 0)} · 8 ч · коэффициент{' '}
              {formatNumber(settings.overtimeMultiplier, 2)}
            </p>
          </div>
          {error && (
            <InlineNotice tone="error" icon="alert">
              {error}
            </InlineNotice>
          )}
        </div>
      </Sheet>

      <ConfirmDialog
        open={deleteTarget !== null}
        title="Удалить запись зарплаты?"
        message={`Ставка с ${deleteTarget ? formatMonthTitle(monthOfSalary(deleteTarget)) : ''} будет удалена. Смены сохранятся, но для этого и последующих месяцев может не остаться оклада.`}
        onClose={() => setDeleteTarget(null)}
        onConfirm={confirmDelete}
      />
    </div>
  );
}
