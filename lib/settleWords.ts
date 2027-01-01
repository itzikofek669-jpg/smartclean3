/**
 * The words of the client's banner, the payment sheet, the rating window and the
 * provider's payment details, in all seven languages (23.12.2026).
 *
 * SHARED: byte-identical in the app (lib/settleWords.ts) and on the website
 * (src/lib/settleWords.ts), as lib/rooms.ts keeps its own: the two products'
 * translations.ts name the same things differently, and these must not.
 *
 * Names, numbers and amounts go in isolates, so a Hebrew name in a French line,
 * or a phone number in a Hebrew one, stays whole.
 */
import type { PayAsked, PayWay } from './payWays';

/** A person's name inside a sentence: its own direction, whatever the line's. */
const nm = (name: string) => `\u2068${name}\u2069`;
/** A number or an amount: always left to right. */
const ltr = (x: string | number) => `\u2066${x}\u2069`;
const sh = (amount: number) => ltr(`₪${Math.round((Number(amount) || 0) * 100) / 100}`);

export interface SettleWords {
  // ── the banner
  title: string;
  booked: string; onway: string; active: string; over: string; finished: string;
  today: string; tomorrow: string; yesterday: string;
  hours: (n: number) => string;
  /** Whole minutes as they stand in "{m} ago" (1 минуту, 1 хвилину); less than one is one. */
  minutes: (n: number) => string;
  leftBoth: string; leftPay: string; leftRate: string;
  pay: (amount: number) => string;
  payRest: (amount: number) => string;
  paid: string;
  rate: string;
  rated: (stars: number) => string;
  payLater: string;
  rateLater: string;
  more: (n: number) => string;
  less: string;
  noShow: string; noShowAsk: string; noShowYes: string; back: string;
  /** What he marked, as the state of the job on both sides' cards and in the lists (lib/bookingAmount didNotHappen)… */
  didNotHappen: string;
  /** …and what it means for her, on her card. `closed`: closed by itself, "finished" is not there to press any more. */
  noShowNote: (closed: boolean) => string;
  // ── the payment sheet
  payTo: (name: string) => string;
  way: (w: PayWay) => string;
  copy: string; copied: string;
  copyAmount: string;
  openApp: (w: PayWay) => string;
  /** Said before the steps, and only while it is what the clipboard holds. */
  amountCopied: string; phoneCopied: string;
  /** What to do in the app, from the press on. Her own link opened: only the amount is typed. */
  stepsLink: (w: PayWay, name: string, amount: number) => string;
  /** …and the app opened by itself: her number too. */
  stepsPhone: (w: PayWay, amount: number) => string;
  checkName: (name: string) => string;
  profilePhone: (w: PayWay) => string;
  noDetails: (w: PayWay) => string;
  loading: string; loadFailed: string; retry: string;
  /** One way is open on the sheet: back to the list of all of them. */
  otherWays: string;
  /** The browser refused the copy: the amount or the number is to be typed. */
  copyFailed: string;
  /** The phone would not open Bit or PayBox. */
  openFailed: string;
  onPhoneOnly: (w: PayWay) => string;
  scan: string;
  iPaid: string; iPaidCash: string;
  askPaid: (w: PayWay, amount: number) => string;
  yesPaid: string; notYet: string;
  marked: string; markFailed: string;
  bankHolder: string; bankNum: string; bankBranch: string; bankAccount: string;
  // ── the two cards in "bookings"
  youPaid: (w: PayWay) => string;
  clientPaid: (w: PayWay) => string;
  /** The client marked an amount, and approved more time after it: what was marked, and what is left. */
  clientPaidPart: (w: PayWay, paid: number, left: number) => string;
  gotPaybox: string; gotBank: string;
  /** Before the provider's mark is written (24.12.2026): the amount and who from. */
  askGot: (amount: number, name: string) => string;
  yesGot: string;
  /** Beside "paid", for the provider alone: takes the mark back. */
  gotUndo: string;
  /** A finished job nobody marked as paid. */
  notMarkedPaid: string;
  // ── the rating window
  rateTitle: string; rateSend: string;
  rateAlready: string; rateSent: string; rateFailed: string; later: string; rateText: string;
  // ── the provider's payment details
  formTitle: string; formNote: string;
  bitLink: string; bitLinkHelp: string; bitLinkBad: string;
  payPhone: string; payPhoneHint: string;
  payboxLink: string; payboxLinkHelp: string; payboxLinkBad: string; payboxLinkOld: string;
  addDetails: (w: PayWay) => string; addDetailsBtn: string;
  // ── the provider asks for the payment, from Bit or PayBox of hers (24.12.2026)
  askTitle: (name: string) => string; askBtn: string;
  /** Before the press, on a phone: what it does, and what to do there. `ways`: hers of Bit and PayBox. */
  askHow: (ways: PayWay[], amount: number, noPhone?: boolean) => string;
  /** What to do in her app, from its first screen on. `noPhone`: there is no number to paste. */
  askSteps: (w: PayWay, name: string, amount: number, noPhone?: boolean) => string;
  /** …and what the client then gets. */
  askThen: (name: string) => string;
  askName: (name: string) => string;
  askNoPhone: string; askBank: string;
  /** The main button: tells the client, in the chat. */
  askDone: (w: PayWay) => string;
  askTold: string; askFailed: string;
  /** No answer in time: it may have gone. */
  askUnsure: string;
  /** The line the client gets in the chat (and on WhatsApp). */
  askLine: (w: PayWay, amount: number) => string;
  askWhatsapp: string;
  // ── …and a request of hers that still stands (lib/payWays askedNow): the client's banner and payment sheet
  askedLine: (w: PayAsked['way'], amount: number) => string;
  /** The small link beside it: to all the ways. */
  askedOther: string;
  /** Over all the ways, while it stands. */
  askedOnce: (w: PayAsked['way']) => string;
  /** To the provider, who opens "ask for payment" once more. */
  askedAgain: (w: PayAsked['way'], amount: number) => string;
  /** Under it, while she can ask in the other app as well: two requests, and the client may approve both. */
  askedCancel: (w: PayAsked['way']) => string;
}

const APP: Partial<Record<PayWay, string>> = { bit: 'Bit', paybox: 'PayBox' };
const OTHER_APP = { bit: 'PayBox', paybox: 'Bit' };
/** Two lines of Bit's own menu, in Hebrew as they stand there: whole, inside a line of any language. */
const MENU_MORE = nm('עוד');
const MENU_QR = nm('קוד ה-QR הקבוע שלי לקבלת כסף');
/** The button in Bit and in PayBox that asks for money, as it is written there. French sets it in « » with no-break spaces: a mark never stands alone at the end of a line. */
const MENU_ASK = nm('בקשה');
const apps = (ways: PayWay[]) => ways.map((w) => APP[w]).filter(Boolean).join(' / ');
const names = (cash: string, bank: string) => (w: PayWay) => APP[w] ?? (w === 'bank' ? bank : cash);
const half = (n: number) => !Number.isInteger(n);
const slavic = (n: number, one: string, few: string, many: string) =>
  half(n) ? few : n % 10 === 1 && n % 100 !== 11 ? one : n % 10 >= 2 && n % 10 <= 4 && (n % 100 < 12 || n % 100 > 14) ? few : many;

