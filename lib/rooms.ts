/**
 * How many rooms the home has (21.12.2026, Ofek: "בניקיון דחוף תוסיף את הכמה
 * חדרים יש בבית", "במקום מעל 4 תכתוב 5 ומעלה").
 *
 * Asked in the three request forms (a booking of one provider, an urgent
 * request, a job posted to the board), stored on the document as `rooms`, and
 * shown to the provider beside the hours. Choosing it fills in the hours from
 * ROOM_HOURS; the client may still change them, and nothing says so on screen
 * (Ofek: no "we recommend 3 hours" line).
 *
 * The words are here, in all seven languages, so the app and the website say
 * the same thing. Identical in both products (scripts/shared-hash.mjs).
 *
 * The rules do not check the field (a booking or an urgent request may carry
 * fields they do not name, and the bookings rule is near Firestore's expression
 * budget), so a reader shows it only through roomsOf().
 */

export const ROOMS = ['1-2', '3', '4', '5+'] as const;
export type Rooms = typeof ROOMS[number];

/** The hours a choice fills in. Ofek's table, 20.12.2026. */
export const ROOM_HOURS: Record<Rooms, number> = { '1-2': 2, '3': 3, '4': 4, '5+': 5 };

/** The stored value, or null for anything else: older builds, a hand-made document. */
export function roomsOf(v: unknown): Rooms | null {
  return typeof v === 'string' && (ROOMS as readonly string[]).includes(v) ? (v as Rooms) : null;
}

/** The question applies while no service is chosen yet, or when a regular cleaning is among them. */
export const ROOMS_SERVICE = 'ניקיון רגיל';
export function roomsApply(serviceTypes: readonly string[] | null | undefined): boolean {
  const s = serviceTypes ?? [];
  return s.length === 0 || s.includes(ROOMS_SERVICE);
}

/** What a form writes: the choice while it applies, otherwise nothing at all. */
export function roomsField(rooms: Rooms | null, serviceTypes: readonly string[] | null | undefined): { rooms?: Rooms } {
  return rooms && roomsApply(serviceTypes) ? { rooms } : {};
}

// ── What the client pressed last (23.12.2026) ─────────────────────────────────
// Ofek: "the first press on the number of rooms is kept as the default, unless
// the client presses something else". Kept on the account, in the private half
// of the profile (`homeRooms`), so both products and every device have it.

/** A request form's length while nothing says otherwise. */
export const FORM_HOURS = 2;

/** The remembered answer, from the client's private profile. */
export function homeRoomsOf(privateProfile: { homeRooms?: unknown } | null | undefined): Rooms | null {
  return roomsOf(privateProfile?.homeRooms);
}

/**
 * The button lit in a form. `picked`: what was said in this form — undefined
 * nothing yet (the remembered answer stands), null a job being edited that was
 * sent without one (nothing is lit).
 */
export function formRooms(picked: Rooms | null | undefined, remembered: Rooms | null): Rooms | null {
  return picked === undefined ? remembered : picked;
}

/**
 * The form's hours: what was picked in it, else what the remembered rooms fill
 * in while the question applies, else FORM_HOURS. A service without the question
 * (sofas) never opens on the hours of a home nobody sees chosen.
 */
export function formHours(
  picked: number | null | undefined,
  remembered: Rooms | null,
  serviceTypes: readonly string[] | null | undefined,
): number {
  if (typeof picked === 'number' && picked > 0) return picked;
  return remembered && roomsApply(serviceTypes) ? ROOM_HOURS[remembered] : FORM_HOURS;
}

type Words = {
  /** The question above the four buttons. */
  question: string;
  /** The text on each button. */
  button: (r: Rooms) => string;
  /** The provider's tag: "3 חדרים". */
  tag: (r: Rooms) => string;
  /** The word under a size in the price table: "חדרים" ("комнат" from five on). */
  caption: (r: Rooms) => string;
  /** The provider's price table, under the hourly price of a regular cleaning. */
  priceTitle: string;
  priceSub: (rate: number) => string;
  hours: (n: number) => string;
};

