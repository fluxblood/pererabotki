import { chromium } from 'playwright-core';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import * as XLSX from 'xlsx';
import { PDFDocument } from 'pdf-lib';

const BASE = process.env.APP_URL ?? 'http://127.0.0.1:4174';
const outDir = 'test/shots';
fs.mkdirSync(outDir, { recursive: true });
const downloadsDir = 'test/downloads';
fs.mkdirSync(downloadsDir, { recursive: true });

const browser = await chromium.launch({
  executablePath: 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
  headless: true,
});
const context = await browser.newContext({
  viewport: { width: 430, height: 932 },
  deviceScaleFactor: 2,
  isMobile: true,
  hasTouch: true,
  locale: 'ru-RU',
  timezoneId: 'Europe/Moscow',
  colorScheme: 'light',
  acceptDownloads: true,
});
const page = await context.newPage();
const messages = [];
page.on('console', (msg) => {
  if (msg.type() === 'error') messages.push(`console: ${msg.text()}`);
});
page.on('pageerror', (err) => messages.push(`pageerror: ${err.message}`));

const norm = (s) => s.replace(/\u00a0/g, ' ').replace(/\s+/g, ' ').trim();
const bodyText = async () => norm(await page.locator('body').innerText());
const waitForToasts = async () => {
  await page.locator('.toast').waitFor({ state: 'detached', timeout: 5000 }).catch(() => undefined);
  await page.waitForTimeout(200);
};
const expectText = async (needle) => {
  const text = await bodyText();
  assert.ok(text.includes(needle), `Expected text not found: ${needle}\nGot: ${text.slice(0, 1800)}`);
};
const goTab = async (name) => {
  await page.getByRole('button', { name, exact: true }).click();
  await page.waitForTimeout(500);
};
const openSettings = async () => {
  await page.locator('.page-header__actions button[aria-label="Настройки"]').click();
  await page.waitForTimeout(400);
};
const closeSettings = async () => {
  await page.locator('.page-header button[aria-label="Назад"]').click();
  await page.waitForTimeout(400);
};
const openNewShift = async () => {
  await page.locator('.page-header__actions button[aria-label="Добавить смену"]').click();
  await page.locator('.sheet').waitFor({ state: 'visible' });
};
const saveSheet = async () => {
  await page.locator('.sheet__footer .button--primary').click();
  await page.locator('.sheet').waitFor({ state: 'detached', timeout: 10000 });
  await page.waitForTimeout(350);
};
const addShift = async ({
  date,
  start,
  end,
  breakMinutes = 0,
  comment = '',
  fullExtra = false,
  expectedDayClass = null,
}) => {
  await openNewShift();
  await page.locator('.sheet input[type=date]').fill(date);
  await page.waitForTimeout(150);
  if (expectedDayClass) {
    assert.equal(await page.locator(`.sheet ${expectedDayClass}`).count(), 1, `Expected ${expectedDayClass}`);
  }
  await page.locator('.sheet .time-input').nth(0).fill(start);
  await page.locator('.sheet .time-input').nth(1).fill(end);
  await page.locator('.sheet input[type=number]').fill(String(breakMinutes));
  if (comment) await page.locator('.sheet textarea').fill(comment);
  if (fullExtra) await page.locator('.sheet .toggle-input').check();
  await waitForToasts();
  await page.screenshot({ path: `${outDir}/last-shift-form.png`, fullPage: false });
  await saveSheet();
};
const addSalary = async ({ month, base, bonus = 0, comment = '' }) => {
  if (await page.locator('.salary-empty').count()) {
    await page.locator('.salary-empty').click();
  } else {
    await page.locator('.page-header__actions button[aria-label="Добавить зарплату"]').click();
  }
  await page.locator('.sheet').waitFor({ state: 'visible' });
  await page.locator('input[type=month]').fill(month);
  const inputs = page.locator('.salary-editor input[inputmode=decimal]');
  await inputs.nth(0).fill(String(base));
  await inputs.nth(1).fill(String(bonus));
  if (comment) await page.locator('.salary-editor input:not([inputmode])').last().fill(comment);
  await saveSheet();
};

