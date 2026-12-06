import { useEffect, useMemo, useRef, useState } from 'react';
import { Capacitor } from '@capacitor/core';
import { useAppData } from '../context/AppData';
import type { BackupPayload, CalendarYearRecord, DayOverrideType } from '../types';
import { createCalculator } from '../lib/calc';
import {
  currentMonthKey,
  formatDateShort,
  todayKey,
} from '../lib/dates';
import { buildBackupPayload, downloadJson, parseBackupFile } from '../lib/backup';
import { CURRENCIES } from '../lib/money';
import { useMoney } from '../lib/useMoney';
import { PageHeader } from './Header';
import { Icon } from './Icons';
import { ConfirmDialog } from './Sheet';
import { InlineNotice, Pill, SegmentedControl, Toggle } from './Controls';
import { useToast } from './Toast';

interface SettingsScreenProps {
  onBack: () => void;
}

export function SettingsScreen({ onBack }: SettingsScreenProps) {
  const {
    shifts,
    salaries,
    calendars,
    overrides,
    settings,
    updateSettings,
    saveCalendarOverride,
    resetCalendarOverride,
    refreshCalendars,
    restoreBackup,
  } = useAppData();
  const { money } = useMoney();
  const { showToast } = useToast();
  const fileInput = useRef<HTMLInputElement>(null);
  const [multiplier, setMultiplier] = useState(String(settings.overtimeMultiplier));
  const [fullDayHours, setFullDayHours] = useState(String(settings.fullDayHours));
  const [taxRate, setTaxRate] = useState(String(settings.taxRate));
  const [settingsError, setSettingsError] = useState('');
  const [refreshing, setRefreshing] = useState(false);
  const [overrideDate, setOverrideDate] = useState(todayKey());
  const [overrideType, setOverrideType] = useState<DayOverrideType>('workday');
  const [overrideShortened, setOverrideShortened] = useState(false);
  const [overrideNote, setOverrideNote] = useState('');
  const [overrideSaving, setOverrideSaving] = useState(false);
  const [pendingBackup, setPendingBackup] = useState<BackupPayload | null>(null);
  const [restoring, setRestoring] = useState(false);
  const [showInstallHelp, setShowInstallHelp] = useState(false);

  useEffect(() => {
    setMultiplier(String(settings.overtimeMultiplier).replace('.', ','));
    setFullDayHours(String(settings.fullDayHours).replace('.', ','));
    setTaxRate(String(settings.taxRate).replace('.', ','));
  }, [settings.overtimeMultiplier, settings.fullDayHours, settings.taxRate]);

  const calculator = useMemo(
    () => createCalculator({ calendars, overrides, salaries, settings }),
    [calendars, overrides, salaries, settings],
  );
  const currentRate = calculator.getMonthMeta(currentMonthKey()).hourlyRate;
  const currentYear = new Date().getFullYear();
  const calendarYears = useMemo(
    () =>
      Object.values(calendars)
        .sort((a, b) => a.year - b.year)
        .filter((record) => record.year >= 2024 && record.year <= currentYear + 1),
    [calendars, currentYear],
  );
  const isStandalone =
    typeof window !== 'undefined' &&
    (window.matchMedia('(display-mode: standalone)').matches ||
      (navigator as Navigator & { standalone?: boolean }).standalone === true);
  const isNative = Capacitor.isNativePlatform();
  const isIOS = /iPad|iPhone|iPod/.test(navigator.userAgent);
  const online = typeof navigator !== 'undefined' ? navigator.onLine : true;

  const saveNumericSettings = async () => {
    setSettingsError('');
    const nextMultiplier = Number(multiplier.replace(',', '.'));
    const nextFullDay = Number(fullDayHours.replace(',', '.'));
    const nextTax = Number(taxRate.replace(',', '.'));
    if (!Number.isFinite(nextMultiplier) || nextMultiplier < 0.1 || nextMultiplier > 5) {
      setSettingsError('Коэффициент должен быть от 0,1 до 5');
      return;
    }
    if (!Number.isFinite(nextFullDay) || nextFullDay < 1 || nextFullDay > 24) {
      setSettingsError('Полная смена должна быть от 1 до 24 часов');
      return;
    }
    if (!Number.isFinite(nextTax) || nextTax < 0 || nextTax > 100) {
      setSettingsError('Ставка НДФЛ должна быть от 0 до 100%');
      return;
    }
    try {
      await updateSettings({
        overtimeMultiplier: Math.round(nextMultiplier * 100) / 100,
        fullDayHours: Math.round(nextFullDay * 100) / 100,
        taxRate: Math.round(nextTax * 100) / 100,
      });
      showToast('Параметры расчёта сохранены');
    } catch (error) {
      setSettingsError(error instanceof Error ? error.message : 'Не удалось сохранить настройки');
    }
  };

  const refreshCalendar = async () => {
    setRefreshing(true);
    try {
      const count = await refreshCalendars();
      showToast(`Обновлено календарей: ${count}`);
    } catch (error) {
      showToast(
        error instanceof Error ? error.message : 'Не удалось обновить производственный календарь',
        'error',
      );
    } finally {
      setRefreshing(false);
    }
  };

  const applyOverride = async () => {
    if (!overrideDate) return;
    setOverrideSaving(true);
    try {
      await saveCalendarOverride({
        date: overrideDate,
        type: overrideType,
        shortened: overrideType === 'workday' ? overrideShortened : false,
        note: overrideNote,
        updatedAt: new Date().toISOString(),
      });
      showToast('Корректировка календаря сохранена');
      setOverrideNote('');
      setOverrideShortened(false);
    } catch (error) {
      showToast(
        error instanceof Error ? error.message : 'Не удалось сохранить корректировку',
        'error',
      );
    } finally {
      setOverrideSaving(false);
    }
  };

  const exportBackup = () => {
    const payload = buildBackupPayload({ shifts, salaries, overrides, calendars, settings });
    downloadJson(payload, `pererabotki-backup-${new Date().toISOString().slice(0, 10)}.json`);
    showToast('Резервная копия скачана');
  };

  const chooseBackup = async (file: File | undefined) => {
    if (!file) return;
    try {
      const parsed = await parseBackupFile(file);
      setPendingBackup(parsed);
    } catch (error) {
      showToast(
        error instanceof Error ? error.message : 'Не удалось прочитать резервную копию',
        'error',
      );
    } finally {
      if (fileInput.current) fileInput.current.value = '';
    }
  };

  const confirmRestore = async () => {
    if (!pendingBackup) return;
    setRestoring(true);
    try {
      await restoreBackup(pendingBackup);
      showToast('Данные восстановлены из резервной копии');
      setPendingBackup(null);
    } catch (error) {
      showToast(
        error instanceof Error ? error.message : 'Не удалось восстановить данные',
        'error',
      );
    } finally {
      setRestoring(false);
    }
  };

  const currentYearRecord = calendars[currentYear];
  const nextYearRecord = calendars[currentYear + 1];

  return (
    <div className="screen settings-screen">
      <PageHeader title="Настройки" eyebrow="Приложение и расчёты" onBack={onBack} />

      <section className="glass-card settings-section">
        <div className="settings-section__head">
          <span className="settings-section__icon settings-section__icon--blue">
            <Icon name="sun" size={20} />
          </span>
          <div>
            <h2>Оформление</h2>
            <p>Светлая, тёмная или системная тема</p>
          </div>
        </div>
        <SegmentedControl
          ariaLabel="Тема приложения"
          value={settings.theme}
          onChange={(theme) => updateSettings({ theme }).catch(() => undefined)}
          options={[
            { value: 'system', label: 'Системная' },
            { value: 'light', label: 'Светлая' },
            { value: 'dark', label: 'Тёмная' },
          ]}
        />
      </section>

      <section className="glass-card settings-section">
        <div className="settings-section__head">
          <span className="settings-section__icon settings-section__icon--green">
            <Icon name="wallet" size={20} />
          </span>
          <div>
            <h2>Валюта</h2>
            <p>Символ во всех суммах приложения</p>
          </div>
        </div>
        <div className="currency-grid">
          {CURRENCIES.map((currency) => (
            <button
              key={currency.code}
              className={`currency-option ${settings.currency === currency.code ? 'is-active' : ''}`}
              onClick={() => updateSettings({ currency: currency.code }).catch(() => undefined)}
            >
              <strong>{currency.symbol}</strong>
              <span>{currency.code}</span>
            </button>
          ))}
        </div>
      </section>

      <section className="glass-card settings-section">
        <div className="settings-section__head">
          <span className="settings-section__icon settings-section__icon--purple">
            <Icon name="sliders" size={20} />
          </span>
          <div>
            <h2>Параметры расчёта</h2>
            <p>Изменения автоматически пересчитают статистику</p>
          </div>
        </div>
        <div className="settings-fields">
          <label className="settings-field">
            <span>
              <strong>Коэффициент переработки</strong>
              <small>Стандартно 1,5</small>
            </span>
            <input
              className="input"
              inputMode="decimal"
              value={multiplier}
              onChange={(event) => setMultiplier(event.target.value)}
            />
          </label>
          <label className="settings-field">
            <span>
              <strong>Полная дополнительная смена</strong>
              <small>Минимум часов в выходной</small>
            </span>
            <div className="input-with-suffix input-with-suffix--compact">
              <input
                className="input"
                inputMode="decimal"
                value={fullDayHours}
                onChange={(event) => setFullDayHours(event.target.value)}
              />
              <span>ч</span>
            </div>
          </label>
          <label className="settings-field">
            <span>
              <strong>НДФЛ</strong>
              <small>Для расчёта суммы на руки</small>
            </span>
            <div className="input-with-suffix input-with-suffix--compact">
              <input
                className="input"
                inputMode="decimal"
                value={taxRate}
                onChange={(event) => setTaxRate(event.target.value)}
              />
              <span>%</span>
            </div>
          </label>
        </div>
        <div className="settings-rate-preview">
          <span>Ставка часа сейчас</span>
          <strong>{money(currentRate)}</strong>
        </div>
        {settingsError && (
          <InlineNotice tone="error" icon="alert">
            {settingsError}
          </InlineNotice>
        )}
        <button className="button button--primary button--full" onClick={saveNumericSettings}>
          Сохранить параметры
        </button>
      </section>

      <section className="glass-card settings-section">
        <div className="settings-section__head">
          <span className="settings-section__icon settings-section__icon--orange">
            <Icon name="calendar" size={20} />
          </span>
          <div>
            <h2>Производственный календарь РФ</h2>
            <p>Официальные праздники, переносы и сокращённые дни</p>
          </div>
        </div>
        <div className="calendar-source">
          <div className="calendar-source__logo">RU</div>
          <div>
            <strong>isdayoff.ru</strong>
            <span>Источник производственного календаря</span>
          </div>
          <Pill tone={online ? 'green' : 'orange'}>{online ? 'онлайн' : 'офлайн'}</Pill>
        </div>
        <div className="calendar-year-list">
          {calendarYears.map((record: CalendarYearRecord) => (
            <div key={record.year} className="calendar-year-row">
              <span>{record.year}</span>
              <span className="calendar-year-row__bar">
                <i style={{ width: record.year === currentYear ? '100%' : record.year === currentYear + 1 ? '68%' : '38%' }} />
              </span>
              <small>{record.year === currentYear ? 'текущий' : record.year === currentYear + 1 ? 'следующий' : 'архив'}</small>
            </div>
          ))}
          {calendarYears.length === 0 && <p>Нет загруженных календарей</p>}
        </div>
        <button
          className="button button--glass button--full"
          onClick={refreshCalendar}
          disabled={refreshing || !online}
        >
          <Icon name="refresh" size={17} />
          {refreshing ? 'Обновляем…' : 'Обновить календарь'}
        </button>
        <p className="settings-hint">
          Календарь проверяется автоматически при запуске и при открытии нового года. Офлайн
          используется сохранённая копия.
        </p>

        <div className="manual-calendar">
          <h3>Ручная корректировка</h3>
          <p>Если день перенесли или календарь ещё не опубликован, задайте тип дня вручную.</p>
          <div className="manual-calendar__form">
            <input
              className="input"
              type="date"
              value={overrideDate}
              onChange={(event) => setOverrideDate(event.target.value)}
            />
            <select
              className="input select"
              value={overrideType}
              onChange={(event) => setOverrideType(event.target.value as DayOverrideType)}
            >
              <option value="workday">Рабочий день</option>
              <option value="weekend">Выходной</option>
              <option value="holiday">Праздничный</option>
            </select>
          </div>
          {overrideType === 'workday' && (
            <Toggle
              checked={overrideShortened}
              onChange={setOverrideShortened}
              label="Сокращённый день"
              description="Норматив короче на один час"
            />
          )}
          <input
            className="input"
            value={overrideNote}
            placeholder="Примечание (необязательно)"
            maxLength={120}
            onChange={(event) => setOverrideNote(event.target.value)}
          />
          <button
            className="button button--glass button--full"
            onClick={applyOverride}
            disabled={overrideSaving || !overrideDate}
          >
            {overrideSaving ? 'Сохраняем…' : 'Применить корректировку'}
          </button>
          {overrides.length > 0 && (
            <div className="override-list">
              {[...overrides]
                .sort((a, b) => b.date.localeCompare(a.date))
                .map((override) => (
                  <div className="override-row" key={override.date}>
                    <div>
                      <strong>{formatDateShort(override.date)}</strong>
                      <span>
                        {override.type === 'workday'
                          ? 'Рабочий'
                          : override.type === 'holiday'
                            ? 'Праздничный'
                            : 'Выходной'}
                        {override.shortened ? ' · сокращённый' : ''}
                        {override.note ? ` · ${override.note}` : ''}
                      </span>
                    </div>
                    <button
                      className="icon-button icon-button--soft"
                      aria-label="Сбросить корректировку"
                      onClick={async () => {
                        await resetCalendarOverride(override.date);
                        showToast('Корректировка сброшена', 'info');
                      }}
                    >
                      <Icon name="close" size={16} />
                    </button>
                  </div>
                ))}
            </div>
          )}
        </div>

        <div className="calendar-status-grid">
          <div>
            <span>{currentYear}</span>
            <strong>{currentYearRecord ? 'загружен' : 'нет данных'}</strong>
          </div>
          <div>
            <span>{currentYear + 1}</span>
            <strong>{nextYearRecord ? 'загружен' : 'нет данных'}</strong>
          </div>
        </div>

        <Toggle
          checked={settings.calendarAutoUpdate}
          onChange={(calendarAutoUpdate) => updateSettings({ calendarAutoUpdate }).catch(() => undefined)}
          label="Автообновление календаря"
          description="Проверять данные при запуске и смене года"
        />
      </section>

      <section className="glass-card settings-section">
        <div className="settings-section__head">
          <span className="settings-section__icon settings-section__icon--blue">
            <Icon name="database" size={20} />
          </span>
          <div>
            <h2>Резервное копирование</h2>
            <p>Все смены, зарплаты, календарь и настройки</p>
          </div>
        </div>
        <div className="backup-stats">
          <div><strong>{shifts.length}</strong><span>смен</span></div>
          <div><strong>{salaries.length}</strong><span>ставок</span></div>
          <div><strong>{overrides.length}</strong><span>корректировок</span></div>
        </div>
        <div className="backup-actions">
          <button className="button button--glass button--grow" onClick={exportBackup}>
            <Icon name="download" size={18} /> Скачать копию
          </button>
          <button className="button button--glass button--grow" onClick={() => fileInput.current?.click()}>
            <Icon name="upload" size={18} /> Восстановить
          </button>
        </div>
        <input
          ref={fileInput}
          type="file"
          accept="application/json,.json"
          className="visually-hidden"
          onChange={(event) => chooseBackup(event.target.files?.[0])}
        />
        <p className="settings-hint">
          Резервная копия — JSON-файл. Восстановление полностью заменит текущие данные приложения.
        </p>
      </section>

      <section className="glass-card settings-section install-card">
        <div className="settings-section__head">
          <span className="settings-section__icon settings-section__icon--purple">
            <Icon name="share" size={20} />
          </span>
          <div>
            <h2>{isNative ? 'Android-приложение' : 'Установка на iPhone'}</h2>
            <p>
              {isNative
                ? 'APK установлен на этом устройстве'
                : isStandalone
                  ? 'Приложение уже установлено'
                  : 'Работает офлайн после первой загрузки'}
            </p>
          </div>
          {isNative ? (
            <Pill tone="green" icon="check">APK</Pill>
          ) : (
            isStandalone && <Pill tone="green" icon="check">PWA</Pill>
          )}
        </div>
        {isNative ? (
          <InlineNotice tone="success" icon="check">
            Вы используете Android-версию. Данные хранятся локально, обновления устанавливаются из
            GitHub Releases.
          </InlineNotice>
        ) : isStandalone ? (
          <InlineNotice tone="success" icon="check">
            Откройте приложение с экрана «Домой» — оно работает как нативное и без интернета.
          </InlineNotice>
        ) : (
          <>
            <button className="install-steps-toggle" onClick={() => setShowInstallHelp((open) => !open)}>
              <span>{isIOS ? 'Как добавить на экран «Домой»' : 'Как установить приложение'}</span>
              <Icon name="chevron-down" size={18} />
            </button>
            {(showInstallHelp || isIOS) && (
              <ol className="install-steps">
                <li><span>1</span>Откройте сайт в {isIOS ? 'Safari' : 'Chrome'}</li>
                <li><span>2</span>Нажмите кнопку «Поделиться» <Icon name="share" size={15} /></li>
                <li><span>3</span>Выберите «На экран „Домой“»</li>
                <li><span>4</span>Нажмите «Добавить»</li>
              </ol>
            )}
          </>
        )}
        <div className="offline-badge">
          <Icon name="cloud-off" size={17} />
          <span>Офлайн-режим и автоматическое сохранение в IndexedDB</span>
        </div>
      </section>

      <section className="glass-card settings-section about-card">
        <div className="about-logo">
          <Icon name="clock" size={26} />
        </div>
        <div>
          <h2>Переработки</h2>
          <p>Версия 1.0.0 · данные хранятся только на этом устройстве</p>
        </div>
        <a href="https://www.isdayoff.ru/" target="_blank" rel="noreferrer">
          Календарь: isdayoff.ru <Icon name="arrow-up-right" size={13} />
        </a>
      </section>

      <ConfirmDialog
        open={pendingBackup !== null}
        title="Восстановить данные?"
        message={
          pendingBackup
            ? `Будут заменены все текущие данные: ${pendingBackup.shifts.length} смен, ${pendingBackup.salaries.length} ставок, ${pendingBackup.overrides.length} корректировок календаря. Продолжить?`
            : ''
        }
        confirmLabel={restoring ? 'Восстанавливаем…' : 'Восстановить'}
        destructive={false}
        onClose={() => setPendingBackup(null)}
        onConfirm={confirmRestore}
      />
    </div>
  );
}
