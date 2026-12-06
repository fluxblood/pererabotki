import type { CurrencyCode, ShiftCalculation } from '../types';
import {
  formatDateShort,
  formatNumber,
  weekRange,
  WEEKDAYS_LONG,
  isoWeekday,
} from './dates';
import { currencySymbol, formatMoney } from './money';
import { downloadBlob } from './backup';

export type ReportFormat = 'xlsx' | 'csv' | 'pdf';

export interface ReportRow {
  date: string;
  weekday: string;
  type: string;
  start: string;
  end: string;
  breakMinutes: number;
  overtimeHours: number;
  hourlyRate: number;
  amount: number;
  amountAfterTax: number;
  comment: string;
  crossesMidnight: boolean;
}

export interface ReportMeta {
  periodLabel: string;
  start: string;
  end: string;
  currency: CurrencyCode;
  taxRate: number;
  generatedAt: Date;
}

export interface ReportSummary {
  count: number;
  hours: number;
  amount: number;
  amountAfterTax: number;
  averageRate: number;
}

export function buildReportRows(calculations: ShiftCalculation[]): ReportRow[] {
  return [...calculations]
    .sort((a, b) => a.shift.date.localeCompare(b.shift.date))
    .map((calc) => {
      const type = calc.day.isHoliday
        ? 'Праздник'
        : !calc.day.isWorking
          ? 'Выходной'
          : calc.isFullExtra
            ? 'Доп. смена'
            : 'Рабочий';
      return {
        date: calc.shift.date,
        weekday: WEEKDAYS_LONG[isoWeekday(calc.shift.date) - 1],
        type,
        start: calc.shift.start,
        end: calc.shift.end,
        breakMinutes: calc.shift.breakMinutes,
        overtimeHours: calc.overtimeHours,
        hourlyRate: calc.hourlyRate,
        amount: calc.amount,
        amountAfterTax: calc.amountAfterTax,
        comment: calc.shift.comment,
        crossesMidnight: calc.crossesMidnight,
      };
    });
}

export function summarizeReport(rows: ReportRow[]): ReportSummary {
  const hours = rows.reduce((sum, row) => sum + row.overtimeHours, 0);
  const amount = rows.reduce((sum, row) => sum + row.amount, 0);
  const amountAfterTax = rows.reduce((sum, row) => sum + row.amountAfterTax, 0);
  return {
    count: rows.length,
    hours: Math.round(hours * 100) / 100,
    amount: Math.round(amount * 100) / 100,
    amountAfterTax: Math.round(amountAfterTax * 100) / 100,
    averageRate: hours > 0 ? amount / hours : 0,
  };
}

function filename(format: ReportFormat, start: string, end: string): string {
  const suffix = start === end ? start : `${start}_${end}`;
  return `pererabotki_${suffix}.${format}`;
}

