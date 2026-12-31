/* Private: only Vercel Queues calls it, when one of the schedules is due. See _core.mjs */
import { handleCallback } from '@vercel/queue';
import { Schedules } from '@vercel/schedules';
import { deliver, retry } from './_core.mjs';
const sleep = ms => new Promise(r => setTimeout(r, ms));
export const POST = handleCallback(msg => deliver(msg, { sched: Schedules, fetch, now: Date.now, sleep, log: (...a) => console.log('push', ...a) }), { visibilityTimeoutSeconds: 120, retry });
