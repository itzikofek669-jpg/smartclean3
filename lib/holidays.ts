/**
 * The Hebrew holidays on which no alert rings (Ofek, 2.1.2027): "בערבי חג ובחגים … שיהיה שקט מבחינת
 * פושים, אם מישהו יעבוד שיכנס לאתר". From the eve at 16:00 to the evening of the holiday at 20:00
 * nothing rings anybody, whatever hours they set; the night after it is a night as any other, so
 * all that waited is told at 08:00.
 *
 * The days of rest as they are in Israel: two of Rosh Hashana, Yom Kippur, the first of Sukkot,
 * Simchat Torah, the first and the seventh of Passover, and Shavuot. Not the days between, nor
 * Hanukkah, Purim or Independence Day: people work on them.
 *
 * A table and not the phone's own Hebrew calendar, which not every phone has. The dates are
 * checked against one in test/holidays.test.mjs.
 *
 * SHARED: byte-identical in the app (lib/holidays.ts) and on the website (src/lib/holidays.ts);
 * the notification server reads the website's copy. Pure: no Firebase, no React.
 */
const YEARS: Record<number, string> = {
  2027: '04-22 04-28 06-11 10-02 10-03 10-11 10-16 10-23',
  2028: '04-11 04-17 05-31 09-21 09-22 09-30 10-05 10-12',
  2029: '03-31 04-06 05-20 09-10 09-11 09-19 09-24 10-01',
  2030: '04-18 04-24 06-07 09-28 09-29 10-07 10-12 10-19',
  2031: '04-08 04-14 05-28 09-18 09-19 09-27 10-02 10-09',
  2032: '03-27 04-02 05-16 09-06 09-07 09-15 09-20 09-27',
  2033: '04-14 04-20 06-03 09-24 09-25 10-03 10-08 10-15',
  2034: '04-04 04-10 05-24 09-14 09-15 09-23 09-28 10-05',
  2035: '04-24 04-30 06-13 10-04 10-05 10-13 10-18 10-25',
  2036: '04-12 04-18 06-01 09-22 09-23 10-01 10-06 10-13',
};
/** Every one of them, YYYY-MM-DD. */
export const HOLIDAYS: string[] = Object.entries(YEARS).flatMap(([year, days]) => days.split(' ').map((d) => `${year}-${d}`));

const DAY_MS = 86400000;
const DAYS = new Set(HOLIDAYS.map((d) => Date.parse(`${d}T00:00:00Z`) / DAY_MS));
/** The same, by the number of the day, counted from 1970. */
export const isHoliday = (day: number): boolean => DAYS.has(day);

/** From when on the eve, and until when on the holiday itself, nothing rings. */
export const EVE_FROM = 16;
export const HOLIDAY_UNTIL = 20;

/** Is that hour (20.5 is half past eight in the evening) of that day one in which nothing rings anybody? */
export function holidaySilence(day: number, hour: number): boolean {
  const next = isHoliday(day + 1);
  return isHoliday(day) ? next || hour < HOLIDAY_UNTIL : next && hour >= EVE_FROM;
}
