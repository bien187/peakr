import type { SkiPassInfo, SkiPassTier } from '@ch-alpineroute/shared';

/**
 * AlpsPass – Saisonabo für vier Bergregionen (unbegrenzt) plus je drei freie
 * Tage in Partnergebieten. Es gibt keine Schnittstelle: die Liste ist von Hand
 * aus https://www.alpspass.ski/de/gebiete übernommen (Saison 2026/27, geprüft
 * am 01.12.2026) und muss zu jeder Saison neu geprüft werden.
 *
 * Schlüssel auf der Peakr-Seite ist wie bei der Liftstatus-Zuordnung die
 * stabile OSM-Referenz des Skigebiets (destination_sources.source_ref), nicht
 * die UUID. Herkunft der Referenz steht in «evidence»:
 *  - liftradar   aus apps/backend/src/lifts/mapping.ts (dort an Anlagennamen geprüft)
 *  - osm_area    OSM-Fläche landuse=winter_sports gleichen Namens, Lage mit dem
 *                Peakr-Gebiet verglichen (Overpass, 01.12.2026)
 *
 * Im Zweifel bleibt ein Gebiet draussen (ALPSPASS_NOT_MAPPED): ein Filter, der
 * ein Gebiet ohne gültigen Pass zeigt, ist schlimmer als ein fehlendes.
 */

export const ALPSPASS = {
  name: 'AlpsPass',
  season: '2026/27',
  url: 'https://www.alpspass.ski',
  checkedAt: '2026-12-01',
  /** Freie Tage je Partnergebiet und Saison. */
  partnerDays: 3,
} as const;

interface AreaSpec {
  tier: SkiPassTier;
  /** Einschränkung, die in Peakr angezeigt wird. */
  note: string | null;
}

/** Bergregionen (unbegrenzt) und Partnergebiete (3 Tage) laut alpspass.ski, Saison 2026/27. */
export const ALPSPASS_AREAS = {
  'Adelboden-Lenk': { tier: 'unlimited', note: null },
  'Aletsch Arena': { tier: 'unlimited', note: null },
  'Engelberg-Titlis': { tier: 'unlimited', note: null },
  'Jungfrau Ski Region': { tier: 'unlimited', note: 'ohne Eigergletscher–Jungfraujoch' },
  '4 Vallées': { tier: 'partner', note: 'Tageskarten an der Kasse beziehen' },
  'Arosa Lenzerheide': { tier: 'partner', note: null },
  'Davos Klosters': { tier: 'partner', note: null },
  'Laax': { tier: 'partner', note: null },
  'Montafon': { tier: 'partner', note: null },
  'Portes du Soleil': { tier: 'partner', note: 'Tageskarten an der Kasse beziehen' },
  'Scuol Motta Naluns': { tier: 'partner', note: null },
} as const satisfies Record<string, AreaSpec>;

export type AlpsPassArea = keyof typeof ALPSPASS_AREAS;

export interface AlpsPassResort {
  /** Stabile Referenz des Peakr-Skigebiets (destination_sources, Quelle «osm»). */
  peakrRef: string;
  /** Name des Peakr-Gebiets zur Kontrolle (massgebend ist peakrRef). */
  peakrName: string;
  area: AlpsPassArea;
  evidence: string;
}