const he: SettleWords = {
  title: 'הניקיון שהזמנת',
  booked: 'מאושר', onway: 'בדרך אליך', active: 'בתהליך', over: 'השעות הסתיימו', finished: 'הסתיים',
  today: 'היום', tomorrow: 'מחר', yesterday: 'אתמול',
  hours: (n) => (n === 1 ? 'שעה' : n === 2 ? 'שעתיים' : `${n} שעות`),
  minutes: (n) => (n < 2 ? 'דקה' : `${n} דקות`),
  leftBoth: 'נשאר לשלם ולדרג', leftPay: 'נשאר לשלם', leftRate: 'נשאר לדרג',
  pay: (a) => (a > 0 ? `תשלום ${sh(a)}` : 'תשלום'),
  payRest: (a) => `השלמת תשלום ${sh(a)}`,
  paid: 'שולם',
  rate: 'דירוג',
  rated: (s) => `דירגת ${s} מתוך 5`,
  payLater: 'התשלום ייפתח כשהניקיון יתחיל.',
  rateLater: 'הדירוג ייפתח כשהניקיון יסתיים.',
  more: (n) => (n === 1 ? 'ועוד ניקיון אחד' : `ועוד ${n} ניקיונות`),
  less: 'להציג פחות',
  noShow: 'הניקיון לא התקיים?', noShowAsk: 'להסיר את הניקיון מהמסך? לא נבקש עליו תשלום או דירוג.', noShowYes: 'כן, לא התקיים', back: 'חזרה',
  didNotHappen: 'לא התקיים', noShowNote: (closed) => `הלקוח סימן שהניקיון לא התקיים, ולכן הוא לא נספר. ${closed ? 'אם הניקיון התקיים, אפשר לפנות לתמיכה.' : 'אם הניקיון התקיים, יש ללחוץ "סיים ניקיון". הוא ייספר עד שנבדוק.'}`,
  payTo: (n) => `תשלום אל ${nm(n)}`,
  way: names('מזומן', 'העברה בנקאית'),
  copy: 'העתק', copied: 'הועתק',
  copyAmount: 'העתקת הסכום',
  openApp: (w) => `לפתוח את ${APP[w] ?? ''}`,
  amountCopied: 'הסכום הועתק.', phoneCopied: 'המספר הועתק.',
  stepsLink: (w, n, a) => `ב-${APP[w]} נפתח התשלום אל ${nm(n)}: להזין ${sh(a)} ולאשר.`,
  stepsPhone: (w, a) => `ב-${APP[w]}: העברה לפי מספר נייד, להדביק את המספר ולהזין ${sh(a)}.`,
  checkName: (n) => `לפני האישור לוודא שהשם שמופיע הוא ${nm(n)}.`,
  profilePhone: (w) => `זה הטלפון מהפרופיל. כדאי לוודא שזה גם המספר ב-${APP[w]}.`,
  noDetails: (w) => (w === 'bank' ? 'עוד לא הוזנו פרטי חשבון בנק. אפשר לבקש אותם בצ׳אט.' : `עוד לא הוזנו פרטים ל-${APP[w]}. אפשר לבקש אותם בצ׳אט.`),
  loading: 'טוען את פרטי התשלום…', loadFailed: 'פרטי התשלום לא נטענו.', retry: 'לנסות שוב',
  otherWays: 'דרכי תשלום נוספות', copyFailed: 'ההעתקה לא הצליחה. אפשר להקליד לבד.',
  openFailed: 'האפליקציה לא נפתחה. אפשר לפתוח אותה לבד.',
  onPhoneOnly: (w) => `${APP[w]} נפתח רק בטלפון.`,
  scan: 'לסרוק את הקוד עם מצלמת הטלפון.',
  iPaid: 'שילמתי', iPaidCash: 'שילמתי במזומן',
  askPaid: (w, a) => `לסמן ששילמת${a > 0 ? ` ${sh(a)}` : ''} ${w === 'cash' ? 'במזומן' : w === 'bank' ? 'בהעברה בנקאית' : `ב-${APP[w]}`}?`,
  yesPaid: 'כן, שילמתי', notYet: 'עוד לא',
  marked: 'סימנו ששילמת. תודה!', markFailed: 'הסימון לא נשמר. נסו שוב.',
  bankHolder: 'שם בעל החשבון', bankNum: 'מספר בנק', bankBranch: 'מספר סניף', bankAccount: 'מספר חשבון',
  youPaid: (w) => `סימנת ששילמת ${w === 'cash' ? 'במזומן' : w === 'bank' ? 'בהעברה בנקאית' : `ב-${APP[w]}`}`,
  clientPaid: (w) => `הלקוח סימן ששילם ${w === 'cash' ? 'במזומן' : w === 'bank' ? 'בהעברה בנקאית' : `ב-${APP[w]}`}`,
  clientPaidPart: (w, p, l) => `הלקוח סימן ששילם ${sh(p)} ${w === 'cash' ? 'במזומן' : w === 'bank' ? 'בהעברה בנקאית' : `ב-${APP[w]}`}. נשאר ${sh(l)}.`,
  gotPaybox: 'קיבלתי ב-PayBox', gotBank: 'קיבלתי העברה',
  askGot: (a, n) => `קיבלת ${a > 0 ? sh(a) : 'את התשלום'} ${n ? `מ-${nm(n)}` : 'מהלקוח'}?`, yesGot: 'כן, קיבלתי', gotUndo: 'ביטול הסימון', notMarkedPaid: 'עוד לא סומן כשולם',
  rateTitle: 'איך היה הניקיון?', rateSend: 'שליחת הדירוג',
  rateAlready: 'כבר דירגת את הניקיון הזה. תודה!', rateSent: 'הדירוג נשלח. תודה!', rateFailed: 'הדירוג לא נשלח. נסו שוב.', later: 'אחר כך', rateText: 'איך היה? (לא חובה)',
  formTitle: 'פרטי תשלום', formNote: 'הלקוח רואה אותם רק בהזמנה שאישרת, מרגע שהניקיון מתחיל.',
  bitLink: 'הקישור האישי שלך ב-Bit', bitLinkHelp: 'ב-Bit: "עוד", ואז "קוד ה-QR הקבוע שלי לקבלת כסף". לחיצה על הקוד מעתיקה את הקישור, ואז להדביק אותו כאן.', bitLinkBad: 'זה לא קישור אישי של Bit. הוא מתחיל ב-bitpay.co.il/app/me',
  payPhone: 'מספר הטלפון שלך ב-Bit וב-PayBox', payPhoneHint: 'אם נשאר ריק, נציג את הטלפון שבפרופיל.',
  payboxLink: 'הקישור שלך ב-PayBox', payboxLinkHelp: 'קישור אישי (לעוסקים) או קישור לקבוצה שפתחת לקבלת תשלומים.', payboxLinkBad: 'זה לא קישור של PayBox. הוא מתחיל ב-links.payboxapp.com', payboxLinkOld: 'הקישור הזה מהסוג הישן ויפסיק לעבוד ב-11.1.2027. צריך ליצור קישור חדש ב-PayBox.',
  addDetails: (w) => (w === 'bank' ? 'הלקוח ישלם בהעברה בנקאית. כדאי להוסיף את פרטי החשבון.' : `הלקוח ישלם ב-${APP[w]}. עם הקישור שלך התשלום ייפתח ישר אליך.`), addDetailsBtn: 'להוסיף פרטים',
  askTitle: (n) => `בקשת תשלום מ-${nm(n)}`, askBtn: 'בקשת תשלום',
  askHow: (ws, a, no) => `לחיצה פותחת את ${apps(ws)}${no ? '' : ' ומעתיקה את המספר של הלקוח'}. באפליקציה: "${MENU_ASK}", ${no ? 'לבחור את הלקוח מאנשי הקשר' : 'להדביק את המספר'}, להזין ${sh(a)} ולשלוח. אחר כך לחזור לכאן.`,
  askSteps: (w, n, a, no) => `ב-${APP[w]}: "${MENU_ASK}", לבחור את ${nm(n)} ${no ? 'מאנשי הקשר' : 'או להדביק את המספר'}, להזין ${sh(a)} ולשלוח.`,
  askThen: (n) => `אל ${nm(n)} תגיע הודעה, ונשאר רק לאשר אותה.`,
  askName: (n) => `לפני השליחה לוודא שמופיע השם ${nm(n)}.`,
  askNoPhone: 'אין בהזמנה מספר נייד של הלקוח. אפשר לבקש אותו בצ׳אט.', askBank: 'בהעברה בנקאית אין בקשת תשלום. אפשר לשלוח תזכורת: פרטי החשבון שלך מופיעים אצל הלקוח בכפתור "תשלום".',
  askDone: (w) => (w === 'bank' ? 'לשלוח תזכורת ללקוח' : 'שלחתי, להודיע ללקוח'),
  askTold: 'ההודעה נשלחה ללקוח.', askFailed: 'ההודעה לא נשלחה. כדאי לנסות שוב.', askUnsure: 'לא ידוע אם ההודעה נשלחה. כדאי לבדוק בצ׳אט לפני ששולחים שוב.',
  askLine: (w, a) => (w === 'bank' ? `נשאר לשלם ${sh(a)} בהעברה בנקאית. פרטי החשבון נמצאים בהזמנה, בכפתור "תשלום".` : `שלחתי בקשת תשלום ב-${APP[w]} על ${sh(a)}. אפשר לאשר אותה שם, ואין צורך לשלם שוב בדרך אחרת.`),
  askWhatsapp: 'להודיע ללקוח בוואטסאפ',
  askedLine: (w, a) => `נשלחה אליך בקשת תשלום ב-${APP[w]} על\u00a0${sh(a)}`, askedOther: 'לשלם בדרך אחרת',
  askedOnce: (w) => `כבר נשלחה אליך בקשה ב-${APP[w]}. אם משלמים כאן, לא מאשרים אותה שם.`,
  askedAgain: (w, a) => `כבר נשלחה בקשה ב-${APP[w]} על ${sh(a)}`,
  askedCancel: (w) => `לפני בקשה ב-${OTHER_APP[w]}, כדאי לבטל את הבקשה ב-${APP[w]}.`,
};

