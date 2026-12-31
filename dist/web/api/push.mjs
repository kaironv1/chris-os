/* /api/push: see _core.mjs */
import { send } from '@vercel/queue';
import { Schedules } from '@vercel/schedules';
import { api } from './_core.mjs';
const run = request => api(request, { sched: Schedules, send, fetch, now: Date.now, log: (...a) => console.log('push', ...a) });
export const GET = run;
export const POST = run;
