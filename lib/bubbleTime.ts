/**
 * When a chat message was sent, as its bubble says it (24.12.2026).
 *
 * SHARED: byte-identical in the app (lib/bubbleTime.ts) and on the website
 * (src/lib/bubbleTime.ts). Pure, and imports nothing.
 *
 * Today the hour alone, on any other day the date and the hour. Digits only, so
 * it reads the same in all seven languages. What is missing, or is no time at
 * all (the other side writes the message), says nothing.
 */
const two = (n: number) => String(n).padStart(2, '0');

export function bubbleTime(createdAt: unknown, now: Date = new Date()): string {
  const d = new Date(typeof createdAt === 'string' ? createdAt : NaN);
  if (Number.isNaN(d.getTime())) return '';
  const hour = `${two(d.getHours())}:${two(d.getMinutes())}`;
  return d.toDateString() === now.toDateString() ? hour : `${two(d.getDate())}.${two(d.getMonth() + 1)} ${hour}`;
}