const en: SettleWords = {
  title: 'Your cleaning',
  booked: 'Confirmed', onway: 'On the way', active: 'In progress', over: 'Time is up', finished: 'Finished',
  today: 'Today', tomorrow: 'Tomorrow', yesterday: 'Yesterday',
  hours: (n) => (n === 1 ? '1 hour' : `${n} hours`),
  minutes: (n) => (n < 2 ? '1 minute' : `${n} minutes`),
  leftBoth: 'Left to do: pay and rate', leftPay: 'Left to do: pay', leftRate: 'Left to do: rate',
  pay: (a) => (a > 0 ? `Pay ${sh(a)}` : 'Pay'),
  payRest: (a) => `Pay the remaining ${sh(a)}`,
  paid: 'Paid',
  rate: 'Rate',
  rated: (s) => `You rated ${s} out of 5`,
  payLater: 'Payment opens when the cleaning starts.',
  rateLater: 'Rating opens when the cleaning ends.',
  more: (n) => (n === 1 ? 'and 1 more cleaning' : `and ${n} more cleanings`),
  less: 'Show less',
  noShow: 'Did it not take place?', noShowAsk: 'Remove this cleaning from the screen? We will not ask you to pay or rate it.', noShowYes: 'Yes, it did not take place', back: 'Back',
  didNotHappen: 'Did not take place', noShowNote: (closed) => `The client marked that this cleaning did not take place, so it is not counted. ${closed ? 'If it did take place, you can contact support.' : 'If it did take place, press "End Cleaning". It will count until we check.'}`,
  payTo: (n) => `Pay ${nm(n)}`,
  way: names('Cash', 'Bank transfer'),
  copy: 'Copy', copied: 'Copied',
  copyAmount: 'Copy the amount',
  openApp: (w) => `Open ${APP[w] ?? ''}`,
  amountCopied: 'The amount is copied.', phoneCopied: 'The number is copied.',
  stepsLink: (w, n, a) => `${APP[w]} opens a payment to ${nm(n)}: enter ${sh(a)} and approve.`,
  stepsPhone: (w, a) => `In ${APP[w]}: transfer by mobile number, paste the number and enter ${sh(a)}.`,
  checkName: (n) => `Before you approve, check that the name shown is ${nm(n)}.`,
  profilePhone: (w) => `This is the phone from the profile. Check that it is also the ${APP[w]} number.`,
  noDetails: (w) => (w === 'bank' ? 'No bank account details yet. You can ask for them in the chat.' : `No ${APP[w]} details yet. You can ask for them in the chat.`),
  loading: 'Loading the payment details…', loadFailed: 'The payment details did not load.', retry: 'Try again',
  otherWays: 'Other ways to pay', copyFailed: 'It was not copied. You can type it in.',
  openFailed: 'The app did not open. You can open it yourself.',
  onPhoneOnly: (w) => `${APP[w]} opens on a phone only.`,
  scan: 'Scan the code with your phone camera.',
  iPaid: 'I paid', iPaidCash: 'I paid in cash',
  askPaid: (w, a) => `Mark ${a > 0 ? sh(a) : 'this cleaning'} as paid ${w === 'cash' ? 'in cash' : w === 'bank' ? 'by bank transfer' : `with ${APP[w]}`}?`,
  yesPaid: 'Yes, I paid', notYet: 'Not yet',
  marked: 'Marked as paid. Thank you!', markFailed: 'The mark was not saved. Please try again.',
  bankHolder: 'Account holder', bankNum: 'Bank number', bankBranch: 'Branch number', bankAccount: 'Account number',
  youPaid: (w) => `You marked it as paid ${w === 'cash' ? 'in cash' : w === 'bank' ? 'by bank transfer' : `with ${APP[w]}`}`,
  clientPaid: (w) => `The client marked it as paid ${w === 'cash' ? 'in cash' : w === 'bank' ? 'by bank transfer' : `with ${APP[w]}`}`,
  clientPaidPart: (w, p, l) => `The client marked ${sh(p)} as paid ${w === 'cash' ? 'in cash' : w === 'bank' ? 'by bank transfer' : `with ${APP[w]}`}. ${sh(l)} is left.`,
  gotPaybox: 'I received it in PayBox', gotBank: 'I received the transfer',
  askGot: (a, n) => `Did you receive ${a > 0 ? sh(a) : 'the payment'} from ${n ? nm(n) : 'the client'}?`, yesGot: 'Yes, received', gotUndo: 'Undo the mark', notMarkedPaid: 'Not marked as paid yet',
  rateTitle: 'How was the cleaning?', rateSend: 'Send the rating',
  rateAlready: "You've already rated this cleaning. Thank you!", rateSent: 'Your rating was sent. Thank you!', rateFailed: 'The rating was not sent. Please try again.', later: 'Later', rateText: 'How was it? (optional)',
  formTitle: 'Payment details', formNote: 'A client sees them only on a booking you approved, from the moment the cleaning starts.',
  bitLink: 'Your personal Bit link', bitLinkHelp: `In Bit: "${MENU_MORE}" (More), then "${MENU_QR}" (my permanent QR code). Tapping the code copies the link. Paste it here.`, bitLinkBad: 'This is not a personal Bit link. A personal link starts with bitpay.co.il/app/me',
  payPhone: 'Your phone number in Bit and PayBox', payPhoneHint: 'If left empty, we show the phone from your profile.',
  payboxLink: 'Your PayBox link', payboxLinkHelp: 'A personal link (for registered businesses) or a link to a group you opened to receive payments.', payboxLinkBad: 'This is not a PayBox link. A PayBox link starts with links.payboxapp.com', payboxLinkOld: 'This is an old link that stops working on 11 January 2027. Please create a new one in PayBox.',
  addDetails: (w) => (w === 'bank' ? 'The client will pay by bank transfer. Add your account details.' : `The client will pay with ${APP[w]}. With your link, the payment opens straight to you.`), addDetailsBtn: 'Add details',
  askTitle: (n) => `Ask ${nm(n)} for payment`, askBtn: 'Ask for payment',
  askHow: (ws, a, no) => `A tap opens ${apps(ws)}${no ? '' : ' and copies the client’s number'}. In the app: "${MENU_ASK}" (request), ${no ? 'choose the client from your contacts' : 'paste the number'}, enter ${sh(a)} and send. Then come back here.`,
  askSteps: (w, n, a, no) => `In ${APP[w]}: "${MENU_ASK}" (request), choose ${nm(n)} ${no ? 'from your contacts' : 'or paste the number'}, enter ${sh(a)} and send.`,
  askThen: (n) => `${nm(n)} gets a message and only has to approve it.`,
  askName: (n) => `Before you send, check that the name shown is ${nm(n)}.`,
  askNoPhone: 'The booking has no mobile number of the client. You can ask for it in the chat.', askBank: 'There is no payment request for a bank transfer. You can send a reminder: the client sees your account details under "Pay".',
  askDone: (w) => (w === 'bank' ? 'Send the client a reminder' : 'I sent it, tell the client'),
  askTold: 'The message was sent to the client.', askFailed: 'The message was not sent. Please try again.', askUnsure: 'We don’t know whether the message was sent. Check the chat before sending again.',
  askLine: (w, a) => (w === 'bank' ? `${sh(a)} is left to pay by bank transfer. The account details are in the booking, under "Pay".` : `I sent you a payment request in ${APP[w]} for ${sh(a)}. You can approve it there, and there is no need to pay again another way.`),
  askWhatsapp: 'Tell the client on WhatsApp',
  askedLine: (w, a) => `You have a payment request in ${APP[w]} for\u00a0${sh(a)}`, askedOther: 'Pay another way',
  askedOnce: (w) => `You already have a request in ${APP[w]}. If you pay here, do not approve it there.`,
  askedAgain: (w, a) => `A request in ${APP[w]} for ${sh(a)} was already sent`,
  askedCancel: (w) => `Before you ask in ${OTHER_APP[w]}, cancel the request in ${APP[w]}.`,
};

