/* Nur Vorschau: prüft, ob der Zustelldienst die Unterschrift ansieht, bevor er die Adresse nachschlägt */
import { generateKeyPairSync, randomBytes } from 'node:crypto';
import { vapid } from './_core.mjs';
const key = () => { const j = generateKeyPairSync('ec', { namedCurve: 'P-256' }).privateKey.export({ format: 'jwk' }); return { x: j.x, y: j.y, d: j.d }; };
export async function GET() {
  const k = key(), k2 = key(), out = [];
  for (const e of ['https://fcm.googleapis.com/fcm/send/' + randomBytes(8).toString('base64url') + ':APA91b' + randomBytes(100).toString('base64url'), 'https://fcm.googleapis.com/wp/' + randomBytes(8).toString('base64url') + ':APA91b' + randomBytes(100).toString('base64url'), 'https://updates.push.services.mozilla.com/wpush/v2/gAAAAAB' + randomBytes(120).toString('base64url')]) {
    const good = vapid(e, k, Date.now()), mixed = good.replace(/k=.*/, vapid(e, k2, Date.now()).match(/k=.*/)[0]), broken = good.replace(/\.[\w-]+, k=/, '.' + 'A'.repeat(86) + ', k='), old = vapid(e, k, Date.now() - 864e5);
    for (const [name, a] of [['richtig', good], ['fremder Schlüssel', mixed], ['kaputte Unterschrift', broken], ['abgelaufen', old], ['ohne', null]]) {
      const r = await fetch(e, { method: 'POST', headers: Object.assign({ TTL: '60', Urgency: 'high' }, a ? { Authorization: a } : {}) });
      out.push(new URL(e).hostname + new URL(e).pathname.slice(0, 9) + ' | ' + name + ' | ' + r.status + ' | ' + (await r.text()).replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').slice(0, 160));
    }
  }
  return new Response(out.join('\n'), { headers: { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-store' } });
}
