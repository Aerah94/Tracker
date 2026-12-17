import type { ForeignCurrency } from '@/types/tracker';

const phpFormatter = new Intl.NumberFormat('en-PH', {
  style: 'currency',
  currency: 'PHP',
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

const phpWholeFormatter = new Intl.NumberFormat('en-PH', {
  style: 'currency',
  currency: 'PHP',
  minimumFractionDigits: 0,
  maximumFractionDigits: 0,
});

const phpCompactFormatter = new Intl.NumberFormat('en-PH', {
  style: 'currency',
  currency: 'PHP',
  notation: 'compact',
  maximumFractionDigits: 1,
});

const foreignFormatters = new Map<ForeignCurrency, Intl.NumberFormat>();

const CURRENCY_CONFIG: Record<
  ForeignCurrency,
  { locale: string; symbol: string; label: string }
> = {
  AUD: { locale: 'en-AU', symbol: 'A$', label: 'Australian Dollar (AUD)' },
  USD: { locale: 'en-US', symbol: 'US$', label: 'US Dollar (USD)' },
  GBP: { locale: 'en-GB', symbol: '£', label: 'British Pound (GBP)' },
  EUR: { locale: 'en-IE', symbol: '€', label: 'Euro (EUR)' },
  SGD: { locale: 'en-SG', symbol: 'S$', label: 'Singapore Dollar (SGD)' },
};

export const FOREIGN_CURRENCIES: ForeignCurrency[] = ['AUD', 'USD', 'GBP', 'EUR', 'SGD'];

export function getCurrencyMeta(currency: ForeignCurrency) {
  return CURRENCY_CONFIG[currency];
}

function getForeignFormatter(currency: ForeignCurrency): Intl.NumberFormat {
  let fmt = foreignFormatters.get(currency);
  if (!fmt) {
    fmt = new Intl.NumberFormat(CURRENCY_CONFIG[currency].locale, {
      style: 'currency',
      currency,
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    });
    foreignFormatters.set(currency, fmt);
  }
  return fmt;
}

export function formatPhp(
  cents: number,
  opts?: { signed?: boolean; compact?: boolean; omitWholeZeroDecimals?: boolean },
): string {
  const absCents = Math.abs(Math.round(cents));
  const amount = absCents / 100;

  let formatted: string;
  if (opts?.compact && absCents >= 100_000) {
    formatted = phpCompactFormatter.format(amount);
  } else if (opts?.omitWholeZeroDecimals && absCents % 100 === 0) {
    formatted = phpWholeFormatter.format(amount);
  } else {
    formatted = phpFormatter.format(amount);
  }

  if (cents < 0) return `-${formatted}`;
  if (opts?.signed && cents > 0) return `+${formatted}`;
  return formatted;
}

export function formatForeign(cents: number, currency: ForeignCurrency): string {
  const amount = cents / 100;
  const raw = getForeignFormatter(currency).format(amount);
  if (currency === 'AUD' && !raw.includes('A$')) {
    return raw.replace('$', 'A$');
  }
  if (currency === 'USD' && !raw.includes('US$')) {
    return raw.replace('$', 'US$');
  }
  if (currency === 'SGD' && !raw.includes('S$')) {
    return raw.replace('$', 'S$');
  }
  return raw;
}

/**
 * Parses a decimal string or number into integer minor units (cents/centavos)
 * using string splitting so binary float errors like 19.99 * 100 = 1998.9999 never occur.
 */
export function parseCurrencyInputToCents(
  raw: string | number,
  opts?: { allowZero?: boolean; allowNegative?: boolean },
): number | null {
  const text = String(raw)
    .trim()
    .replaceAll(',', '')
    .replace(/^(?:PHP|AUD|USD|GBP|EUR|SGD|A\$|US\$|S\$|[₱$£€])\s*/i, '')
    .trim();

  if (!text) return null;
  const match = /^([+-])?(?:(\d+)(?:\.(\d*))?|\.(\d+))$/.exec(text);
  if (!match) return null;

  const sign = match[1] === '-' ? -1 : 1;
  if (sign < 0 && !opts?.allowNegative) return null;

  const wholePart = match[2] ?? '0';
  const fracPart = match[3] ?? match[4] ?? '';

  const paddedFrac = (fracPart + '000').slice(0, 3);
  let cents = Number(wholePart) * 100 + Number(paddedFrac.slice(0, 2));
  if (Number(paddedFrac[2]) >= 5) {
    cents += 1;
  }

  if (!Number.isSafeInteger(cents)) return null;
  const signed = sign * cents;

  if (!opts?.allowZero && signed === 0) return null;
  if (!opts?.allowNegative && signed < 0) return null;

  return signed;
}

export function centsToInputString(cents: number, alwaysShowDecimals = false): string {
  const abs = Math.abs(Math.round(cents));
  const whole = Math.floor(abs / 100);
  const rem = abs % 100;
  const sign = cents < 0 ? '-' : '';
  if (!alwaysShowDecimals && rem === 0) {
    return `${sign}${whole}`;
  }
  return `${sign}${whole}.${String(rem).padStart(2, '0')}`;
}

export function convertForeignToPhpCents(
  foreignCents: number,
  fxRate: number,
  feePhpCents = 0,
): number {
  if (!Number.isFinite(fxRate) || fxRate <= 0 || foreignCents <= 0) return 0;
  const grossPhpCents = Math.round(foreignCents * fxRate);
  return Math.max(0, grossPhpCents - Math.max(0, Math.round(feePhpCents)));
}

export function computeEffectiveFxRate(
  foreignCents: number,
  netPhpCents: number,
): number | null {
  if (foreignCents <= 0 || netPhpCents <= 0) return null;
  return Math.round((netPhpCents / foreignCents) * 10000) / 10000;
}
