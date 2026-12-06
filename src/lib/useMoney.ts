import { useMemo } from 'react';
import { useAppData } from '../context/AppData';
import {
  afterTax,
  currencySymbol,
  formatMoney,
  formatMoneyCompact,
  formatMoneyExact,
  taxAmount,
} from './money';

export function useMoney() {
  const { settings } = useAppData();
  return useMemo(
    () => ({
      currency: settings.currency,
      symbol: currencySymbol(settings.currency),
      money: (value: number) => formatMoney(value, settings.currency),
      exact: (value: number) => formatMoneyExact(value, settings.currency),
      compact: (value: number) => formatMoneyCompact(value, settings.currency),
      afterTax: (value: number) => afterTax(value, settings.taxRate),
      tax: (value: number) => taxAmount(value, settings.taxRate),
      taxRate: settings.taxRate,
    }),
    [settings.currency, settings.taxRate],
  );
}
