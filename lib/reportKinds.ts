/**
 * A report on a review, or on somebody in a chat (24.12.2026): the reasons, the
 * document both products write, and what the management's screens say of it.
 *
 * Pure. The reasons are kept in Hebrew whatever the language of whoever reports:
 * the management reads them. The same words stand in the dictionaries under these
 * keys (test/reportKinds.test.mjs).
 */
export const REVIEW_WHY = ['repWhyHurtful', 'repWhyFalse', 'repWhyPrivate', 'repWhyOther'] as const;
export const CHAT_WHY = ['repWhyLanguage', 'repWhyHarass', 'repWhyScam', 'repWhyOther'] as const;
export type ReportWhy = (typeof REVIEW_WHY)[number] | (typeof CHAT_WHY)[number];

export const WHY_HE: Record<ReportWhy, string> = {
  repWhyHurtful: 'תוכן פוגע',
  repWhyFalse: 'לא נכון',
  repWhyPrivate: 'פרטים אישיים',
  repWhyLanguage: 'שפה פוגעת',
  repWhyHarass: 'הטרדה',
  repWhyScam: 'ניסיון הונאה',
  repWhyOther: 'אחר',
};

/** What is reported. `target`: the name the management sees, of the provider reviewed or of the other side. */
export type ReportAbout =
  | { type: 'review'; target: string; targetUid: string; cleanerId: string; reviewId: string }
  | { type: 'chat'; target: string; targetUid: string; chatId: string };

/** The report itself, within what the rules take (firestore.rules, reports). */
export function reportDoc(about: ReportAbout, why: ReportWhy, more: string, me: string, nowIso: string) {
  return {
    ...about,
    target: about.target.slice(0, 200),
    description: [WHY_HE[why], more.trim()].filter(Boolean).join('\n').slice(0, 4000),
    reportedBy: me,
    createdAt: nowIso,
  };
}

/** The label of a report in the management's list. With no prototype: the kind is whatever the account that filed it wrote. */
export const REPORT_LABEL: Record<string, string> = Object.assign(Object.create(null), {
  bug: 'באג', cleaner: 'דיווח על נותן שירות', client: 'דיווח על לקוח', review: 'דיווח על ביקורת', chat: 'דיווח על שיחה',
  // Filed by the server, once for a cleaning that is not marked as paid three days after it.
  unpaid: 'תשלום פתוח',
});

/** Whose photos and details an open report keeps (worker/notify.js HOLDING_REPORTS). */
export const reportKeeps = (r: { type?: string; resolved?: boolean }): boolean => (
  r.resolved !== true && ['cleaner', 'client', 'chat', 'review'].includes(r.type ?? ''));

/** The two it is between, or null for one whose writer named nobody. */
export function reportPair(r: { reportedBy?: string; targetUid?: string; cleanerId?: string }): [string, string] | null {
  const other = r.targetUid || r.cleanerId;
  return r.reportedBy && other && other !== r.reportedBy ? [r.reportedBy, other] : null;
}

/** What came of deleting a review (worker/notify.js admin_review_delete). 'failed': no answer that it was done; safe to ask again. */
export type ReviewGone = { state: 'deleted' | 'gone' | 'failed'; rating: number; count: number };

export function reviewGoneOf(r: { ok?: boolean; note?: string; rating?: number; count?: number } | null): ReviewGone {
  if (r?.ok && r.note === 'gone') return { state: 'gone', rating: 0, count: 0 };
  if (r?.ok && typeof r.count === 'number') return { state: 'deleted', rating: r.rating ?? 0, count: r.count };
  return { state: 'failed', rating: 0, count: 0 };
}

export const reviewDeleteAsk = (name: string): string => `למחוק את הביקורת? הדירוג של ${name} יחושב מחדש. אי אפשר לבטל.`;

export function reviewGoneText({ state, rating, count }: ReviewGone): string {
  if (state === 'gone') return 'הביקורת כבר לא קיימת.';
  if (state === 'failed') return 'הביקורת לא נמחקה. אפשר לנסות שוב.';
  if (count === 0) return 'הביקורת נמחקה. אין עוד ביקורות.';
  return `הביקורת נמחקה. הדירוג עכשיו: ${rating} (${count === 1 ? 'ביקורת אחת' : `${count} ביקורות`}).`;
}