function csvCell(value: string | number): string {
  const text = String(value);
  if (/[";\n\r]/.test(text)) return `"${text.replace(/"/g, '""')}"`;
  return text;
}

function decimal(value: number, digits = 2): string {
  return value.toFixed(digits).replace('.', ',');
}

export function exportCsv(rows: ReportRow[], meta: ReportMeta): string {
  const header = [
    'Дата',
    'День недели',
    'Тип дня',
    'Начало',
    'Окончание',
    'Перерыв, мин',
    'Часы переработки',
    'Ставка за час',
    'Сумма',
    'НДФЛ',
    'Сумма после НДФЛ',
    'Комментарий',
  ];
  const lines = [header.map(csvCell).join(';')];
  for (const row of rows) {
    lines.push(
      [
        formatDateShort(row.date),
        row.weekday,
        row.type,
        row.start,
        row.end,
        row.breakMinutes,
        decimal(row.overtimeHours),
        decimal(row.hourlyRate),
        decimal(row.amount),
        decimal(row.amount - row.amountAfterTax),
        decimal(row.amountAfterTax),
        row.comment,
      ]
        .map(csvCell)
        .join(';'),
    );
  }
  const summary = summarizeReport(rows);
  lines.push('');
  lines.push(
    [
      'Итого',
      `${summary.count} смен`,
      '',
      '',
      '',
      '',
      decimal(summary.hours),
      decimal(summary.averageRate),
      decimal(summary.amount),
      decimal(summary.amount - summary.amountAfterTax),
      decimal(summary.amountAfterTax),
      meta.periodLabel,
    ]
      .map(csvCell)
      .join(';'),
  );
  const name = filename('csv', meta.start, meta.end);
  downloadBlob(new Blob([`\uFEFF${lines.join('\r\n')}`], { type: 'text/csv;charset=utf-8' }), name);
  return name;
}

export async function exportXlsx(rows: ReportRow[], meta: ReportMeta): Promise<string> {
  const XLSX = await import('xlsx');
  const symbol = currencySymbol(meta.currency);
  const header = [
    'Дата',
    'День недели',
    'Тип дня',
    'Начало',
    'Окончание',
    'Перерыв, мин',
    'Часы переработки',
    `Ставка, ${symbol}/ч`,
    `Сумма, ${symbol}`,
    `НДФЛ, ${symbol}`,
    `После НДФЛ, ${symbol}`,
    'Комментарий',
  ];
  const data: (string | number)[][] = [header];
  for (const row of rows) {
    data.push([
      formatDateShort(row.date),
      row.weekday,
      row.type,
      row.start,
      row.end,
      row.breakMinutes,
      row.overtimeHours,
      Math.round(row.hourlyRate * 100) / 100,
      Math.round(row.amount * 100) / 100,
      Math.round((row.amount - row.amountAfterTax) * 100) / 100,
      Math.round(row.amountAfterTax * 100) / 100,
      row.comment,
    ]);
  }
  const summary = summarizeReport(rows);
  data.push([]);
  data.push([
    'Итого',
    `${summary.count} смен`,
    '',
    '',
    '',
    '',
    summary.hours,
    Math.round(summary.averageRate * 100) / 100,
    summary.amount,
    Math.round((summary.amount - summary.amountAfterTax) * 100) / 100,
    summary.amountAfterTax,
    meta.periodLabel,
  ]);
  const worksheet = XLSX.utils.aoa_to_sheet(data);
  worksheet['!cols'] = [
    { wch: 12 },
    { wch: 13 },
    { wch: 13 },
    { wch: 9 },
    { wch: 10 },
    { wch: 12 },
    { wch: 16 },
    { wch: 13 },
    { wch: 14 },
    { wch: 12 },
    { wch: 15 },
    { wch: 32 },
  ];
  worksheet['!rows'] = [{ hpt: 24 }];
  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, worksheet, 'Переработки');
  const arrayBuffer = XLSX.write(workbook, { bookType: 'xlsx', type: 'array' }) as ArrayBuffer;
  const name = filename('xlsx', meta.start, meta.end);
  downloadBlob(
    new Blob([arrayBuffer], {
      type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    }),
    name,
  );
  return name;
}

const PDF_PAGE_WIDTH = 841.89;
const PDF_PAGE_HEIGHT = 595.28;
const PDF_MARGIN = 36;

function fitText(
  text: string,
  maxWidth: number,
  font: { widthOfTextAtSize: (text: string, size: number) => number },
  size: number,
): string {
  if (font.widthOfTextAtSize(text, size) <= maxWidth) return text;
  let result = text;
  while (result.length > 1 && font.widthOfTextAtSize(`${result}…`, size) > maxWidth) {
    result = result.slice(0, -1);
  }
  return `${result}…`;
}

export async function exportPdf(rows: ReportRow[], meta: ReportMeta): Promise<string> {
  const [{ PDFDocument, rgb }, fontkitModule] = await Promise.all([
    import('pdf-lib'),
    import('@pdf-lib/fontkit'),
  ]);
  const fontkit = fontkitModule.default;
  const doc = await PDFDocument.create();
  doc.registerFontkit(fontkit);
  doc.setTitle(`Переработки — ${meta.periodLabel}`);
  doc.setAuthor('Переработки');
  doc.setCreator('Переработки PWA');

  const base = import.meta.env.BASE_URL;
  const [regularResponse, boldResponse] = await Promise.all([
    fetch(`${base}fonts/NotoSans-Regular.ttf`),
    fetch(`${base}fonts/NotoSans-Bold.ttf`),
  ]);
  if (!regularResponse.ok || !boldResponse.ok) {
    throw new Error('Не удалось загрузить шрифт для PDF');
  }
  const [regularBytes, boldBytes] = await Promise.all([
    regularResponse.arrayBuffer(),
    boldResponse.arrayBuffer(),
  ]);
  const font = await doc.embedFont(new Uint8Array(regularBytes), { subset: true });
  const bold = await doc.embedFont(new Uint8Array(boldBytes), { subset: true });

  const ink = rgb(0.09, 0.11, 0.16);
  const muted = rgb(0.42, 0.46, 0.54);
  const blue = rgb(0.04, 0.48, 0.96);
  const purple = rgb(0.48, 0.36, 0.93);
  const pale = rgb(0.95, 0.97, 1);
  const line = rgb(0.88, 0.91, 0.96);
  const white = rgb(1, 1, 1);
  const symbol = currencySymbol(meta.currency);
  const summary = summarizeReport(rows);

  const columns = [
    { key: 'date', label: 'Дата', width: 64 },
    { key: 'weekday', label: 'День', width: 58 },
    { key: 'type', label: 'Тип', width: 66 },
    { key: 'start', label: 'Начало', width: 42 },
    { key: 'end', label: 'Конец', width: 42 },
    { key: 'break', label: 'Перерыв', width: 45 },
    { key: 'hours', label: 'Часы', width: 40 },
    { key: 'rate', label: `Ставка, ${symbol}`, width: 68 },
    { key: 'amount', label: `Сумма, ${symbol}`, width: 68 },
    { key: 'net', label: `На руки, ${symbol}`, width: 68 },
    { key: 'comment', label: 'Комментарий', width: 190 },
  ] as const;

  const tableWidth = columns.reduce((sum, column) => sum + column.width, 0);
  const tableX = (PDF_PAGE_WIDTH - tableWidth) / 2;
  let page = doc.addPage([PDF_PAGE_WIDTH, PDF_PAGE_HEIGHT]);
  let y = PDF_PAGE_HEIGHT - PDF_MARGIN;

  const drawFooter = (targetPage: typeof page, pageNumber: number) => {
    const footerY = 22;
    targetPage.drawLine({
      start: { x: PDF_MARGIN, y: footerY + 12 },
      end: { x: PDF_PAGE_WIDTH - PDF_MARGIN, y: footerY + 12 },
      thickness: 0.5,
      color: line,
    });
    targetPage.drawText('Переработки · данные хранятся только на устройстве', {
      x: PDF_MARGIN,
      y: footerY,
      size: 7.5,
      font,
      color: muted,
    });
    const pageLabel = `Страница ${pageNumber}`;
    targetPage.drawText(pageLabel, {
      x: PDF_PAGE_WIDTH - PDF_MARGIN - font.widthOfTextAtSize(pageLabel, 7.5),
      y: footerY,
      size: 7.5,
      font,
      color: muted,
    });
  };

  const drawHeader = () => {
    page.drawRectangle({
      x: 0,
      y: PDF_PAGE_HEIGHT - 8,
      width: PDF_PAGE_WIDTH,
      height: 8,
      color: blue,
    });
    page.drawRectangle({
      x: PDF_PAGE_WIDTH * 0.55,
      y: PDF_PAGE_HEIGHT - 8,
      width: PDF_PAGE_WIDTH * 0.45,
      height: 8,
      color: purple,
    });
    page.drawText('ПЕРЕРАБОТКИ', {
      x: PDF_MARGIN,
      y: y - 16,
      size: 9,
      font: bold,
      color: blue,
    });
    page.drawText('Отчёт по сменам', {
      x: PDF_MARGIN,
      y: y - 43,
      size: 23,
      font: bold,
      color: ink,
    });
    const period = fitText(meta.periodLabel, 400, font, 11);
    page.drawText(period, {
      x: PDF_MARGIN,
      y: y - 61,
      size: 11,
      font,
      color: muted,
    });
    const generated = `Сформировано ${meta.generatedAt.toLocaleDateString('ru-RU')} в ${meta.generatedAt.toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' })}`;
    page.drawText(generated, {
      x: PDF_PAGE_WIDTH - PDF_MARGIN - font.widthOfTextAtSize(generated, 8.5),
      y: y - 15,
      size: 8.5,
      font,
      color: muted,
    });

    const cards = [
      ['Смен', String(summary.count)],
      ['Часов', formatNumber(summary.hours, 2)],
      ['Начислено', formatMoney(summary.amount, meta.currency).replace(/\u00a0/g, ' ')],
      ['После НДФЛ', formatMoney(summary.amountAfterTax, meta.currency).replace(/\u00a0/g, ' ')],
      ['Средняя ставка', `${formatNumber(summary.averageRate, 2)} ${symbol}`],
    ] as [string, string][];
    const cardGap = 9;
    const cardWidth = (tableWidth - cardGap * (cards.length - 1)) / cards.length;
    const cardY = y - 148;
    cards.forEach(([label, value], index) => {
      const x = tableX + index * (cardWidth + cardGap);
      page.drawRectangle({
        x,
        y: cardY,
        width: cardWidth,
        height: 54,
        color: pale,
        borderColor: line,
        borderWidth: 0.6,
      });
      page.drawText(label, { x: x + 10, y: cardY + 34, size: 7.5, font, color: muted });
      page.drawText(fitText(value, cardWidth - 20, bold, 12), {
        x: x + 10,
        y: cardY + 13,
        size: 12,
        font: bold,
        color: ink,
      });
    });
    y = cardY - 20;
  };

  const drawTableHeader = () => {
    page.drawRectangle({
      x: tableX,
      y: y - 22,
      width: tableWidth,
      height: 22,
      color: rgb(0.09, 0.12, 0.18),
    });
    let x = tableX;
    for (const column of columns) {
      page.drawText(column.label, {
        x: x + 5,
        y: y - 15,
        size: 7.2,
        font: bold,
        color: white,
      });
      x += column.width;
    }
    y -= 22;
  };

  drawHeader();
  drawTableHeader();

  const rowHeight = 23;
  rows.forEach((row, index) => {
    if (y - rowHeight < 42) {
      page = doc.addPage([PDF_PAGE_WIDTH, PDF_PAGE_HEIGHT]);
      y = PDF_PAGE_HEIGHT - PDF_MARGIN;
      page.drawText('Отчёт по сменам · продолжение', {
        x: PDF_MARGIN,
        y: y - 12,
        size: 10,
        font: bold,
        color: ink,
      });
      y -= 30;
      drawTableHeader();
    }
    if (index % 2 === 0) {
      page.drawRectangle({
        x: tableX,
        y: y - rowHeight,
        width: tableWidth,
        height: rowHeight,
        color: rgb(0.98, 0.985, 1),
      });
    }
    const values = [
      formatDateShort(row.date),
      row.weekday.slice(0, 8),
      row.type,
      row.start,
      row.end,
      String(row.breakMinutes),
      formatNumber(row.overtimeHours, 2),
      formatNumber(row.hourlyRate, 2),
      formatNumber(row.amount, 2),
      formatNumber(row.amountAfterTax, 2),
      row.comment || '—',
    ];
    let x = tableX;
    values.forEach((value, columnIndex) => {
      const column = columns[columnIndex];
      const isNumber = columnIndex >= 5;
      const text = fitText(value, column.width - 10, font, 7.4);
      const textWidth = font.widthOfTextAtSize(text, 7.4);
      page.drawText(text, {
        x: isNumber ? x + column.width - 5 - textWidth : x + 5,
        y: y - 15,
        size: 7.4,
        font,
        color: columnIndex === 2 && row.type === 'Праздник' ? rgb(0.82, 0.42, 0.02) : ink,
      });
      x += column.width;
    });
    page.drawLine({
      start: { x: tableX, y: y - rowHeight },
      end: { x: tableX + tableWidth, y: y - rowHeight },
      thickness: 0.35,
      color: line,
    });
    y -= rowHeight;
  });

  if (rows.length === 0) {
    page.drawText('За выбранный период смен нет', {
      x: tableX + 16,
      y: y - 30,
      size: 11,
      font,
      color: muted,
    });
    y -= 48;
  }

  const totalY = Math.max(y - 9, 50);
  page.drawRectangle({
    x: tableX,
    y: totalY - 24,
    width: tableWidth,
    height: 26,
    color: rgb(0.94, 0.965, 1),
    borderColor: line,
    borderWidth: 0.6,
  });
  page.drawText('ИТОГО', {
    x: tableX + 10,
    y: totalY - 16,
    size: 8,
    font: bold,
    color: ink,
  });
  const totalHours = `${formatNumber(summary.hours, 2)} ч`;
  page.drawText(totalHours, {
    x: tableX + 10 + columns.slice(0, 6).reduce((sum, c) => sum + c.width, 0),
    y: totalY - 16,
    size: 8,
    font: bold,
    color: ink,
  });
  page.drawText(`${formatNumber(summary.amount, 2)} ${symbol}`, {
    x:
      tableX +
      10 +
      columns.slice(0, 8).reduce((sum, c) => sum + c.width, 0),
    y: totalY - 16,
    size: 8,
    font: bold,
    color: ink,
  });
  page.drawText(`${formatNumber(summary.amountAfterTax, 2)} ${symbol}`, {
    x:
      tableX +
      10 +
      columns.slice(0, 9).reduce((sum, c) => sum + c.width, 0),
    y: totalY - 16,
    size: 8,
    font: bold,
    color: blue,
  });

  const pages = doc.getPages();
  pages.forEach((target, index) => drawFooter(target, index + 1));
  const bytes = await doc.save();
  const name = filename('pdf', meta.start, meta.end);
  downloadBlob(new Blob([new Uint8Array(bytes)], { type: 'application/pdf' }), name);
  return name;
}

export function defaultReportMeta(
  calculations: ShiftCalculation[],
  currency: CurrencyCode,
  taxRate: number,
): ReportMeta {
  const dates = calculations.map((calc) => calc.shift.date).sort();
  const start = dates[0] ?? new Date().toISOString().slice(0, 10);
  const end = dates[dates.length - 1] ?? start;
  const label =
    start === end
      ? formatDateShort(start)
      : `${formatDateShort(start)} — ${formatDateShort(end)}`;
  return {
    start,
    end,
    periodLabel: label,
    currency,
    taxRate,
    generatedAt: new Date(),
  };
}

export function currentWeekLabel(): string {
  const { start, end } = weekRange(new Date().toISOString().slice(0, 10));
  return `${formatDateShort(start)} — ${formatDateShort(end)}`;
}

export function reportMetaForPeriod(
  start: string,
  end: string,
  label: string,
  currency: CurrencyCode,
  taxRate: number,
): ReportMeta {
  return {
    start,
    end,
    periodLabel: label,
    currency,
    taxRate,
    generatedAt: new Date(),
  };
}
