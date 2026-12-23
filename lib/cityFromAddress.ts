/**
 * The city in an address, for the one place a job's location is public.
 *
 * A board job is readable by every signed-in account, so it carries the city
 * and nothing finer; the street, floor and flat live in its private details.
 * Both post forms start from a saved FULL address — "street, city, floor, flat",
 * the shape the app builds — and the city used to be dug out of it in ways that
 * were each wrong often enough to matter:
 *
 *   - the longest known city name found ANYWHERE in the text. Streets are named
 *     after cities all over the country, so "שדרות ירושלים 5, חריש" was posted
 *     in ירושלים, 77 km away: out of range for every cleaner in חריש, and not
 *     found by a search for חריש;
 *   - with no known city, the last comma-separated part (the app) or the first
 *     (the web form) — "דירה 3", or the street itself, on a public document.
 *
 * So a part that IS a known city wins, searched from the end, where the city
 * sits. Then a known city inside a later part that is not a street, a floor or
 * a flat. A city name straight after a street word is the street ("שדרות
 * ירושלים"), and in text with no commas the city that ends last is taken — the
 * city is written after the street far more often than before it. With no known
 * city at all, a town the table does not list is still better than nothing,
 * provided it cannot be the street or the flat.
 *
 * Spelling is compared loosely — ״ and ", hyphens and spaces, קרית and קריית —
 * because "ת״א", "תל-אביב" and "קרית שמונה" are how people type them.
 *
 * Byte-identical in both products. The city table is passed in because each
 * product keeps its own copy of it.
 */

