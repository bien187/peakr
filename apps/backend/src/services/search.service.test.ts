import { describe, expect, it } from 'vitest';
import type { DriveTime } from '../routing/driveTime';
import { ctx, hikeRow, input, skiRow } from '../test/fixtures';
import { StationIndex } from '../availability/checks';
import { emptyConditions, type ConditionsContext } from '../availability/engine';
import { assembleHike, assembleSki, pageResponse, searchCacheKey, type FullSearch } from './search.service';
import type { LiftStatusSummary, SkiPassInfo } from '@ch-alpineroute/shared';

/** Statusbericht eines Skigebiets, wie lifts/summary.ts ihn liefert. */
const liftReport = (open: number, total: number, freshness: LiftStatusSummary['freshness'], dataAt: string): LiftStatusSummary => ({
  source: 'liftradar', sourceName: 'LiftRadar', sourceUrl: 'https://liftradar.eu', status: open > 0 ? 'open' : 'closed',
  lifts: { open, closed: total - open, preparation: 0, unknown: 0, total },
  slopes: { open: 10, closed: 5, preparation: 0, unknown: 0, total: 15, openKm: 40, totalKm: 60 },
  dataAt, dataAtIsReport: true, fetchedAt: dataAt, freshness, ageHours: 1, areas: [{ id: 'x', name: 'X', status: 'open' }],
  partial: false, coverageNote: null,
});

/** Fahrzeit je Ausgangspunkt aus einer Tabelle; fehlt der Eintrag, gibt es keine Strassenroute. */
const drives = (table: Record<string, number>) => (row: { th_id: string | null }): DriveTime | null =>
  row.th_id && row.th_id in table ? { minutes: table[row.th_id], distanceKm: table[row.th_id] } : null;

describe('assembleHike – Fahrzeit und Toleranz', () => {
  it('teilt nach Fahrzeit ein: ≤ Limit Treffer, bis Limit+Toleranz Vorschlag, darüber nichts', () => {
    const a = hikeRow({ th_id: 'a' });
    const b = hikeRow({ th_id: 'b' });
    const c = hikeRow({ th_id: 'c' });
    const d = hikeRow({ th_id: 'd' });
    const out = assembleHike(input(), [a, b, c, d], drives({ a: 90, b: 90.4, c: 100, d: 100.3 }), ctx);
    expect(out.results.map((r) => r.id)).toEqual([a.id]);
    expect(out.suggestions.map((r) => r.id).sort()).toEqual([b.id, c.id].sort());
    expect(out.suggestions.find((r) => r.id === c.id)?.overBudgetMinutes).toBe(10);
  });

  it('ohne Strassenroute erscheint ein Ziel nicht in Reichweite – keine Luftlinien-Schätzung', () => {
    const a = hikeRow({ th_id: 'unknown' });
    const out = assembleHike(input(), [a], drives({}), ctx);
    expect(out.results).toHaveLength(0);
    expect(out.suggestions).toHaveLength(0);
  });

  it('jedes Ergebnis trägt Herkunft und Status der Fahrzeit', () => {
    const out = assembleHike(input(), [hikeRow({ th_id: 'a' })], drives({ a: 30 }), ctx);
    const r = out.results[0];
    expect(r.driveEstimated).toBe(false);
    expect(r.routingStatus).toBe('ok');
    expect(r.routingProvider).toBe('test');
    expect(r.routeDistanceKm).toBe(30);
    expect(r.trailhead?.id).toBe('a');
  });

  it('wählt bei mehreren Varianten eine innerhalb des Limits, auch wenn eine kürzere Wanderung knapp darüber liegt', () => {
    const near = hikeRow({ id: 'x', th_id: 'near', duration_up_min: 240 });
    const far = hikeRow({ id: 'x', th_id: 'far', duration_up_min: 120 });
    const out = assembleHike(input(), [near, far], drives({ near: 60, far: 95 }), ctx);
    expect(out.results).toHaveLength(1);
    expect(out.results[0].trailhead?.id).toBe('near');
    expect(out.suggestions).toHaveLength(0);
  });

  it('beachtet die maximale Gehzeit', () => {
    const out = assembleHike(input({ maxHikeMinutes: 120 }), [hikeRow({ th_id: 'a', duration_up_min: 150 })], drives({ a: 20 }), ctx);
    expect(out.results).toHaveLength(0);
  });
});

