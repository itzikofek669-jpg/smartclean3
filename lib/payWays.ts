/**
 * How a client pays the provider for a job, and what "I paid" writes.
 *
 * SHARED: byte-identical in the app (lib/payWays.ts) and on the website
 * (src/lib/payWays.ts). Pure: no Firebase, no React.
 *
 * WHAT BIT AND PAYBOX ALLOW (checked 23.12.2026, sources in the build spec).
 * Neither takes an amount in a link to a private person's account; nothing says
 * so officially, and `bitpay.co.il/?amount=…` opens the bank's error page. Bit
 * has a permanent personal link for every user (`/app/me/<id>`, behind her QR),
 * which leads to HER payment page; PayBox has one for businesses and one for a
 * group. So: her link when she gave one, the app itself otherwise, and what is
 * still missing (the amount, or her number) is copied for the client to paste.
 * NEVER add an amount or a phone number to an address here: it breaks the link,
 * and it puts a person's number in a URL.
 */
import { bookingAmount, type AmountFields } from './bookingAmount';
import { daysFromToday, minutesPastEnd, minutesPastStart, type SettleFields } from './bookingSlot';

/** In the order they are shown, as in the approved picture. The server's copy (worker/notify.js) keeps the same one. */
export const PAY_WAYS = ['bit', 'paybox', 'bank', 'cash'] as const;
export type PayWay = typeof PAY_WAYS[number];

/**
 * The key of a stored way to pay's name, or null for one that has none, which is
 * then shown as it is stored (24.12.2026). The client writes this field as free
 * text, so it is compared and never looked up in an object: "__proto__" found one
 * there, and an object where text is printed throws the whole screen.
 */
export function payWordKey(stored: unknown): 'payCash' | 'payBit' | 'payPaybox' | 'payBank' | 'payCard' | null {
  return stored === 'cash' ? 'payCash' : stored === 'bit' ? 'payBit' : stored === 'paybox' ? 'payPaybox'
    : stored === 'bank' ? 'payBank' : stored === 'card' ? 'payCard' : null;
}

const isWay = (v: unknown): v is PayWay => typeof v === 'string' && (PAY_WAYS as readonly string[]).includes(v);

/**
 * The ways to show: the ones SHE set in her profile, the one booked first.
 *
 * Ofek: "depending on what that provider set in advance". A job off the board
 * is always stored as cash and an urgent request may carry a way she does not
 * take, so the booked one is shown only when she offers it. A profile that sets
 * none: the booked one, else cash.
 */
export function payWaysOf(offered: unknown, booked: unknown): PayWay[] {
  const raw = Array.isArray(offered) ? offered : typeof offered === 'string' ? [offered] : [];
  const hers = PAY_WAYS.filter((w) => raw.includes(w));
  if (!hers.length) return [isWay(booked) ? booked : 'cash'];
  return isWay(booked) && hers.includes(booked) ? [booked, ...hers.filter((w) => w !== booked)] : hers;
}

/** What a new booking's paymentStatus says it waits for. Was `awaiting_card` for PayBox and a transfer. */
export function awaitingState(payment: unknown): string {
  return `awaiting_${isWay(payment) ? payment : 'cash'}`;
}

/** Bit's personal link, found in whatever was pasted (Bit may copy a sentence around it), or ''. */
export function bitLinkIn(text: unknown): string {
  const m = /https?:\/\/(?:www\.)?bitpay\.co\.il\/app\/me\/([A-Za-z0-9_-]{4,120})/i.exec(String(text ?? '').slice(0, 1000));
  return m ? `https://www.bitpay.co.il/app/me/${m[1]}` : '';
}

/** A PayBox link, found in whatever was pasted, or ''. */
export function payboxLinkIn(text: unknown): string {
  const m = /https?:\/\/links\.payboxapp\.com\/([A-Za-z0-9_-]{4,120}(?:\/[A-Za-z0-9_-]{1,120}){0,3})/i.exec(String(text ?? '').slice(0, 1000));
  return m ? `https://links.payboxapp.com/${m[1]}` : '';
}