/**
 * The size as written, kept left to right inside a right-to-left line: alone,
 * the dash between two numbers takes the line's direction and "1–2 חדרים"
 * reads "2–1", and an Arabic "5+" reads "+5" (review, 21.12.2026). An isolate
 * (LRI … PDI) holds it whole in every language; the marks are invisible.
 */
const range = (r: Rooms) => `\u2066${r === '1-2' ? '1–2' : r}\u2069`;

const WORDS: Record<string, Words> = {
  he: {
    question: 'כמה חדרים בבית?',
    button: (r) => (r === '5+' ? '5 ומעלה' : range(r)),
    tag: (r) => (r === '5+' ? '5 חדרים ומעלה' : `${range(r)} חדרים`),
    caption: () => 'חדרים',
    priceTitle: 'מה הלקוח משלם לפי גודל הבית',
    priceSub: (rate) => `מחושב לבד: ₪${rate} לשעה כפול השעות`,
    hours: (n) => (n === 1 ? 'שעה' : n === 2 ? 'שעתיים' : `${n} שעות`),
  },
  en: {
    question: 'How many rooms?',
    button: (r) => range(r),
    tag: (r) => `${range(r)} rooms`,
    caption: () => 'rooms',
    priceTitle: 'What the client pays by home size',
    priceSub: (rate) => `Worked out for you: ₪${rate} an hour × the hours`,
    hours: (n) => (n === 1 ? '1 hour' : `${n} hours`),
  },
  ru: {
    question: 'Сколько комнат в доме?',
    button: (r) => range(r),
    tag: (r) => (r === '5+' ? '5 комнат и больше' : `${range(r)} комнаты`),
    caption: (r) => (r === '5+' ? 'комнат' : 'комнаты'),
    priceTitle: 'Сколько платит клиент по размеру дома',
    priceSub: (rate) => `Считается само: ₪${rate} в час × часы`,
    hours: (n) => (n === 1 ? '1 час' : n <= 4 ? `${n} часа` : `${n} часов`),
  },
  ar: {
    question: 'كم غرفة في البيت؟',
    button: (r) => range(r),
    tag: (r) => (r === '5+' ? '5 غرف أو أكثر' : `${range(r)} غرف`),
    caption: () => 'غرف',
    priceTitle: 'ما يدفعه العميل حسب حجم البيت',
    priceSub: (rate) => `يُحسب تلقائياً: ₪${rate} للساعة × عدد الساعات`,
    hours: (n) => (n === 1 ? 'ساعة' : n === 2 ? 'ساعتان' : `${n} ساعات`),
  },
  fr: {
    question: 'Combien de pièces ?',
    button: (r) => range(r),
    tag: (r) => (r === '5+' ? '5 pièces ou plus' : `${range(r)} pièces`),
    caption: () => 'pièces',
    priceTitle: 'Ce que paie le client selon la taille du logement',
    priceSub: (rate) => `Calculé pour vous : ₪${rate} de l'heure × les heures`,
    hours: (n) => (n === 1 ? '1 heure' : `${n} heures`),
  },
  hi: {
    question: 'घर में कितने कमरे हैं?',
    button: (r) => range(r),
    tag: (r) => (r === '5+' ? '5 या अधिक कमरे' : `${range(r)} कमरे`),
    caption: () => 'कमरे',
    priceTitle: 'घर के आकार के अनुसार ग्राहक कितना देता है',
    priceSub: (rate) => `अपने आप गणना: ₪${rate} प्रति घंटा × घंटे`,
    hours: (n) => (n === 1 ? '1 घंटा' : `${n} घंटे`),
  },
  uk: {
    question: 'Скільки кімнат у домі?',
    button: (r) => range(r),
    tag: (r) => (r === '5+' ? '5 кімнат і більше' : `${range(r)} кімнати`),
    caption: (r) => (r === '5+' ? 'кімнат' : 'кімнати'),
    priceTitle: 'Скільки платить клієнт залежно від розміру дому',
    priceSub: (rate) => `Рахується автоматично: ₪${rate} за годину × години`,
    hours: (n) => (n === 1 ? '1 година' : n <= 4 ? `${n} години` : `${n} годин`),
  },
};

/** The words in a language, Hebrew for any other. */
export function roomsWords(lang: string | null | undefined): Words {
  return WORDS[lang ?? 'he'] ?? WORDS.he;
}