const ru: SettleWords = {
  title: 'Ваша уборка',
  booked: 'Подтверждена', onway: 'В пути к вам', active: 'Идёт уборка', over: 'Время вышло', finished: 'Завершена',
  today: 'Сегодня', tomorrow: 'Завтра', yesterday: 'Вчера',
  hours: (n) => `${n} ${slavic(n, 'час', 'часа', 'часов')}`,
  minutes: (n) => (n < 1 ? '1 минуту' : `${n} ${slavic(n, 'минуту', 'минуты', 'минут')}`),
  leftBoth: 'Осталось оплатить и оценить', leftPay: 'Осталось оплатить', leftRate: 'Осталось оценить',
  pay: (a) => (a > 0 ? `Оплатить ${sh(a)}` : 'Оплатить'),
  payRest: (a) => `Доплатить ${sh(a)}`,
  paid: 'Оплачено',
  rate: 'Оценить',
  rated: (s) => `Ваша оценка: ${s} из 5`,
  payLater: 'Оплата откроется, когда начнётся уборка.',
  rateLater: 'Оценка откроется, когда уборка закончится.',
  more: (n) => `и ещё ${n} ${slavic(n, 'уборка', 'уборки', 'уборок')}`,
  less: 'Свернуть',
  noShow: 'Уборка не состоялась?', noShowAsk: 'Убрать эту уборку с экрана? Мы не будем просить оплату и оценку.', noShowYes: 'Да, не состоялась', back: 'Назад',
  didNotHappen: 'Не состоялась', noShowNote: (closed) => `Клиент отметил, что уборка не состоялась, поэтому она не учитывается. ${closed ? 'Если уборка состоялась, можно обратиться в поддержку.' : 'Если уборка состоялась, нажмите «Закончить уборку». Она будет учитываться, пока мы не проверим.'}`,
  payTo: (n) => `Оплата: ${nm(n)}`,
  way: names('Наличные', 'Банковский перевод'),
  copy: 'Копировать', copied: 'Скопировано',
  copyAmount: 'Скопировать сумму',
  openApp: (w) => `Открыть ${APP[w] ?? ''}`,
  amountCopied: 'Сумма скопирована.', phoneCopied: 'Номер скопирован.',
  stepsLink: (w, n, a) => `В ${APP[w]} откроется оплата для ${nm(n)}: введите ${sh(a)} и подтвердите.`,
  stepsPhone: (w, a) => `В ${APP[w]}: перевод по номеру телефона, вставьте номер и введите ${sh(a)}.`,
  checkName: (n) => `Перед подтверждением проверьте, что показано имя ${nm(n)}.`,
  profilePhone: (w) => `Это телефон из профиля. Проверьте, что он привязан и к ${APP[w]}.`,
  noDetails: (w) => (w === 'bank' ? 'Банковские реквизиты ещё не указаны. Можно попросить их в чате.' : `Данные для ${APP[w]} ещё не указаны. Можно попросить их в чате.`),
  loading: 'Загружаем данные для оплаты…', loadFailed: 'Данные для оплаты не загрузились.', retry: 'Повторить',
  otherWays: 'Другие способы оплаты', copyFailed: 'Скопировать не удалось. Можно ввести вручную.',
  openFailed: 'Приложение не открылось. Можно открыть его вручную.',
  onPhoneOnly: (w) => `${APP[w]} открывается только на телефоне.`,
  scan: 'Отсканируйте код камерой телефона.',
  iPaid: 'Уже оплачено', iPaidCash: 'Оплачено наличными',
  askPaid: (w, a) => `Отметить оплату${a > 0 ? ` ${sh(a)}` : ''} ${w === 'cash' ? 'наличными' : w === 'bank' ? 'банковским переводом' : `через ${APP[w]}`}?`,
  yesPaid: 'Да, оплачено', notYet: 'Ещё нет',
  marked: 'Отмечено как оплаченное. Спасибо!', markFailed: 'Отметка не сохранилась. Попробуйте снова.',
  bankHolder: 'Владелец счёта', bankNum: 'Номер банка', bankBranch: 'Номер отделения', bankAccount: 'Номер счёта',
  youPaid: (w) => `Вы отметили оплату ${w === 'cash' ? 'наличными' : w === 'bank' ? 'переводом' : `через ${APP[w]}`}`,
  clientPaid: (w) => `Клиент отметил оплату ${w === 'cash' ? 'наличными' : w === 'bank' ? 'переводом' : `через ${APP[w]}`}`,
  clientPaidPart: (w, p, l) => `Клиент отметил оплату ${sh(p)} ${w === 'cash' ? 'наличными' : w === 'bank' ? 'переводом' : `через ${APP[w]}`}. Осталось ${sh(l)}.`,
  gotPaybox: 'Деньги в PayBox получены', gotBank: 'Перевод получен',
  askGot: (a, n) => `${a > 0 ? `Вы получили ${sh(a)}` : 'Вы получили оплату'} ${n ? `от ${nm(n)}` : 'от клиента'}?`, yesGot: 'Да, деньги получены', gotUndo: 'Снять отметку', notMarkedPaid: 'Оплата ещё не отмечена',
  rateTitle: 'Как прошла уборка?', rateSend: 'Отправить оценку',
  rateAlready: 'Вы уже оценили эту уборку. Спасибо!', rateSent: 'Оценка отправлена. Спасибо!', rateFailed: 'Оценка не отправлена. Попробуйте снова.', later: 'Позже', rateText: 'Как всё прошло? (необязательно)',
  formTitle: 'Данные для оплаты', formNote: 'Клиент видит их только в подтверждённом вами заказе, с начала уборки.',
  bitLink: 'Ваша личная ссылка Bit', bitLinkHelp: `В Bit: «${MENU_MORE}» (Ещё), затем «${MENU_QR}» (мой постоянный QR-код). Нажатие на код копирует ссылку. Вставьте её сюда.`, bitLinkBad: 'Это не личная ссылка Bit. Она начинается с bitpay.co.il/app/me',
  payPhone: 'Ваш номер телефона в Bit и PayBox', payPhoneHint: 'Если оставить пустым, покажем телефон из профиля.',
  payboxLink: 'Ваша ссылка PayBox', payboxLinkHelp: 'Личная ссылка (для бизнеса) или ссылка на группу, которую вы открыли для оплаты.', payboxLinkBad: 'Это не ссылка PayBox. Она начинается с links.payboxapp.com', payboxLinkOld: 'Это старая ссылка, она перестанет работать 11.1.2027. Создайте новую в PayBox.',
  addDetails: (w) => (w === 'bank' ? 'Клиент заплатит банковским переводом. Добавьте реквизиты счёта.' : `Клиент заплатит через ${APP[w]}. С вашей ссылкой оплата откроется сразу на вас.`), addDetailsBtn: 'Добавить данные',
  askTitle: (n) => `Запрос оплаты: ${nm(n)}`, askBtn: 'Запросить оплату',
  askHow: (ws, a, no) => `Нажатие откроет ${apps(ws)}${no ? '' : ' и скопирует номер клиента'}. В приложении: «${MENU_ASK}» (запрос), ${no ? 'выберите клиента в контактах' : 'вставьте номер'}, введите ${sh(a)} и отправьте. Затем вернитесь сюда.`,
  askSteps: (w, n, a, no) => `В ${APP[w]}: «${MENU_ASK}» (запрос), выберите ${nm(n)} ${no ? 'в контактах' : 'или вставьте номер'}, введите ${sh(a)} и отправьте.`,
  askThen: (n) => `${nm(n)} получит сообщение, останется только подтвердить.`,
  askName: (n) => `Перед отправкой проверьте, что показано имя ${nm(n)}.`,
  askNoPhone: 'В заказе нет мобильного номера клиента. Можно попросить его в чате.', askBank: 'Для банковского перевода запроса оплаты нет. Можно отправить напоминание: ваши реквизиты клиент видит по кнопке «Оплатить».',
  askDone: (w) => (w === 'bank' ? 'Отправить клиенту напоминание' : 'Запрос отправлен, сообщить клиенту'),
  askTold: 'Сообщение отправлено клиенту.', askFailed: 'Сообщение не отправлено. Попробуйте ещё раз.', askUnsure: 'Неизвестно, отправлено ли сообщение. Проверьте чат, прежде чем отправлять снова.',
  askLine: (w, a) => (w === 'bank' ? `Осталось оплатить ${sh(a)} банковским переводом. Реквизиты счёта — в заказе, по кнопке «Оплатить».` : `Отправлен запрос оплаты в ${APP[w]} на ${sh(a)}. Его можно подтвердить там, платить ещё раз другим способом не нужно.`),
  askWhatsapp: 'Сообщить клиенту в WhatsApp',
  askedLine: (w, a) => `Вам пришёл запрос оплаты в ${APP[w]} на\u00a0${sh(a)}`, askedOther: 'Оплатить другим способом',
  askedOnce: (w) => `В ${APP[w]} уже есть запрос оплаты. Если платите здесь, не подтверждайте его там.`,
  askedAgain: (w, a) => `Запрос в ${APP[w]} на ${sh(a)} уже отправлен`,
  askedCancel: (w) => `Перед запросом в ${OTHER_APP[w]} отмените запрос в ${APP[w]}.`,
};