/** A PayBox link of the old kind: Google closes those on 11.1.2027 (Firebase Dynamic Links). */
export function isOldPayboxLink(text: unknown): boolean {
  return /payboxapp\.page\.link/i.test(String(text ?? ''));
}

/** Opens Bit itself: the bridging page under the path its iPhone app answers to. */
export const BIT_OPEN = 'https://www.bitpay.co.il/app/share-info';
/** Opens PayBox itself, or its page in the store. */
export const PAYBOX_OPEN = 'https://links.payboxapp.com/';

/** What the server hands the client of a job (worker /pay-details). Every field may be ''. */
export interface PayDetails {
  ways: PayWay[];
  bitLink: string;
  payboxLink: string;
  /** Her number in Bit and PayBox, digits. */
  phone: string;
  /** That number is the one on her profile, not one she gave for payments. */
  phoneFromProfile: boolean;
  bankName: string;
  bankNum: string;
  bankBranch: string;
  bankAccount: string;
}

/** Her own link of that app, or ''. */
export function linkOf(way: PayWay, d: Partial<PayDetails> | null | undefined): string {
  return way === 'bit' ? bitLinkIn(d?.bitLink) : way === 'paybox' ? payboxLinkIn(d?.payboxLink) : '';
}

/** Where a press on Bit or PayBox leads; null for a transfer and for cash. */
export function openAddress(way: PayWay, d: Partial<PayDetails> | null | undefined): string | null {
  if (way === 'bit') return linkOf('bit', d) || BIT_OPEN;
  if (way === 'paybox') return linkOf('paybox', d) || PAYBOX_OPEN;
  return null;
}

/** "240", "247.5": as it is typed into a payment app. */
export function amountText(amount: number): string {
  return String(Math.round((Number(amount) || 0) * 100) / 100);
}

/**
 * What that press copies: the amount when her own link opens (the payer types
 * only that), her number when the app opens by itself (that comes first there),
 * nothing when there is neither.
 */
export function copyFor(way: PayWay, d: Partial<PayDetails> | null | undefined, amount: number): { what: 'amount' | 'phone'; text: string } | null {
  if (way !== 'bit' && way !== 'paybox') return null;
  if (!linkOf(way, d) && d?.phone) return { what: 'phone', text: String(d.phone) };
  return amount > 0 ? { what: 'amount', text: amountText(amount) } : null;
}

/** Has she given nothing that helps a client pay this way? */
export function detailsMissing(way: PayWay, d: Partial<PayDetails> | null | undefined): boolean {
  if (way === 'cash') return false;
  if (way === 'bank') return !d?.bankAccount;
  return !linkOf(way, d) && !d?.phone;
}

// ── "Ask for payment", the provider's side (Ofek, 24.12.2026) ─────────────────
//
// Neither app takes an amount in a link to a private person, so the client had to
// type it. A request sent from HER Bit or PayBox carries it: the client gets a
// message and only approves. No address opens the request itself, so the app is
// opened, with the client's number copied and the amount beside it.

/** The ways she can ask in, the one booked first: a request in Bit or PayBox, a reminder for a transfer. Never cash. */
export function askWaysOf(offered: unknown, booked: unknown): PayWay[] {
  return payWaysOf(offered, booked).filter((w) => w !== 'cash');
}

/** Her own Bit or PayBox, to send the request from; null for a transfer. Never with the client's number or the amount in it. */
export function askAddress(way: PayWay): string | null {
  return way === 'bit' ? BIT_OPEN : way === 'paybox' ? PAYBOX_OPEN : null;
}

/** The client's number as Bit and PayBox look for it: 05…, digits alone, or '' for what is no mobile number here. */
export function askPhone(raw: unknown): string {
  const d = String(raw ?? '').replace(/\D/g, '').replace(/^(?:00)?972/, '').replace(/^0+/, '');
  return /^5\d{8}$/.test(d) ? `0${d}` : '';
}

