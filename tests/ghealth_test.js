// Google Health (2.24, K75): Anmelde-Adresse, Rückkehr mit Zugang oder Fehler, erlaubte Bereiche, Datumsformen,
// Abfrage-Adressen mit Filter, eine Nacht je Aufwachtag (Hauptschlaf vor Nickerchen), Ruhepuls und HRV je Tag,
// Übernahme nur in Tage ohne eigenen Eintrag. Alle Werte erfunden.
'use strict';
const assert = require('assert');
const G = require('../src/ghealth.js');
let n = 0;
const eq = (a, b, m) => { assert.deepStrictEqual(a, b, m); n++; };
const ok = (c, m) => { assert.ok(c, m); n++; };

// 1. Client-ID und Anmelde-Adresse
const ID = '123456789012-abcdef0123456789abcdef.apps.googleusercontent.com';
ok(G.validClientId(ID) && G.validClientId('  ' + ID + ' '), 'gültige Client-ID');
ok(!G.validClientId('sk-ant-123') && !G.validClientId('') && !G.validClientId('abc.apps.googleusercontent.com'), 'ungültig');
const u = new URL(G.authUrl({ clientId: ' ' + ID, redirect: 'https://example.app/', state: 'abc123', prompt: 'consent' }));
eq(u.origin + u.pathname, 'https://accounts.google.com/o/oauth2/v2/auth');
const q = u.searchParams;
eq([q.get('client_id'), q.get('redirect_uri'), q.get('response_type'), q.get('state'), q.get('prompt'), q.get('include_granted_scopes')],
  [ID, 'https://example.app/', 'token', 'abc123', 'consent', 'true']);
eq(q.get('scope').split(' '), ['https://www.googleapis.com/auth/googlehealth.sleep.readonly', 'https://www.googleapis.com/auth/googlehealth.health_metrics_and_measurements.readonly'], 'nur Lesen, nur Schlaf und Messwerte');
eq(new URL(G.authUrl({ clientId: ID, redirect: 'x', state: 's' })).searchParams.has('prompt'), false, 'ohne prompt');

// 2. Rückkehr
eq(G.readReturn('#/heute'), null, 'normale Route');
eq(G.readReturn(''), null);
const r = G.readReturn('#access_token=ya29.abc&token_type=Bearer&expires_in=3599&scope=' + encodeURIComponent(G.SCOPES.join(' ')) + '&state=abc123');
eq([r.token, r.expires, r.state, r.error], ['ya29.abc', 3599, 'abc123', null]);
eq(G.granted(r.scope), { sleep: true, metrics: true });
eq(G.granted(G.SCOPES[0]), { sleep: true, metrics: false }, 'nur Schlaf erlaubt');
const e = G.readReturn('#error=access_denied&state=abc123');
eq([e.token, e.error, e.state], [null, 'access_denied', 'abc123']);
eq(G.readReturn('#state=x&error=interaction_required&error_description=Login%20required').errorText, 'Login required');

// 3. Datumsformen
eq(G.ymd({ year: 2026, month: 12, day: 9 }), '2026-12-09');
eq(G.ymd({ date: { year: 2026, month: 1, day: 2 }, time: { hours: 7 } }), '2026-01-02', 'Zivilzeit');
eq(G.ymd('2026-12-09T06:40:00'), '2026-12-09');
eq([G.ymd(null), G.ymd({}), G.ymd('gestern')], [null, null, null]);
eq(G.localDate('2026-12-08T23:30:00Z', '3600s'), '2026-12-09', 'mit Versatz in den nächsten Tag');
eq(G.localDate('2026-12-08T22:30:00Z', '3600s'), '2026-12-08');
eq(G.localDate('kaputt', '0s'), null);

// 4. Abfrage-Adressen
eq(G.filterFor('sleep', '2026-11-26'), 'sleep.interval.end_time >= "2026-11-26T00:00:00Z"');
eq(G.filterFor('rhr', '2026-11-26'), 'dailyRestingHeartRate.date >= "2026-11-26"');
eq(G.filterFor('hrv', '2026-11-26'), 'dailyHeartRateVariability.date >= "2026-11-26"');
const lu = new URL(G.listUrl('sleep', G.filterFor('sleep', '2026-11-26'), 'tok2'));
eq(lu.origin + lu.pathname, 'https://health.googleapis.com/v4/users/me/dataTypes/sleep/dataPoints');
eq([lu.searchParams.get('pageSize'), lu.searchParams.get('pageToken'), lu.searchParams.get('filter')], ['25', 'tok2', 'sleep.interval.end_time >= "2026-11-26T00:00:00Z"'], 'Schlaf höchstens 25 je Seite');
eq(new URL(G.listUrl('rhr', '')).pathname, '/v4/users/me/dataTypes/daily-resting-heart-rate/dataPoints');
eq(new URL(G.listUrl('hrv', '')).searchParams.has('filter'), false, 'ohne Filter');
eq(G.identityUrl(), 'https://health.googleapis.com/v4/users/me/identity');

// 5. Nächte: Hauptschlaf je Aufwachtag, Nickerchen zählen nicht, Stunden ohne Wachzeit
const sleep = (end, endDate, asleep, o) => ({ sleep: Object.assign({
  interval: { startTime: o && o.start || '2026-12-08T22:10:00Z', endTime: end, endUtcOffset: '3600s', civilEndTime: endDate ? { date: endDate, time: { hours: 7 } } : undefined },
  type: 'STAGES', metadata: Object.assign({ mainSleep: true, nap: false }, o && o.md), summary: asleep == null ? { minutesAwake: '30' } : { minutesAsleep: String(asleep), minutesAwake: '35', minutesInSleepPeriod: String(asleep + 35) } }, o && o.extra) });