describe('assembleHike – SAC-Filter gilt für die gewählte Route', () => {
  it('Route T4 fällt bei «bis T3» weg, auch wenn das Ziel eine T2-Route mit zu langer Fahrzeit hat', () => {
    const hard = hikeRow({ id: 'p', th_id: 'h', sac_min: 'T4', sac_max: 'T6' });
    const easyFar = hikeRow({ id: 'p', th_id: 'e', sac_min: 'T2', sac_max: 'T3' });
    const out = assembleHike(input({ maxSac: 'T3' }), [hard, easyFar], drives({ h: 30, e: 150 }), ctx);
    expect(out.results).toHaveLength(0);
    expect(out.suggestions).toHaveLength(0);
  });

  it('wählt die passende Variante und zeigt deren Schwierigkeit', () => {
    const hard = hikeRow({ id: 'p', th_id: 'h', sac_min: 'T4', sac_max: 'T6', duration_up_min: 60 });
    const easy = hikeRow({ id: 'p', th_id: 'e', sac_min: 'T2', sac_max: 'T3', duration_up_min: 200 });
    const out = assembleHike(input({ maxSac: 'T3' }), [hard, easy], drives({ h: 30, e: 40 }), ctx);
    expect(out.results).toHaveLength(1);
    expect(out.results[0].hike?.sacMax).toBe('T3');
    expect(out.results[0].sacDifficulty).toBe('T3');
  });

  it('unbekannte Schwierigkeit zählt nicht als T1–T3, sondern landet in einem eigenen Abschnitt', () => {
    const unknown = hikeRow({ th_id: 'u', sac_min: null, sac_max: null });
    const out = assembleHike(input({ maxSac: 'T3' }), [unknown], drives({ u: 30 }), ctx);
    expect(out.results).toHaveLength(0);
    expect(out.sacUnknown).toHaveLength(1);
  });

  it('includeUnknownSac nimmt unbekannte Schwierigkeit ausdrücklich in die Treffer auf', () => {
    const unknown = hikeRow({ th_id: 'u', sac_min: null, sac_max: null });
    const out = assembleHike(input({ maxSac: 'T3', includeUnknownSac: true }), [unknown], drives({ u: 30 }), ctx);
    expect(out.results).toHaveLength(1);
    expect(out.sacUnknown).toHaveLength(0);
  });

  it('ohne SAC-Filter gibt es keinen Abschnitt «unbekannt»', () => {
    const out = assembleHike(input(), [hikeRow({ th_id: 'u', sac_min: null, sac_max: null })], drives({ u: 30 }), ctx);
    expect(out.results).toHaveLength(1);
    expect(out.sacUnknown).toHaveLength(0);
  });
});