const uk: SettleWords = {
  title: 'Ваше прибирання',
  booked: 'Підтверджено', onway: 'У дорозі до вас', active: 'Триває прибирання', over: 'Час вийшов', finished: 'Завершено',
  today: 'Сьогодні', tomorrow: 'Завтра', yesterday: 'Вчора',
  hours: (n) => `${n} ${slavic(n, 'година', 'години', 'годин')}`,
  minutes: (n) => (n < 1 ? '1 хвилину' : `${n} ${slavic(n, 'хвилину', 'хвилини', 'хвилин')}`),
  leftBoth: 'Залишилося оплатити й оцінити', leftPay: 'Залишилося оплатити', leftRate: 'Залишилося оцінити',
  pay: (a) => (a > 0 ? `Оплатити ${sh(a)}` : 'Оплатити'),
  payRest: (a) => `Доплатити ${sh(a)}`,
  paid: 'Оплачено',
  rate: 'Оцінити',
  rated: (s) => `Ваша оцінка: ${s} з 5`,
  payLater: 'Оплата відкриється, коли почнеться прибирання.',
  rateLater: 'Оцінка відкриється, коли прибирання закінчиться.',
  more: (n) => `і ще ${n} ${slavic(n, 'прибирання', 'прибирання', 'прибирань')}`,
  less: 'Згорнути',
  noShow: 'Прибирання не відбулося?', noShowAsk: 'Прибрати його з екрана? Ми не проситимемо оплати й оцінки.', noShowYes: 'Так, не відбулося', back: 'Назад',
  didNotHappen: 'Не відбулося', noShowNote: (closed) => `Клієнт позначив, що прибирання не відбулося, тому воно не враховується. ${closed ? 'Якщо прибирання відбулося, можна звернутися до підтримки.' : 'Якщо прибирання відбулося, натисніть «Завершити прибирання». Воно враховуватиметься, доки ми не перевіримо.'}`,
  payTo: (n) => `Оплата: ${nm(n)}`,
  way: names('Готівка', 'Банківський переказ'),
  copy: 'Копіювати', copied: 'Скопійовано',
  copyAmount: 'Скопіювати суму',
  openApp: (w) => `Відкрити ${APP[w] ?? ''}`,
  amountCopied: 'Суму скопійовано.', phoneCopied: 'Номер скопійовано.',
  stepsLink: (w, n, a) => `У ${APP[w]} відкриється оплата для ${nm(n)}: введіть ${sh(a)} і підтвердьте.`,
  stepsPhone: (w, a) => `У ${APP[w]}: переказ за номером телефону, вставте номер і введіть ${sh(a)}.`,
  checkName: (n) => `Перед підтвердженням перевірте, що показано ім’я ${nm(n)}.`,
  profilePhone: (w) => `Це телефон із профілю. Перевірте, чи він прив’язаний і до ${APP[w]}.`,
  noDetails: (w) => (w === 'bank' ? 'Банківських реквізитів ще немає. Можна попросити їх у чаті.' : `Даних для ${APP[w]} ще немає. Можна попросити їх у чаті.`),
  loading: 'Завантажуємо дані для оплати…', loadFailed: 'Дані для оплати не завантажилися.', retry: 'Спробувати ще раз',
  otherWays: 'Інші способи оплати', copyFailed: 'Скопіювати не вдалося. Можна ввести вручну.',
  openFailed: 'Застосунок не відкрився. Можна відкрити його вручну.',
  onPhoneOnly: (w) => `${APP[w]} відкривається лише на телефоні.`,
  scan: 'Скануйте код камерою телефона.',
  iPaid: 'Вже оплачено', iPaidCash: 'Оплачено готівкою',
  askPaid: (w, a) => `Позначити оплату${a > 0 ? ` ${sh(a)}` : ''} ${w === 'cash' ? 'готівкою' : w === 'bank' ? 'банківським переказом' : `через ${APP[w]}`}?`,
  yesPaid: 'Так, оплачено', notYet: 'Ще ні',
  marked: 'Позначено як оплачене. Дякуємо!', markFailed: 'Позначку не збережено. Спробуйте ще раз.',
  bankHolder: 'Власник рахунку', bankNum: 'Номер банку', bankBranch: 'Номер відділення', bankAccount: 'Номер рахунку',
  youPaid: (w) => `Ви позначили оплату ${w === 'cash' ? 'готівкою' : w === 'bank' ? 'переказом' : `через ${APP[w]}`}`,
  clientPaid: (w) => `Клієнт позначив оплату ${w === 'cash' ? 'готівкою' : w === 'bank' ? 'переказом' : `через ${APP[w]}`}`,
  clientPaidPart: (w, p, l) => `Клієнт позначив оплату ${sh(p)} ${w === 'cash' ? 'готівкою' : w === 'bank' ? 'переказом' : `через ${APP[w]}`}. Залишилося ${sh(l)}.`,
  gotPaybox: 'Гроші в PayBox отримано', gotBank: 'Переказ отримано',
  askGot: (a, n) => `${a > 0 ? `Ви отримали ${sh(a)}` : 'Ви отримали оплату'} ${n ? `від ${nm(n)}` : 'від клієнта'}?`, yesGot: 'Так, гроші отримано', gotUndo: 'Зняти позначку', notMarkedPaid: 'Оплату ще не позначено',
  rateTitle: 'Як пройшло прибирання?', rateSend: 'Надіслати оцінку',
  rateAlready: 'Ви вже оцінили це прибирання. Дякуємо!', rateSent: 'Оцінку надіслано. Дякуємо!', rateFailed: 'Оцінку не надіслано. Спробуйте ще раз.', later: 'Пізніше', rateText: 'Як усе пройшло? (необов’язково)',
  formTitle: 'Дані для оплати', formNote: 'Клієнт бачить їх лише в підтвердженому вами замовленні, від початку прибирання.',
  bitLink: 'Ваше особисте посилання Bit', bitLinkHelp: `У Bit: «${MENU_MORE}» (Ще), потім «${MENU_QR}» (мій постійний QR-код). Натискання на код копіює посилання. Вставте його сюди.`, bitLinkBad: 'Це не особисте посилання Bit. Воно починається з bitpay.co.il/app/me',
  payPhone: 'Ваш номер телефону в Bit і PayBox', payPhoneHint: 'Якщо залишити порожнім, покажемо телефон із профілю.',
  payboxLink: 'Ваше посилання PayBox', payboxLinkHelp: 'Особисте посилання (для бізнесу) або посилання на групу, яку ви відкрили для оплат.', payboxLinkBad: 'Це не посилання PayBox. Воно починається з links.payboxapp.com', payboxLinkOld: 'Це старе посилання, воно перестане працювати 11.1.2027. Створіть нове в PayBox.',
  addDetails: (w) => (w === 'bank' ? 'Клієнт заплатить банківським переказом. Додайте реквізити рахунку.' : `Клієнт заплатить через ${APP[w]}. З вашим посиланням оплата відкриється одразу на вас.`), addDetailsBtn: 'Додати дані',
  askTitle: (n) => `Запит на оплату: ${nm(n)}`, askBtn: 'Запит на оплату',
  askHow: (ws, a, no) => `Натискання відкриє ${apps(ws)}${no ? '' : ' і скопіює номер клієнта'}. У застосунку: «${MENU_ASK}» (запит), ${no ? 'виберіть клієнта в контактах' : 'вставте номер'}, введіть ${sh(a)} і надішліть. Потім поверніться сюди.`,
  askSteps: (w, n, a, no) => `У ${APP[w]}: «${MENU_ASK}» (запит), виберіть ${nm(n)} ${no ? 'в контактах' : 'або вставте номер'}, введіть ${sh(a)} і надішліть.`,
  askThen: (n) => `${nm(n)} отримає повідомлення, залишиться лише підтвердити.`,
  askName: (n) => `Перед надсиланням перевірте, що показано ім’я ${nm(n)}.`,
  askNoPhone: 'У замовленні немає мобільного номера клієнта. Можна попросити його в чаті.', askBank: 'Для банківського переказу запиту на оплату немає. Можна надіслати нагадування: ваші реквізити клієнт бачить за кнопкою «Оплатити».',
  askDone: (w) => (w === 'bank' ? 'Надіслати клієнту нагадування' : 'Запит надіслано, повідомити клієнта'),
  askTold: 'Повідомлення надіслано клієнту.', askFailed: 'Повідомлення не надіслано. Спробуйте ще раз.', askUnsure: 'Невідомо, чи надіслано повідомлення. Перевірте чат, перш ніж надсилати знову.',
  askLine: (w, a) => (w === 'bank' ? `Залишилося оплатити ${sh(a)} банківським переказом. Реквізити рахунку — у замовленні, за кнопкою «Оплатити».` : `Надіслано запит на оплату в ${APP[w]} на ${sh(a)}. Його можна підтвердити там, платити ще раз іншим способом не потрібно.`),
  askWhatsapp: 'Повідомити клієнта у WhatsApp',
  askedLine: (w, a) => `Вам надійшов запит на оплату в ${APP[w]} на\u00a0${sh(a)}`, askedOther: 'Оплатити іншим способом',
  askedOnce: (w) => `У ${APP[w]} вже є запит на оплату. Якщо платите тут, не підтверджуйте його там.`,
  askedAgain: (w, a) => `Запит у ${APP[w]} на ${sh(a)} вже надіслано`,
  askedCancel: (w) => `Перед запитом у ${OTHER_APP[w]} скасуйте запит у ${APP[w]}.`,
};

