/**
 * The screen's language for code that runs outside a component — validation,
 * alerts raised from listeners, the calendar prompt. Those returned Hebrew to
 * everyone; they now read the language the user picked (Phase 3, 11.11.2026).
 *
 * LanguageProvider keeps `current` in step with the picker. Before the saved
 * language has loaded it is Hebrew, the app's default.
 */
import translations, { type Lang } from './translations';

let current: Lang = 'he';

export function setTrLang(l: Lang): void {
  current = l;
}

export function trLang(): Lang {
  return current;
}

/** The text for `key` in the current language, `{name}` placeholders filled. */
export function trNow(key: string, vars?: Record<string, string | number>): string {
  const pick = (L: Lang) => (translations as any)[L]?.[key];
  let text = String(pick(current) ?? pick('he') ?? key);
  for (const [k, v] of Object.entries(vars ?? {})) text = text.split('{' + k + '}').join(String(v));
  return vars ? pinDirection(text) : text;
}

/**
 * A sentence that opens with a name in the other script — "מנקה בדיקה занят(а)…",
 * "John כבר תפוס…" — was laid out in the name's direction, its words in the wrong
 * order (seen in the reschedule sheet, 20.12.2026): iOS and Android take a
 * paragraph's direction from its first letter. A mark that draws nothing puts it
 * in the screen's direction; any other text is returned untouched.
 */
export function pinDirection(text: string): string {
  const first = /[A-Za-z\u00C0-\u024F\u0400-\u04FF\u0900-\u097F\u0590-\u08FF\uFB1D-\uFDFD\uFE70-\uFEFC]/.exec(text)?.[0];
  if (!first) return text;
  const rtl = /[\u0590-\u08FF\uFB1D-\uFDFD\uFE70-\uFEFC]/.test(first);
  if (rtl === isRtlNow()) return text;
  return (isRtlNow() ? '\u200F' : '\u200E') + text;
}

/** Hebrew and Arabic read right to left; the other five left to right. */
export function isRtlNow(): boolean {
  return current === 'he' || current === 'ar';
}

/**
 * ‹ or › as drawn for Hebrew, the right way round in every language. Android
 * mirrors a lone ‹ › under the mirrored root and iOS does not, so the glyph is
 * chosen here and pinned left-to-right with a mark that draws nothing.
 */
export function chevron(heGlyph: '‹' | '›'): string {
  if (isRtlNow()) return heGlyph;
  return '\u200E' + (heGlyph === '‹' ? '›' : '‹');
}
