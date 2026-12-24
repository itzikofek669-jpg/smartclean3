/**
 * What can be pressed in a chat message: a web address and an Israeli phone number
 * (24.12.2026). It was plain text, and could not be copied either.
 *
 * SHARED: byte-identical in the app (lib/chatLinks.ts) and on the website
 * (src/lib/chatLinks.ts). Pure.
 *
 * The other side wrote it, so: only http and https and never another scheme, the
 * address on screen is the one that opens, letter for letter, and one that hides
 * whose it is ("https://bank.co.il@else.where") stays plain text.
 */
export interface ChatPart { text: string; url?: string }

// Up to a space, a quote, or a sign that turns the direction of what follows it.
const WEB = /https?:\/\/[^\s<>"\u200e\u200f\u202a-\u202e\u2066-\u2069]+/gi;
/** The end of the sentence, not of the address. */
const AFTER = /[.,;:!?'\u2019\u201d\u05f3\u05f4\u2026]$/;
const PAIRS: Record<string, string> = { ')': '(', ']': '[', '}': '{' };

// 05x and 07x with seven digits after them, the towns' 02 03 04 08 09 with seven
// that begin with 2-9, and both after +972. Divided as people divide them, so that a
// date or a row of prices is not a number.
const GAP = '[-. \\u00a0\\u2011\\u2013]';
const SEVEN = `(?:\\d{7}|\\d{3}${GAP}?\\d{4}|\\d{4}${GAP}\\d{3}|\\d{2}${GAP}\\d{2}${GAP}\\d{3}|\\d{2}${GAP}\\d{3}${GAP}\\d{2}|\\d{3}${GAP}\\d{2}${GAP}\\d{2})`;
const LINE = `(?:[57]\\d${GAP}?${SEVEN}|[23489]${GAP}?(?=[2-9])(?:\\d{7}|\\d{3}${GAP}?\\d{4}))`;
const PHONE = new RegExp(`(?:(?:\\+|00)?972${GAP}?(?:\\(0\\)|0)?${GAP}?|0)${LINE}`, 'g');
/** What stands before or after a number that is not a phone's: more digits, a price, a date, a word. */
const BEFORE_NOT = /(?:[A-Za-z0-9_+$/\u20aa\u20ac]|\d[-.,])$/;
const AFTER_NOT = /^(?:[A-Za-z0-9_%]|[-/.,:]\d|\s?[$\u20aa\u20ac])/;

function phones(text: string, out: ChatPart[]): void {
  let from = 0;
  for (const m of text.matchAll(PHONE)) {
    const at = m.index ?? 0;
    const end = at + m[0].length;
    if (BEFORE_NOT.test(text.slice(Math.max(0, at - 2), at)) || AFTER_NOT.test(text.slice(end, end + 2))) continue;
    if (at > from) out.push({ text: text.slice(from, at) });
    const digits = m[0].replace(/\(0\)/, '').replace(/\D/g, '').replace(/^00/, '');
    out.push({ text: m[0], url: `tel:${digits.startsWith('972') ? `+${digits.replace(/^9720/, '972')}` : digits}` });
    from = end;
  }
  if (from < text.length) out.push({ text: text.slice(from) });
}

/** The message in pieces, in its own order; together they are the message, letter for letter. */
export function chatParts(message: unknown): ChatPart[] {
  const text = typeof message === 'string' ? message : '';
  const out: ChatPart[] = [];
  let from = 0;
  for (const m of text.matchAll(WEB)) {
    let web = m[0];
    for (;;) {
      const open = PAIRS[web.slice(-1)];
      // A bracket that was opened before the address closes after it.
      if (AFTER.test(web) || (open && web.split(web.slice(-1)).length > web.split(open).length)) web = web.slice(0, -1);
      else break;
    }
    const host = web.replace(/^https?:\/\//i, '').split(/[/?#\\]/)[0];
    if (!host || host.includes('@')) continue;
    const at = m.index ?? 0;
    if (at > from) phones(text.slice(from, at), out);
    out.push({ text: web, url: web });
    from = at + web.length;
  }
  if (from < text.length) phones(text.slice(from), out);
  return out;
}
