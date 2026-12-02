import { describe, expect, it } from 'vitest';
import type { SkiPassInfo } from '@ch-alpineroute/shared';
import { passDescription, passFilterSummary, passLabel, sanitizePassFilters } from './skiPass';

const info = (over: Partial<SkiPassInfo>): SkiPassInfo => ({
  pass: 'alpspass', passName: 'AlpsPass', season: '2026/27', tier: 'unlimited', days: null,
  area: 'Jungfrau Ski Region', note: null, url: 'https://www.alpspass.ski', ...over,
});

describe('AlpsPass-Anzeige', () => {
  it('prüft gespeicherte Filterwerte', () => {
    expect(sanitizePassFilters(undefined)).toEqual([]);
    expect(sanitizePassFilters('alpspass_partner')).toEqual([]);
    expect(sanitizePassFilters(['alpspass_partner', 'x', 'alpspass_unlimited', 'alpspass_partner'])).toEqual([
      'alpspass_unlimited',
      'alpspass_partner',
    ]);
  });

  it('fasst den Filter kurz zusammen', () => {
    expect(passFilterSummary([])).toBeNull();
    expect(passFilterSummary(['alpspass_unlimited'])).toBe('AlpsPass unbegrenzt');
    expect(passFilterSummary(['alpspass_partner'])).toBe('AlpsPass 3 Tage');
    expect(passFilterSummary(['alpspass_partner', 'alpspass_unlimited'])).toBe('AlpsPass');
  });

  it('beschreibt unbegrenzte Gebiete und Partnertage samt Einschränkung', () => {
    const jungfrau = info({ note: 'ohne Eigergletscher–Jungfraujoch' });
    expect(passLabel(jungfrau)).toBe('AlpsPass');
    expect(passDescription(jungfrau)).toBe(
      'AlpsPass 2026/27: unbegrenzt gültig (Jungfrau Ski Region) · ohne Eigergletscher–Jungfraujoch',
    );
    const laax = info({ tier: 'partner', days: 3, area: 'Laax' });
    expect(passLabel(laax)).toBe('AlpsPass · 3 Tage');
    expect(passDescription(laax)).toBe('AlpsPass 2026/27: 3 freie Tage im Partnergebiet Laax');
  });
});
