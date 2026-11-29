// A saved address is one line, built in Hebrew when it is saved:
//   "<street>, <city>, קומה 2, דירה 5"   or   "<city> (בית פרטי)".
// On screen the words the app put in it — floor, apartment, private house —
// and the city read in the reader's language (Ofek, 28.11.2026: "להציג תמיד
// בשפה שבחרו"). The street stays as it was typed, and the stored line never
// changes: every version of the app and the site writes and reads it as is.
//
// Shared with the other product byte for byte (scripts/shared-hash.mjs).

import { CITY_NAMES, type CityLang } from './cityNames';

const WORDS: Record<string, { floor: string; apt: string; privateHouse: string }> = {
  he: { floor: 'קומה', apt: 'דירה', privateHouse: 'בית פרטי' },
  en: { floor: 'floor', apt: 'apt', privateHouse: 'private house' },
  ru: { floor: 'этаж', apt: 'кв.', privateHouse: 'частный дом' },
  ar: { floor: 'طابق', apt: 'شقة', privateHouse: 'بيت خاص' },
  fr: { floor: 'étage', apt: 'appt', privateHouse: 'maison individuelle' },
  hi: { floor: 'मंज़िल', apt: 'फ़्लैट', privateHouse: 'निजी मकान' },
  uk: { floor: 'поверх', apt: 'кв.', privateHouse: 'приватний будинок' },
};

const own = (o: unknown, k: string): boolean =>
  !!o && typeof o === 'object' && Object.prototype.hasOwnProperty.call(o, k);

/** The town in `lang` (lib/cityNames), or null when the part is not a town. */
function townIn(part: string, lang: string): string | null {
  if (!own(CITY_NAMES, part)) return null;
  if (lang === 'he') return part;
  const shown = CITY_NAMES[part][lang as CityLang];
  return shown || part;
}

/**
 * `raw` as a reader of `lang` should see it. A part of the line that is exactly
 * a town is shown in `lang`; "קומה" / "דירה" count only as whole words, so a
 * street like "התקומה" is left alone.
 */
export function addressText(raw: unknown, lang: string): string {
  const s = String(raw ?? '').trim();
  if (!s) return '';
  // Saved in Hebrew: a Hebrew reader sees it exactly as typed, commas and all.
  if (lang === 'he' || !own(WORDS, lang)) return s;
  const w = WORDS[lang];
  const parts = s.split(/\s*,\s*/).map((part) => {
    let p = townIn(part, lang) ?? part;
    p = p.replace(/\(בית פרטי\)/g, `(${w.privateHouse})`);
    p = p.replace(/^בית פרטי$/, w.privateHouse);
    p = p.replace(/^קומה\s+(\S+)$/, `${w.floor} $1`);
    p = p.replace(/^דירה\s+(\S+)$/, `${w.apt} $1`);
    // "<town> (בית פרטי)": the town before the bracket
    const m = /^(.+?)\s+(\([^)]*\))$/.exec(p);
    const town = m ? townIn(m[1], lang) : null;
    if (m && town) p = `${town} ${m[2]}`;
    return p;
  });
  return parts.join(', ');
}
