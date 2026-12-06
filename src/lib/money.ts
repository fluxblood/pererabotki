import type { CurrencyCode } from '../types';
import { round2 } from './dates';

export interface CurrencyOption {
  code: CurrencyCode;
  symbol: string;
  name: string;
}

export const CURRENCIES: CurrencyOption[] = [
  { code: 'RUB', symbol: '₽', name: 'Российский рубль' },
  { code: 'USD', symbol: '$', name: 'Доллар США' },
  { code: 'EUR', symbol: '€', name: 'Евро' },
  { code: 'KZT', symbol: '₸', name: 'Казахстанский тенге' },
  { code: 'BYN', symbol: 'Br', name: 'Белорусский рубль' },
];

export function currencySymbol(code: CurrencyCode): string {
  return CURRENCIES.find((item) => item.code === code)?.symbol ?? '₽';
}

export function formatMoney(value: number, currency: CurrencyCode = 'RUB'): string {
  const safe = Number.isFinite(value) ? value : 0;
  return new Intl.NumberFormat('ru-RU', {
    style: 'currency',
    currency,
    minimumFractionDigits: Math.abs(safe % 1) < 0.005 ? 0 : 2,
    maximumFractionDigits: 2,
  }).format(safe);
}

export function formatMoneyExact(value: number, currency: CurrencyCode = 'RUB'): string {
  const safe = Number.isFinite(value) ? value : 0;
  return new Intl.NumberFormat('ru-RU', {
    style: 'currency',
    currency,
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(safe);
}

export function formatMoneyCompact(value: number, currency: CurrencyCode = 'RUB'): string {
  const safe = Number.isFinite(value) ? value : 0;
  const abs = Math.abs(safe);
  const symbol = currencySymbol(currency);
  let number: string;
  if (abs >= 1_000_000) {
    number = `${new Intl.NumberFormat('ru-RU', { maximumFractionDigits: 1 }).format(safe / 1_000_000)} млн`;
  } else if (abs >= 1_000) {
    number = `${new Intl.NumberFormat('ru-RU', { maximumFractionDigits: 1 }).format(safe / 1_000)} тыс.`;
  } else {
    number = new Intl.NumberFormat('ru-RU', { maximumFractionDigits: 0 }).format(safe);
  }
  return `${number} ${symbol}`;
}

export function afterTax(amount: number, taxRate: number): number {
  return round2(amount * (1 - Math.min(100, Math.max(0, taxRate)) / 100));
}

export function taxAmount(amount: number, taxRate: number): number {
  return round2(amount * (Math.min(100, Math.max(0, taxRate)) / 100));
}