const ar: SettleWords = {
  title: 'التنظيف الذي حجزته',
  booked: 'مؤكد', onway: 'في الطريق إليك', active: 'قيد التنفيذ', over: 'انتهى الوقت', finished: 'انتهى',
  today: 'اليوم', tomorrow: 'غدًا', yesterday: 'أمس',
  hours: (n) => (n === 1 ? 'ساعة' : n === 2 ? 'ساعتان' : n > 10 && !half(n) ? `${n} ساعة` : `${n} ساعات`),
  minutes: (n) => (n < 2 ? 'دقيقة' : n === 2 ? 'دقيقتين' : n > 10 ? `${n} دقيقة` : `${n} دقائق`),
  leftBoth: 'بقي الدفع والتقييم', leftPay: 'بقي الدفع', leftRate: 'بقي التقييم',
  pay: (a) => (a > 0 ? `الدفع ${sh(a)}` : 'الدفع'),
  payRest: (a) => `دفع المتبقي ${sh(a)}`,
  paid: 'تم الدفع',
  rate: 'التقييم',
  rated: (s) => `تقييمك ${s} من 5`,
  payLater: 'يُفتح الدفع عندما يبدأ التنظيف.',
  rateLater: 'يُفتح التقييم عندما ينتهي التنظيف.',
  more: (n) => (n === 1 ? 'وتنظيف آخر' : n === 2 ? 'وتنظيفان آخران' : `وعمليات تنظيف أخرى: ${n}`),
  less: 'عرض أقل',
  noShow: 'لم يتم التنظيف؟', noShowAsk: 'هل نزيل هذا التنظيف من الشاشة؟ لن نطلب دفعًا أو تقييمًا عنه.', noShowYes: 'نعم، لم يتم', back: 'رجوع',
  didNotHappen: 'لم يتم', noShowNote: (closed) => `أشار العميل إلى أن التنظيف لم يتم، لذلك لا يُحتسب. ${closed ? 'إذا تم التنظيف، يمكن التواصل مع الدعم.' : 'إذا تم التنظيف، اضغط "إنهاء التنظيف". سيُحتسب إلى أن نتحقق.'}`,
  payTo: (n) => `الدفع إلى ${nm(n)}`,
  way: names('نقدًا', 'تحويل بنكي'),
  copy: 'نسخ', copied: 'تم النسخ',
  copyAmount: 'نسخ المبلغ',
  openApp: (w) => `فتح ${APP[w] ?? ''}`,
  amountCopied: 'تم نسخ المبلغ.', phoneCopied: 'تم نسخ الرقم.',
  stepsLink: (w, n, a) => `يُفتح في ${APP[w]} الدفع إلى ${nm(n)}: أدخل ${sh(a)} ثم أكّد.`,
  stepsPhone: (w, a) => `في ${APP[w]}: تحويل حسب رقم الهاتف، الصق الرقم وأدخل ${sh(a)}.`,
  checkName: (n) => `قبل التأكيد تحقق من أن الاسم الظاهر هو ${nm(n)}.`,
  profilePhone: (w) => `هذا هاتف الملف الشخصي. تحقق من أنه الرقم في ${APP[w]} أيضًا.`,
  noDetails: (w) => (w === 'bank' ? 'لم تُضف تفاصيل الحساب البنكي بعد. يمكن طلبها في المحادثة.' : `لم تُضف تفاصيل ${APP[w]} بعد. يمكن طلبها في المحادثة.`),
  loading: 'جارٍ تحميل تفاصيل الدفع…', loadFailed: 'لم يتم تحميل تفاصيل الدفع.', retry: 'حاول مرة أخرى',
  otherWays: 'طرق دفع أخرى', copyFailed: 'لم يتم النسخ. يمكن كتابته يدويًا.',
  openFailed: 'لم يُفتح التطبيق. يمكنك فتحه بنفسك.',
  onPhoneOnly: (w) => `يُفتح ${APP[w]} على الهاتف فقط.`,
  scan: 'امسح الرمز بكاميرا الهاتف.',
  iPaid: 'دفعت', iPaidCash: 'دفعت نقدًا',
  askPaid: (w, a) => `هل نسجّل أنك دفعت${a > 0 ? ` ${sh(a)}` : ''} ${w === 'cash' ? 'نقدًا' : w === 'bank' ? 'بتحويل بنكي' : `عبر ${APP[w]}`}؟`,
  yesPaid: 'نعم، دفعت', notYet: 'ليس بعد',
  marked: 'سجّلنا أنك دفعت. شكرًا!', markFailed: 'لم يُحفظ التسجيل. حاول مرة أخرى.',
  bankHolder: 'اسم صاحب الحساب', bankNum: 'رقم البنك', bankBranch: 'رقم الفرع', bankAccount: 'رقم الحساب',
  youPaid: (w) => `سجّلت أنك دفعت ${w === 'cash' ? 'نقدًا' : w === 'bank' ? 'بتحويل بنكي' : `عبر ${APP[w]}`}`,
  clientPaid: (w) => `سجّل العميل أنه دفع ${w === 'cash' ? 'نقدًا' : w === 'bank' ? 'بتحويل بنكي' : `عبر ${APP[w]}`}`,
  clientPaidPart: (w, p, l) => `سجّل العميل أنه دفع ${sh(p)} ${w === 'cash' ? 'نقدًا' : w === 'bank' ? 'بتحويل بنكي' : `عبر ${APP[w]}`}. بقي ${sh(l)}.`,
  gotPaybox: 'استلمت في PayBox', gotBank: 'استلمت التحويل',
  askGot: (a, n) => `هل استلمت ${a > 0 ? sh(a) : 'الدفعة'} من ${n ? nm(n) : 'العميل'}؟`, yesGot: 'نعم، استلمت', gotUndo: 'إلغاء العلامة', notMarkedPaid: 'لم يُسجَّل كمدفوع بعد',
  rateTitle: 'كيف كان التنظيف؟', rateSend: 'إرسال التقييم',
  rateAlready: 'لقد قيّمت هذا التنظيف بالفعل. شكرًا!', rateSent: 'تم إرسال التقييم. شكرًا!', rateFailed: 'لم يتم إرسال التقييم. حاول مرة أخرى.', later: 'لاحقًا', rateText: 'كيف كان؟ (اختياري)',
  formTitle: 'تفاصيل الدفع', formNote: 'يراها العميل فقط في حجز وافقت عليه، منذ بدء التنظيف.',
  bitLink: 'رابطك الشخصي في Bit', bitLinkHelp: `في Bit: «${MENU_MORE}» (المزيد)، ثم «${MENU_QR}» (رمز QR الدائم). الضغط على الرمز ينسخ الرابط. الصقه هنا.`, bitLinkBad: 'هذا ليس رابط Bit شخصيًا. يبدأ الرابط بـ bitpay.co.il/app/me',
  payPhone: 'رقم هاتفك في Bit وPayBox', payPhoneHint: 'إذا بقي فارغًا نعرض هاتف الملف الشخصي.',
  payboxLink: 'رابطك في PayBox', payboxLinkHelp: 'رابط شخصي (للأعمال) أو رابط مجموعة فتحتها لاستلام الدفعات.', payboxLinkBad: 'هذا ليس رابط PayBox. يبدأ الرابط بـ links.payboxapp.com', payboxLinkOld: 'هذا رابط قديم سيتوقف عن العمل في 11.1.2027. أنشئ رابطًا جديدًا في PayBox.',
  addDetails: (w) => (w === 'bank' ? 'سيدفع العميل بتحويل بنكي. أضف تفاصيل الحساب.' : `سيدفع العميل عبر ${APP[w]}. مع رابطك يُفتح الدفع إليك مباشرة.`), addDetailsBtn: 'إضافة تفاصيل',
  askTitle: (n) => `طلب دفع من ${nm(n)}`, askBtn: 'طلب الدفع',
  askHow: (ws, a, no) => `الضغط يفتح ${apps(ws)}${no ? '' : ' وينسخ رقم العميل'}. في التطبيق: "${MENU_ASK}" (طلب)، ${no ? 'اختر العميل من جهات الاتصال' : 'الصق الرقم'}، أدخل ${sh(a)} وأرسل. ثم ارجع إلى هنا.`,
  askSteps: (w, n, a, no) => `في ${APP[w]}: "${MENU_ASK}" (طلب)، اختر ${nm(n)} ${no ? 'من جهات الاتصال' : 'أو الصق الرقم'}، أدخل ${sh(a)} وأرسل.`,
  askThen: (n) => `ستصل رسالة إلى ${nm(n)}، ويبقى فقط تأكيدها.`,
  askName: (n) => `قبل الإرسال تحقق من أن الاسم الظاهر هو ${nm(n)}.`,
  askNoPhone: 'لا يوجد في الحجز رقم هاتف محمول للعميل. يمكن طلبه في المحادثة.', askBank: 'لا يوجد طلب دفع للتحويل البنكي. يمكن إرسال تذكير: تفاصيل حسابك تظهر للعميل عبر زر الدفع.',
  askDone: (w) => (w === 'bank' ? 'إرسال تذكير للعميل' : 'أرسلت الطلب، إبلاغ العميل'),
  askTold: 'تم إرسال الرسالة إلى العميل.', askFailed: 'لم يتم إرسال الرسالة. حاول مرة أخرى.', askUnsure: 'لا نعرف إن كانت الرسالة قد أُرسلت. تحقق من المحادثة قبل الإرسال مرة أخرى.',
  askLine: (w, a) => (w === 'bank' ? `بقي دفع ${sh(a)} بتحويل بنكي. تفاصيل الحساب موجودة في الحجز، عبر زر الدفع.` : `أرسلت طلب دفع في ${APP[w]} بمبلغ ${sh(a)}. يمكن تأكيده هناك، ولا حاجة للدفع مرة أخرى بطريقة أخرى.`),
  askWhatsapp: 'إبلاغ العميل عبر واتساب',
  askedLine: (w, a) => `وصلك طلب دفع في ${APP[w]} بمبلغ\u00a0${sh(a)}`, askedOther: 'الدفع بطريقة أخرى',
  askedOnce: (w) => `وصلك طلب دفع في ${APP[w]}. إذا دفعت هنا، فالرجاء عدم تأكيده هناك.`,
  askedAgain: (w, a) => `تم بالفعل إرسال طلب في ${APP[w]} بمبلغ ${sh(a)}`,
  askedCancel: (w) => `قبل إرسال طلب في ${OTHER_APP[w]}، يُفضّل إلغاء الطلب في ${APP[w]}.`,
};

