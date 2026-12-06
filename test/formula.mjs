import { chromium } from 'playwright-core';
import assert from 'node:assert/strict';

const BASE = process.env.APP_URL ?? 'http://127.0.0.1:4174';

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
});
const page = await context.newPage();
const errors = [];
page.on('pageerror', (error) => errors.push(error.message));

const norm = (value) => value.replace(/\u00a0/g, ' ').replace(/\s+/g, ' ').trim();
const bodyText = async () => norm(await page.locator('body').innerText());
const expectText = async (needle) => {
  const text = await bodyText();
  assert.ok(text.includes(needle), `Expected "${needle}" in:\n${text.slice(0, 1800)}`);
};
const sheet = page.locator('.sheet');
const saveSheet = async () => {
  await sheet.locator('.sheet__footer .button--primary').click();
  await sheet.waitFor({ state: 'detached', timeout: 10000 });
  await page.waitForTimeout(300);
};

try {
  await page.goto(`${BASE}/#/salary`, { waitUntil: 'networkidle' });
  await page.waitForTimeout(700);

  // 92 000 ₽, December 2026 has 22 working days.
  await page.locator('.salary-empty').click();
  await sheet.waitFor({ state: 'visible' });
  await sheet.locator('input[type=month]').fill('2026-12');
  const salaryInputs = sheet.locator('.salary-editor input[inputmode=decimal]');
  await salaryInputs.nth(0).fill('92000');
  await salaryInputs.nth(1).fill('0');
  await saveSheet();
  await expectText('784,09 ₽/ч');

  // Two 10-hour weekend shifts give exactly 20 overtime hours.
  await page.getByRole('button', { name: 'Обзор', exact: true }).click();
  await page.waitForTimeout(400);
  for (const [date, comment] of [
    ['2026-12-05', 'Формула, суббота'],
    ['2026-12-06', 'Формула, воскресенье'],
  ]) {
    await page.locator('.page-header__actions button[aria-label="Добавить смену"]').click();
    await sheet.waitFor({ state: 'visible' });
    await sheet.locator('input[type=date]').fill(date);
    await sheet.locator('.time-input').nth(0).fill('09:00');
    await sheet.locator('.time-input').nth(1).fill('19:00');
    await sheet.locator('input[type=number]').fill('0');
    await sheet.locator('textarea').fill(comment);
    await saveSheet();
  }

  await expectText('15 681,80 ₽');
  await expectText('784,09 ₽');
  await expectText('20 ч');
  await page.waitForTimeout(3500);
  await page.screenshot({ path: 'test/shots/11-formula.png', fullPage: false });

  // Reload proves the source shifts and the recalculated result persist.
  await page.reload({ waitUntil: 'networkidle' });
  await page.waitForTimeout(700);
  await expectText('15 681,80 ₽');
  assert.deepEqual(errors, [], `Page errors: ${errors.join('; ')}`);
  console.log('FORMULA TEST PASSED: 784.09 × 20 = 15 681.80');
} catch (error) {
  await page.screenshot({ path: 'test/shots/formula-failure.png', fullPage: true });
  console.error('FORMULA TEST FAILED');
  console.error(error);
  process.exitCode = 1;
} finally {
  await browser.close();
}