/** What a client writes about paying, on the booking, and what the server notes of being asked. `paymentStatus` stays the provider's. */
export interface PaidFields extends SettleFields, Omit<AmountFields, 'hours'> {
  payment?: unknown;
  paymentStatus?: unknown;
  clientPaidAt?: unknown;
  clientPaidWith?: unknown;
  clientPaidAmount?: unknown;
  payAskedBy?: unknown;
  payAskedWith?: unknown;
  payAskedAt?: unknown;
  payAskedAmount?: unknown;
}

/** The way the client says they paid, or null. */
export function paidWith(b: PaidFields | null | undefined): PayWay | null {
  return b?.clientPaidAt && isWay(b.clientPaidWith) ? b.clientPaidWith : null;
}

/** Whole agorot: two parts added up must not leave a hair of a shekel due. */
const agorot = (n: number) => Math.round(n * 100) / 100;

/** What the client has marked as paid so far: 0 with no mark, all of it when a mark names no amount. */
export function amountMarked(b: PaidFields | null | undefined): number {
  if (!b?.clientPaidAt) return 0;
  const paid = Number(b.clientPaidAmount);
  return Number.isFinite(paid) ? Math.max(0, paid) : bookingAmount(b);
}

/**
 * What is still to pay. Nothing once she said she has the money. After "I paid",
 * only what was added since: more time the client approved later (₪240 paid,
 * now ₪320) leaves ₪80.
 */
export function amountDue(b: PaidFields | null | undefined): number {
  if (!b || b.paymentStatus === 'paid') return 0;
  return Math.max(0, agorot(bookingAmount(b) - amountMarked(b)));
}

/** Is the payment settled, as far as the client's screens go: she has it, or the client says it is paid. */
export function payDone(b: PaidFields | null | undefined): boolean {
  return !!b && (b.paymentStatus === 'paid' || (!!b.clientPaidAt && amountDue(b) === 0));
}

/**
 * The request she sent from her own Bit or PayBox, as long as it stands, or null
 * (Ofek, 24.12.2026). The client only approves it there; offered "pay" beside it,
 * they could pay a second time. Noted on the booking by the server
 * (worker/notify.js pay_asked), once she told the client.
 *
 * Only as the mark of the provider booked now: a job given back to the board
 * keeps what is written on it, and the client is told of no request but hers.
 *
 * null as well for a transfer, which is a reminder and no request: the client
 * pays as ever; once it is paid, or marked so; and when another amount is due
 * than was asked for — more time approved since, or a part paid. It says nothing
 * of whether paying is open: ask it where "pay" is offered.
 */
export interface PayAsked { way: 'bit' | 'paybox'; amount: number }
export function askedNow(b: PaidFields | null | undefined): PayAsked | null {
  const way = b?.payAskedWith;
  if (!b || !b.cleanerId || b.payAskedBy !== b.cleanerId || (way !== 'bit' && way !== 'paybox')) return null;
  if (typeof b.payAskedAt !== 'string' || !(Date.parse(b.payAskedAt) > 0) || payDone(b)) return null;
  const amount = amountDue(b);
  return amount > 0 && b.payAskedAmount === amount ? { way, amount } : null;
}

/**
 * May the client be given her details, and pay, now? From the moment she sets
 * out, or the booked hour if she pressed nothing; and after the job. Not before:
 * nobody pays a provider who never came. The server asks the same
 * (worker/notify.js payDetails).
 */
export function canPayNow(b: PaidFields | null | undefined, now: Date = new Date()): boolean {
  if (!b || !b.cleanerId || b.clientNoShowAt) return false;
  if (b.status === 'onway' || b.status === 'active') return true;
  // Finished by her, or its hour has come: a client could once write 'done' days ahead (the server asks the same).
  if (b.status === 'done') return typeof b.finishedAt === 'string' || (minutesPastStart(b, now) ?? -(daysFromToday(b, now) ?? 0)) >= 0;
  return b.status === 'confirmed' && (minutesPastStart(b, now) ?? -1) >= 0;
}

