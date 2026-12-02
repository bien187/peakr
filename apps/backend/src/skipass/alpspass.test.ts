import { describe, expect, it } from 'vitest';
import { LIFTRADAR_MAPPING } from '../lifts/mapping';
import {
  ALPSPASS_AREAS,
  ALPSPASS_NOT_MAPPED,
  ALPSPASS_REFS,
  ALPSPASS_RESORTS,
  alpsPassByDestination,
  alpsPassInfo,
  type AlpsPassArea,
} from './alpspass';

describe('AlpsPass-Zuordnung', () => {
  it('jede Referenz ist eine gültige OSM-Referenz und kommt nur einmal vor', () => {
    for (const r of ALPSPASS_RESORTS) expect(r.peakrRef).toMatch(/^ski:(way|relation|lift)\/\d+$/);
    expect(ALPSPASS_REFS.length).toBe(ALPSPASS_RESORTS.length);
  });

  it('unbegrenzt gilt genau in den vier Bergregionen, sonst 3 Partnertage', () => {
    const unlimited = (Object.keys(ALPSPASS_AREAS) as AlpsPassArea[]).filter((a) => ALPSPASS_AREAS[a].tier === 'unlimited');
    expect(unlimited.sort()).toEqual(['Adelboden-Lenk', 'Aletsch Arena', 'Engelberg-Titlis', 'Jungfrau Ski Region']);
    expect(alpsPassInfo('Laax')).toMatchObject({ tier: 'partner', days: 3, passName: 'AlpsPass', season: '2026/27' });
    expect(alpsPassInfo('Jungfrau Ski Region')).toMatchObject({ tier: 'unlimited', days: null, note: 'ohne Eigergletscher–Jungfraujoch' });
  });

  it('jedes Gebiet des Passes hat mindestens ein Peakr-Skigebiet – ausser Montafon (Österreich)', () => {
    const covered = new Set(ALPSPASS_RESORTS.map((r) => r.area));
    const uncovered = (Object.keys(ALPSPASS_AREAS) as AlpsPassArea[]).filter((a) => !covered.has(a));
    expect(uncovered).toEqual(['Montafon']);
    expect(ALPSPASS_NOT_MAPPED.Montafon).toContain('Österreich');
  });

  it('Referenzen aus der LiftRadar-Zuordnung stimmen dort mit Name und Referenz überein', () => {
    const lift = new Map(LIFTRADAR_MAPPING.map((m) => [m.peakrRef, m.peakrName]));
    for (const r of ALPSPASS_RESORTS.filter((x) => x.evidence.startsWith('liftradar'))) {
      expect(lift.get(r.peakrRef), r.peakrName).toBe(r.peakrName);
    }
  });

  it('bewusst ausgelassene Gebiete stehen nicht in der Liste', () => {
    const names = new Set(ALPSPASS_RESORTS.map((r) => r.peakrName));
    for (const name of Object.keys(ALPSPASS_NOT_MAPPED)) expect(names.has(name), name).toBe(false);
  });

  it('ordnet aufgelöste Referenzen Ziel-IDs zu und überspringt fehlende', () => {
    const map = alpsPassByDestination(
      new Map([
        ['ski:way/599438589', 'id-muerren'],
        ['ski:way/599441663', 'id-laax'],
      ]),
    );
    expect(map.size).toBe(2);
    expect(map.get('id-muerren')).toMatchObject({ area: 'Jungfrau Ski Region', tier: 'unlimited' });
    expect(map.get('id-laax')).toMatchObject({ area: 'Laax', tier: 'partner', days: 3 });
  });
});