const fr: SettleWords = {
  title: 'Votre ménage',
  booked: 'Confirmé', onway: 'En route vers vous', active: 'En cours', over: 'Le temps est écoulé', finished: 'Terminé',
  today: 'Aujourd’hui', tomorrow: 'Demain', yesterday: 'Hier',
  hours: (n) => (n < 2 ? `${n} heure` : `${n} heures`),
  minutes: (n) => (n < 2 ? '1 minute' : `${n} minutes`),
  leftBoth: 'Il reste à payer et à noter', leftPay: 'Il reste à payer', leftRate: 'Il reste à noter',
  pay: (a) => (a > 0 ? `Payer ${sh(a)}` : 'Payer'),
  payRest: (a) => `Payer le reste ${sh(a)}`,
  paid: 'Payé',
  rate: 'Noter',
  rated: (s) => `Votre note : ${s} sur 5`,
  payLater: 'Vous pourrez payer quand le ménage aura commencé.',
  rateLater: 'Vous pourrez noter quand le ménage sera terminé.',
  more: (n) => (n === 1 ? 'et 1 autre ménage' : `et ${n} autres ménages`),
  less: 'Afficher moins',
  noShow: 'Le ménage n’a pas eu lieu\u00a0?', noShowAsk: 'Retirer ce ménage de l’écran ? Nous ne demanderons ni paiement ni note.', noShowYes: 'Oui, il n’a pas eu lieu', back: 'Retour',
  didNotHappen: 'N’a pas eu lieu', noShowNote: (closed) => `Le client a indiqué que ce ménage n’a pas eu lieu ; il n’est donc pas compté. ${closed ? 'S’il a eu lieu, vous pouvez contacter le support.' : 'S’il a eu lieu, appuyez sur « Terminer le nettoyage ». Il sera compté jusqu’à notre vérification.'}`,
  payTo: (n) => `Payer ${nm(n)}`,
  way: names('Espèces', 'Virement bancaire'),
  copy: 'Copier', copied: 'Copié',
  copyAmount: 'Copier le montant',
  openApp: (w) => `Ouvrir ${APP[w] ?? ''}`,
  amountCopied: 'Le montant est copié.', phoneCopied: 'Le numéro est copié.',
  stepsLink: (w, n, a) => `${APP[w]} ouvre le paiement à ${nm(n)} : saisissez ${sh(a)} et validez.`,
  stepsPhone: (w, a) => `Dans ${APP[w]} : virement par numéro de mobile, collez le numéro et saisissez ${sh(a)}.`,
  checkName: (n) => `Avant de valider, vérifiez que le nom affiché est ${nm(n)}.`,
  profilePhone: (w) => `C’est le téléphone du profil. Vérifiez que c’est aussi le numéro ${APP[w]}.`,
  noDetails: (w) => (w === 'bank' ? 'Pas encore de coordonnées bancaires. Vous pouvez les demander dans le chat.' : `Pas encore de coordonnées ${APP[w]}. Vous pouvez les demander dans le chat.`),
  loading: 'Chargement des informations de paiement…', loadFailed: 'Les informations de paiement ne se sont pas chargées.', retry: 'Réessayer',
  otherWays: 'Autres moyens de paiement', copyFailed: 'La copie n’a pas fonctionné. Vous pouvez le saisir à la main.',
  openFailed: 'L’application ne s’est pas ouverte. Vous pouvez l’ouvrir vous-même.',
  onPhoneOnly: (w) => `${APP[w]} s’ouvre uniquement sur un téléphone.`,
  scan: 'Scannez le code avec l’appareil photo du téléphone.',
  iPaid: 'J’ai payé', iPaidCash: 'J’ai payé en espèces',
  askPaid: (w, a) => `Marquer ${a > 0 ? sh(a) : 'ce ménage'} comme payé ${w === 'cash' ? 'en espèces' : w === 'bank' ? 'par virement' : `avec ${APP[w]}`} ?`,
  yesPaid: 'Oui, j’ai payé', notYet: 'Pas encore',
  marked: 'Marqué comme payé. Merci !', markFailed: 'Le marquage n’a pas été enregistré. Réessayez.',
  bankHolder: 'Titulaire du compte', bankNum: 'Numéro de banque', bankBranch: 'Numéro d’agence', bankAccount: 'Numéro de compte',
  youPaid: (w) => `Vous avez marqué le paiement ${w === 'cash' ? 'en espèces' : w === 'bank' ? 'par virement' : `avec ${APP[w]}`}`,
  clientPaid: (w) => `Le client a marqué le paiement ${w === 'cash' ? 'en espèces' : w === 'bank' ? 'par virement' : `avec ${APP[w]}`}`,
  clientPaidPart: (w, p, l) => `Le client a marqué le paiement de ${sh(p)} ${w === 'cash' ? 'en espèces' : w === 'bank' ? 'par virement' : `avec ${APP[w]}`}. Il reste ${sh(l)}.`,
  gotPaybox: 'Reçu sur PayBox', gotBank: 'Virement reçu',
  askGot: (a, n) => `Avez-vous reçu ${a > 0 ? sh(a) : 'le paiement'} de ${n ? nm(n) : 'votre client'} ?`, yesGot: 'Oui, reçu', gotUndo: 'Annuler le marquage', notMarkedPaid: 'Pas encore marqué comme payé',
  rateTitle: 'Comment s’est passé le ménage ?', rateSend: 'Envoyer la note',
  rateAlready: 'Vous avez déjà noté ce ménage. Merci !', rateSent: 'Votre note a été envoyée. Merci !', rateFailed: 'La note n’a pas été envoyée. Réessayez.', later: 'Plus tard', rateText: 'Comment ça s’est passé ? (facultatif)',
  formTitle: 'Informations de paiement', formNote: 'Le client les voit uniquement sur une réservation que vous avez acceptée, dès le début du ménage.',
  bitLink: 'Votre lien Bit personnel', bitLinkHelp: `Dans Bit : «\u00a0${MENU_MORE}\u00a0» (Plus), puis «\u00a0${MENU_QR}\u00a0» (mon code QR permanent). Un appui sur le code copie le lien. Collez-le ici.`, bitLinkBad: 'Ce n’est pas un lien Bit personnel. Il commence par bitpay.co.il/app/me',
  payPhone: 'Votre numéro de téléphone dans Bit et PayBox', payPhoneHint: 'Si vous le laissez vide, nous affichons le téléphone du profil.',
  payboxLink: 'Votre lien PayBox', payboxLinkHelp: 'Un lien personnel (pour les professionnels) ou le lien d’un groupe ouvert pour recevoir des paiements.', payboxLinkBad: 'Ce n’est pas un lien PayBox. Il commence par links.payboxapp.com', payboxLinkOld: 'C’est un ancien lien, il cessera de fonctionner le 11/01/2027. Créez-en un nouveau dans PayBox.',
  addDetails: (w) => (w === 'bank' ? 'Le client paiera par virement. Ajoutez les coordonnées de votre compte.' : `Le client paiera avec ${APP[w]}. Avec votre lien, le paiement s’ouvre directement vers vous.`), addDetailsBtn: 'Ajouter',
  askTitle: (n) => `Demander le paiement à ${nm(n)}`, askBtn: 'Demander le paiement',
  askHow: (ws, a, no) => `Un appui ouvre ${apps(ws)}${no ? '' : ' et copie le numéro du client'}. Dans l’application : «\u00a0${MENU_ASK}\u00a0» (demande), ${no ? 'choisissez le client dans vos contacts' : 'collez le numéro'}, saisissez ${sh(a)} et envoyez. Revenez ensuite ici.`,
  askSteps: (w, n, a, no) => `Dans ${APP[w]} : «\u00a0${MENU_ASK}\u00a0» (demande), choisissez ${nm(n)} ${no ? 'dans vos contacts' : 'ou collez le numéro'}, saisissez ${sh(a)} et envoyez.`,
  askThen: (n) => `${nm(n)} reçoit un message et n’a plus qu’à valider.`,
  askName: (n) => `Avant d’envoyer, vérifiez que le nom affiché est ${nm(n)}.`,
  askNoPhone: 'La réservation n’a pas de numéro de mobile du client. Vous pouvez le demander dans le chat.', askBank: 'Il n’y a pas de demande de paiement pour un virement. Vous pouvez envoyer un rappel : le client voit vos coordonnées bancaires avec le bouton «\u00a0Payer\u00a0».',
  askDone: (w) => (w === 'bank' ? 'Envoyer un rappel au client' : 'Demande envoyée, prévenir le client'),
  askTold: 'Le message a été envoyé au client.', askFailed: 'Le message n’a pas été envoyé. Réessayez.', askUnsure: 'Nous ne savons pas si le message a été envoyé. Vérifiez le chat avant d’envoyer à nouveau.',
  askLine: (w, a) => (w === 'bank' ? `Il reste ${sh(a)} à payer par virement. Les coordonnées bancaires sont dans la réservation, avec le bouton «\u00a0Payer\u00a0».` : `J’ai envoyé une demande de paiement de ${sh(a)} dans ${APP[w]}. Vous pouvez la valider dans l’application, inutile de payer une seconde fois autrement.`),
  askWhatsapp: 'Prévenir le client sur WhatsApp',
  askedLine: (w, a) => `Vous avez une demande de paiement de\u00a0${sh(a)}\u00a0dans\u00a0${APP[w]}`, askedOther: 'Payer autrement',
  askedOnce: (w) => `Une demande vous attend déjà dans ${APP[w]}. Si vous payez ici, ne la validez pas dans ${APP[w]}.`,
  askedAgain: (w, a) => `Une demande de ${sh(a)} a déjà été envoyée dans ${APP[w]}`,
  askedCancel: (w) => `Avant une demande dans ${OTHER_APP[w]}, annulez celle de ${APP[w]}.`,
};

