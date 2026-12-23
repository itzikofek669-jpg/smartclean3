/**
 * A provider's own payment details, as the edit form holds them and as they are
 * saved (components/PayDetailsFields, 23.12.2026). Stored in the private half of
 * her profile; a client is given them by the server alone (worker /pay-details).
 *
 * Pure: no Firebase, no React. The app's form does the same.
 */
import { bitLinkIn, isOldPayboxLink, payboxLinkIn } from './payWays';

/** Under the names they are stored by. `bankName` is the account holder's, not the bank's. */
export const PAY_FIELDS = ['bitLink', 'bitPhone', 'payboxLink', 'bankName', 'bankNum', 'bankBranch', 'bankAccount'] as const;
export type PayField = typeof PAY_FIELDS[number];
export type PayForm = Record<PayField, string>;
/** The input's id: save puts her back in the one that is wrong. */
export const payFieldId = (k: PayField) => `payform-${k}`;

/** What the form opens with. Text only: anything else there reads as empty. */
export function payFormOf(profile: unknown): PayForm {
  const p = (profile && typeof profile === 'object' ? profile : {}) as Record<string, unknown>;
  return Object.fromEntries(PAY_FIELDS.map((k) => [k, typeof p[k] === 'string' ? p[k] : ''])) as PayForm;
}

/** The fields that belong to the ways she ticked, in the order they are drawn. */
export function payFieldsFor(ways: readonly string[]): PayField[] {
  const bit = ways.includes('bit');
  const paybox = ways.includes('paybox');
  return [
    ...(bit ? ['bitLink' as const] : []),
    ...(bit || paybox ? ['bitPhone' as const] : []),
    ...(paybox ? ['payboxLink' as const] : []),
    ...(ways.includes('bank') ? ['bankName' as const, 'bankNum' as const, 'bankBranch' as const, 'bankAccount' as const] : []),
  ];
}

export type LinkProblem = 'bitLinkBad' | 'payboxLinkBad' | 'payboxLinkOld';

/** What is wrong with the text in a link's field (a key of settleWords), or null: empty, or a link was found in it. */
export function linkProblem(field: PayField, text: string): LinkProblem | null {
  if (!text.trim()) return null;
  if (field === 'bitLink') return bitLinkIn(text) ? null : 'bitLinkBad';
  if (field === 'payboxLink') return payboxLinkIn(text) ? null : isOldPayboxLink(text) ? 'payboxLinkOld' : 'payboxLinkBad';
  return null;
}

/** A field as it is stored: of a link's text, only the link itself. */
export function storedPayField(field: PayField, text: string): string {
  return field === 'bitLink' ? bitLinkIn(text) : field === 'payboxLink' ? payboxLinkIn(text) : text.trim();
}

/**
 * The fields she changed, of the ways she ticked. Only those are checked and
 * saved: an old PayBox link stored long ago must not stop her changing her
 * price, a way she takes off for a while keeps its details, and a form that
 * opened without them (the read failed) must not save its blanks over them.
 */
export function changedPayFields(ways: readonly string[], form: PayForm, opened: PayForm): PayField[] {
  return payFieldsFor(ways).filter((k) => form[k].trim() !== opened[k].trim());
}