describe('assembleSki', () => {
  it('Gebiete ohne Zufahrt erscheinen getrennt und ohne Fahrzeit', () => {
    const noAccess = skiRow({ th_id: null, drive_lat: null, drive_lng: null });
    const out = assembleSki(input({ mode: 'ski' }), [noAccess], drives({}), ctx);
    expect(out.unrouted).toHaveLength(1);
    expect(out.unrouted[0].driveMinutes).toBeNull();
    expect(out.unrouted[0].routingStatus).toBe('no_route');
  });

  it('Mindestschneehöhe: Gebiete ohne Messwert werden nicht als passend behandelt, sondern gezählt', () => {
    const noData = skiRow({ th_id: 'a' });
    const deep = skiRow({ th_id: 'b', captured_at: new Date(), snow_depth_top_cm: 120 });
    const thin = skiRow({ th_id: 'c', captured_at: new Date(), snow_depth_top_cm: 20 });
    const out = assembleSki(input({ mode: 'ski', minSnowCm: 50 }), [noData, deep, thin], drives({ a: 30, b: 30, c: 30 }), ctx);
    expect(out.results.map((r) => r.id)).toEqual([deep.id]);
    expect(out.excludedUnknownSnow).toBe(1);
  });

  it('autofreie Orte: Strasse endet weit vor der Talstation → Status «partial»', () => {
    const car = skiRow({ th_id: 'z', road_snap_m: 5000 });
    const out = assembleSki(input({ mode: 'ski' }), [car], drives({ z: 60 }), ctx);
    expect(out.results[0].routingStatus).toBe('partial');
  });

  it('erfindet keinen Liftstatus: ohne Live-Quelle bleibt «offen» leer', () => {
    const r = skiRow({ th_id: 'a', captured_at: new Date(), snow_depth_top_cm: 50 });
    const out = assembleSki(input({ mode: 'ski' }), [r], drives({ a: 30 }), ctx);
    expect(out.results[0].live?.liftsOpen).toBeNull();
    expect(out.results[0].live?.liftsTotal).toBe(10);
  });

  it('hängt den Statusbericht an; «offen» und Bonus nur aus einem frischen Bericht', () => {
    const r = skiRow({ th_id: 'a', captured_at: new Date(), snow_depth_top_cm: 50 });
    const at = new Date().toISOString();
    const fresh = assembleSki(input({ mode: 'ski' }), [r], drives({ a: 30 }), { ...ctx, liftStatus: new Map([[r.id, liftReport(15, 20, 'fresh', at)]]) });
    expect(fresh.results[0].liftStatus?.lifts.open).toBe(15);
    expect(fresh.results[0].live).toMatchObject({ liftsOpen: 15, liftsTotal: 20, liftSource: 'LiftRadar', slopesOpenKm: 40 });
    expect(fresh.results[0].scoreBreakdown.liftsOpen).toBe(8);

    const stale = assembleSki(input({ mode: 'ski' }), [r], drives({ a: 30 }), { ...ctx, liftStatus: new Map([[r.id, liftReport(15, 20, 'stale', at)]]) });
    expect(stale.results[0].liftStatus?.freshness).toBe('stale');
    expect(stale.results[0].live).toMatchObject({ liftsOpen: null, liftsTotal: 10, liftSource: null });
    expect(stale.results[0].scoreBreakdown.liftsOpen).toBe(0);

    // Ohne Bericht: kein Status, keine Bestrafung gegenüber «geschlossen».
    const none = assembleSki(input({ mode: 'ski' }), [r], drives({ a: 30 }), ctx);
    expect(none.results[0].liftStatus).toBeNull();
  });

  it('Lawinenstufe 4 markiert ein Gebiet als nicht empfohlen', () => {
    const r = skiRow({ th_id: 'a', captured_at: new Date(), avalanche_level: 4 });
    const out = assembleSki(input({ mode: 'ski' }), [r], drives({ a: 30 }), ctx);
    expect(out.results[0].blocked).toBe(true);
  });
});

describe('assembleSki – AlpsPass', () => {
  const pass = (tier: SkiPassInfo['tier'], area: string): SkiPassInfo => ({
    pass: 'alpspass', passName: 'AlpsPass', season: '2026/27', tier, days: tier === 'partner' ? 3 : null, area, note: null,
    url: 'https://www.alpspass.ski',
  });
  const unlimited = skiRow({ th_id: 'u', name: 'Mürren' });
  const partner = skiRow({ th_id: 'p', name: 'Laax' });
  const other = skiRow({ th_id: 'o', name: 'Hoch-Ybrig' });
  const rows = [unlimited, partner, other];
  const passCtx = {
    ...ctx,
    skiPasses: new Map([
      [unlimited.id, pass('unlimited', 'Jungfrau Ski Region')],
      [partner.id, pass('partner', 'Laax')],
    ]),
  };
  const names = (f?: string[]) =>
    assembleSki(input({ mode: 'ski', skiPasses: f }), rows, drives({ u: 30, p: 40, o: 50 }), passCtx).results.map((r) => r.name).sort();

  it('hängt die Angaben an; Gebiete ohne Pass tragen null', () => {
    const out = assembleSki(input({ mode: 'ski' }), rows, drives({ u: 30, p: 40, o: 50 }), passCtx).results;
    expect(out.find((r) => r.name === 'Mürren')?.skiPass).toMatchObject({ tier: 'unlimited', area: 'Jungfrau Ski Region' });
    expect(out.find((r) => r.name === 'Laax')?.skiPass).toMatchObject({ tier: 'partner', days: 3 });
    expect(out.find((r) => r.name === 'Hoch-Ybrig')?.skiPass).toBeNull();
  });

  it('filtert nach unbegrenzt, Partnertagen oder beidem; ohne Filter alle', () => {
    expect(names()).toEqual(['Hoch-Ybrig', 'Laax', 'Mürren']);
    expect(names([])).toEqual(['Hoch-Ybrig', 'Laax', 'Mürren']);
    expect(names(['alpspass_unlimited'])).toEqual(['Mürren']);
    expect(names(['alpspass_partner'])).toEqual(['Laax']);
    expect(names(['alpspass_unlimited', 'alpspass_partner'])).toEqual(['Laax', 'Mürren']);
  });

  it('ohne aufgelöste Zuordnung bleibt die Liste mit Filter leer statt ungefiltert', () => {
    const out = assembleSki(input({ mode: 'ski', skiPasses: ['alpspass_unlimited'] }), rows, drives({ u: 30, p: 40, o: 50 }), ctx);
    expect(out.results).toEqual([]);
  });

  it('der Filter gehört zum Cache-Schlüssel, die Reihenfolge nicht', () => {
    const base = searchCacheKey(input({ mode: 'ski' }), 'v1');
    const both = searchCacheKey(input({ mode: 'ski', skiPasses: ['alpspass_unlimited', 'alpspass_partner'] }), 'v1');
    expect(both).not.toBe(base);
    expect(searchCacheKey(input({ mode: 'ski', skiPasses: ['alpspass_partner', 'alpspass_unlimited'] }), 'v1')).toBe(both);
    expect(searchCacheKey(input({ mode: 'ski', skiPasses: ['alpspass_partner'] }), 'v1')).not.toBe(both);
  });
});