try {
  await page.goto(`${BASE}/#/salary`, { waitUntil: 'networkidle' });
  await page.waitForTimeout(700);

  // 1. Salary history, January and December.
  await addSalary({ month: '2026-01', base: 92000 });
  await expectText('Действует: Январь 2026');
  await expectText('1 150,00 ₽/ч');
  await addSalary({ month: '2026-12', base: 127000 });
  await expectText('Действует: Декабрь 2026');
  await expectText('1 082,39 ₽/ч');
  await expectText('Январь 2026');
  await waitForToasts();
  await page.screenshot({ path: `${outDir}/01-salary.png`, fullPage: false });

  // 2. Shifts: regular, overtime, weekend, holiday, night, December.
  await goTab('Обзор');
  await addShift({ date: '2026-01-12', start: '08:00', end: '17:00', comment: 'Обычная смена' });
  await addShift({ date: '2026-01-13', start: '07:00', end: '19:00', breakMinutes: 60, comment: 'До и после' });
  await addShift({
    date: '2026-01-17',
    start: '09:00',
    end: '18:00',
    breakMinutes: 60,
    comment: 'Суббота',
    expectedDayClass: '.day-banner--weekend',
  });
  await addShift({
    date: '2026-02-23',
    start: '09:00',
    end: '19:00',
    breakMinutes: 60,
    comment: 'Праздник',
    expectedDayClass: '.day-banner--holiday',
  });
  await addShift({ date: '2026-01-16', start: '22:00', end: '06:00', comment: 'Ночная смена' });
  await addShift({ date: '2026-12-10', start: '07:00', end: '19:00', breakMinutes: 60, comment: 'Декабрь' });

  // 3. Home totals (current month December).
  await goTab('Обзор');
  await expectText('3 247,17 ₽');
  await expectText('33 268,18 ₽');
  await waitForToasts();
  await page.screenshot({ path: `${outDir}/02-home.png`, fullPage: false });

  // 4. History aggregates and rows.
  await goTab('История');
  assert.equal(await page.locator('.history-row').count(), 6, 'History row count');
  await expectText('31 ч');
  await expectText('33 268,18 ₽');
  await expectText('28 943,32 ₽');
  await expectText('Суббота');
  await expectText('Праздник');
  await expectText('3 450 ₽');
  await expectText('9 200 ₽');
  await expectText('8 171,01 ₽');
  await waitForToasts();
  await page.screenshot({ path: `${outDir}/03-history.png`, fullPage: false });

  // Search and type filtering.
  await page.locator('.search-field input').fill('ночная');
  await page.waitForTimeout(300);
  assert.equal(await page.locator('.history-row').count(), 1, 'Search should find night shift');
  await page.locator('.search-field input').fill('');
  await page.getByRole('button', { name: 'Выходные', exact: true }).click();
  await page.waitForTimeout(300);
  assert.equal(await page.locator('.history-row').count(), 1, 'Weekend filter');
  await page.getByRole('button', { name: 'Все', exact: true }).click();
  await page.waitForTimeout(300);

  // 5. Statistics.
  await goTab('Аналитика');
  await expectText('31 ч');
  await expectText('33 268,18 ₽');
  await expectText('Самый загруженный');
  await expectText('Январь');
  await waitForToasts();
  await page.screenshot({ path: `${outDir}/04-stats.png`, fullPage: false });

  // 6. Calendar: December cell, January holidays and full extra, February holiday.
  await goTab('Календарь');
  const decCell = page.locator('.calendar-cell[aria-label^="10 декабря 2026"]');
  assert.ok((await decCell.innerText()).includes('3'), 'Dec 10 should show 3 h');
  assert.ok((await decCell.getAttribute('class')).includes('is-overtime'));
  await page.locator('.calendar-toolbar__title').click();
  await page.getByRole('button', { name: 'Январь', exact: true }).click();
  await page.waitForTimeout(500);
  const holidayCell = page.locator('.calendar-cell[aria-label^="7 января 2026"]');
  assert.ok((await holidayCell.getAttribute('class')).includes('is-holiday'), 'Jan 7 is holiday');
  const saturdayCell = page.locator('.calendar-cell[aria-label^="17 января 2026"]');
  assert.ok((await saturdayCell.getAttribute('class')).includes('is-full-extra'), 'Saturday is full extra');
  const overtimeCell = page.locator('.calendar-cell[aria-label^="13 января 2026"]');
  assert.ok((await overtimeCell.getAttribute('class')).includes('is-overtime'), 'Jan 13 overtime');
  assert.ok((await overtimeCell.innerText()).includes('3'), 'Jan 13 shows 3 h');
  await waitForToasts();
  await page.screenshot({ path: `${outDir}/05-calendar-january.png`, fullPage: false });
  await page.locator('.calendar-toolbar__title').click();
  await page.getByRole('button', { name: 'Февраль', exact: true }).click();
  await page.waitForTimeout(400);
  const febHoliday = page.locator('.calendar-cell[aria-label^="23 февраля 2026"]');
  assert.ok((await febHoliday.getAttribute('class')).includes('is-full-extra'), 'Holiday shift purple');
  assert.ok((await febHoliday.getAttribute('class')).includes('is-holiday'), 'Holiday marker');

  // 7. Persistence after reload.
  await page.reload({ waitUntil: 'networkidle' });
  await page.waitForTimeout(700);
  await goTab('История');
  await expectText('33 268,18 ₽');
  await expectText('31 ч');

  // 8. Settings route and change multiplier, then restore.
  await openSettings();
  await expectText('Производственный календарь РФ');
  await waitForToasts();
  await page.screenshot({ path: `${outDir}/06-settings.png`, fullPage: false });
  const multiplier = page.locator('.settings-field').filter({ hasText: 'Коэффициент переработки' }).locator('input');
  await multiplier.fill('2');
  await page.getByRole('button', { name: 'Сохранить параметры', exact: true }).click();
  await page.waitForTimeout(500);
  await closeSettings();
  await goTab('История');
  await expectText('44 357,58 ₽');
  await openSettings();
  await page.locator('.settings-field').filter({ hasText: 'Коэффициент переработки' }).locator('input').fill('1,5');
  await page.getByRole('button', { name: 'Сохранить параметры', exact: true }).click();
  await page.waitForTimeout(500);
  await closeSettings();
  await goTab('История');
  await expectText('33 268,18 ₽');

  // 9. Exports: CSV, XLSX, PDF.
  const downloadFile = async (locator, filename) => {
    const [download] = await Promise.all([page.waitForEvent('download', { timeout: 60000 }), locator.click()]);
    const target = path.join(downloadsDir, filename);
    await download.saveAs(target);
    console.log('downloaded', download.suggestedFilename(), fs.statSync(target).size);
    return target;
  };
  const csvPath = await downloadFile(page.locator('.export-button').nth(1), 'report.csv');
  const csv = fs.readFileSync(csvPath, 'utf8');
  assert.ok(csv.includes('Дата;День недели;Тип дня'), 'CSV header');
  assert.ok(csv.includes('10.12.2026'), 'CSV December row');
  assert.ok(csv.includes('33268,18'), 'CSV total');
  const xlsxPath = await downloadFile(page.locator('.export-button').nth(0), 'report.xlsx');
  const workbook = XLSX.read(fs.readFileSync(xlsxPath), { type: 'buffer' });
  const sheet = workbook.Sheets[workbook.SheetNames[0]];
  const rows = XLSX.utils.sheet_to_json(sheet, { header: 1 });
  assert.ok(rows.length >= 8, 'XLSX has rows');
  assert.equal(rows[0][0], 'Дата');
  assert.ok(rows.some((row) => String(row[0]).includes('10.12.2026')), 'XLSX December row');
  const pdfPath = await downloadFile(page.locator('.export-button').nth(2), 'report.pdf');
  const pdfBytes = fs.readFileSync(pdfPath);
  assert.equal(pdfBytes.subarray(0, 4).toString(), '%PDF', 'PDF signature');
  const pdf = await PDFDocument.load(pdfBytes);
  assert.ok(pdf.getPageCount() >= 1, 'PDF pages');
  assert.ok(pdfBytes.length > 10000, 'PDF not empty');
  await waitForToasts();
  await page.screenshot({ path: `${outDir}/07-history-exports.png`, fullPage: false });

  // 10. Backup export and restore.
  await openSettings();
  const backupPath = path.join(downloadsDir, 'backup.json');
  const [backupDownload] = await Promise.all([
    page.waitForEvent('download', { timeout: 30000 }),
    page.getByRole('button', { name: 'Скачать копию', exact: false }).click(),
  ]);
  await backupDownload.saveAs(backupPath);
  const backup = JSON.parse(fs.readFileSync(backupPath, 'utf8'));
  assert.equal(backup.format, 'pererabotki-backup');
  assert.equal(backup.shifts.length, 6);
  assert.equal(backup.salaries.length, 2);
  assert.ok(backup.calendars.length >= 4);
  await closeSettings();
  await goTab('Обзор');
  await addShift({ date: '2026-12-11', start: '08:00', end: '17:00' });
  await goTab('История');
  assert.equal(await page.locator('.history-row').count(), 7, 'Temporary shift before restore');
  await openSettings();
  await page.locator('input[type=file]').setInputFiles(backupPath);
  await page.locator('.sheet').waitFor({ state: 'visible', timeout: 10000 });
  await page.locator('.sheet__footer .button--primary').click();
  await page.locator('.sheet').waitFor({ state: 'detached', timeout: 10000 });
  await page.waitForTimeout(500);
  await goTab('История');
  assert.equal(await page.locator('.history-row').count(), 6, 'Restore removes temporary shift');
  await expectText('33 268,18 ₽');

  // 11. Offline PWA: wait for service worker, then load without network.
  await page.evaluate(async () => {
    if ('serviceWorker' in navigator) await navigator.serviceWorker.ready;
  });
  if (!(await page.evaluate(() => Boolean(navigator.serviceWorker.controller)))) {
    await page.reload({ waitUntil: 'networkidle' });
    await page.waitForTimeout(1200);
  }
  assert.ok(
    await page.evaluate(() => Boolean(navigator.serviceWorker.controller)),
    'Service worker should control the page',
  );
  await context.setOffline(true);
  await page.reload({ waitUntil: 'domcontentloaded', timeout: 30000 });
  await page.locator('.tabbar').waitFor({ state: 'visible', timeout: 30000 });
  await page.waitForTimeout(900);
  await expectText('История');
  await goTab('Календарь');
  await expectText('Календарь');
  await expectText('Итоги месяца');
  await page.screenshot({ path: `${outDir}/08-offline-calendar.png`, fullPage: false });
  await context.setOffline(false);
  await page.waitForTimeout(500);

  // 12. Manual calendar correction changes the calculation; reset restores it.
  await openSettings();
  await page.locator('.manual-calendar__form input[type=date]').fill('2026-01-17');
  await page.locator('.manual-calendar select').selectOption('workday');
  await page.getByRole('button', { name: 'Применить корректировку', exact: true }).click();
  await page.waitForTimeout(500);
  await closeSettings();
  await goTab('История');
  await expectText('24 355,74 ₽');
  await openSettings();
  const overrideRow = page.locator('.override-row').filter({ hasText: '17.01.2026' });
  assert.equal(await overrideRow.count(), 1, 'Override row exists');
  await overrideRow.getByRole('button', { name: 'Сбросить корректировку' }).click();
  await page.waitForTimeout(500);
  await closeSettings();
  await goTab('История');
  await expectText('33 268,18 ₽');

  // 13. Edit and delete a shift through the editor.
  const regularRow = page.locator('.history-row').filter({ hasText: 'Обычная смена' });
  assert.equal(await regularRow.count(), 1, 'Regular shift row');
  await regularRow.click();
  await page.locator('.sheet .time-input').nth(1).fill('18:00');
  await page.locator('.sheet__footer .button--primary').click();
  await page.locator('.sheet').waitFor({ state: 'detached', timeout: 10000 });
  await page.waitForTimeout(500);
  await expectText('34 418,18 ₽');
  await page.locator('.history-row').filter({ hasText: 'Обычная смена' }).click();
  await page.locator('.sheet__footer .button--icon-danger').click();
  await page.locator('.sheet__footer').getByRole('button', { name: 'Удалить', exact: true }).click();
  await page.waitForFunction(() => document.querySelectorAll('.sheet').length === 0, null, {
    timeout: 10000,
  });
  await page.waitForTimeout(500);
  assert.equal(await page.locator('.history-row').count(), 5, 'Shift deleted');
  await expectText('33 268,18 ₽');

  // 14. Date filter.
  await page.locator('.filter-toggle').click();
  await page.locator('.date-filters input[type=date]').nth(0).fill('2026-12-01');
  await page.locator('.date-filters input[type=date]').nth(1).fill('2026-12-31');
  await page.waitForTimeout(350);
  assert.equal(await page.locator('.history-row').count(), 1, 'December date filter');
  await page.getByRole('button', { name: 'Сбросить фильтры', exact: false }).click();
  await page.waitForTimeout(300);

  // 15. Full extra toggle on a working day.
  await goTab('Обзор');
  await addShift({ date: '2026-01-14', start: '18:00', end: '20:00', comment: 'Полная смена', fullExtra: true });
  await goTab('История');
  await expectText('42 468,18 ₽');
  await page.locator('.history-row').filter({ hasText: 'Полная смена' }).click();
  await page.locator('.sheet__footer .button--icon-danger').click();
  await page.locator('.sheet__footer').getByRole('button', { name: 'Удалить', exact: true }).click();
  await page.waitForFunction(() => document.querySelectorAll('.sheet').length === 0, null, {
    timeout: 10000,
  });
  await page.waitForTimeout(500);
  await expectText('33 268,18 ₽');

  // 16. Salary edit and deletion.
  await goTab('Зарплата');
  await page.locator('.salary-history-row').filter({ hasText: 'Декабрь 2026' }).click();
  await page.locator('.salary-editor input[inputmode=decimal]').nth(0).fill('130000');
  await page.locator('.sheet__footer').getByRole('button', { name: 'Сохранить изменения', exact: true }).click();
  await page.locator('.sheet').waitFor({ state: 'detached' });
  await goTab('История');
  await expectText('33 344,86 ₽');
  await goTab('Зарплата');
  await page.locator('.salary-history-row').filter({ hasText: 'Декабрь 2026' }).click();
  await page.locator('.salary-editor input[inputmode=decimal]').nth(0).fill('127000');
  await page.locator('.sheet__footer').getByRole('button', { name: 'Сохранить изменения', exact: true }).click();
  await page.locator('.sheet').waitFor({ state: 'detached' });
  await page.locator('.page-header__actions button[aria-label="Добавить зарплату"]').click();
  await page.locator('input[type=month]').fill('2027-01');
  await page.locator('.salary-editor input[inputmode=decimal]').nth(0).fill('150000');
  await page.locator('.sheet__footer').getByRole('button', { name: 'Добавить зарплату', exact: true }).click();
  await page.locator('.sheet').waitFor({ state: 'detached' });
  assert.equal(await page.locator('.salary-history-row').count(), 3, 'Future salary added');
  await page.locator('.salary-history-row').filter({ hasText: 'Январь 2027' }).click();
  await page.locator('.sheet__footer .button--icon-danger').click();
  await page.locator('.sheet__footer').getByRole('button', { name: 'Удалить', exact: true }).click();
  await page.waitForFunction(() => document.querySelectorAll('.sheet').length === 0, null, {
    timeout: 10000,
  });
  assert.equal(await page.locator('.salary-history-row').count(), 2, 'Future salary deleted');

  // 17. Currency settings.
  await openSettings();
  await page.locator('.currency-option').filter({ hasText: 'USD' }).click();
  await page.waitForTimeout(400);
  await closeSettings();
  await goTab('История');
  await expectText('$');
  await openSettings();
  await page.locator('.currency-option').filter({ hasText: 'RUB' }).click();
  await page.waitForTimeout(400);
  await closeSettings();

  // 18. Custom statistics period.
  await goTab('Аналитика');
  await page.getByRole('tab', { name: 'Период', exact: true }).click();
  await page.waitForTimeout(300);
  await page.locator('.custom-period input').nth(0).fill('2026-01-01');
  await page.locator('.custom-period input').nth(1).fill('2026-02-28');
  await page.waitForTimeout(500);
  await expectText('28 ч');
  await expectText('30 021,01 ₽');
  await page.getByRole('tab', { name: 'Год', exact: true }).click();
  await page.waitForTimeout(300);

  // 19. Compact viewport: no horizontal overflow on every screen.
  await page.setViewportSize({ width: 375, height: 812 });
  for (const tab of ['Обзор', 'Календарь', 'История', 'Аналитика', 'Зарплата']) {
    await goTab(tab);
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    );
    assert.ok(overflow <= 0, `${tab} has horizontal overflow: ${overflow}px`);
  }

  // 20. Dark theme.
  await openSettings();
  await page.getByRole('tab', { name: 'Тёмная', exact: true }).click();
  await page.waitForTimeout(500);
  assert.equal(await page.evaluate(() => document.documentElement.dataset.theme), 'dark');
  await closeSettings();
  await goTab('Обзор');
  await page.screenshot({ path: `${outDir}/09-dark-home.png`, fullPage: false });
  await goTab('Календарь');
  await page.screenshot({ path: `${outDir}/10-dark-calendar.png`, fullPage: false });
  await openSettings();
  await page.getByRole('tab', { name: 'Системная', exact: true }).click();
  await page.waitForTimeout(300);

  console.log('CORE TESTS PASSED');
  console.log('messages', messages);
} catch (error) {
  await page.screenshot({ path: `${outDir}/failure.png`, fullPage: true });
  console.error('TEST FAILED');
  console.error(error);
  console.error('messages', messages);
  process.exitCode = 1;
} finally {
  await browser.close();
}
