import { describe, expect, it } from 'vitest';
import {
  centsToInputString,
  computeEffectiveFxRate,
  convertForeignToPhpCents,
  formatForeign,
  formatPhp,
  parseCurrencyInputToCents,
} from '@/domain/money';

describe('money utilities', () => {
  it('parses formatted strings into exact integer centavos without float drift', () => {
    expect(parseCurrencyInputToCents('19.99')).toBe(1999);
    expect(parseCurrencyInputToCents('₱1,250.50')).toBe(125050);
    expect(parseCurrencyInputToCents('A$850')).toBe(85000);
    expect(parseCurrencyInputToCents('0.1 + 0.2')).toBeNull();
    expect(parseCurrencyInputToCents('0', { allowZero: true })).toBe(0);
    expect(parseCurrencyInputToCents('0')).toBeNull();
    expect(parseCurrencyInputToCents('-100', { allowNegative: true })).toBe(-10000);
  });

  it('converts foreign cents to PHP centavos and back-calculates effective FX rate', () => {
    // A$850.00 (85000) * 38.00 - ₱150.00 fee (15000) = ₱32,150.00 (3215000)
    const netPhp = convertForeignToPhpCents(85000, 38.0, 15000);
    expect(netPhp).toBe(3215000);

    // Effective FX when user received ₱32,000.00 for A$850.00
    expect(computeEffectiveFxRate(85000, 3200000)).toBe(37.6471);
  });

  it('formats PHP and foreign currencies cleanly', () => {
    expect(formatPhp(3215050)).toContain('32,150.50');
    expect(formatPhp(-5000)).toMatch(/^-/);
    expect(formatForeign(85000, 'AUD')).toContain('850.00');
    expect(centsToInputString(125000)).toBe('1250');
    expect(centsToInputString(125050)).toBe('1250.50');
  });
});