describe('Seiten und Kartenpunkte', () => {
  const full = (): FullSearch => {
    const rows = Array.from({ length: 150 }, (_, i) => hikeRow({ th_id: `t${i}` }));
    const table = Object.fromEntries(rows.map((r, i) => [r.th_id, i < 130 ? 30 + i * 0.4 : 95]));
    const part = assembleHike(input(), rows, drives(table), ctx);
    return {
      ...part,
      unrouted: [],
      meta: {
        candidatesEvaluated: rows.length,
        routing: { provider: 'test', status: 'ok', graphBuiltAt: null, osmTimestamp: null, originSnapM: 0 },
        excludedUnknownSnow: 0,
        liveData: 'ok',
        plan: null,
        conditions: null,
        dataVersion: null,
        generatedAt: new Date().toISOString(),
      },
    };
  };

  it('liefert alle Treffer als Kartenpunkte, auch wenn die Liste seitenweise kommt – kein stilles Abschneiden', () => {
    const f = full();
    const first = pageResponse(f, input({ limit: 60 }), false, 0);
    expect(first.items).toHaveLength(60);
    expect(first.points).toHaveLength(150);
    expect(first.page.hasMore).toBe(true);
    expect(first.totals.results + first.totals.suggestions).toBe(150);
  });

  it('Folgeseiten setzen nahtlos fort und enden korrekt', () => {
    const f = full();
    const ids = new Set<string>();
    for (let offset = 0; offset < 200; offset += 60) {
      const page = pageResponse(f, input({ offset, limit: 60 }), false, 0);
      for (const it of page.items) ids.add(it.id);
      if (!page.page.hasMore) break;
    }
    expect(ids.size).toBe(150);
  });

  it('Sortierung nach Fahrzeit ordnet innerhalb der Abschnitte', () => {
    const page = pageResponse(full(), input({ sort: 'drive', limit: 200 }), false, 0);
    const res = page.items.filter((i) => i.section === 'result').map((i) => i.driveMinutes ?? 0);
    expect(res).toEqual([...res].sort((a, b) => a - b));
  });

  it('Cache-Schlüssel hängt an Filtern und Datenstand, nicht an Sortierung oder Seite', () => {
    const base = searchCacheKey(input(), 'v1');
    expect(searchCacheKey(input({ sort: 'drive', offset: 60 }), 'v1')).toBe(base);
    expect(searchCacheKey(input({ maxSac: 'T3' }), 'v1')).not.toBe(base);
    expect(searchCacheKey(input(), 'v2')).not.toBe(base);
    expect(searchCacheKey(input({ kinds: ['lake', 'peak'] }), 'v1')).toBe(searchCacheKey(input({ kinds: ['peak', 'lake'] }), 'v1'));
  });
});

