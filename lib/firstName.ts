/**
 * A client's first name: all a provider sees of it until a job is approved
 * (Ofek, 24.12.2026).
 *
 * SHARED: byte-identical in the app (lib/firstName.ts) and on the website
 * (src/lib/firstName.ts), and loaded by the notification server under plain
 * Node. Pure, and with no imports.
 */

/** The longest first name shown: the board's card has one line for it. */
const LONGEST = 21;
const UNSEEN = /[\u200B-\u200F\u202A-\u202E\u2066-\u2069\uFEFF]/g;
/** Written before a name and not one, in the languages of the products; compared with no points and quotes. */
const TITLES = new Set([
  'מר', 'גב', 'גברת', 'דר', 'פרופ', 'עוד', 'הרב',
  'mr', 'mrs', 'ms', 'miss', 'dr', 'prof', 'mme', 'mlle', 'monsieur', 'madame',
  'гн', 'гжа', 'пан', 'пані', 'др', 'السيد', 'السيدة', 'الأستاذ', 'श्री', 'श्रीमती', 'डॉ',
]);
/** The first half of a first name of two words: "عبد" alone is nobody's name. */
const HALVES = new Set(['عبد', 'أبو', 'ابو', 'أم', 'ام', 'עבד', 'אבו', 'abd', 'abdel', 'abdul', 'abu']);
const bare = (word: string) => word.replace(/[.\-'"`’‘”“״׳]/g, '').toLowerCase();

/** `raw` down to its first name; '' for what is no text. One word stays as it is. */
export function firstNameOf(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  const words = raw.replace(UNSEEN, '').trim().split(/\s+/);
  let i = 0;
  // A title is passed over while a name follows it. So is a letter with a point, but only
  // when a first name can still follow: of "א. כהן" the letter is shown, not the family name.
  while (i < words.length - 1 && (TITLES.has(bare(words[i])) || (i < words.length - 2 && /^.\.$/u.test(words[i])))) i++;
  const name = HALVES.has(bare(words[i])) && i < words.length - 1 ? `${words[i]} ${words[i + 1]}` : words[i];
  return Array.from(name.replace(/[,;]+$/, '')).slice(0, LONGEST).join('');
}

/** Does it say more than a first name? */
export function saysMore(raw: unknown): boolean {
  return typeof raw === 'string' && raw.trim() !== '' && firstNameOf(raw) !== raw.trim();
}

/**
 * The whole name of an account: the one in its private half, for as long as the
 * public one is its first name. Otherwise the public one is the later of the two
 * (typed in an older build, which writes that one alone), and nobody can show the
 * management another name than everyone sees.
 */
export function wholeName(pub: unknown, priv: unknown): string {
  const shown = typeof pub === 'string' ? pub.trim() : '';
  return shown && typeof priv === 'string' && firstNameOf(priv) === shown ? priv.trim() : shown;
}
