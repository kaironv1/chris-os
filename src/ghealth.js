/* Google Health (2.24, K75): sleep, resting heart rate and heart rate variability of the tracker straight from the
   Google Health API (successor of the older web API). Sign-in with Google in the browser: the app jumps to Google,
   Google sends it back with an access token after # (no server, no client secret). Pure logic, also runs in Node;
   the requests and the sign-in live in ui-ghealth.js. */
(function (root) {
  'use strict';
  const AUTH = 'https://accounts.google.com/o/oauth2/v2/auth';
  const API = 'https://health.googleapis.com';
  const BASE = API + '/v4/users/me/';
  const SCOPE = 'https://www.googleapis.com/auth/googlehealth.';
  // Read-only, and only what Chris OS uses: sleep; resting heart rate and heart rate variability (health metrics)
  const SCOPES = [SCOPE + 'sleep.readonly', SCOPE + 'health_metrics_and_measurements.readonly'];
  const TYPES = { sleep: 'sleep', rhr: 'daily-resting-heart-rate', hrv: 'daily-heart-rate-variability' };
  const LABEL = { sleep: 'Schlaf', rhr: 'Ruhepuls', hrv: 'Herzratenvariabilität' };
  const pad = n => String(n).padStart(2, '0');
  const num = v => { const n = typeof v === 'string' ? Number(v) : v; return typeof n === 'number' && isFinite(n) ? n : null; };

  const validClientId = s => /^[0-9]+-[a-z0-9_]+\.apps\.googleusercontent\.com$/i.test(String(s || '').trim());
  // Address of the sign-in page; prompt: 'consent' for the first time, 'none' to come back without a click
  function authUrl(o) {
    const q = new URLSearchParams({ client_id: String(o.clientId || '').trim(), redirect_uri: o.redirect, response_type: 'token',
      scope: SCOPES.join(' '), include_granted_scopes: 'true', state: o.state });
    if (o.prompt) q.set('prompt', o.prompt);
    return AUTH + '?' + q.toString();
  }
  // The answer from Google after #: access_token, expires_in, state, scope, or error with error_description
  function readReturn(hash) {
    const h = String(hash || '').replace(/^#/, '');
    if (!/(^|&)(access_token|error)=/.test(h)) return null;
    const q = new URLSearchParams(h);
    return { token: q.get('access_token') || null, expires: num(q.get('expires_in')) || 0, state: q.get('state') || '',
      scope: q.get('scope') || '', error: q.get('error') || null, errorText: q.get('error_description') || '' };
  }
  // Which of the asked scopes Google granted (the user can untick some on the consent page)
  function granted(scope) {
    const have = String(scope || '').split(/\s+/);
    return { sleep: have.includes(SCOPES[0]), metrics: have.includes(SCOPES[1]) };
  }

  // Dates come as { year, month, day } (google.type.Date), civil times as { date, time }; strings work as well
  function ymd(d) {
    if (!d) return null;
    if (typeof d === 'string') return /^\d{4}-\d{2}-\d{2}/.test(d) ? d.slice(0, 10) : null;
    if (d.date) return ymd(d.date);
    return d.year && d.month && d.day ? d.year + '-' + pad(d.month) + '-' + pad(d.day) : null;
  }
  // Local date of an RFC 3339 time: with the UTC offset Google sends ("3600s"), otherwise in the device's time zone
  function localDate(ts, off) {
    const t = Date.parse(ts);
    if (!isFinite(t)) return null;
    const o = off != null ? parseFloat(String(off)) : NaN;
    if (isFinite(o)) return new Date(t + o * 1000).toISOString().slice(0, 10);
    const d = new Date(t);
    return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
  }

  // Requests: list of data points, newest first; sleep comes at most 25 per page
  function filterFor(type, from) {
    if (type === 'sleep') return 'sleep.interval.end_time >= "' + from + 'T00:00:00Z"';
    if (type === 'rhr') return 'dailyRestingHeartRate.date >= "' + from + '"';
    if (type === 'hrv') return 'dailyHeartRateVariability.date >= "' + from + '"';
    return '';
  }
  function listUrl(type, filter, pageToken) {
    const q = new URLSearchParams();
    if (filter) q.set('filter', filter);
    q.set('pageSize', type === 'sleep' ? '25' : '60');
    if (pageToken) q.set('pageToken', pageToken);
    return BASE + 'dataTypes/' + TYPES[type] + '/dataPoints?' + q.toString();
  }
  const identityUrl = () => BASE + 'identity';

  // One night per wake-up day: the main sleep, otherwise the longest; naps don't count. Hours asleep (without the
  // time awake in between), rounded to a tenth.
  function nights(points) {
    const by = {};
    for (const p of points || []) {
      const s = p && p.sleep;
      if (!s || !s.interval) continue;
      const md = s.metadata || {};
      if (md.nap) continue;
      const iv = s.interval, sm = s.summary || {};
      const d = ymd(iv.civilEndTime) || localDate(iv.endTime, iv.endUtcOffset);
      if (!d) continue;
      let min = num(sm.minutesAsleep);
      if (min == null) { const t0 = Date.parse(iv.startTime), t1 = Date.parse(iv.endTime); if (t1 > t0) min = (t1 - t0) / 60000 - (num(sm.minutesAwake) || 0); }
      if (!(min > 0)) continue;
      const c = { h: Math.round(min / 6) / 10, min, main: !!md.mainSleep, start: iv.startTime || null, end: iv.endTime || null };
      const o = by[d];
      if (!o || (c.main && !o.main) || (c.main === o.main && c.min > o.min)) by[d] = c;
    }
    return by;
  }
  // Daily values { date: number } of a daily data type
  function daily(points, field, key) {
    const out = {};
    for (const p of points || []) {
      const x = p && p[field];
      if (!x) continue;
      const d = ymd(x.date), v = num(x[key]);
      if (d && v != null) out[d] = v;
    }
    return out;
  }
  const rhrOf = pts => daily(pts, 'dailyRestingHeartRate', 'beatsPerMinute');
  const hrvOf = pts => daily(pts, 'dailyHeartRateVariability', 'averageHeartRateVariabilityMilliseconds');
  // Field names of the first record, for the test report (names only, no values)
  function shape(points, field) { const p = (points || []).find(x => x && x[field]); return p ? Object.keys(p[field]).sort() : []; }

  // Into the health days: sleep only where nothing is entered yet (marked sleepGh), a value from Google Health
  // follows later corrections at Google; an own entry always stays. The raw values stay in day.gh for later use.
  function merge(days, data, o) {
    const res = { filled: 0, updated: 0, kept: 0, rhr: 0, hrv: 0 };
    const nt = data.nights || {}, rh = data.rhr || {}, hv = data.hrv || {};
    const dates = new Set([...Object.keys(nt), ...Object.keys(rh), ...Object.keys(hv)]);
    for (const d of [...dates].sort()) {
      if (d > o.today || (o.from && d < o.from)) continue;
      const x = days[d] || (days[d] = o.mk());
      const gh = x.gh || (x.gh = {});
      const n = nt[d];
      if (n) { gh.sleepH = n.h; gh.start = n.start; gh.end = n.end; }
      if (rh[d] != null) { gh.rhr = Math.round(rh[d]); res.rhr++; }
      if (hv[d] != null) { gh.hrv = Math.round(hv[d] * 10) / 10; res.hrv++; }
      gh.at = o.now || Date.now();
      if (!n) continue;
      if (x.sleepH == null) { x.sleepH = n.h; x.sleepGh = true; res.filled++; }
      else if (x.sleepGh) { if (x.sleepH !== n.h) { x.sleepH = n.h; res.updated++; } }
      else res.kept++;
    }
    return res;
  }

  const api = { AUTH, API, BASE, SCOPES, TYPES, LABEL, validClientId, authUrl, readReturn, granted, ymd, localDate, filterFor, listUrl,
    identityUrl, nights, daily, rhrOf, hrvOf, shape, merge };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.GHealth = api;
})(typeof window !== 'undefined' ? window : globalThis);