const hi: SettleWords = {
  title: 'आपकी सफ़ाई',
  booked: 'पुष्टि हुई', onway: 'आपके पास आ रहे हैं', active: 'जारी है', over: 'समय पूरा हुआ', finished: 'पूरी हुई',
  today: 'आज', tomorrow: 'कल (आने वाला)', yesterday: 'कल (बीता)',
  hours: (n) => (n === 1 ? '1 घंटा' : `${n} घंटे`),
  minutes: (n) => (n < 2 ? '1 मिनट' : `${n} मिनट`),
  leftBoth: 'भुगतान और रेटिंग बाकी है', leftPay: 'भुगतान बाकी है', leftRate: 'रेटिंग बाकी है',
  pay: (a) => (a > 0 ? `भुगतान ${sh(a)}` : 'भुगतान'),
  payRest: (a) => `बाकी भुगतान ${sh(a)}`,
  paid: 'भुगतान हुआ',
  rate: 'रेटिंग',
  rated: (s) => `आपकी रेटिंग: 5 में से ${s}`,
  payLater: 'सफ़ाई शुरू होने पर भुगतान खुलेगा।',
  rateLater: 'सफ़ाई पूरी होने पर रेटिंग खुलेगी।',
  more: (n) => (n === 1 ? 'और 1 सफ़ाई' : `और ${n} सफ़ाइयाँ`),
  less: 'कम दिखाएँ',
  noShow: 'सफ़ाई नहीं हुई?', noShowAsk: 'क्या इसे स्क्रीन से हटा दें? हम इसके लिए भुगतान या रेटिंग नहीं माँगेंगे।', noShowYes: 'हाँ, नहीं हुई', back: 'वापस',
  didNotHappen: 'नहीं हुई', noShowNote: (closed) => `ग्राहक ने बताया कि यह सफ़ाई नहीं हुई, इसलिए यह गिनी नहीं जाती। ${closed ? 'अगर सफ़ाई हुई थी, तो सहायता से संपर्क कर सकते हैं।' : 'अगर सफ़ाई हुई थी, तो "सफाई समाप्त करें" दबाएँ। हमारी जाँच तक यह गिनी जाएगी।'}`,
  payTo: (n) => `${nm(n)} को भुगतान`,
  way: names('नकद', 'बैंक ट्रांसफ़र'),
  copy: 'कॉपी करें', copied: 'कॉपी हो गया',
  copyAmount: 'राशि कॉपी करें',
  openApp: (w) => `${APP[w] ?? ''} खोलें`,
  amountCopied: 'राशि कॉपी हो गई।', phoneCopied: 'नंबर कॉपी हो गया।',
  stepsLink: (w, n, a) => `${APP[w]} में ${nm(n)} को भुगतान खुलेगा: ${sh(a)} भरें और पुष्टि करें।`,
  stepsPhone: (w, a) => `${APP[w]} में: मोबाइल नंबर से ट्रांसफ़र, नंबर पेस्ट करें और ${sh(a)} भरें।`,
  checkName: (n) => `पुष्टि से पहले देख लें कि दिखने वाला नाम ${nm(n)} है।`,
  profilePhone: (w) => `यह प्रोफ़ाइल का फ़ोन है। देख लें कि ${APP[w]} में भी यही नंबर है।`,
  noDetails: (w) => (w === 'bank' ? 'बैंक खाते का विवरण अभी नहीं है। चैट में माँग सकते हैं।' : `${APP[w]} का विवरण अभी नहीं है। चैट में माँग सकते हैं।`),
  loading: 'भुगतान का विवरण लोड हो रहा है…', loadFailed: 'भुगतान का विवरण लोड नहीं हुआ।', retry: 'फिर कोशिश करें',
  otherWays: 'भुगतान के अन्य तरीके', copyFailed: 'कॉपी नहीं हुआ। आप इसे खुद लिख सकते हैं।',
  openFailed: 'ऐप नहीं खुला। आप उसे खुद खोल सकते हैं।',
  onPhoneOnly: (w) => `${APP[w]} केवल फ़ोन पर खुलता है।`,
  scan: 'फ़ोन के कैमरे से कोड स्कैन करें।',
  iPaid: 'मैंने भुगतान किया', iPaidCash: 'मैंने नकद भुगतान किया',
  askPaid: (w, a) => `${w === 'cash' ? 'नकद' : w === 'bank' ? 'बैंक ट्रांसफ़र से' : `${APP[w]} से`}${a > 0 ? ` ${sh(a)}` : ''} का भुगतान दर्ज करें?`,
  yesPaid: 'हाँ, भुगतान किया', notYet: 'अभी नहीं',
  marked: 'भुगतान दर्ज हो गया। धन्यवाद!', markFailed: 'दर्ज नहीं हो सका। फिर कोशिश करें।',
  bankHolder: 'खाताधारक का नाम', bankNum: 'बैंक नंबर', bankBranch: 'शाखा नंबर', bankAccount: 'खाता नंबर',
  youPaid: (w) => `आपने ${w === 'cash' ? 'नकद' : w === 'bank' ? 'बैंक ट्रांसफ़र से' : `${APP[w]} से`} भुगतान दर्ज किया`,
  clientPaid: (w) => `ग्राहक ने ${w === 'cash' ? 'नकद' : w === 'bank' ? 'बैंक ट्रांसफ़र से' : `${APP[w]} से`} भुगतान दर्ज किया`,
  clientPaidPart: (w, p, l) => `ग्राहक ने ${w === 'cash' ? 'नकद' : w === 'bank' ? 'बैंक ट्रांसफ़र से' : `${APP[w]} से`} ${sh(p)} का भुगतान दर्ज किया। ${sh(l)} बाकी है।`,
  gotPaybox: 'PayBox में मिल गया', gotBank: 'ट्रांसफ़र मिल गया',
  askGot: (a, n) => `क्या आपको ${n ? nm(n) : 'ग्राहक'} से ${a > 0 ? sh(a) : 'भुगतान'} मिल गया?`, yesGot: 'हाँ, मिल गया', gotUndo: 'पूर्ववत करें', notMarkedPaid: 'अभी तक भुगतान दर्ज नहीं हुआ',
  rateTitle: 'सफ़ाई कैसी रही?', rateSend: 'रेटिंग भेजें',
  rateAlready: 'आप इस सफ़ाई को पहले ही रेटिंग दे चुके हैं। धन्यवाद!', rateSent: 'रेटिंग भेज दी गई। धन्यवाद!', rateFailed: 'रेटिंग नहीं भेजी जा सकी। फिर कोशिश करें।', later: 'बाद में', rateText: 'कैसी रही? (वैकल्पिक)',
  formTitle: 'भुगतान का विवरण', formNote: 'ग्राहक इसे केवल आपकी स्वीकृत बुकिंग में, सफ़ाई शुरू होने के बाद देखता है।',
  bitLink: 'आपका निजी Bit लिंक', bitLinkHelp: `Bit में: "${MENU_MORE}" (और), फिर "${MENU_QR}" (मेरा स्थायी QR कोड)। कोड दबाने से लिंक कॉपी होता है। यहाँ पेस्ट करें।`, bitLinkBad: 'यह निजी Bit लिंक नहीं है। वह bitpay.co.il/app/me से शुरू होता है',
  payPhone: 'Bit और PayBox में आपका फ़ोन नंबर', payPhoneHint: 'खाली छोड़ने पर प्रोफ़ाइल का फ़ोन दिखेगा।',
  payboxLink: 'आपका PayBox लिंक', payboxLinkHelp: 'निजी लिंक (व्यवसायों के लिए) या भुगतान लेने के लिए बनाए गए समूह का लिंक।', payboxLinkBad: 'यह PayBox लिंक नहीं है। वह links.payboxapp.com से शुरू होता है', payboxLinkOld: 'यह पुराना लिंक है, 11.1.2027 से काम नहीं करेगा। PayBox में नया लिंक बनाएँ।',
  addDetails: (w) => (w === 'bank' ? 'ग्राहक बैंक ट्रांसफ़र से भुगतान करेगा। खाते का विवरण जोड़ें।' : `ग्राहक ${APP[w]} से भुगतान करेगा। आपके लिंक से भुगतान सीधे आपके पास खुलेगा।`), addDetailsBtn: 'विवरण जोड़ें',
  askTitle: (n) => `${nm(n)} से भुगतान माँगें`, askBtn: 'भुगतान माँगें',
  askHow: (ws, a, no) => `दबाने पर ${apps(ws)} खुलेगा${no ? '' : ' और ग्राहक का नंबर कॉपी होगा'}। ऐप में: "${MENU_ASK}" (अनुरोध), ${no ? 'संपर्कों में से ग्राहक को चुनें' : 'नंबर पेस्ट करें'}, ${sh(a)} भरें और भेजें। फिर यहाँ लौट आएँ।`,
  askSteps: (w, n, a, no) => `${APP[w]} में: "${MENU_ASK}" (अनुरोध), ${no ? `संपर्कों में से ${nm(n)} को चुनें` : `${nm(n)} को चुनें या नंबर पेस्ट करें`}, ${sh(a)} भरें और भेजें।`,
  askThen: (n) => `${nm(n)} को संदेश मिलेगा, बस उसे स्वीकार करना होगा।`,
  askName: (n) => `भेजने से पहले देख लें कि दिखने वाला नाम ${nm(n)} है।`,
  askNoPhone: 'बुकिंग में ग्राहक का मोबाइल नंबर नहीं है। चैट में माँग सकते हैं।', askBank: 'बैंक ट्रांसफ़र के लिए भुगतान अनुरोध नहीं होता। आप याद दिला सकते हैं: ग्राहक को आपके खाते का विवरण "भुगतान" बटन में दिखता है।',
  askDone: (w) => (w === 'bank' ? 'ग्राहक को याद दिलाएँ' : 'अनुरोध भेज दिया, ग्राहक को बताएँ'),
  askTold: 'ग्राहक को संदेश भेज दिया गया।', askFailed: 'संदेश नहीं भेजा जा सका। फिर कोशिश करें।', askUnsure: 'पता नहीं चला कि संदेश गया या नहीं। दोबारा भेजने से पहले चैट देख लें।',
  askLine: (w, a) => (w === 'bank' ? `बैंक ट्रांसफ़र से ${sh(a)} का भुगतान बाकी है। खाते का विवरण बुकिंग में, "भुगतान" बटन में है।` : `मैंने ${APP[w]} में ${sh(a)} का भुगतान अनुरोध भेजा है। उसे वहीं स्वीकार कर सकते हैं, किसी और तरीके से दोबारा भुगतान की ज़रूरत नहीं।`),
  askWhatsapp: 'ग्राहक को WhatsApp पर बताएँ',
  askedLine: (w, a) => `आपको ${APP[w]} में ${sh(a)} का भुगतान अनुरोध मिला\u00a0है`, askedOther: 'किसी और तरीके से भुगतान करें',
  askedOnce: (w) => `${APP[w]} में अनुरोध पहले से है। यहाँ भुगतान करें तो उसे वहाँ स्वीकार न करें।`,
  askedAgain: (w, a) => `${APP[w]} में ${sh(a)} का अनुरोध पहले ही भेजा जा चुका है`,
  askedCancel: (w) => `${OTHER_APP[w]} में अनुरोध भेजने से पहले ${APP[w]} वाला अनुरोध रद्द करें।`,
};

const ALL: Record<string, SettleWords> = { he, en, ar, ru, uk, fr, hi };

/** The words in a language, Hebrew for any other. */
export function settleWords(lang: string | null | undefined): SettleWords {
  return ALL[lang ?? 'he'] ?? he;
}
export const SETTLE_LANGS = Object.keys(ALL);
