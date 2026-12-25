'use client';

import type { Currency, MoneyAmount } from '@/types/trade';
import { CURRENCIES } from '@/lib/format';
import { NumericInput } from './NumericInput';

export interface MoneyAmountInputProps {
  id: string;
  label: string;
  value: MoneyAmount;
  onChange: (next: MoneyAmount) => void;
  hint?: string;
  placeholder?: string;
}

export function MoneyAmountInput({
  id,
  label,
  value,
  onChange,
  hint,
  placeholder = '0.00',
}: MoneyAmountInputProps) {
  const currencyId = `${id}-currency`;

  return (
    <div className="space-y-1">
      <label
        htmlFor={id}
        className="block text-xs font-semibold text-slate-700"
      >
        {label}
      </label>
      <div className="flex rounded-lg border border-slate-200 bg-white shadow-xs transition-colors focus-within:border-blue-600 focus-within:ring-1 focus-within:ring-blue-600/20 hover:border-slate-300">
        <NumericInput
          id={id}
          value={value.amount}
          onValueChange={(amount) => onChange({ ...value, amount })}
          min={0}
          placeholder={placeholder}
          className="w-full min-w-0 rounded-l-lg bg-transparent px-3 py-2 text-sm font-medium text-slate-900 placeholder:text-slate-400 focus:outline-none"
        />
        <label htmlFor={currencyId} className="sr-only">
          {label} para birimi
        </label>
        <select
          id={currencyId}
          value={value.currency}
          onChange={(e) =>
            onChange({ ...value, currency: e.target.value as Currency })
          }
          className="shrink-0 rounded-r-lg border-l border-slate-200 bg-slate-50 px-2.5 py-2 text-xs font-bold text-slate-700 transition-colors hover:bg-slate-100 focus:outline-none cursor-pointer"
        >
          {CURRENCIES.map((curr) => (
            <option key={curr} value={curr}>
              {curr}
            </option>
          ))}
        </select>
      </div>
      {hint && <p className="text-[11px] text-slate-500">{hint}</p>}
    </div>
  );
}
