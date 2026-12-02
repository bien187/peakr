import { z } from 'zod';

/**
 * Verbund-Skipässe (zurzeit nur der AlpsPass). Die Liste der Gebiete pflegt das
 * Backend von Hand (apps/backend/src/skipass/alpspass.ts) – es gibt keine
 * Schnittstelle des Anbieters.
 */

/** Unbegrenzt gültig oder nur einige Tage im Partnergebiet. */
export const skiPassTierSchema = z.enum(['unlimited', 'partner']);
export type SkiPassTier = z.infer<typeof skiPassTierSchema>;

/** Filterwerte der Suche: Gebiete, in denen der AlpsPass unbegrenzt bzw. als Partnertage gilt. */
export const skiPassFilterSchema = z.enum(['alpspass_unlimited', 'alpspass_partner']);
export type SkiPassFilter = z.infer<typeof skiPassFilterSchema>;

export const SKI_PASS_FILTER_TIER: Record<SkiPassFilter, SkiPassTier> = {
  alpspass_unlimited: 'unlimited',
  alpspass_partner: 'partner',
};

/** Gilt der Pass in diesem Skigebiet – und wie? */
export const skiPassInfoSchema = z.object({
  pass: z.literal('alpspass'),
  /** Anzeigename, z. B. «AlpsPass». */
  passName: z.string(),
  /** Saison, für die die Liste geprüft ist, z. B. «2026/27». */
  season: z.string(),
  tier: skiPassTierSchema,
  /** Freie Tage im Partnergebiet je Saison; null = unbegrenzt. */
  days: z.number().int().positive().nullable(),
  /** Bergregion bzw. Partnergebiet des Passes, z. B. «Jungfrau Ski Region». */
  area: z.string(),
  /** Einschränkung, z. B. «ohne Eigergletscher–Jungfraujoch». */
  note: z.string().nullable(),
  /** Offizielle Seite des Passes. */
  url: z.string(),
});
export type SkiPassInfo = z.infer<typeof skiPassInfoSchema>;
