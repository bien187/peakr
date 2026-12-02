import type { SkiPassFilter, SkiPassInfo } from '@ch-alpineroute/shared';

/**
 * Anzeige des AlpsPass. Welche Gebiete dazugehören, bestimmt das Backend
 * (apps/backend/src/skipass/alpspass.ts); die Aufzählung in den Hinweisen hier
 * muss zur selben Saison passen.
 */
export const SKI_PASS_FILTERS: { value: SkiPassFilter; label: string; hint: string }[] = [
  {
    value: 'alpspass_unlimited',
    label: 'Unbegrenzt',
    hint: 'Adelboden-Lenk, Aletsch Arena, Engelberg-Titlis, Jungfrau Ski Region',
  },
  {
    value: 'alpspass_partner',
    label: '3 Tage (Partner)',
    hint: '4 Vallées, Arosa Lenzerheide, Davos Klosters, Laax, Portes du Soleil, Scuol',
  },
];

const VALID = new Set<string>(SKI_PASS_FILTERS.map((f) => f.value));

/** Gespeicherte Filterwerte prüfen (veraltete oder doppelte Einträge fallen weg). */
export function sanitizePassFilters(raw: unknown): SkiPassFilter[] {
  if (!Array.isArray(raw)) return [];
  return SKI_PASS_FILTERS.map((f) => f.value).filter((v) => raw.includes(v) && VALID.has(v));
}

/** Kurztext für die Filter-Zelle; null = kein Filter. */
export function passFilterSummary(f: SkiPassFilter[]): string | null {
  const u = f.includes('alpspass_unlimited');
  const p = f.includes('alpspass_partner');
  if (u && p) return 'AlpsPass';
  if (u) return 'AlpsPass unbegrenzt';
  if (p) return 'AlpsPass 3 Tage';
  return null;
}

/** Abzeichen auf der Ergebniskarte. */
export function passLabel(p: SkiPassInfo): string {
  return p.tier === 'unlimited' || p.days == null ? p.passName : `${p.passName} · ${p.days} Tage`;
}

/** Ein Satz zur Gültigkeit, z. B. für Tooltip und Detailansicht. */
export function passDescription(p: SkiPassInfo): string {
  const main =
    p.tier === 'unlimited' || p.days == null
      ? `${p.passName} ${p.season}: unbegrenzt gültig (${p.area})`
      : `${p.passName} ${p.season}: ${p.days} freie Tage im Partnergebiet ${p.area}`;
  return p.note ? `${main} · ${p.note}` : main;
}