const STREET_WORDS = ['רחוב', "רח'", 'שדרות', "שד'", 'דרך', 'סמטת', 'כיכר', 'שביל', 'משעול'];
// Who or which door, not where (review 12.12.2026: "הרצל 5 משפחת כהן" and
// "הרצל 5 קומה 2 דלת שמאל" came out as towns), and a neighbourhood, which
// names no town of its own.
const NOT_A_PLACE = /^(קומה|קומת|דירה|כניסה|בית פרטי|פינת|מול|ליד|קרקע|בניין|בנין|פנטהאוז|פנטהאוס|מרתף|אגף|מבנה|משפחת|משפחה|אצל|דלת|שכונת|שכונה|שכ')(\s|$)/;
// A bare "בית", or a building's letter ("בית ב", "בית א'"), is not a town —
// "בית שמש" is.
const BUILDING = /^בית(\s+\S'?)?$/;
// What a zip code leaves behind ("מיקוד", "ת.ד.") and the floor and flat in
// English — none of them a town (review 12.12.2026).
// And in the other languages (23.12.2026): with the Arabic comma read, "الطابق
// الثاني" (second floor) came after the town and stood for it.
const NOT_A_PLACE_EN = /^(מיקוד|ת\.?ד\.?|ת"ד|zip|postal|p\.?o\.?\s*box|floor|fl\.?|apt\.?|apartment|entrance|flat|étage|appartement|этаж|квартира|кв\.?|подъезд|поверх|під'їзд|الطابق|طابق|شقة|مدخل|بناية|मंज़िल|फ़्लैट)(\s|$)/i;
const notPlace = (s: string) => NOT_A_PLACE.test(s) || BUILDING.test(s) || NOT_A_PLACE_EN.test(s);
// The country is not the town ("הרצל 5, ישראל"): read as one, it passed for a
// town nobody listed.
const COUNTRY = /^(ישראל|israel|israël|израиль|ізраїль|إسرائيل|اسرائيل|इज़राइल)$/i;

function norm(s: string): string {
  return s
    .replace(/[״”“]/g, '"')
    .replace(/[׳’‘]/g, "'")
    .replace(/[-־–]/g, ' ')
    // The comma of an Arabic keyboard, as in the form's own Arabic example: the
    // town came out as "، حيفا", comma and all (23.12.2026).
    .replace(/،/g, ',')
    .replace(/קריית/g, 'קרית')
    .replace(/\s+/g, ' ')
    .trim();
}

const tables = new WeakMap<object, { k: string; n: string }[]>();

function keysOf(known: Record<string, unknown>): { k: string; n: string }[] {
  let keys = tables.get(known);
  if (!keys) {
    keys = Object.keys(known)
      .map((k) => ({ k, n: norm(k) }))
      .sort((a, b) => b.n.length - a.n.length);
    tables.set(known, keys);
  }
  return keys;
}

export function cityFromAddress(raw: string, known: Record<string, unknown>): string {
  const text = norm(String(raw || ''));
  if (!text) return '';
  const keys = keysOf(known);
  const exact = (s: string) => keys.find((x) => x.n === s)?.k ?? '';
  const hasDigit = (s: string) => /\d/.test(s);
  const streetLike = (s: string) => STREET_WORDS.some((w) => s === w || s.startsWith(w + ' '));
  const edge = (c: string | undefined) => c === undefined || /[\s,.]/.test(c);

  // A known city inside some text: whole words only, never straight after a
  // street word, and the one that ends last.
  const insideAt = (s: string) => {
    let best: { k: string; end: number; len: number } | null = null;
    for (const { k, n } of keys) {
      for (let at = s.indexOf(n); at >= 0; at = s.indexOf(n, at + 1)) {
        if (!edge(s[at - 1]) || !edge(s[at + n.length])) continue;
        const before = s.slice(0, at).trim();
        if (STREET_WORDS.some((w) => before === w || before.endsWith(' ' + w))) continue;
        const end = at + n.length;
        // A town that is also a street word, with a name after it, is the
        // street: "שדרות רוטשילד 5" is not in שדרות.
        if (STREET_WORDS.includes(n) && s.slice(end).trim()) continue;
        if (!best || end > best.end || (end === best.end && n.length > best.len)) {
          best = { k, end, len: n.length };
        }
      }
    }
    return best;
  };
  const inside = (s: string) => insideAt(s)?.k ?? '';

  // Text with a house number in it, and no comma before the town (12.12.2026).
  // The town is written after the number — "הרצל 5 רמת גן", or a town the
  // table does not list or spells otherwise ("הרצל 5 פתח תקווה"), which is
  // still better than none. Before the street it counts only with the street
  // between it and the number ("רמת גן הרצל 5"): a city name right before the
  // number is the street's ("ירושלים 5"), and so is שדרות before a name
  // ("שדרות רוטשילד 5", which came out in שדרות).
  const letters = (s: string) => (s.match(/[A-Za-z\u0590-\u05FF\u0400-\u04FF\u0600-\u06FF]/g) || []).length;
  //
  // A known town is looked for in everything from the number on, not only
  // after the last digit: "הרצל 5 רמת גן קומה 2" and "הרצל 5 תל אביב 6473925"
  // (a zip code) came out with no town, and the form refused an address that
  // had one (review 12.12.2026). An unlisted town only with a street before the
  // number, and never a floor or a building: "5 Herzl St" put the street on a
  // public document, and "הרצל 5 קרקע" posted a job in קרקע.
  const aroundNumber = (s: string) => {
    const first = s.search(/\d/);
    const fromNumber = inside(s.slice(first));
    if (fromNumber) return fromNumber;
    const before = s.slice(0, first).trim();
    const found = before ? insideAt(before) : null;
    if (found && before.slice(found.end).trim() && !streetLike(norm(found.k))) return found.k;
    const tail = s.match(/\d[^\d]*$/);
    const after = tail ? tail[0].slice(1).replace(/^[\s,.\-/'"]+/, '').trim() : '';
    if (after && letters(before) >= 2 && !STREET_WORDS.includes(before) && letters(after) >= 3 && !streetLike(after)
      && !notPlace(after) && !COUNTRY.test(after)) return after;
    return '';
  };

  const whole = exact(text);
  if (whole) return whole;

  // A zip code is not a house number — no house number has five digits:
  // "הרצל 5, תל אביב 6473925" read its last part as a street, and "רמת גן
  // 52520" the town as the street's name. Both came out with no town.
  const parts = text.split(',')
    .map((p) => p.replace(/(^|\s)\d{5,7}(?=\s|$)/g, ' ').trim())
    .filter((p) => p && !COUNTRY.test(p));
  if (parts.length === 0) return '';
  if (parts.length === 1) {
    const one = parts[0];
    if (hasDigit(one)) return aroundNumber(one);
    return exact(one) || inside(one) || (streetLike(one) || notPlace(one) ? '' : one);
  }
  for (let i = parts.length - 1; i >= 0; i -= 1) {
    const hit = exact(parts[i]);
    if (hit) return hit;
  }
  // A listed town is looked for inside any part that is not a street; only the
  // fallback below, which takes a whole part as an unlisted town, skips "who
  // or which door" too. Skipping it here lost "חיפה" in "הרצל 5, שכונת הדר
  // חיפה" (review 12.12.2026).
  const searchable = (p: string) => !hasDigit(p) && !streetLike(p);
  const placeLike = (p: string) => searchable(p) && !notPlace(p);
  for (let i = parts.length - 1; i >= 1; i -= 1) {
    if (!searchable(parts[i])) continue;
    const hit = inside(parts[i]);
    if (hit) return hit;
  }
  for (let i = parts.length - 1; i >= 1; i -= 1) {
    if (placeLike(parts[i])) return parts[i];
  }
  // "הרצל 5 רמת גן, קומה 2, דירה 3": the town in the first part, with no
  // comma, and the floor and flat the booking form adds after it. It came out
  // with no town, and the booking reached the provider with none (12.12.2026).
  // Last, so a town in a later part still wins ("הרצל 5 מגדל ב, קציר").
  return hasDigit(parts[0]) ? aroundNumber(parts[0]) : '';
}