const pts = [
  sleep('2026-12-09T05:40:00Z', { year: 2026, month: 12, day: 9 }, 432),
  sleep('2026-12-09T13:30:00Z', { year: 2026, month: 12, day: 9 }, 40, { md: { mainSleep: false, nap: true } }),
  sleep('2026-12-08T05:10:00Z', null, 365),
  sleep('2026-12-07T06:00:00Z', { year: 2026, month: 12, day: 7 }, 300, { md: { mainSleep: false } }),
  sleep('2026-12-07T05:30:00Z', { year: 2026, month: 12, day: 7 }, 280),
  sleep('2026-12-06T06:00:00Z', { year: 2026, month: 12, day: 6 }, null, { start: '2026-12-05T23:00:00Z' }),
  { sleep: { interval: {} } }, { steps: { count: '5' } }, null
];
const N = G.nights(pts);
eq(Object.keys(N).sort(), ['2026-12-06', '2026-12-07', '2026-12-08', '2026-12-09']);
eq([N['2026-12-09'].h, N['2026-12-09'].main], [7.2, true], '432 min, Nickerchen nicht');
eq(N['2026-12-08'].h, 6.1, 'Datum aus Endzeit mit Versatz');
eq([N['2026-12-07'].h, N['2026-12-07'].main], [4.7, true], 'Hauptschlaf geht vor längerem Nebenschlaf');
eq(N['2026-12-06'].h, 6.5, 'ohne Zusammenfassung: Dauer minus Wachzeit');
eq(N['2026-12-09'].end, '2026-12-09T05:40:00Z');
eq(G.shape(pts, 'sleep'), ['interval', 'metadata', 'summary', 'type'], 'nur Feldnamen');

// 6. Ruhepuls und HRV je Tag
eq(G.rhrOf([{ dailyRestingHeartRate: { date: { year: 2026, month: 12, day: 9 }, beatsPerMinute: '57' } }, { dailyRestingHeartRate: { date: '2026-12-08', beatsPerMinute: 59 } }, { dailyRestingHeartRate: { date: null, beatsPerMinute: '60' } }]),
  { '2026-12-09': 57, '2026-12-08': 59 });
eq(G.hrvOf([{ dailyHeartRateVariability: { date: { year: 2026, month: 12, day: 9 }, averageHeartRateVariabilityMilliseconds: 41.37 } }, { dailyHeartRateVariability: { date: { year: 2026, month: 12, day: 8 }, entropy: 2.1 } }]),
  { '2026-12-09': 41.37 }, 'ohne Durchschnitt kein Wert');

// 7. Übernehmen: nur leere Tage, eigene Einträge bleiben, Werte von Google folgen Korrekturen
const days = {
  '2026-12-09': { sym: {}, sleepH: null, mood: 4 },
  '2026-12-08': { sym: {}, sleepH: 7 },                 // eigener Eintrag
  '2026-12-07': { sym: {}, sleepH: 5, sleepGh: true }   // früher von Google
};
const mk = () => ({ sym: {}, meas: [], f: {} });
const res = G.merge(days, { nights: N, rhr: { '2026-12-09': 57.4, '2026-12-01': 60 }, hrv: { '2026-12-09': 41.37 } }, { today: '2026-12-09', from: '2026-11-26', mk, now: 1 });
eq(res, { filled: 2, updated: 1, kept: 1, rhr: 2, hrv: 1 });
eq([days['2026-12-09'].sleepH, days['2026-12-09'].sleepGh, days['2026-12-09'].mood], [7.2, true, 4], 'leerer Tag gefüllt, Rest bleibt');
eq([days['2026-12-08'].sleepH, !!days['2026-12-08'].sleepGh, days['2026-12-08'].gh.sleepH], [7, false, 6.1], 'eigener Eintrag bleibt, Tracker-Wert daneben');
eq([days['2026-12-07'].sleepH, days['2026-12-07'].sleepGh], [4.7, true], 'Google-Wert korrigiert');
eq([days['2026-12-06'].sleepH, days['2026-12-06'].sleepGh, days['2026-12-06'].gh.start], [6.5, true, '2026-12-05T23:00:00Z'], 'neuer Tag angelegt');
eq([days['2026-12-09'].gh.rhr, days['2026-12-09'].gh.hrv, days['2026-12-01'].gh.rhr], [57, 41.4, 60], 'Ruhepuls gerundet, HRV auf eine Stelle');
eq(days['2026-12-01'].sleepH, undefined, 'nur Puls: kein Schlaf');
const res2 = G.merge(days, { nights: { '2026-12-10': { h: 8, start: null, end: null }, '2026-11-01': { h: 8 } } }, { today: '2026-12-09', from: '2026-11-26', mk });
eq([res2.filled, days['2026-12-10'], days['2026-11-01']], [0, undefined, undefined], 'nichts aus der Zukunft, nichts vor dem Zeitraum');
// Ein Tag nur mit Schlaf von Google zählt nicht als Check-in-Tag (Health.hasData)
global.Engine = require('../src/engine.js');
const H = require('../src/health.js');
ok(!H.hasData(days['2026-12-06']), 'nur Google-Schlaf: kein Eintrag');
ok(H.hasData(days['2026-12-08']) && H.hasData(days['2026-12-09']), 'eigener Schlaf oder anderes zählt');

console.log('ghealth_test: ' + n + ' Prüfungen grün');