describe('Verfügbarkeit in der Suche', () => {
  const now = new Date('2026-07-15T05:00:00Z');
  const plan = { date: '2026-07-15', startHour: 8 };
  const fresh = new Date(now.getTime() - 3 * 3_600_000).toISOString();
  /** Alle Prüfungen bestehbar: Sperrungen, Schnee (schneefrei gemessen), Prognose ruhig, kein Bulletin. */
  const conditions = (): ConditionsContext => {
    const c = emptyConditions();
    c.closuresAt = fresh;
    c.avalancheAt = fresh;
    c.stations = new StationIndex([
      { id: 's', source: 'slf_imis', name: 'Test', lat: 47.01, lng: 8.51, elevationM: 2200, snowCm: 0, newSnowCm: 0, measuredAt: fresh },
    ]);
    const col = (v: number) => Array.from({ length: 72 }, () => v);
    c.forecasts.set('c1', {
      start: '2026-07-15T00:00:00.000Z', precip: col(0), snowfall: col(0), code: col(1), gust: col(20), temp: col(12), cloud: col(20),
      fetchedAt: fresh, elevationM: 1500,
    });
    return c;
  };
  const withAv = (c: ConditionsContext, includeUncertain = false, includeUnavailable = false) => ({
    ...ctx,
    availability: { conditions: c, plan, now, includeUncertain, includeUnavailable },
  });

  it('wählt die verfügbare Variante, wenn die kürzere gesperrt ist', () => {
    const c = conditions();
    const closed = hikeRow({ id: 'p', rank: 1, th_id: 'a', duration_up_min: 90, weather_cell: 'c1' });
    const open = hikeRow({ id: 'p', rank: 2, th_id: 'b', duration_up_min: 150, weather_cell: 'c1' });
    c.closures.set('p:1', [{ id: 'x', title: 'Hängebrücke', reason: 'Sturmschäden', duration: null, url: null, hasDetour: false }]);
    const out = assembleHike(input({ includeUncertain: false }), [closed, open], drives({ a: 30, b: 35 }), withAv(c));
    expect(out.results).toHaveLength(1);
    expect(out.results[0].hike?.rank).toBe(2);
    expect(out.results[0].availability?.status).toBe('available');
  });

  it('blendet nicht verfügbare Ziele ohne includeUnavailable aus und zählt den Grund', () => {
    const c = conditions();
    const r = hikeRow({ id: 'q', rank: 1, th_id: 'a', weather_cell: 'c1' });
    c.closures.set('q:1', [{ id: 'x', title: 'Steg', reason: null, duration: null, url: null, hasDetour: false }]);
    for (const includeUncertain of [false, true]) {
      const out = assembleHike(input(), [r], drives({ a: 30 }), withAv(c, includeUncertain));
      expect(out.results).toHaveLength(0);
      expect(out.hidden).toEqual({ uncertain: 0, unavailable: 1, reasons: { closure: 1 } });
    }
  });

  it('nicht verfügbare auf Wunsch sichtbar (samt Grund), hinter den verfügbaren; Kartenpunkt trägt den Status', () => {
    const c = conditions();
    const closed = hikeRow({ id: 'q', name: 'Trübsee', rank: 1, th_id: 'a', weather_cell: 'c1' });
    const open = hikeRow({ id: 'o', name: 'Zuger See', rank: 1, th_id: 'b', weather_cell: 'c1' });
    c.closures.set('q:1', [{ id: 'x', title: 'Steg', reason: null, duration: null, url: null, hasDetour: false }]);
    const out = assembleHike(input({ includeUnavailable: true }), [closed, open], drives({ a: 20, b: 60 }), withAv(c, false, true));
    expect(out.results.map((r) => r.name)).toEqual(['Zuger See', 'Trübsee']); // nicht verfügbar hinten, trotz kürzerer Fahrt
    expect(out.results[1].availability?.status).toBe('unavailable');
    expect(out.results[1].availability?.reason).toContain('Steg');
    expect(out.hidden).toEqual({ uncertain: 0, unavailable: 0, reasons: {} });

    const full: FullSearch = { results: out.results, suggestions: [], sacUnknown: [], unrouted: [], hidden: out.hidden, meta: {} as FullSearch['meta'] };
    const page = pageResponse(full, input({ includeUnavailable: true, sort: 'drive' }), false, 0);
    expect(page.items.map((i) => i.name)).toEqual(['Zuger See', 'Trübsee']); // auch bei Sortierung nach Fahrzeit hinten
    expect(page.points.map((p) => [p[1], p[8]])).toEqual([
      ['Zuger See', 'available'],
      ['Trübsee', 'unavailable'],
    ]);
  });

  it('unsichere Ziele: standardmässig ausgeblendet, mit includeUncertain sichtbar', () => {
    const c = conditions();
    const r = hikeRow({ id: 'u', th_id: 'a', weather_cell: 'unbekannt' }); // keine Prognose → Wetter unsicher
    const hiddenOut = assembleHike(input(), [r], drives({ a: 30 }), withAv(c));
    expect(hiddenOut.results).toHaveLength(0);
    expect(hiddenOut.hidden).toEqual({ uncertain: 1, unavailable: 0, reasons: { weather: 1 } });
    const shown = assembleHike(input(), [r], drives({ a: 30 }), withAv(c, true));
    expect(shown.results[0].availability?.status).toBe('uncertain');
    expect(shown.results[0].availability?.reason).toMatch(/prognose/i);
  });

  it('verfügbare Ziele erscheinen mit vollständiger Begründung', () => {
    const out = assembleHike(input(), [hikeRow({ th_id: 'a', weather_cell: 'c1' })], drives({ a: 30 }), withAv(conditions()));
    const a = out.results[0].availability!;
    expect(a.status).toBe('available');
    expect(a.checks.map((x) => x.kind)).toEqual(['closure', 'avalanche', 'snow', 'weather', 'daylight']);
    expect(a.plan).toMatchObject(plan);
  });

  it('Skigebiet ohne Live-Betriebsstatus: standardmässig ausgeblendet, sonst als unsicher markiert', () => {
    const r = skiRow({ th_id: 'a', captured_at: fresh, snow_depth_top_cm: 80 });
    const def = assembleSki(input({ mode: 'ski' }), [r], drives({ a: 30 }), withAv(conditions()));
    expect(def.results).toHaveLength(0);
    expect(def.hidden.reasons.operation).toBe(1);
    const all = assembleSki(input({ mode: 'ski' }), [r], drives({ a: 30 }), withAv(conditions(), true));
    expect(all.results[0].availability?.status).toBe('uncertain');
  });

  it('Skigebiet mit frischem Bericht «Anlagen offen» am heutigen Skitag: verfügbar; «alle zu»: nicht verfügbar', () => {
    const r = skiRow({ th_id: 'a', captured_at: fresh, snow_depth_top_cm: 80, weather_cell: 'c1' });
    const withLifts = (s: LiftStatusSummary) => ({ ...withAv(conditions(), false, true), liftStatus: new Map([[r.id, s]]) });
    const open = assembleSki(input({ mode: 'ski' }), [r], drives({ a: 30 }), withLifts(liftReport(12, 20, 'fresh', fresh)));
    const op = open.results[0].availability!.checks.find((c) => c.kind === 'operation')!;
    expect(op).toMatchObject({ status: 'available', evidence: 'report' });
    expect(op.text).toContain('12 von 20 Anlagen offen');
    const closed = assembleSki(input({ mode: 'ski' }), [r], drives({ a: 30 }), withLifts(liftReport(0, 20, 'fresh', fresh)));
    expect(closed.results[0].availability?.status).toBe('unavailable');
  });

  it('Cache-Schlüssel unterscheidet Planung und «unsichere zeigen»', () => {
    const base = searchCacheKey(input(), 'v1', plan, 1);
    expect(searchCacheKey(input({ includeUncertain: true }), 'v1', plan, 1)).not.toBe(base);
    expect(searchCacheKey(input({ includeUnavailable: true }), 'v1', plan, 1)).not.toBe(base);
    expect(searchCacheKey(input(), 'v1', { ...plan, startHour: 9 }, 1)).not.toBe(base);
    expect(searchCacheKey(input(), 'v1', plan, 2)).not.toBe(base);
  });
});