/**
 * "Did you pay ₪240 with Bit?": the question as it was put, kept from the press
 * on "I paid" to the answer. `marked` is what had been marked by then.
 */
export interface PayQuestion { way: PayWay; amount: number; marked: number }
export function payQuestion(b: PaidFields | null | undefined, way: PayWay): PayQuestion {
  return { way, amount: amountDue(b), marked: amountMarked(b) };
}

/**
 * The write "I paid" makes. `amount`, the one the client was asked about, is
 * added to what was marked before: a mark never goes down, and more time
 * approved in between stays due. Written as "all of it", ₪80 nobody had paid
 * was never asked for again.
 */
export function paidMark(b: PaidFields, way: PayWay, now: Date = new Date(), amount: number = amountDue(b)): { clientPaidAt: string; clientPaidWith: PayWay; clientPaidAmount: number } {
  return { clientPaidAt: now.toISOString(), clientPaidWith: way, clientPaidAmount: agorot(amountMarked(b) + Math.max(0, amount)) };
}

/**
 * What a "yes" writes, worked out inside its transaction: `b` is the booking as
 * it is there. null, nothing to write: she has the money, or this payment was
 * marked meanwhile from another device — a sheet left open on the old amount
 * took that mark back down, and asked for the rest a second time.
 */
export function paidAnswer(b: PaidFields, q: PayQuestion, now: Date = new Date()): ReturnType<typeof paidMark> | null {
  return payDone(b) || amountMarked(b) !== q.marked ? null : paidMark(b, q.way, now, q.amount);
}

// ── "I got the money", the provider's own mark (24.12.2026) ─────────────────
//
// One press beside "end the cleaning" marked the job as paid at once, with no
// question and no way back, and took the client's pay button away. Now it asks
// with the amount (settleWords askGot), can be taken back, and a finished job
// says to both sides whether it was paid.

/** The amount the question names: what is left, or all of it when the client marked it as paid already. */
export function gotAmount(b: PaidFields | null | undefined): number {
  return b ? amountDue(b) || bookingAmount(b) : 0;
}

/** What "yes, I got it" writes. */
export function gotMark(now: Date = new Date()): { paymentStatus: 'paid'; paidAt: string } {
  return { paymentStatus: 'paid', paidAt: now.toISOString() };
}

/**
 * What taking it back writes, next to removing `paidAt` (deleteField): the job
 * waits for the way it was booked with, as before the press. What the client
 * marked stays as they marked it.
 */
export function gotUndone(b: PaidFields): { paymentStatus: string } {
  return { paymentStatus: awaitingState(b.payment) };
}

/** How long after the job the mark can be taken back: as long as the client is asked to pay it. */
export const GOT_UNDO_DAYS = 7;

/** Is "take the mark back" offered? To its provider, on a job of hers that was not called off. */
export function mayUndoGot(b: PaidFields | null | undefined, now: Date = new Date()): boolean {
  if (!b || !b.cleanerId || b.paymentStatus !== 'paid' || b.clientNoShowAt) return false;
  if (!['confirmed', 'onway', 'active', 'done'].includes(String(b.status))) return false;
  const past = minutesPastEnd(b, now);
  return past !== null && past <= GOT_UNDO_DAYS * 1440;
}

/**
 * What a finished job says about the money, on both sides' cards:
 *   'paid'   she marked that she has it
 *   'said'   the client marked all of it as paid, she has not
 *   'open'   nobody has
 * null: nothing to say — not finished, called off, never took place, or free.
 */
export function moneyState(b: PaidFields | null | undefined): 'paid' | 'said' | 'open' | null {
  if (!b || !b.cleanerId || b.status !== 'done' || b.clientNoShowAt) return null;
  if (b.paymentStatus === 'paid') return 'paid';
  if (!(bookingAmount(b) > 0)) return null;
  return payDone(b) ? 'said' : 'open';
}