// Eine Zeile je Gebiet, damit sich die Liste wie eine Tabelle prüfen lässt.
// prettier-ignore
export const ALPSPASS_RESORTS: readonly AlpsPassResort[] = [
  // ── unbegrenzt ──
  { peakrRef: 'ski:way/665124161', peakrName: 'Adelboden - Lenk', area: 'Adelboden-Lenk', evidence: 'liftradar; Silleren–Hahnenmoos–Metsch, Chuenisbärgli' },
  { peakrRef: 'ski:way/665125669', peakrName: 'Adelboden - TschentenAlp', area: 'Adelboden-Lenk', evidence: 'osm_area; 0,2 km' },
  { peakrRef: 'ski:way/1449657505', peakrName: 'Engstligenalp', area: 'Adelboden-Lenk', evidence: 'liftradar' },
  { peakrRef: 'ski:way/1449385229', peakrName: 'Elsigen-Metsch', area: 'Adelboden-Lenk', evidence: 'liftradar' },
  { peakrRef: 'ski:way/1227291351', peakrName: 'Betelberg', area: 'Adelboden-Lenk', evidence: 'osm_area; 0,2 km' },
  { peakrRef: 'ski:way/1226018440', peakrName: 'Aletsch Arena', area: 'Aletsch Arena', evidence: 'liftradar; Riederalp, Bettmeralp, Fiesch-Eggishorn' },
  { peakrRef: 'ski:way/1362257705', peakrName: 'Engelberg-Titlis', area: 'Engelberg-Titlis', evidence: 'liftradar' },
  { peakrRef: 'ski:way/1449874365', peakrName: 'Engelberg-Brunni', area: 'Engelberg-Titlis', evidence: 'osm_area; 0,1 km' },
  { peakrRef: 'ski:way/1227173315', peakrName: 'Grindelwald - Wengen', area: 'Jungfrau Ski Region', evidence: 'liftradar' },
  { peakrRef: 'ski:way/599436179', peakrName: 'First – Grindelwald', area: 'Jungfrau Ski Region', evidence: 'liftradar' },
  { peakrRef: 'ski:way/599438589', peakrName: 'Mürren/Schilthorn', area: 'Jungfrau Ski Region', evidence: 'liftradar' },
  // ── Partner, je 3 Tage ──
  { peakrRef: 'ski:way/660203241', peakrName: '4 Vallées – Verbier/La Tzoumaz/Nendaz/Veysonnaz/Thyon', area: '4 Vallées', evidence: 'liftradar' },
  { peakrRef: 'ski:way/601135365', peakrName: 'Arosa Lenzerheide', area: 'Arosa Lenzerheide', evidence: 'liftradar' },
  { peakrRef: 'ski:way/601299396', peakrName: 'Parsenn', area: 'Davos Klosters', evidence: 'liftradar' },
  { peakrRef: 'ski:way/601299778', peakrName: 'Jakobshorn', area: 'Davos Klosters', evidence: 'liftradar' },
  { peakrRef: 'ski:way/601298991', peakrName: 'Madrisa', area: 'Davos Klosters', evidence: 'liftradar' },
  { peakrRef: 'ski:way/601300983', peakrName: 'Rinerhorn', area: 'Davos Klosters', evidence: 'liftradar' },
  { peakrRef: 'ski:way/601299503', peakrName: 'Pischa', area: 'Davos Klosters', evidence: 'osm_area; 0,1 km' },
  { peakrRef: 'ski:way/599441663', peakrName: 'Laax-Flims-Falera', area: 'Laax', evidence: 'liftradar' },
  { peakrRef: 'ski:relation/19457834', peakrName: 'Les Portes du Soleil', area: 'Portes du Soleil', evidence: 'liftradar; Schweizer Teil' },
  { peakrRef: 'ski:relation/20949264', peakrName: 'Champéry – Les Crosets – Champoussin – Morgins', area: 'Portes du Soleil', evidence: 'osm_area; Schweizer Sektor der Portes du Soleil' },
  { peakrRef: 'ski:way/1226394113', peakrName: 'Scuol Motta Naluns', area: 'Scuol Motta Naluns', evidence: 'liftradar' },
];

/** Bewusst nicht aufgenommen – Begründung je Gebiet bzw. Peakr-Eintrag. */
export const ALPSPASS_NOT_MAPPED: Readonly<Record<string, string>> = {
  'Montafon': 'Österreich – Peakr kennt nur Schweizer Skigebiete.',
  'Jungfraujoch Snow Fun Park': 'Die Bahn Eigergletscher–Jungfraujoch ist im AlpsPass nicht enthalten.',
  'Schatzalp/Strela (Davos Klosters)': 'Eigene Bergbahn, nicht Teil der Davos Klosters Bergbahnen; Gültigkeit nicht belegt.',
  'Bündalift – Davos': 'Einzelner Dorflift; Gültigkeit nicht belegt.',
  'Engelberg': 'Dorflifte ohne Namen in OSM; nicht sicher den Titlis Bergbahnen zuzuordnen.',
  'Fürenalp': 'Kein eigenes Skigebiet in Peakr (Bahn für Winterwandern und Schlitteln).',
  'Bellwald, Fieschertal': 'Nicht Teil der Aletsch Arena AG.',
};

export const ALPSPASS_REFS: readonly string[] = [...new Set(ALPSPASS_RESORTS.map((r) => r.peakrRef))];

export function alpsPassInfo(area: AlpsPassArea): SkiPassInfo {
  const spec: AreaSpec = ALPSPASS_AREAS[area];
  return {
    pass: 'alpspass',
    passName: ALPSPASS.name,
    season: ALPSPASS.season,
    tier: spec.tier,
    days: spec.tier === 'partner' ? ALPSPASS.partnerDays : null,
    area,
    note: spec.note,
    url: ALPSPASS.url,
  };
}

/** Ziel-ID → AlpsPass-Angaben, aus den aufgelösten Referenzen (OSM-Referenz → Ziel-ID). */
export function alpsPassByDestination(
  refToDestination: ReadonlyMap<string, string>,
  resorts: readonly AlpsPassResort[] = ALPSPASS_RESORTS,
): Map<string, SkiPassInfo> {
  const out = new Map<string, SkiPassInfo>();
  for (const r of resorts) {
    const id = refToDestination.get(r.peakrRef);
    if (id && !out.has(id)) out.set(id, alpsPassInfo(r.area));
  }
  return out;
}
