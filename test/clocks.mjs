// The clocks a phone, or a computer, may be set to: Israel's, one behind it, one
// ahead of it by a half hour, and none (GitHub's). The jobs are in Israel, and on
// all of them a day and an hour of a job mean Israel's (25.12.2026). The same file
// in both repositories.
import assert from 'node:assert/strict';

const HOURS = { 'Asia/Jerusalem': 2, 'America/New_York': -5, 'Asia/Kolkata': 5.5, UTC: 0 };
export const CLOCKS = Object.keys(HOURS);

/** `run(tz)` on each of the clocks, this process set to it meanwhile. */
export async function onEveryClock(run) {
  const was = process.env.TZ;
  try {
    for (const tz of CLOCKS) {
      process.env.TZ = tz;
      // The clock did change: with four times the same one every check here would pass for nothing.
      assert.equal(new Date(2026, 11, 25).getTimezoneOffset() + HOURS[tz] * 60, 0, tz);
      await run(tz);
    }
  } finally {
    if (was === undefined) delete process.env.TZ; else process.env.TZ = was;
  }
}

/** `new Date()` is `now` inside `run`; `new Date(x)` and the rest as ever. */
export async function atMoment(now, run) {
  const Real = Date;
  globalThis.Date = class extends Real {
    constructor(...a) { if (a.length) super(...a); else super(now); }
    static now() { return new Real(now).getTime(); }
  };
  try { return await run(); } finally { globalThis.Date = Real; }
}

/** The wall clock's own arithmetic, no zone in it: 'YYYY-MM-DD', 'HH:MM'. */
const two = (n) => String(n).padStart(2, '0');
export const wallText = (ms) => { const d = new Date(ms); return [`${d.getUTCFullYear()}-${two(d.getUTCMonth() + 1)}-${two(d.getUTCDate())}`, `${two(d.getUTCHours())}:${two(d.getUTCMinutes())}`]; };
/** What Israel's clock shows at an instant. */
const IL = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Jerusalem', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
export const inIsrael = (at) => { const p = Object.fromEntries(IL.formatToParts(new Date(at)).map((x) => [x.type, x.value])); return `${p.year}-${p.month}-${p.day} ${p.hour}:${p.minute}`; };
