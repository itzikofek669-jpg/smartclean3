/**
 * The support assistant in English, Russian, Arabic, French, Hindi and
 * Ukrainian (Ofek, 11.11.2026: "the support bot in every language").
 *
 * The Hebrew assistant (app/support.tsx in the app, src/lib/supportBot.ts on
 * the website) stays exactly as it is — it matches Hebrew words and answers in
 * Hebrew. In the other six languages both screens ask this one instead: the
 * same topics, the same live answers (the booking's status, the provider, the
 * cleaner's jobs and earnings) and the same two actions (an e-mail to support,
 * a jump to the profile or home screen).
 *
 * Shared: byte-identical in the app (lib/) and the website (src/lib/).
 */
import { bookingAmount, countsAsDoneWork } from './bookingAmount';
import { settleWords } from './settleWords';
import { a11yHelp } from './accessibilityStatement';
import { israelNow } from './urgentRequest';

export type BotLang = 'en' | 'ru' | 'ar' | 'fr' | 'hi' | 'uk';
export const BOT_LANGS: BotLang[] = ['en', 'ru', 'ar', 'fr', 'hi', 'uk'];

export interface I18nBotCtx {
  userName: string;
  role: 'client' | 'cleaner' | 'admin' | null;
  activeBooking: any | null;
  allBookings: any[];
  /**
   * Which screen asks. The app's home has the "when" card where the website
   * still has its header buttons (21.12.2026); absent means the website.
   */
  product?: 'app' | 'site';
}

export interface I18nBotResp {
  text: string;
  quickReplies?: string[];
  navigateTo?: string;
  action?: 'sendEmail';
}

type L = Record<BotLang, string>;

// ── Words ─────────────────────────────────────────────────────────────────────

const STATUS: Record<string, L> = {
  pending:   { en: 'Waiting for the provider to confirm', ru: 'Ждёт подтверждения исполнителя', ar: 'بانتظار تأكيد مقدم الخدمة', fr: 'En attente de confirmation du prestataire', hi: 'सेवा प्रदाता की पुष्टि का इंतज़ार', uk: 'Чекає на підтвердження виконавця' },
  confirmed: { en: 'Confirmed', ru: 'Подтверждено', ar: 'مؤكد', fr: 'Confirmé', hi: 'पुष्टि हुई', uk: 'Підтверджено' },
  onway:     { en: 'The provider is on the way to you now!', ru: 'Исполнитель уже едет к вам!', ar: 'مقدم الخدمة في الطريق إليك الآن!', fr: 'Le prestataire est en route vers vous !', hi: 'सेवा प्रदाता अभी आपके पास आ रहा है!', uk: 'Виконавець уже їде до вас!' },
  active:    { en: 'The cleaning is in progress', ru: 'Уборка идёт сейчас', ar: 'التنظيف جارٍ الآن', fr: 'Le ménage est en cours', hi: 'सफ़ाई चल रही है', uk: 'Прибирання триває' },
  done:      { en: 'The cleaning is done', ru: 'Уборка завершена', ar: 'انتهى التنظيف', fr: 'Le ménage est terminé', hi: 'सफ़ाई पूरी हुई', uk: 'Прибирання завершено' },
  cancelled: { en: 'The booking was cancelled', ru: 'Заказ отменён', ar: 'تم إلغاء الحجز', fr: 'La réservation a été annulée', hi: 'बुकिंग रद्द हुई', uk: 'Замовлення скасовано' },
  expired:   { en: 'The booking expired', ru: 'Срок заказа истёк', ar: 'انتهت صلاحية الحجز', fr: 'La réservation a expiré', hi: 'बुकिंग की समय सीमा समाप्त हुई', uk: 'Термін замовлення минув' },
};

/**
 * The same words from the provider's side. "My bookings" told a provider
 * "The provider is on the way to you now!" about her own job (20.12.2026).
 */
const STATUS_PROVIDER: Record<string, L> = {
  pending: { en: 'Waiting for your approval', ru: 'Ждёт вашего подтверждения', ar: 'بانتظار موافقتك', fr: 'En attente de votre accord', hi: 'आपकी मंज़ूरी का इंतज़ार', uk: 'Чекає на ваше підтвердження' },
  onway:   { en: 'You are on your way', ru: 'Вы в пути', ar: 'أنت في الطريق', fr: 'Vous êtes en route', hi: 'आप रास्ते में हैं', uk: 'Ви в дорозі' },
};

/** Quick-reply buttons. A tap sends the label back, and is recognised by it. */
const QR: Record<string, L> = {
  status:       { en: "What's my status?", ru: 'Какой у меня статус?', ar: 'ما حالة حجزي؟', fr: 'Où en est ma réservation ?', hi: 'मेरी स्थिति क्या है?', uk: 'Який у мене статус?' },
  cancel:       { en: 'I want to cancel', ru: 'Хочу отменить', ar: 'أريد الإلغاء', fr: 'Je veux annuler', hi: 'मुझे बुकिंग रद्द करनी है', uk: 'Хочу скасувати' },
  price:        { en: 'How much does it cost?', ru: 'Сколько это стоит?', ar: 'كم التكلفة؟', fr: 'Combien ça coûte ?', hi: 'इसकी कीमत कितनी है?', uk: 'Скільки це коштує?' },
  provider:     { en: 'Provider details', ru: 'Данные исполнителя', ar: 'تفاصيل مقدم الخدمة', fr: 'Infos du prestataire', hi: 'सेवा प्रदाता का विवरण', uk: 'Дані виконавця' },
  urgent:       { en: 'Urgent cleaning', ru: 'Срочная уборка', ar: 'تنظيف عاجل', fr: 'Ménage urgent', hi: 'तत्काल सफ़ाई', uk: 'Термінове прибирання' },
  book:         { en: 'How do I book?', ru: 'Как заказать?', ar: 'كيف أحجز؟', fr: 'Comment réserver ?', hi: 'बुकिंग कैसे करें?', uk: 'Як замовити?' },
  payment:      { en: 'How do I pay?', ru: 'Как оплатить?', ar: 'كيف أدفع؟', fr: 'Comment payer ?', hi: 'भुगतान कैसे करें?', uk: 'Як оплатити?' },
  myBookings:   { en: 'My bookings', ru: 'Мои заказы', ar: 'حجوزاتي', fr: 'Mes réservations', hi: 'मेरी बुकिंग', uk: 'Мої замовлення' },
  earnings:     { en: 'How much did I earn?', ru: 'Сколько я заработал(а)?', ar: 'كم ربحت؟', fr: "Combien j'ai gagné ?", hi: 'मैंने कितना कमाया?', uk: 'Скільки я заробив(ла)?' },
  gettingPaid:  { en: 'How do I get paid?', ru: 'Как я получаю оплату?', ar: 'كيف أستلم أجري؟', fr: 'Comment suis-je payé(e) ?', hi: 'मुझे भुगतान कैसे मिलता है?', uk: 'Як я отримую оплату?' },
  availability: { en: 'Update my availability', ru: 'Обновить доступность', ar: 'تحديث أوقات التوفر', fr: 'Mettre à jour mes disponibilités', hi: 'उपलब्धता अपडेट करें', uk: 'Оновити доступність' },
  getJobs:      { en: 'How do I get more jobs?', ru: 'Как получать больше заказов?', ar: 'كيف أحصل على أعمال أكثر؟', fr: "Comment avoir plus de missions ?", hi: 'ज़्यादा काम कैसे मिले?', uk: 'Як отримувати більше замовлень?' },
  commission:   { en: 'Commission', ru: 'Комиссия', ar: 'العمولة', fr: 'Commission', hi: 'कमीशन', uk: 'Комісія' },
  contact:      { en: 'Contact us', ru: 'Связаться с нами', ar: 'تواصل معنا', fr: 'Nous contacter', hi: 'हमसे संपर्क करें', uk: "Зв'язатися з нами" },
  menu:         { en: 'Back to the menu', ru: 'Назад в меню', ar: 'العودة إلى القائمة', fr: 'Retour au menu', hi: 'मेनू पर वापस', uk: 'Назад до меню' },
};

/** Free text: words that point at a topic, per language (lower case). */
const KW: Record<string, Record<BotLang, string[]>> = {
  greet: {
    en: ['hello', ' hi ', ' hey ', 'good morning', 'good evening', 'good afternoon'],
    ru: ['привет', 'здравств', 'добрый', 'доброе'],
    ar: ['مرحبا', 'مرحبًا', 'السلام', 'اهلا', 'أهلا', 'صباح', 'مساء'],
    fr: ['bonjour', 'salut', 'bonsoir', 'coucou'],
    hi: ['नमस्ते', 'हैलो', 'हाय', 'नमस्कार'],
    uk: ['привіт', 'вітаю', 'добрий', 'доброго'],
  },
  thanks: {
    en: ['thank', 'great', 'perfect', 'awesome'],
    ru: ['спасибо', 'отлично', 'супер'],
    ar: ['شكرا', 'شكرًا', 'ممتاز', 'رائع'],
    fr: ['merci', 'parfait', 'génial', 'super'],
    hi: ['धन्यवाद', 'शुक्रिया', 'बढ़िया'],
    uk: ['дякую', 'чудово', 'супер'],
  },
  earnings: {
    en: ['earn', 'income', 'made this month', 'how much did i'],
    ru: ['заработ', 'доход'],
    ar: ['ربحت', 'أرباح', 'ارباح', 'دخل'],
    fr: ['gagné', 'gagne', 'revenu'],
    hi: ['कमाया', 'कमाई', 'आय'],
    uk: ['заробив', 'заробила', 'заробі', 'дохід'],
  },
  gettingPaid: {
    en: ['get paid', 'receive payment', 'paid by the client', 'my money'],
    ru: ['получ оплат', 'получаю оплат', 'получить оплат', 'мне платят'],
    ar: ['أستلم أجري', 'استلام الدفع', 'أتقاضى', 'أجري'],
    fr: ['être payé', 'suis-je payé', 'recevoir le paiement', 'je suis payé'],
    hi: ['भुगतान मिल', 'पैसे मिल'],
    uk: ['отримую оплат', 'отримати оплат', 'мені платять'],
  },
  commission: {
    en: ['commission', ' fee ', ' fees ', 'percent'],
    ru: ['комисс', 'процент'],
    ar: ['عمولة', 'نسبة', 'رسوم'],
    fr: ['commission', 'frais', 'pourcentage'],
    hi: ['कमीशन', 'शुल्क', 'प्रतिशत'],
    uk: ['коміс', 'відсот'],
  },
  availability: {
    en: ['availab', 'working hours', 'work days', 'schedule', 'day off'],
    ru: ['доступн', 'график', 'рабочие дни', 'часы работы', 'выходн'],
    ar: ['التوفر', 'متاح', 'ساعات العمل', 'أيام العمل', 'جدول'],
    fr: ['disponib', 'horaires', 'jours de travail', 'planning'],
    hi: ['उपलब्ध', 'काम के घंटे', 'काम के दिन', 'शेड्यूल'],
    uk: ['доступн', 'графік', 'робочі дні', 'години роботи', 'вихідн'],
  },
  /** Who comes first in the clients' list. Before "availability" and "rating". */
  listOrder: {
    en: ['search result', 'in the results', 'top of the list', 'first in the list', 'order of the list', 'ranking'],
    ru: ['результатах', 'в поиске', 'в начале списка', 'первым в списке', 'порядок списка'],
    ar: ['نتائج البحث', 'في النتائج', 'أعلى القائمة', 'أول القائمة', 'ترتيب القائمة'],
    fr: ['résultats', 'haut de la liste', 'premier de la liste', 'ordre de la liste'],
    hi: ['खोज परिणाम', 'सूची में ऊपर', 'सूची में पहले', 'सूची का क्रम'],
    uk: ['результатах', 'у пошуку', 'на початку списку', 'першим у списку', 'порядок списку'],
  },
  getJobs: {
    en: ['more jobs', 'get jobs', 'more work', 'job board', 'no jobs', 'more bookings'],
    ru: ['больше заказов', 'больше работы', 'доска', 'нет заказов'],
    ar: ['أعمال أكثر', 'المزيد من العمل', 'لوحة', 'لا يوجد عمل', 'حجوزات أكثر'],
    fr: ['plus de missions', 'plus de travail', 'tableau', 'pas de missions'],
    hi: ['ज़्यादा काम', 'अधिक काम', 'बोर्ड', 'काम नहीं'],
    uk: ['більше замовлень', 'більше роботи', 'дошка', 'немає замовлень'],
  },
  invoices: {
    en: ['invoice', 'receipt'],
    ru: ['счёт', 'счет-факт', 'чек'],
    ar: ['فاتورة', 'إيصال'],
    fr: ['facture', 'reçu'],
    // Not the bare "чек": it is inside "чекаю" ("I am waiting").
    hi: ['चालान', 'इनवॉइस', ' बिल ', 'रसीद'],
    uk: ['рахунок', ' чек '],
  },
  // Who employs whom and who pays what (24.12.2026): asked first — "National Insurance"
  // got the answer about damage and insurance, "do I pay tax" the one about paying her.
  // Answered as an invoice question is. Not the bare "कर" (tax): it is inside "करें" ("do");
  // " ндс ", " авраа " and " رب عمل" as words: "голландский", "Авраам" and "قرب عمل" ("near
  // work") hold them; "कर्मचारी" (employee) with "am I" only: "सफाई कर्मचारी" is a cleaner.
  dues: {
    en: [' tax ', ' taxes ', ' vat ', 'national insurance', 'health insurance', 'bituach leumi', 'bituah leumi', 'employ', 'pension', 'severance', 'sick leave', 'sick pay', 'vacation pay', 'holiday pay', 'recuperation', 'payslip', 'social contribution'],
    ru: ['налог', ' ндс ', 'битуах', 'национальное страхование', 'национального страхования', 'медицинское страхование', 'медицинского страхования', 'медицинская страховка', 'медицинскую страховку', 'работодател', 'самозанят', 'квитанц', 'пенси', 'пособи', 'больничн', 'отпускн', ' авраа ', 'отчислени'],
    ar: ['ضريبة', 'ضرائب', 'تأمين الوطني', 'تأمين وطني', 'تامين الوطني', 'تأمين الصحي', 'تأمين صحي', 'بيتواح', 'صاحب عمل', 'صاحب العمل', ' رب عمل', ' رب العمل', 'مشغل', 'مشغّل', 'عامل مستقل', 'تقاعد', 'نقاهة', 'تعويضات الفصل'],
    fr: ['impôt', 'impot', 'taxe', ' tva ', 'fiscal', 'assurance nationale', 'assurance maladie', 'sécurité sociale', 'securite sociale', 'bituah', 'salarié', 'travailleur indépendant', 'suis indépendant', 'auto-entrepreneur', 'licenciement', 'congés payés', 'arrêt maladie', 'retraite', 'cotisation'],
    hi: ['टैक्स', 'आयकर', 'वैट', 'राष्ट्रीय बीमा', 'स्वास्थ्य बीमा', 'बितुआ', 'नियोक्ता', 'कर्मचारी हूँ', 'कर्मचारी हूं', 'आपके कर्मचारी हैं', 'स्वरोज', 'पेंशन', 'अंशदान'],
    uk: ['податк', ' пдв ', 'бітуах', 'національне страхування', 'національного страхування', 'медичне страхування', 'медичного страхування', 'медична страховка', 'медичну страховку', 'роботодав', 'самозайнят', 'квитанц', 'пенсі', 'вихідна допомога', 'вихідну допомогу', 'вихідної допомоги', 'лікарнян', 'відпускн', ' авраа ', 'відрахуван'],
  },
  status: {
    en: ['status', 'where is', 'when will', 'arrive', 'coming', 'on the way'],
    ru: ['статус', 'где ', 'когда приед', 'приедет', 'придёт', 'в пути'],
    ar: ['حالة', 'أين', 'متى يصل', 'يصل', 'في الطريق'],
    fr: ['statut', 'où en est', 'quand arrive', 'arrive', 'en route'],
    hi: ['स्थिति', 'कहाँ', 'कब आएगा', 'पहुँच', 'रास्ते में'],
    uk: ['статус', 'де ', 'коли приїде', 'приїде', 'прийде', 'в дорозі'],
  },
  myBookings: {
    en: ['my bookings', 'my jobs', 'my orders', 'history', 'past bookings', 'upcoming'],
    ru: ['мои заказы', 'мои работы', 'истори', 'прошлые'],
    ar: ['حجوزاتي', 'أعمالي', 'السجل', 'الحجوزات السابقة', 'القادمة'],
    fr: ['mes réservations', 'mes missions', 'historique', 'à venir'],
    hi: ['मेरी बुकिंग्स', 'मेरी बुकिंग', 'मेरे काम', 'इतिहास'],
    uk: ['мої замовлення', 'мої роботи', 'істор', 'минулі'],
  },
  cancel: {
    en: ['cancel', 'refund'],
    ru: ['отмен', 'возврат', 'вернуть деньги'],
    ar: ['إلغاء', 'الغاء', 'ألغي', 'الغي', 'استرداد', 'استرجاع'],
    fr: ['annul', 'rembours'],
    hi: ['रद्द', 'रिफंड', 'पैसे वापस'],
    uk: ['скасув', 'поверн'],
  },
  urgent: {
    en: ['urgent', 'today', 'right now', 'asap', 'express'],
    ru: ['срочн', 'сегодня', 'прямо сейчас'],
    ar: ['عاجل', 'اليوم', 'الآن', 'فورًا', 'فورا'],
    fr: ['urgent', "aujourd'hui", 'tout de suite', 'express'],
    hi: ['तत्काल', 'आज', 'अभी', 'जल्दी'],
    uk: ['термін', 'сьогодні', 'прямо зараз'],
  },
  price: {
    en: ['price', ' cost', 'how much', ' rate', 'expensive', 'cheap'],
    ru: ['цена', 'стоим', 'сколько', 'тариф', 'дорого'],
    ar: ['سعر', 'تكلفة', 'بكم', 'كم يكلف', 'كم السعر', 'كم التكلفة', 'تعرفة', 'غالي'],
    fr: ['prix', 'coût', 'coute', 'coûte', 'combien', 'tarif'],
    hi: ['कीमत', 'दाम', 'कितना', 'रेट', 'महंगा'],
    uk: ['ціна', 'вартість', 'скільки', 'тариф', 'дорого'],
  },
  provider: {
    en: ['provider', 'cleaner', 'who is coming', 'phone number'],
    ru: ['исполнител', 'уборщ', 'кто придёт', 'телефон'],
    ar: ['مقدم الخدمة', 'منظف', 'منظفة', 'من سيأتي', 'رقم الهاتف'],
    fr: ['prestataire', 'femme de ménage', 'qui vient', 'téléphone'],
    hi: ['सेवा प्रदाता', 'सफ़ाईकर्मी', 'कौन आएगा', 'फ़ोन नंबर'],
    uk: ['виконав', 'прибиральн', 'хто прийде', 'телефон'],
  },
  payment: {
    en: [' pay ', 'payment', ' paying', 'cash', 'paybox', 'bank transfer', ' card'],
    ru: ['оплат', 'налич', 'карт', 'перевод'],
    ar: ['دفع', 'أدفع', 'نقد', 'بطاقة', 'تحويل'],
    fr: ['payer', 'paiement', 'espèces', 'carte', 'virement'],
    hi: ['भुगतान', 'नकद', 'कार्ड', 'ट्रांसफ़र'],
    uk: ['оплат', 'готівк', 'картк', 'переказ'],
  },
  book: {
    en: ['book', 'order a', 'schedule a', 'new booking', 'hire'],
    ru: ['заказать', 'записаться', 'новый заказ', 'вызвать'],
    ar: ['أحجز', 'احجز', 'حجز جديد', 'أطلب'],
    fr: ['réserver', 'commander', 'nouvelle réservation'],
    hi: ['बुक', 'बुकिंग करें', 'नई बुकिंग'],
    uk: ['замовити', 'нове замовлення', 'викликати'],
  },
  rating: {
    en: [' rate ', 'rating', 'review', 'stars'],
    ru: ['оцен', 'отзыв', 'звезд'],
    ar: ['تقييم', 'مراجعة', 'نجوم', 'نجمة'],
    fr: ['noter', 'note', 'avis', 'étoile'],
    hi: ['रेटिंग', 'समीक्षा', 'स्टार'],
    uk: ['оцін', 'відгук', 'зір'],
  },
  safety: {
    // " broke " as a word: "are you a broker?" was told what to do about damage.
    en: ['damage', 'insurance', ' broke ', 'broken', 'stolen', 'complaint', 'problem', 'unsafe', 'rude'],
    ru: ['ущерб', 'страхов', 'слома', 'разбил', 'украл', 'жалоб', 'проблем', 'груб'],
    ar: ['ضرر', 'تأمين', 'كسر', 'سرق', 'شكوى', 'مشكلة', 'وقح'],
    fr: ['dommage', 'assurance', 'cassé', 'volé', 'plainte', 'problème', 'impoli'],
    hi: ['नुकसान', 'बीमा', 'टूट', 'चोरी', 'शिकायत', 'समस्या', 'बदतमीज़'],
    uk: ['шкод', 'страху', 'злама', 'розбил', 'вкра', 'скарг', 'проблем', 'груб'],
  },
  // Theft, violence, danger (25.12.2026): the same answer, for the police stands in
  // it, and asked first — "the cleaner stole my ring" got the provider's details, "cleaner"
  // coming earlier. " опасн" as a word's beginning: "безопасно" ("safe") holds it; not the
  // bare "насил", which is in "насилу" ("barely").
  danger: {
    en: ['theft', 'thief', 'stole', 'robbed', 'violen', 'harass', 'danger'],
    ru: ['краж', 'украл', 'обокра', 'насили', 'домога', ' опасн', 'ударил'],
    ar: ['سرق', 'عنف', 'عنيف', 'تحرش', 'خطر', 'اعتداء', 'اعتدى'],
    fr: [' vol ', 'volé', 'voleu', 'harcel', 'harcèl', 'agression', 'agressé'],
    hi: ['चोरी', 'चुरा', 'हिंसा', 'उत्पी', 'खतर', 'ख़तर', 'मारपीट'],
    uk: ['краді', 'вкрав', 'вкрал', 'украв', 'украл', 'обікра', 'насиль', 'насилл', 'домага', 'небезпе', 'вдарив', 'вдарил', 'ударив', 'ударил'],
  },
  account: {
    en: ['password', 'log in', 'login', 'sign in', 'account', 'email'],
    ru: ['пароль', 'войти', 'вход', 'аккаунт', 'учётн', 'почт'],
    ar: ['كلمة المرور', 'تسجيل الدخول', 'حساب', 'البريد'],
    fr: ['mot de passe', 'connexion', 'connecter', 'compte', 'e-mail'],
    hi: ['पासवर्ड', 'लॉगिन', 'लॉग इन', 'खाता', 'ईमेल'],
    uk: ['пароль', 'увійти', 'вхід', 'обліков', 'пошт', 'акаунт'],
  },
  // A client's first of all, before "problem". A provider's after her own
  // availability: in Russian and Ukrainian the two are one word (24.12.2026).
  accessibility: {
    en: ['accessib', 'screen reader'],
    ru: ['доступност', 'незряч', 'чтения с экрана'],
    ar: ['إمكانية الوصول', 'قارئ الشاشة'],
    fr: ['accessibilité', "lecteur d'écran", 'lecteur d’écran'],
    hi: ['सुलभता', 'स्क्रीन रीडर'],
    uk: ['доступніст', 'доступност', 'незряч', 'читання з екрана'],
  },
  // Whole phrases: "delete my photo" is not about the account (24.12.2026).
  deleteAccount: {
    en: ['delete my account', 'delete account', 'delete the account', 'delete an account', 'deleting my account', 'delete my profile', 'close my account', 'remove my account'],
    ru: ['удалить аккаунт', 'удалить мой аккаунт', 'удалить свой аккаунт', 'удалить учётн', 'удалить учетн', 'удаление аккаунт', 'удалить профиль', 'удалить мой профиль', 'закрыть аккаунт'],
    ar: ['حذف الحساب', 'حذف حساب', 'إغلاق الحساب', 'إغلاق حساب', 'إلغاء الحساب', 'إلغاء حساب'],
    fr: ['supprimer mon compte', 'supprimer le compte', 'supprimer un compte', 'supprimer son compte', 'suppression du compte', 'suppression de mon compte', 'supprimer mon profil', 'fermer mon compte'],
    hi: ['खाता हटा', 'अकाउंट हटा', 'खाता डिलीट', 'अकाउंट डिलीट', 'खाता बंद', 'अकाउंट बंद'],
    uk: ['видалити акаунт', 'видалити мій акаунт', 'видалити свій акаунт', 'видалити обліков', 'видалити мій обліков', 'видалення акаунт', 'видалити профіль', 'закрити акаунт'],
  },
  /** Another day or hour for a booking. Asked before "availability": "reschedule" has "schedule" in it. */
  reschedule: {
    en: ['reschedul', 'postpone', 'change the date', 'change the time', 'change date', 'change time', 'move my booking'],
    ru: ['перенести', 'перенос', 'изменить время', 'изменить дату', 'поменять время', 'поменять дату', 'сменить дату'],
    ar: ['تغيير الموعد', 'تغيير موعد', 'تأجيل', 'تغيير التاريخ', 'تغيير الوقت'],
    fr: ['reporter', "changer l'horaire", 'changer l’horaire', 'changer la date', 'changer de date', "changer l'heure", 'changer l’heure', "changer d'heure", 'changer d’heure', 'déplacer'],
    hi: ['समय बदल', 'तारीख बदल', 'तारीख़ बदल', 'दिन बदल'],
    uk: ['перенести', 'перенесен', 'змінити час', 'змінити дату', 'поміняти час', 'поміняти дату'],
  },
  included: {
    en: ['included', 'materials', 'equipment', 'supplies', 'products', 'what do they bring'],
    ru: ['входит', 'материал', 'инвентар', 'средств'],
    ar: ['يشمل', 'مواد', 'معدات', 'أدوات'],
    fr: ['inclus', 'produits', 'matériel', 'équipement'],
    hi: ['शामिल', 'सामग्री', 'उपकरण', 'सामान'],
    uk: ['входить', 'матеріал', 'інвентар', 'засоб'],
  },
  join: {
    en: ['become a provider', 'work with you', 'join as', 'register as a provider', 'work as a cleaner'],
    ru: ['стать исполнител', 'работать у вас', 'работать с вами'],
    ar: ['أصبح مقدم', 'العمل معكم', 'أنضم', 'انضم'],
    fr: ['devenir prestataire', 'travailler avec vous', 'rejoindre'],
    hi: ['सेवा प्रदाता बनना', 'आपके साथ काम', 'जुड़ना'],
    uk: ['стати виконав', 'працювати з вами', 'працювати у вас'],
  },
  language: {
    en: ['language', 'hebrew', 'english'],
    ru: ['язык'],
    ar: ['لغة', 'اللغة'],
    fr: ['langue'],
    hi: ['भाषा'],
    uk: ['мова', 'мову'],
  },
  contact: {
    en: ['contact', 'human', 'agent', 'support', 'talk to', 'speak to', 'help me'],
    ru: ['связ', 'поддержк', 'оператор', 'человек', 'помогите'],
    ar: ['تواصل', 'اتصل', 'الدعم', 'موظف', 'إنسان', 'ساعدني'],
    fr: ['contact', 'support', 'humain', 'parler', 'aidez'],
    hi: ['संपर्क', 'सहायता', 'इंसान', 'बात करनी', 'मदद'],
    uk: ["зв'яз", 'звяз', 'підтрим', 'оператор', 'людин', 'допоможіть'],
  },
};

// ── Answers ───────────────────────────────────────────────────────────────────

const A: Record<string, L> = {
  welcomeClient: {
    en: 'Hi {name}!\nI\'m the A&M Clean support assistant. How can we help you today?',
    ru: 'Здравствуйте, {name}!\nЯ помощник поддержки A&M Clean. Чем можем помочь?',
    ar: 'مرحبًا {name}!\nأنا مساعد الدعم في A&M Clean. كيف يمكننا مساعدتك اليوم؟',
    fr: 'Bonjour {name} !\nJe suis l\'assistant du support A&M Clean. Comment pouvons-nous vous aider ?',
    hi: 'नमस्ते {name}!\nमैं A&M Clean का डिजिटल सहायक हूँ। आज हम आपकी कैसे मदद करें?',
    uk: 'Вітаю, {name}!\nЯ помічник підтримки A&M Clean. Чим можемо допомогти?',
  },
  welcomeCleaner: {
    en: 'Hi {name}!\nI\'m the A&M Clean support assistant. What can I help you with?',
    ru: 'Здравствуйте, {name}!\nЯ помощник поддержки A&M Clean. С чем помочь?',
    ar: 'مرحبًا {name}!\nأنا مساعد الدعم في A&M Clean. بماذا أساعدك؟',
    fr: 'Bonjour {name} !\nJe suis l\'assistant du support A&M Clean. Sur quoi puis-je vous aider ?',
    hi: 'नमस्ते {name}!\nमैं A&M Clean का डिजिटल सहायक हूँ। किसमें मदद चाहिए?',
    uk: 'Вітаю, {name}!\nЯ помічник підтримки A&M Clean. З чим допомогти?',
  },
  greet: {
    en: 'Hi {name}! Glad you reached out — what can we help with?',
    ru: 'Здравствуйте, {name}! Рады, что вы написали — чем помочь?',
    ar: 'مرحبًا {name}! سعداء بتواصلك — بماذا نساعدك؟',
    fr: 'Bonjour {name} ! Ravis de vous lire — en quoi pouvons-nous aider ?',
    hi: 'नमस्ते {name}! अच्छा लगा कि आपने संपर्क किया — क्या मदद करें?',
    uk: 'Вітаю, {name}! Раді, що ви написали — чим допомогти?',
  },
  thanks: {
    en: 'You\'re welcome, {name}! Is there anything else we can help with?',
    ru: 'Пожалуйста, {name}! Можем помочь с чем-то ещё?',
    ar: 'على الرحب والسعة يا {name}! هل يمكننا المساعدة في شيء آخر؟',
    fr: 'Avec plaisir, {name} ! Autre chose pour vous aider ?',
    hi: 'कोई बात नहीं, {name}! क्या कुछ और मदद चाहिए?',
    uk: 'Будь ласка, {name}! Можемо допомогти з чимось іще?',
  },
  noActive: {
    en: 'You have no active booking right now.\n\nTo book a cleaning, pick a provider on the home screen, or post a job and let providers come to you.',
    ru: 'Сейчас у вас нет активного заказа.\n\nЧтобы заказать уборку, выберите исполнителя на главном экране или опубликуйте заказ — исполнители откликнутся сами.',
    ar: 'لا يوجد لديك حجز نشط الآن.\n\nلحجز تنظيف، اختر مقدم خدمة من الشاشة الرئيسية، أو انشر طلبًا ودع مقدمي الخدمة يتواصلون معك.',
    fr: "Vous n'avez pas de réservation en cours.\n\nPour réserver, choisissez un prestataire sur l'écran d'accueil, ou publiez une demande et laissez les prestataires venir à vous.",
    hi: 'अभी आपकी कोई सक्रिय बुकिंग नहीं है।\n\nसफ़ाई बुक करने के लिए होम स्क्रीन पर सेवा प्रदाता चुनें, या काम पोस्ट करें और प्रदाता आपसे संपर्क करेंगे।',
    uk: 'Зараз у вас немає активного замовлення.\n\nЩоб замовити прибирання, оберіть виконавця на головному екрані або опублікуйте замовлення — виконавці відгукнуться самі.',
  },
  status: {
    en: 'Your booking:\n\n{status}\n{when}\nProvider: {provider}',
    ru: 'Ваш заказ:\n\n{status}\n{when}\nИсполнитель: {provider}',
    ar: 'حجزك:\n\n{status}\n{when}\nمقدم الخدمة: {provider}',
    fr: 'Votre réservation :\n\n{status}\n{when}\nPrestataire : {provider}',
    hi: 'आपकी बुकिंग:\n\n{status}\n{when}\nसेवा प्रदाता: {provider}',
    uk: 'Ваше замовлення:\n\n{status}\n{when}\nВиконавець: {provider}',
  },
  cancel: {
    en: 'Cancelling a booking:\n\nOpen the booking in your profile and tap "Cancel booking".\n\nThe money never goes through A&M Clean. Under the terms:\n• You cancel up to 24 hours before — you pay nothing, and what you paid in advance is returned in full\n• You cancel later, or are not there without notice — what was paid in advance is not returned\n• The provider cancels or does not come — you pay nothing, and what you paid in advance is returned in full\n\nThe provider is the one who returns it: arrange it with them in your messages. Your rights under the Consumer Protection Law stay in place.',
    ru: 'Отмена заказа:\n\nОткройте заказ в профиле и нажмите «Отменить».\n\nДеньги не проходят через A&M Clean. По условиям:\n• Вы отменили не позднее чем за 24 часа — вы не платите, а внесённая заранее сумма возвращается полностью\n• Вы отменили позже или вас не было на месте и вы не предупредили — внесённая заранее сумма не возвращается\n• Исполнитель отменил или не пришёл — вы не платите, а внесённая заранее сумма возвращается полностью\n\nВозвращает её исполнитель: договоритесь с ним в сообщениях. Ваши права по Закону о защите прав потребителей сохраняются.',
    ar: 'إلغاء حجز:\n\nافتح الحجز في ملفك الشخصي واضغط "إلغاء الحجز".\n\nلا يمر المال عبر A&M Clean. وفق الشروط:\n• ألغيت قبل 24 ساعة على الأقل من الموعد — لا تدفع شيئًا، ويُعاد إليك كامل ما دفعته مسبقًا\n• ألغيت بعد ذلك، أو لم تكن في المكان ولم تُبلغ — لا يُعاد ما دُفع مسبقًا\n• ألغى مقدم الخدمة أو لم يحضر — لا تدفع شيئًا، ويُعاد إليك كامل ما دفعته مسبقًا\n\nمن يعيد المال هو مقدم الخدمة: رتّب ذلك معه في الرسائل. حقوقك بموجب قانون حماية المستهلك محفوظة.',
    fr: "Annuler une réservation :\n\nOuvrez la réservation dans votre profil et touchez « Annuler ».\n\nL'argent ne passe jamais par A&M Clean. Selon les conditions :\n• Vous annulez au moins 24 h avant — vous ne payez rien, et ce que vous avez payé d'avance vous est rendu en totalité\n• Vous annulez plus tard, ou il n'y a personne sur place et vous n'avez pas prévenu — ce qui a été payé d'avance n'est pas rendu\n• Le prestataire annule ou ne vient pas — vous ne payez rien, et ce que vous avez payé d'avance vous est rendu en totalité\n\nC'est le prestataire qui rend l'argent : voyez-le avec lui dans les messages. Vos droits selon la loi sur la protection du consommateur restent entiers.",
    hi: 'बुकिंग रद्द करना:\n\nप्रोफ़ाइल में बुकिंग खोलें और "बुकिंग रद्द करें" दबाएँ।\n\nपैसा A&M Clean से होकर नहीं जाता। शर्तों के अनुसार:\n• आपने 24 घंटे पहले तक रद्द किया — आपको कुछ नहीं देना, और पहले से दी गई पूरी राशि लौटाई जाती है\n• आपने उसके बाद रद्द किया, या बिना बताए वहाँ नहीं थे — पहले से दी गई राशि नहीं लौटाई जाती\n• सेवा प्रदाता ने रद्द किया या नहीं आया — आपको कुछ नहीं देना, और पहले से दी गई पूरी राशि लौटाई जाती है\n\nराशि सेवा प्रदाता लौटाता है: संदेशों में उससे तय कर लें। उपभोक्ता संरक्षण कानून के तहत आपके अधिकार बने रहते हैं।',
    uk: 'Скасування замовлення:\n\nВідкрийте замовлення в профілі й натисніть «Скасувати замовлення».\n\nГроші не проходять через A&M Clean. За умовами:\n• Ви скасували не пізніше ніж за 24 години — ви не платите, а сплачена наперед сума повертається повністю\n• Ви скасували пізніше або вас не було на місці й ви не попередили — сплачена наперед сума не повертається\n• Виконавець скасував або не прийшов — ви не платите, а сплачена наперед сума повертається повністю\n\nПовертає її виконавець: домовтеся з ним у повідомленнях. Ваші права за Законом про захист прав споживачів зберігаються.',
  },
  price: {
    en: 'Prices:\n\nIn a direct booking each provider sets their own hourly rate — you see it on their card before booking. On the job board and in an urgent request you offer the price, and the provider decides whether to accept it. A&M Clean charges no commission: 100% goes to the provider.',
    ru: 'Цены:\n\nПри прямом заказе исполнитель сам устанавливает почасовую ставку — она видна на его карточке до заказа. На доске и в срочном запросе цену предлагаете вы, а исполнитель решает, согласиться ли на неё. A&M Clean не берёт комиссию: 100% получает исполнитель.',
    ar: 'الأسعار:\n\nفي الحجز المباشر يحدد كل مقدم خدمة سعره بالساعة — تراه على بطاقته قبل الحجز. في لوحة الأعمال وفي الطلب العاجل أنت من يعرض السعر، ومقدم الخدمة يقرر ما إذا كان سيقبله. لا تأخذ A&M Clean أي عمولة: 100% تذهب لمقدم الخدمة.',
    fr: "Les prix :\n\nPour une réservation directe, chaque prestataire fixe son tarif horaire — vous le voyez sur sa fiche avant de réserver. Sur le tableau et dans une demande urgente, c'est vous qui proposez le prix, et le prestataire décide de l'accepter ou non. A&M Clean ne prend aucune commission : 100 % vont au prestataire.",
    hi: 'कीमतें:\n\nसीधी बुकिंग में हर सेवा प्रदाता अपनी प्रति घंटा दर खुद तय करता है — बुकिंग से पहले उसके कार्ड पर दिखती है। बोर्ड पर और तत्काल अनुरोध में कीमत की पेशकश आप करते हैं, और सेवा प्रदाता तय करता है कि उसे स्वीकार करना है या नहीं। A&M Clean कोई कमीशन नहीं लेता: 100% प्रदाता को मिलता है।',
    uk: 'Ціни:\n\nУ прямому замовленні виконавець сам встановлює погодинну ставку — її видно на його картці до замовлення. На дошці та в терміновому запиті ціну пропонуєте ви, а виконавець вирішує, чи погоджуватися на неї. A&M Clean не бере комісії: 100% отримує виконавець.',
  },
  priceActive: {
    en: 'Your current booking: ₪{total}{hours}.',
    ru: 'Ваш текущий заказ: ₪{total}{hours}.',
    ar: 'حجزك الحالي: ₪{total}{hours}.',
    fr: 'Votre réservation en cours : ₪{total}{hours}.',
    hi: 'आपकी मौजूदा बुकिंग: ₪{total}{hours}।',
    uk: 'Ваше поточне замовлення: ₪{total}{hours}.',
  },
  provider: {
    en: 'Your provider: {provider}\n\nYou can chat with them from the booking card — the phone and full address are shared once the booking is confirmed.',
    ru: 'Ваш исполнитель: {provider}\n\nНаписать ему можно с карточки заказа — телефон и полный адрес открываются после подтверждения заказа.',
    ar: 'مقدم الخدمة لديك: {provider}\n\nيمكنك محادثته من بطاقة الحجز — يظهر الهاتف والعنوان الكامل بعد تأكيد الحجز.',
    fr: "Votre prestataire : {provider}\n\nVous pouvez lui écrire depuis la fiche de réservation — le téléphone et l'adresse complète sont partagés une fois la réservation confirmée.",
    hi: 'आपके सेवा प्रदाता: {provider}\n\nबुकिंग कार्ड से उनसे चैट कर सकते हैं — फ़ोन और पूरा पता बुकिंग की पुष्टि के बाद साझा होता है।',
    uk: 'Ваш виконавець: {provider}\n\nНаписати йому можна з картки замовлення — телефон і повна адреса відкриваються після підтвердження.',
  },
  noProvider: {
    en: 'You have no booking with a provider right now. Provider cards on the home screen show their rating, price, town and services.',
    ru: 'Сейчас у вас нет заказа с исполнителем. На главном экране в карточках видны рейтинг, цена, город и услуги.',
    ar: 'لا يوجد لديك حجز مع مقدم خدمة الآن. تعرض بطاقات مقدمي الخدمة في الشاشة الرئيسية التقييم والسعر والمدينة والخدمات.',
    fr: "Vous n'avez pas de réservation avec un prestataire pour le moment. Sur l'écran d'accueil, les fiches montrent la note, le prix, la ville et les services.",
    hi: 'अभी किसी सेवा प्रदाता के साथ आपकी बुकिंग नहीं है। होम स्क्रीन पर कार्ड में रेटिंग, कीमत, शहर और सेवाएँ दिखती हैं।',
    uk: 'Зараз у вас немає замовлення з виконавцем. На головному екрані в картках видно рейтинг, ціну, місто й послуги.',
  },
  payment: {
    en: 'Paying:\n\nYou pay the provider directly at the end of the cleaning — cash, Bit, PayBox or bank transfer, whichever their card lists. Nothing is charged through the app.',
    ru: 'Оплата:\n\nВы платите исполнителю напрямую в конце уборки — наличными, Bit, PayBox или переводом, как указано в его карточке. Через приложение ничего не списывается.',
    ar: 'الدفع:\n\nتدفع لمقدم الخدمة مباشرة في نهاية التنظيف — نقدًا أو Bit أو PayBox أو تحويل بنكي، حسب ما يظهر في بطاقته. لا يتم تحصيل أي مبلغ عبر التطبيق.',
    fr: "Payer :\n\nVous payez le prestataire directement à la fin du ménage — espèces, Bit, PayBox ou virement, selon ce qu'indique sa fiche. Rien n'est prélevé via l'application.",
    hi: 'भुगतान:\n\nसफ़ाई के अंत में आप सीधे सेवा प्रदाता को भुगतान करते हैं — नकद, Bit, PayBox या बैंक ट्रांसफ़र, जो उनके कार्ड पर हो। ऐप से कुछ नहीं कटता।',
    uk: 'Оплата:\n\nВи платите виконавцю напряму після прибирання — готівкою, Bit, PayBox чи переказом, як указано в його картці. Через застосунок нічого не списується.',
  },
  book: {
    en: 'Booking a cleaning:\n\n1 On the home screen pick a provider (by rating, price or distance)\n2 Tap "Book"\n3 Choose the service, hours and date\n4 Confirm the address and send\n\nThe provider confirms, and you get a notification.',
    ru: 'Как заказать уборку:\n\n1 На главном экране выберите исполнителя (по рейтингу, цене или расстоянию)\n2 Нажмите «Заказать»\n3 Выберите услугу, часы и дату\n4 Подтвердите адрес и отправьте\n\nИсполнитель подтвердит заказ, и вы получите уведомление.',
    ar: 'حجز تنظيف:\n\n1 في الشاشة الرئيسية اختر مقدم خدمة (حسب التقييم أو السعر أو المسافة)\n2 اضغط "احجز الآن"\n3 اختر الخدمة والساعات والتاريخ\n4 أكد العنوان وأرسل\n\nيؤكد مقدم الخدمة الحجز ويصلك إشعار.',
    fr: "Réserver un ménage :\n\n1 Sur l'écran d'accueil, choisissez un prestataire (note, prix ou distance)\n2 Touchez « Réserver »\n3 Choisissez le service, les heures et la date\n4 Confirmez l'adresse et envoyez\n\nLe prestataire confirme et vous recevez une notification.",
    hi: 'सफ़ाई बुक करना:\n\n1 होम स्क्रीन पर सेवा प्रदाता चुनें (रेटिंग, कीमत या दूरी से)\n2 "अभी बुक करें" दबाएँ\n3 सेवा, घंटे और तारीख चुनें\n4 पते की पुष्टि करें और भेजें\n\nसेवा प्रदाता पुष्टि करेगा और आपको सूचना मिलेगी।',
    uk: 'Як замовити прибирання:\n\n1 На головному екрані оберіть виконавця (за рейтингом, ціною чи відстанню)\n2 Натисніть «Замовити»\n3 Оберіть послугу, години й дату\n4 Підтвердьте адресу й надішліть\n\nВиконавець підтвердить замовлення, і ви отримаєте сповіщення.',
  },
  // The website: the "when" card (components/WhenCard) and its row, as they read on
  // the screen. Its header had an "Urgent Cleaning" button until 22.12.2026.
  urgent: {
    en: 'Urgent cleaning:\n\nNeed it today or tomorrow? On the home screen, under "When do you need a cleaning?", choose today or tomorrow, a start time and how many hours. Then tap "Urgent cleaning: one request to all" and fill in the service, the hourly price you will pay and the address. Every available provider who serves your area gets the request — the first to take it arranges the details with you in the chat.\n\nFor a later day choose "Another date": the job is posted to all providers in your area.',
    ru: 'Срочная уборка:\n\nНужно сегодня или завтра? На главном экране в блоке «Когда нужна уборка?» выберите сегодня или завтра, время начала и сколько часов. Затем нажмите «Срочная уборка: один запрос всем» и укажите услугу, цену за час, которую вы заплатите, и адрес. Запрос получат все свободные исполнители, которые выезжают в ваш район — первый, кто примет, согласует детали с вами в чате.\n\nНа другой день выберите «Другая дата»: заказ будет опубликован для всех исполнителей рядом.',
    ar: 'تنظيف عاجل:\n\nتحتاجه اليوم أو غدًا؟ في الشاشة الرئيسية، في "متى تحتاج التنظيف؟"، اختر اليوم أو غدًا ووقت البدء وعدد الساعات. ثم اضغط "تنظيف عاجل: طلب واحد للجميع" واملأ الخدمة والسعر للساعة الذي ستدفعه والعنوان. يصل الطلب لكل مقدمي الخدمة المتاحين الذين يصلون إلى منطقتك — أول من يقبله يرتب التفاصيل معك في المحادثة.\n\nليوم لاحق اختر "تاريخ آخر": يُنشر العمل لجميع مقدمي الخدمة في منطقتك.',
    fr: "Ménage urgent :\n\nBesoin pour aujourd'hui ou demain ? Sur l'écran d'accueil, dans « Quand avez-vous besoin d’un ménage ? », choisissez aujourd'hui ou demain, l'heure de début et le nombre d'heures. Touchez ensuite « Ménage urgent : une demande à tous » et indiquez le service, le prix à l'heure que vous paierez et l'adresse. Tous les prestataires disponibles qui se déplacent dans votre secteur reçoivent la demande — le premier qui l'accepte règle les détails avec vous dans la discussion.\n\nPour un jour plus lointain, choisissez « Autre date » : la mission est publiée pour tous les prestataires du secteur.",
    hi: 'तत्काल सफ़ाई:\n\nआज या कल चाहिए? होम स्क्रीन पर "सफ़ाई कब चाहिए?" में आज या कल, शुरू का समय और कितने घंटे चुनें। फिर "तत्काल सफ़ाई: सबको एक अनुरोध" दबाएँ और सेवा, पता और प्रति घंटा कीमत भरें, जो आप चुकाएंगे। आपके इलाके तक आने वाले हर उपलब्ध प्रदाता को अनुरोध मिलता है — जो पहले लेता है, वह चैट में आपसे विवरण तय करता है।\n\nबाद के दिन के लिए "दूसरी तारीख" चुनें: काम आपके इलाके के सभी सेवा प्रदाताओं के लिए पोस्ट होता है।',
    uk: 'Термінове прибирання:\n\nПотрібно сьогодні чи завтра? На головному екрані в блоці «Коли потрібне прибирання?» оберіть сьогодні чи завтра, час початку й скільки годин. Потім натисніть «Термінове прибирання: один запит усім» і вкажіть послугу, ціну за годину, яку ви заплатите, та адресу. Запит отримають усі вільні виконавці, які виїжджають у ваш район — перший, хто прийме, узгодить деталі з вами в чаті.\n\nНа інший день оберіть «Інша дата»: роботу буде опубліковано для всіх виконавців поруч.',
  },
  // The app: the two header buttons became the "when" card (21.12.2026), and the
  // answer names it too. A text of its own since the app had the card first
  // (ctx.product); today both products say the same.
  urgentApp: {
    en: 'Urgent cleaning:\n\nNeed it today or tomorrow? On the home screen, under "When do you need a cleaning?", choose today or tomorrow, a start time and how many hours. Then tap "Urgent cleaning: one request to all" and fill in the service, the hourly price you will pay and the address. Every available provider who serves your area gets the request — the first to take it arranges the details with you in the chat.\n\nFor a later day choose "Another date": the job is posted to all providers in your area.',
    ru: 'Срочная уборка:\n\nНужно сегодня или завтра? На главном экране в блоке «Когда нужна уборка?» выберите сегодня или завтра, время начала и сколько часов. Затем нажмите «Срочная уборка: один запрос всем» и укажите услугу, цену за час, которую вы заплатите, и адрес. Запрос получат все свободные исполнители, которые выезжают в ваш район — первый, кто примет, согласует детали с вами в чате.\n\nНа другой день выберите «Другая дата»: заказ будет опубликован для всех исполнителей рядом.',
    ar: 'تنظيف عاجل:\n\nتحتاجه اليوم أو غدًا؟ في الشاشة الرئيسية، في "متى تحتاج التنظيف؟"، اختر اليوم أو غدًا ووقت البدء وعدد الساعات. ثم اضغط "تنظيف عاجل: طلب واحد للجميع" واملأ الخدمة والسعر للساعة الذي ستدفعه والعنوان. يصل الطلب لكل مقدمي الخدمة المتاحين الذين يصلون إلى منطقتك — أول من يقبله يرتب التفاصيل معك في المحادثة.\n\nليوم لاحق اختر "تاريخ آخر": يُنشر العمل لجميع مقدمي الخدمة في منطقتك.',
    fr: "Ménage urgent :\n\nBesoin pour aujourd'hui ou demain ? Sur l'écran d'accueil, dans « Quand avez-vous besoin d’un ménage ? », choisissez aujourd'hui ou demain, l'heure de début et le nombre d'heures. Touchez ensuite « Ménage urgent : une demande à tous » et indiquez le service, le prix à l'heure que vous paierez et l'adresse. Tous les prestataires disponibles qui se déplacent dans votre secteur reçoivent la demande — le premier qui l'accepte règle les détails avec vous dans la discussion.\n\nPour un jour plus lointain, choisissez « Autre date » : la mission est publiée pour tous les prestataires du secteur.",
    hi: 'तत्काल सफ़ाई:\n\nआज या कल चाहिए? होम स्क्रीन पर "सफ़ाई कब चाहिए?" में आज या कल, शुरू का समय और कितने घंटे चुनें। फिर "तत्काल सफ़ाई: सबको एक अनुरोध" दबाएँ और सेवा, पता और प्रति घंटा कीमत भरें, जो आप चुकाएंगे। आपके इलाके तक आने वाले हर उपलब्ध प्रदाता को अनुरोध मिलता है — जो पहले लेता है, वह चैट में आपसे विवरण तय करता है।\n\nबाद के दिन के लिए "दूसरी तारीख" चुनें: काम आपके इलाके के सभी सेवा प्रदाताओं के लिए पोस्ट होता है।',
    uk: 'Термінове прибирання:\n\nПотрібно сьогодні чи завтра? На головному екрані в блоці «Коли потрібне прибирання?» оберіть сьогодні чи завтра, час початку й скільки годин. Потім натисніть «Термінове прибирання: один запит усім» і вкажіть послугу, ціну за годину, яку ви заплатите, та адресу. Запит отримають усі вільні виконавці, які виїжджають у ваш район — перший, хто прийме, узгодить деталі з вами в чаті.\n\nНа інший день оберіть «Інша дата»: роботу буде опубліковано для всіх виконавців поруч.',
  },
  rating: {
    en: 'Ratings:\n\nWhen a cleaning ends you are asked to rate the provider (1–5 stars) and leave a few words. Ratings help other clients choose and keep the quality high.',
    ru: 'Оценки:\n\nПосле уборки вас попросят оценить исполнителя (1–5 звёзд) и оставить пару слов. Оценки помогают другим клиентам выбрать и поддерживают качество.',
    ar: 'التقييمات:\n\nعند انتهاء التنظيف يُطلب منك تقييم مقدم الخدمة (من 1 إلى 5 نجوم) وكتابة بضع كلمات. تساعد التقييمات العملاء الآخرين على الاختيار وتحافظ على الجودة.',
    fr: "Les notes :\n\nÀ la fin du ménage, on vous demande de noter le prestataire (1 à 5 étoiles) et de laisser quelques mots. Les notes aident les autres clients à choisir et maintiennent la qualité.",
    hi: 'रेटिंग:\n\nसफ़ाई पूरी होने पर आपसे सेवा प्रदाता को रेट करने (1–5 स्टार) और कुछ शब्द लिखने को कहा जाता है। रेटिंग से दूसरे ग्राहकों को चुनने में मदद मिलती है।',
    uk: 'Оцінки:\n\nПісля прибирання вас попросять оцінити виконавця (1–5 зірок) і залишити кілька слів. Оцінки допомагають іншим клієнтам обирати й тримають якість.',
  },
  deleteAccount: {
    en: 'Deleting your account:\n\nAt the bottom of your profile there is "Delete account". It deletes your profile, your personal details, your photos and your sign-in. If you have a booking that has not taken place yet, cancel it first.\n\nNeed help? cleantouchapp@gmail.com',
    ru: 'Удаление аккаунта:\n\nВнизу страницы профиля есть «Удалить аккаунт». Удаляются профиль, личные данные, фотографии и вход. Если у вас есть заказ, который ещё не состоялся, сначала отмените его.\n\nНужна помощь? cleantouchapp@gmail.com',
    ar: 'حذف حسابك:\n\nفي أسفل ملفك الشخصي يوجد "حذف الحساب". يُحذف ملفك وبياناتك الشخصية وصورك وتسجيل دخولك. إذا كان لديك حجز لم يتم بعد، فألغِه أولًا.\n\nتحتاج إلى مساعدة؟ cleantouchapp@gmail.com',
    fr: "Supprimer votre compte :\n\nEn bas de votre profil se trouve « Supprimer le compte ». Votre profil, vos données personnelles, vos photos et votre accès sont supprimés. Si vous avez une réservation qui n'a pas encore eu lieu, annulez-la d'abord.\n\nBesoin d'aide ? cleantouchapp@gmail.com",
    hi: 'अपना खाता हटाना:\n\nप्रोफ़ाइल के नीचे "खाता हटाएँ" है। इससे प्रोफ़ाइल, निजी जानकारी, फ़ोटो और लॉगिन हट जाते हैं। अगर कोई बुकिंग अभी बाकी है, तो पहले उसे रद्द करें।\n\nमदद चाहिए? cleantouchapp@gmail.com',
    uk: 'Видалення акаунта:\n\nУнизу сторінки профілю є «Видалити акаунт». Видаляються профіль, особисті дані, фотографії та вхід. Якщо у вас є замовлення, яке ще не відбулося, спершу скасуйте його.\n\nПотрібна допомога? cleantouchapp@gmail.com',
  },
  reschedule: {
    en: 'Changing the date:\n\n• A confirmed booking, a regular cleaning too — open it in your profile and tap "Change time". The other side approves, and until then nothing changes.\n• A job you posted on the board — tap "Edit listing" in your profile.\n• A booking not confirmed yet — cancel it and book again for the date you want.\n\nIf you cancel up to 24 hours before, you pay nothing.',
    ru: 'Перенос заказа:\n\n• Подтверждённый заказ, в том числе регулярная уборка — откройте его в профиле и нажмите «Изменить время». Другая сторона подтверждает, а до этого ничего не меняется.\n• Заказ, опубликованный на доске — в профиле нажмите «Редактировать объявление».\n• Ещё не подтверждённый заказ — отмените его и закажите снова на нужную дату.\n\nЕсли отменить не позднее чем за 24 часа, платить не нужно.',
    ar: 'تغيير الموعد:\n\n• حجز مؤكد، وكذلك التنظيف الدوري — افتحه في ملفك الشخصي واضغط "تغيير الموعد". يوافق الطرف الآخر، وحتى ذلك الحين لا يتغير شيء.\n• طلب نشرته على اللوحة — اضغط "تعديل الإعلان" في ملفك الشخصي.\n• حجز لم يتأكد بعد — ألغِه واحجز من جديد في التاريخ الذي تريده.\n\nإذا ألغيت قبل 24 ساعة على الأقل من الموعد، فلا تدفع شيئًا.',
    fr: "Changer la date :\n\n• Une réservation confirmée, même un ménage régulier — ouvrez-la dans votre profil et touchez « Changer l’horaire ». L'autre partie accepte ; d'ici là, rien ne change.\n• Une demande publiée sur le tableau — touchez « Modifier l'annonce » dans votre profil.\n• Une réservation pas encore confirmée — annulez-la et réservez de nouveau à la date voulue.\n\nSi vous annulez au moins 24 h avant, vous ne payez rien.",
    hi: 'तारीख़ बदलना:\n\n• पुष्टि हो चुकी बुकिंग, नियमित सफ़ाई भी — प्रोफ़ाइल में उसे खोलें और "समय बदलें" दबाएँ। दूसरा पक्ष मंज़ूरी देता है, तब तक कुछ नहीं बदलता।\n• बोर्ड पर पोस्ट किया काम — प्रोफ़ाइल में "विज्ञापन संपादित करें" दबाएँ।\n• जिस बुकिंग की पुष्टि अभी नहीं हुई — उसे रद्द करें और मनचाही तारीख़ पर दोबारा बुक करें।\n\n24 घंटे पहले तक रद्द करने पर आपको कुछ नहीं देना होता।',
    uk: 'Перенесення замовлення:\n\n• Підтверджене замовлення, зокрема регулярне прибирання — відкрийте його в профілі й натисніть «Змінити час». Інша сторона підтверджує, а до того нічого не змінюється.\n• Замовлення, опубліковане на дошці — у профілі натисніть «Редагувати оголошення».\n• Ще не підтверджене замовлення — скасуйте його й замовте знову на потрібну дату.\n\nЯкщо скасувати не пізніше ніж за 24 години, платити не потрібно.',
  },
  safety: {
    en: 'Something went wrong?\n\nFirst write to the other side in the chat, the same day if you can. A&M Clean is a platform where clients and providers find each other, and is not a party to the booking: damage, a complaint or a payment is settled directly between the two sides.\n\nTo tell us about a problem or a person, use "Report" in the menu. An account that broke the terms may be warned or blocked.\n\nTheft, violence or danger? Call the police first: 100.',
    ru: 'Что-то пошло не так?\n\nСначала напишите другой стороне в чате, по возможности в тот же день. A&M Clean — это платформа, где клиенты и исполнители находят друг друга, и она не является стороной заказа: вопросы об ущербе, претензиях и оплате стороны решают напрямую между собой.\n\nЧтобы сообщить нам о проблеме или человеке, нажмите «Жалоба» в меню. Аккаунт, нарушивший условия, может получить предупреждение или быть заблокирован.\n\nКража, насилие или опасность? Сначала звоните в полицию: 100.',
    ar: 'حدث خطأ ما؟\n\nاكتب أولًا إلى الطرف الآخر في المحادثة، في اليوم نفسه إن أمكن. A&M Clean منصة يجد فيها العملاء ومقدمو الخدمة بعضهم بعضًا، وليست طرفًا في الحجز: يُسوّى الضرر أو الشكوى أو الدفع مباشرة بين الطرفين.\n\nلإبلاغنا بمشكلة أو بشخص، استخدم "إبلاغ" في القائمة. الحساب الذي يخالف الشروط قد يتلقى تحذيرًا أو يُحظر.\n\nسرقة أو عنف أو خطر؟ اتصل أولًا بالشرطة: 100.',
    fr: "Un souci ?\n\nÉcrivez d'abord à l'autre partie dans la discussion, si possible le jour même. A&M Clean est une plateforme où clients et prestataires se rencontrent, et n'est pas partie à la réservation : un dommage, une réclamation ou un paiement se règle directement entre les deux.\n\nPour nous signaler un problème ou une personne, touchez « Signaler » dans le menu. Un compte qui a enfreint les conditions peut recevoir un avertissement ou être bloqué.\n\nVol, violence ou danger ? Appelez d'abord la police : 100.",
    hi: 'कुछ गलत हुआ?\n\nपहले चैट में दूसरे पक्ष को लिखें, हो सके तो उसी दिन। A&M Clean एक प्लेटफ़ॉर्म है जहाँ ग्राहक और सेवा प्रदाता एक-दूसरे को ढूँढते हैं, और वह बुकिंग का पक्ष नहीं है: नुकसान, शिकायत या भुगतान दोनों पक्षों के बीच सीधे सुलझाया जाता है।\n\nकिसी समस्या या व्यक्ति के बारे में हमें बताने के लिए मेनू में "रिपोर्ट" दबाएँ। शर्तें तोड़ने वाले खाते को चेतावनी मिल सकती है या उसे ब्लॉक किया जा सकता है।\n\nचोरी, हिंसा या खतरा? पहले पुलिस को 100 पर फ़ोन करें।',
    uk: 'Щось пішло не так?\n\nСпершу напишіть іншій стороні в чаті, за можливості того самого дня. A&M Clean — це платформа, де клієнти й виконавці знаходять одне одного, і вона не є стороною замовлення: питання шкоди, претензій та оплати сторони вирішують напряму між собою.\n\nЩоб повідомити нам про проблему чи людину, натисніть «Поскаржитися» в меню. Обліковий запис, який порушив умови, може отримати попередження або бути заблокований.\n\nКрадіжка, насильство чи небезпека? Спершу телефонуйте до поліції: 100.',
  },
  account: {
    en: 'Your account:\n\nForgot your password? On the sign-in screen tap "Forgot password" and we will e-mail you a reset link. Your name, phone and address can be changed in your profile under "Edit profile".',
    ru: 'Ваш аккаунт:\n\nЗабыли пароль? На экране входа нажмите «Забыли пароль?», и мы пришлём ссылку для сброса. Имя, телефон и адрес меняются в профиле — «Редактировать профиль».',
    ar: 'حسابك:\n\nنسيت كلمة المرور؟ في شاشة تسجيل الدخول اضغط "نسيت كلمة المرور" وسنرسل لك رابطًا لإعادة تعيينها. يمكن تغيير الاسم والهاتف والعنوان في ملفك الشخصي عبر "تعديل الملف الشخصي".',
    fr: "Votre compte :\n\nMot de passe oublié ? Sur l'écran de connexion, touchez « Mot de passe oublié » et nous vous enverrons un lien. Nom, téléphone et adresse se modifient dans votre profil, « Modifier le profil ».",
    hi: 'आपका खाता:\n\nपासवर्ड भूल गए? लॉगिन स्क्रीन पर "पासवर्ड भूल गए" दबाएँ, हम रीसेट लिंक ईमेल करेंगे। नाम, फ़ोन और पता प्रोफ़ाइल में "प्रोफ़ाइल संपादित करें" से बदलें।',
    uk: 'Ваш обліковий запис:\n\nЗабули пароль? На екрані входу натисніть «Забули пароль», і ми надішлемо посилання. Ім’я, телефон і адреса змінюються в профілі — «Редагувати профіль».',
  },
  included: {
    en: 'What\'s included:\n\nEach service lists what it covers — tap "Details" beside a service. Each provider says on their profile whether they bring their own products and equipment.',
    ru: 'Что входит:\n\nУ каждой услуги указано, что в неё входит — нажмите «Подробнее» рядом с услугой. Исполнитель в профиле указывает, приносит ли свои средства и инвентарь.',
    ar: 'ما الذي يشمله:\n\nلكل خدمة قائمة بما تشمله — اضغط "التفاصيل" بجانب الخدمة. يذكر كل مقدم خدمة في ملفه إن كان يحضر مواده ومعداته.',
    fr: "Ce qui est inclus :\n\nChaque service indique ce qu'il comprend — touchez « Détails » à côté du service. Chaque prestataire précise sur son profil s'il apporte ses produits et son matériel.",
    hi: 'क्या शामिल है:\n\nहर सेवा में बताया गया है कि उसमें क्या शामिल है — सेवा के पास "विवरण" दबाएँ। हर प्रदाता अपनी प्रोफ़ाइल में बताता है कि वह अपना सामान और उपकरण लाता है या नहीं।',
    uk: 'Що входить:\n\nДля кожної послуги вказано, що до неї входить — натисніть «Докладніше» біля послуги. Виконавець у профілі зазначає, чи приносить власні засоби й інвентар.',
  },
  join: {
    en: 'Joining as a service provider:\n\nLog out, tap "New Registration" and choose "Service provider". Fill in your services, prices, area and working hours — clients will find you, and the job board shows work near you.',
    ru: 'Как стать исполнителем:\n\nВыйдите из аккаунта, нажмите «Новая регистрация» и выберите «Исполнитель». Укажите услуги, цены, район и часы работы — клиенты найдут вас, а на доске появятся заказы рядом.',
    ar: 'التسجيل كمقدم خدمة:\n\nسجّل الخروج، اضغط "تسجيل جديد" واختر "مقدم خدمة". املأ خدماتك وأسعارك ومنطقتك وساعات عملك — سيجدك العملاء، وتعرض لوحة الأعمال الطلبات القريبة منك.',
    fr: "S'inscrire comme prestataire :\n\nDéconnectez-vous, touchez « Nouvelle inscription » et choisissez « Prestataire ». Indiquez vos services, tarifs, zone et horaires — les clients vous trouveront, et le tableau affiche les missions près de chez vous.",
    hi: 'सेवा प्रदाता के रूप में रजिस्टर करना:\n\nलॉगआउट करें, "नया रजिस्ट्रेशन" दबाएँ और "सेवा प्रदाता" चुनें। अपनी सेवाएँ, कीमतें, क्षेत्र और काम के घंटे भरें — ग्राहक आपको ढूँढेंगे और बोर्ड पर पास के काम दिखेंगे।',
    uk: 'Як стати виконавцем:\n\nВийдіть з облікового запису, натисніть «Реєстрація» й оберіть «Виконавець». Вкажіть послуги, ціни, район і години роботи — клієнти знайдуть вас, а на дошці з’являться замовлення поруч.',
  },
  language: {
    en: 'Language:\n\nOpen the menu and tap "Change language". The whole app — screens, messages and notifications — switches to it.',
    ru: 'Язык:\n\nОткройте меню и нажмите «Сменить язык». Всё приложение — экраны, сообщения и уведомления — переключится на него.',
    ar: 'اللغة:\n\nافتح القائمة واضغط "تغيير اللغة". يتحول التطبيق كله — الشاشات والرسائل والإشعارات — إليها.',
    fr: "La langue :\n\nOuvrez le menu et touchez « Changer de langue ». Toute l'application — écrans, messages et notifications — passe dans cette langue.",
    hi: 'भाषा:\n\nमेनू खोलें और "भाषा बदलें" दबाएँ। पूरा ऐप — स्क्रीन, संदेश और सूचनाएँ — उसी भाषा में हो जाएगा।',
    uk: 'Мова:\n\nВідкрийте меню і натисніть «Змінити мову». Увесь застосунок — екрани, повідомлення й сповіщення — перейде на неї.',
  },
  contact: {
    en: 'Contact us:\n\nI\'m opening an e-mail to our support team — write what happened and we will get back to you as soon as we can.',
    ru: 'Связаться с нами:\n\nОткрываю письмо в нашу поддержку — опишите, что произошло, и мы ответим как можно скорее.',
    ar: 'تواصل معنا:\n\nأفتح لك رسالة بريد إلى فريق الدعم — اكتب ما حدث وسنرد عليك بأسرع ما يمكن.',
    fr: "Nous contacter :\n\nJ'ouvre un e-mail à notre support — décrivez ce qui s'est passé et nous vous répondrons au plus vite.",
    hi: 'हमसे संपर्क करें:\n\nमैं हमारी सहायता टीम के लिए ईमेल खोल रहा हूँ — बताइए क्या हुआ, हम जल्द से जल्द जवाब देंगे।',
    uk: 'Зв’язатися з нами:\n\nВідкриваю лист до нашої підтримки — опишіть, що сталося, і ми відповімо якнайшвидше.',
  },
  fallback: {
    en: "I'm not sure I understood\nTry one of the options below, or contact us and a person will answer.",
    ru: 'Не уверен, что понял\nВыберите один из вариантов ниже или свяжитесь с нами — ответит человек.',
    ar: 'لست متأكدًا أنني فهمت\nجرّب أحد الخيارات أدناه، أو تواصل معنا وسيرد عليك شخص.',
    fr: "Je ne suis pas sûr d'avoir compris\nEssayez une des options ci-dessous, ou contactez-nous : une personne vous répondra.",
    hi: 'मुझे यकीन नहीं कि मैं समझ पाया\nनीचे दिए विकल्पों में से कोई चुनें, या हमसे संपर्क करें — कोई व्यक्ति जवाब देगा।',
    uk: 'Не впевнений, що зрозумів\nОберіть один із варіантів нижче або зв’яжіться з нами — відповість людина.',
  },
  menu: {
    en: 'What else can I help with?', ru: 'Чем ещё помочь?', ar: 'بماذا يمكنني المساعدة أيضًا؟', fr: 'En quoi puis-je encore vous aider ?', hi: 'और किसमें मदद करूँ?', uk: 'Чим іще допомогти?',
  },
  myBookingsNone: {
    en: 'You have no bookings yet.', ru: 'У вас пока нет заказов.', ar: 'لا توجد لديك حجوزات بعد.', fr: "Vous n'avez pas encore de réservations.", hi: 'अभी आपकी कोई बुकिंग नहीं है।', uk: 'У вас поки немає замовлень.',
  },
  myBookingsHead: {
    en: 'Your latest bookings:', ru: 'Ваши последние заказы:', ar: 'آخر حجوزاتك:', fr: 'Vos dernières réservations :', hi: 'आपकी हाल की बुकिंग:', uk: 'Ваші останні замовлення:',
  },
  myBookingsMore: {
    en: 'All of them are in your profile.', ru: 'Все заказы — в вашем профиле.', ar: 'جميعها في ملفك الشخصي.', fr: 'Toutes sont dans votre profil.', hi: 'सभी आपकी प्रोफ़ाइल में हैं।', uk: 'Усі замовлення — у вашому профілі.',
  },
  // ── the cleaner's side ──
  jobsNone: {
    en: 'You have no upcoming jobs right now.\n\nMake sure your availability is up to date, and check the job board on the home screen — clients post work there.',
    ru: 'Сейчас у вас нет предстоящих работ.\n\nПроверьте, что доступность актуальна, и загляните на доску на главном экране — клиенты публикуют там заказы.',
    ar: 'لا توجد لديك أعمال قادمة الآن.\n\nتأكد من تحديث أوقات توفرك، وتفقد لوحة الأعمال في الشاشة الرئيسية — ينشر العملاء الطلبات هناك.',
    fr: "Vous n'avez pas de mission à venir pour le moment.\n\nVérifiez que vos disponibilités sont à jour et consultez le tableau sur l'écran d'accueil — les clients y publient des demandes.",
    hi: 'अभी आपका कोई आगामी काम नहीं है।\n\nअपनी उपलब्धता अपडेट रखें और होम स्क्रीन पर बोर्ड देखें — ग्राहक वहाँ काम पोस्ट करते हैं।',
    uk: 'Зараз у вас немає майбутніх робіт.\n\nПереконайтеся, що доступність актуальна, і перегляньте дошку на головному екрані — клієнти публікують там замовлення.',
  },
  jobsHead: {
    en: 'You have {n} upcoming job(s). Next:', ru: 'Предстоящих работ: {n}. Ближайшая:', ar: 'لديك {n} من الأعمال القادمة. الأقرب:', fr: 'Vous avez {n} mission(s) à venir. La prochaine :', hi: 'आपके {n} आगामी काम हैं। अगला:', uk: 'Майбутніх робіт: {n}. Найближча:',
  },
  earnings: {
    en: 'Your earnings:\n\nThis month: ₪{month} ({monthJobs} job(s))\nIn total: ₪{total} ({jobs} job(s))\n\nA&M Clean takes no commission — 100% of what the client pays goes to you.',
    ru: 'Ваш заработок:\n\nВ этом месяце: ₪{month} (работ: {monthJobs})\nВсего: ₪{total} (работ: {jobs})\n\nA&M Clean не берёт комиссию — 100% оплаты клиента получаете вы.',
    ar: 'أرباحك:\n\nهذا الشهر: ₪{month} ({monthJobs} من الأعمال)\nالإجمالي: ₪{total} ({jobs} من الأعمال)\n\nلا تأخذ A&M Clean أي عمولة — 100% مما يدفعه العميل يذهب إليك.',
    fr: "Vos gains :\n\nCe mois-ci : ₪{month} ({monthJobs} mission(s))\nAu total : ₪{total} ({jobs} mission(s))\n\nA&M Clean ne prend aucune commission — 100 % de ce que paie le client vous revient.",
    hi: 'आपकी कमाई:\n\nइस महीने: ₪{month} ({monthJobs} काम)\nकुल: ₪{total} ({jobs} काम)\n\nA&M Clean कोई कमीशन नहीं लेता — ग्राहक जो देता है उसका 100% आपको मिलता है।',
    uk: 'Ваш заробіток:\n\nЦього місяця: ₪{month} (робіт: {monthJobs})\nУсього: ₪{total} (робіт: {jobs})\n\nA&M Clean не бере комісії — 100% оплати клієнта отримуєте ви.',
  },
  gettingPaid: {
    en: 'Getting paid:\n\nCash — the client pays you at the end of the cleaning\nBit — an instant transfer to your phone\nPayBox — the client pays through PayBox\nBank transfer — straight to your account\n\nWhen the job ends you can send the client a payment request from the booking card.',
    ru: 'Как вы получаете оплату:\n\nНаличные — клиент платит в конце уборки\nBit — мгновенный перевод на ваш телефон\nPayBox — клиент платит через PayBox\nБанковский перевод — прямо на ваш счёт\n\nПосле работы можно отправить клиенту запрос на оплату с карточки заказа.',
    ar: 'استلام أجرك:\n\nنقدًا — يدفع لك العميل في نهاية التنظيف\nBit — تحويل فوري إلى هاتفك\nPayBox — يدفع العميل عبر PayBox\nتحويل بنكي — مباشرة إلى حسابك\n\nعند انتهاء العمل يمكنك إرسال طلب دفع للعميل من بطاقة الحجز.',
    fr: "Être payé(e) :\n\nEspèces — le client vous paie à la fin du ménage\nBit — un virement instantané sur votre téléphone\nPayBox — le client paie via PayBox\nVirement — directement sur votre compte\n\nÀ la fin de la mission, vous pouvez envoyer une demande de paiement depuis la fiche de réservation.",
    hi: 'भुगतान पाना:\n\nनकद — सफ़ाई के अंत में ग्राहक आपको देता है\nBit — आपके फ़ोन पर तुरंत ट्रांसफ़र\nPayBox — ग्राहक PayBox से भुगतान करता है\nबैंक ट्रांसफ़र — सीधे आपके खाते में\n\nकाम खत्म होने पर बुकिंग कार्ड से ग्राहक को भुगतान अनुरोध भेज सकते हैं।',
    uk: 'Як ви отримуєте оплату:\n\nГотівка — клієнт платить після прибирання\nBit — миттєвий переказ на ваш телефон\nPayBox — клієнт платить через PayBox\nБанківський переказ — прямо на ваш рахунок\n\nПісля роботи можна надіслати клієнту запит на оплату з картки замовлення.',
  },
  commission: {
    en: 'No commission: A&M Clean takes 0% — 100% of what the client pays goes to you.',
    ru: 'Без комиссии: A&M Clean берёт 0% — 100% оплаты клиента получаете вы.',
    ar: 'بلا عمولة: تأخذ A&M Clean 0% — 100% مما يدفعه العميل يذهب إليك.',
    fr: "Aucune commission : A&M Clean prend 0 % — 100 % de ce que paie le client vous revient.",
    hi: 'कोई कमीशन नहीं: A&M Clean 0% लेता है — ग्राहक जो देता है उसका 100% आपको मिलता है।',
    uk: 'Без комісії: A&M Clean бере 0% — 100% оплати клієнта отримуєте ви.',
  },
  availability: {
    en: 'Your availability:\n\nIn your profile set the days and hours you work — clients see whether you are available, and urgent requests reach you only within those hours. Taking you to your profile…',
    ru: 'Ваша доступность:\n\nВ профиле укажите рабочие дни и часы — клиенты видят, свободны ли вы, а срочные запросы приходят только в эти часы. Перехожу в профиль…',
    ar: 'أوقات توفرك:\n\nفي ملفك الشخصي حدد أيام وساعات عملك — يرى العملاء إن كنت متاحًا، وتصلك الطلبات العاجلة ضمن هذه الساعات فقط. أنقلك إلى ملفك…',
    fr: "Vos disponibilités :\n\nDans votre profil, indiquez vos jours et heures de travail — les clients voient si vous êtes disponible, et les demandes urgentes ne vous parviennent que pendant ces heures. Je vous emmène à votre profil…",
    hi: 'आपकी उपलब्धता:\n\nप्रोफ़ाइल में काम के दिन और घंटे सेट करें — ग्राहक देखते हैं कि आप उपलब्ध हैं या नहीं, और तत्काल अनुरोध केवल उन्हीं घंटों में आते हैं। आपको प्रोफ़ाइल पर ले जा रहा हूँ…',
    uk: 'Ваша доступність:\n\nУ профілі вкажіть робочі дні й години — клієнти бачать, чи ви вільні, а термінові запити приходять лише в ці години. Переходжу до профілю…',
  },
  listOrder: {
    en: 'The order of the list changes at every visit, and is equal for everyone. Clients first see who reaches them, so check your town and your travel distance, keep "Availability status" on and set your working hours.',
    ru: 'Порядок списка меняется при каждом входе и одинаков для всех. Клиенты сначала видят тех, кто к ним приезжает, поэтому проверьте город и расстояние выезда, держите «Статус доступности» включённым и укажите часы работы.',
    ar: 'يتغير ترتيب القائمة عند كل دخول، وهو متساوٍ للجميع. يرى العملاء أولًا من يصل إليهم، لذا تحقق من مدينتك ومسافة الوصول، وأبقِ «حالة التوفر» مفعّلة وحدد ساعات عملك.',
    fr: "L'ordre de la liste change à chaque visite, à égalité pour tous. Les clients voient d'abord ceux qui se déplacent jusqu'à eux : vérifiez votre ville et votre distance de déplacement, laissez « Statut de disponibilité » activé et indiquez vos heures de travail.",
    hi: 'सूची का क्रम हर बार आने पर बदलता है और सबके लिए बराबर है। ग्राहक पहले उन्हें देखते हैं जो उन तक पहुँचते हैं, इसलिए अपना शहर और पहुँचने की दूरी जाँचें, "उपलब्धता स्थिति" चालू रखें और काम के घंटे सेट करें।',
    uk: 'Порядок списку змінюється при кожному вході й однаковий для всіх. Клієнти спершу бачать тих, хто до них приїжджає, тому перевірте місто й відстань виїзду, тримайте «Статус доступності» увімкненим і вкажіть години роботи.',
  },
  getJobs: {
    en: 'More jobs:\n\n• Keep your availability and service area up to date\n• Add a photo and a short bio — clients choose people they can see\n• Check the job board on the home screen and take jobs near you\n• Keep alerts on: urgent requests go to the first to answer\n• Good ratings help clients choose you',
    ru: 'Больше заказов:\n\n• Держите доступность и район работы актуальными\n• Добавьте фото и короткое описание — клиенты выбирают тех, кого видят\n• Смотрите доску на главном экране и берите заказы рядом\n• Не отключайте уведомления: срочные запросы достаются первому\n• Хорошие оценки помогают клиентам выбрать вас',
    ar: 'أعمال أكثر:\n\n• حدّث أوقات توفرك ومنطقة عملك باستمرار\n• أضف صورة ونبذة قصيرة — يختار العملاء من يرونه\n• تفقد لوحة الأعمال في الشاشة الرئيسية وخذ الطلبات القريبة\n• أبقِ الإشعارات مفعّلة: الطلبات العاجلة لأول من يرد\n• التقييمات الجيدة تساعد العملاء على اختيارك',
    fr: "Plus de missions :\n\n• Gardez vos disponibilités et votre zone à jour\n• Ajoutez une photo et une courte présentation — les clients choisissent plus facilement un prestataire dont ils voient la photo\n• Consultez le tableau sur l'écran d'accueil et prenez les missions proches\n• Laissez les notifications activées : les demandes urgentes vont au premier qui répond\n• De bonnes notes aident les clients à vous choisir",
    hi: 'ज़्यादा काम:\n\n• अपनी उपलब्धता और कार्य क्षेत्र अपडेट रखें\n• फ़ोटो और छोटा परिचय जोड़ें — ग्राहक उन्हें चुनते हैं जिन्हें देख सकें\n• होम स्क्रीन पर बोर्ड देखें और पास के काम लें\n• सूचनाएँ चालू रखें: तत्काल अनुरोध पहले जवाब देने वाले को मिलते हैं\n• अच्छी रेटिंग से ग्राहक आपको चुनते हैं',
    uk: 'Більше замовлень:\n\n• Тримайте доступність і район роботи актуальними\n• Додайте фото й короткий опис — клієнти обирають тих, кого бачать\n• Переглядайте дошку на головному екрані й беріть замовлення поруч\n• Не вимикайте сповіщення: термінові запити дістаються першому\n• Добрі оцінки допомагають клієнтам обрати вас',
  },
  rescheduleJob: {
    en: 'Changing the date:\n\n• A confirmed job, a regular cleaning too — open it in your profile and tap "Change time". The client approves, and until then nothing changes.\n• A request you have not approved yet — open it in your profile and tap "Offer another time". If the client approves, the booking is confirmed at the new time.',
    ru: 'Перенос заказа:\n\n• Подтверждённый заказ, в том числе регулярная уборка — откройте его в профиле и нажмите «Изменить время». Клиент подтверждает, а до этого ничего не меняется.\n• Запрос, который вы ещё не подтвердили — откройте его в профиле и нажмите «Предложить другое время». Если клиент согласится, заказ будет подтверждён на новое время.',
    ar: 'تغيير الموعد:\n\n• عمل مؤكد، وكذلك التنظيف الدوري — افتحه في ملفك الشخصي واضغط "تغيير الموعد". يوافق العميل، وحتى ذلك الحين لا يتغير شيء.\n• طلب لم توافق عليه بعد — افتحه في ملفك الشخصي واضغط "اقتراح موعد آخر". إذا وافق العميل، يتأكد الحجز في الموعد الجديد.',
    fr: "Changer la date :\n\n• Une mission confirmée, même un ménage régulier — ouvrez-la dans votre profil et touchez « Changer l’horaire ». Le client accepte ; d'ici là, rien ne change.\n• Une demande que vous n'avez pas encore acceptée — ouvrez-la dans votre profil et touchez « Proposer un autre horaire ». Si le client accepte, la réservation est confirmée au nouvel horaire.",
    hi: 'तारीख़ बदलना:\n\n• पुष्टि हो चुका काम, नियमित सफ़ाई भी — प्रोफ़ाइल में उसे खोलें और "समय बदलें" दबाएँ। ग्राहक मंज़ूरी देता है, तब तक कुछ नहीं बदलता।\n• जिस अनुरोध को आपने अभी मंज़ूर नहीं किया — प्रोफ़ाइल में उसे खोलें और "दूसरा समय सुझाएँ" दबाएँ। ग्राहक मंज़ूरी दे, तो बुकिंग नए समय पर पक्की हो जाती है।',
    uk: 'Перенесення замовлення:\n\n• Підтверджене замовлення, зокрема регулярне прибирання — відкрийте його в профілі й натисніть «Змінити час». Клієнт підтверджує, а до того нічого не змінюється.\n• Запит, який ви ще не підтвердили — відкрийте його в профілі й натисніть «Запропонувати інший час». Якщо клієнт погодиться, замовлення буде підтверджено на новий час.',
  },
  cancelJob: {
    en: "Can't make it to a job?\n\nOpen the booking in your profile and cancel it as early as you can — a job the client posted goes back to the board for another provider. Please write to the client in the chat too. If the client paid in advance, return the full amount.",
    ru: 'Не получается прийти?\n\nОткройте заказ в профиле и отмените его как можно раньше — заказ, опубликованный клиентом, вернётся на доску для другого исполнителя. Напишите клиенту в чате. Если клиент заплатил заранее, верните ему всю сумму.',
    ar: 'لا تستطيع الحضور؟\n\nافتح الحجز في ملفك الشخصي وألغِه بأسرع ما يمكن — الطلب الذي نشره العميل يعود إلى اللوحة لمقدم خدمة آخر. يرجى إبلاغ العميل في المحادثة أيضًا. إذا دفع العميل مسبقًا، فأعد إليه المبلغ كاملًا.',
    fr: "Vous ne pouvez pas venir ?\n\nOuvrez la réservation dans votre profil et annulez-la au plus tôt — une demande publiée par le client retourne sur le tableau pour un autre prestataire. Prévenez aussi le client dans la discussion. Si le client a payé d'avance, rendez-lui la totalité.",
    hi: 'काम पर नहीं आ सकते?\n\nप्रोफ़ाइल में बुकिंग खोलें और जितना जल्दी हो सके रद्द करें — ग्राहक का पोस्ट किया काम दूसरे प्रदाता के लिए बोर्ड पर लौट जाता है। कृपया चैट में ग्राहक को भी बताएँ। अगर ग्राहक ने पहले से भुगतान किया है, तो पूरी राशि लौटाएँ।',
    uk: 'Не виходить прийти?\n\nВідкрийте замовлення в профілі й скасуйте якомога раніше — замовлення, опубліковане клієнтом, повернеться на дошку для іншого виконавця. Напишіть клієнту в чаті. Якщо клієнт заплатив наперед, поверніть йому всю суму.',
  },
  // Who employs whom and who pays what, to both roles: the line under a regular
  // cleaning (serEmployer) and what A&M Clean does not do. Nothing here is a clause.
  invoices: {
    en: 'Taxes, National Insurance and invoices:\n\nA&M Clean does not employ the service providers, and does not calculate, deduct or pay taxes or National Insurance for the parties. Each party is responsible for its own obligations to National Insurance (Bituach Leumi) and the tax authorities, including reports, receipts and invoices.\n\nA regular cleaning may make the client an employer. The client may then have to register with the National Insurance Institute and pay contributions. Check before you start, on the website of the Institute (www.btl.gov.il) or with an accountant.\n\nThe payment goes directly from the client to the provider, with no commission.',
    ru: 'Налоги, национальное страхование и счета:\n\nA&M Clean не нанимает исполнителей и не рассчитывает, не удерживает и не платит за стороны налоги и взносы национального страхования. Каждая сторона отвечает за свои обязанности перед Институтом национального страхования (Битуах Леуми) и налоговыми органами, включая отчётность, квитанции и счета.\n\nРегулярная уборка может сделать клиента работодателем. Тогда клиент может быть обязан зарегистрироваться в Институте национального страхования и платить взносы. Проверьте это до начала работы — на сайте Института (www.btl.gov.il) или у бухгалтера.\n\nОплата идёт напрямую от клиента исполнителю, без комиссии.',
    ar: 'الضرائب والتأمين الوطني والفواتير:\n\nلا تشغّل A&M Clean مقدمي الخدمة، ولا تحسب الضرائب ورسوم التأمين الوطني ولا تقتطعها ولا تدفعها نيابة عن الطرفين. كل طرف مسؤول عن التزاماته تجاه مؤسسة التأمين الوطني (بيتواح لئومي) وسلطات الضرائب، بما في ذلك الإقرارات والإيصالات والفواتير.\n\nالتنظيف الدوري قد يجعل العميل صاحب عمل. عندها قد يكون على العميل التسجيل لدى مؤسسة التأمين الوطني ودفع رسوم التأمين. تحقق قبل البدء، في موقع المؤسسة (www.btl.gov.il) أو لدى مدقق حسابات.\n\nينتقل الدفع مباشرة من العميل إلى مقدم الخدمة، دون عمولة.',
    fr: "Impôts, assurance nationale et factures :\n\nA&M Clean n'emploie pas les prestataires, et ne calcule pas, ne retient pas et ne paie pas les impôts ou l'assurance nationale à la place des parties. Chaque partie est responsable de ses obligations envers l'assurance nationale (Bituah Leumi) et l'administration fiscale, y compris les déclarations, les reçus et les factures.\n\nUn ménage régulier peut faire du client un employeur. Le client peut alors devoir s'inscrire auprès de l'Institut national d'assurance et payer des cotisations. Vérifiez avant de commencer, sur le site de l'Institut (www.btl.gov.il) ou auprès d'un comptable.\n\nLe paiement va directement du client au prestataire, sans commission.",
    hi: 'टैक्स, राष्ट्रीय बीमा और इनवॉइस:\n\nA&M Clean सेवा प्रदाताओं का नियोक्ता नहीं है, और पक्षों की ओर से टैक्स या राष्ट्रीय बीमा की गणना, कटौती या भुगतान नहीं करता। राष्ट्रीय बीमा (बितुआख़ लेउमी) और कर विभाग के प्रति अपने दायित्वों के लिए हर पक्ष स्वयं ज़िम्मेदार है, रिपोर्ट, रसीदों और बिल (इनवॉइस) सहित।\n\nनियमित सफ़ाई ग्राहक को नियोक्ता बना सकती है। तब ग्राहक को राष्ट्रीय बीमा संस्थान में पंजीकरण कराना और अंशदान देना पड़ सकता है। शुरू करने से पहले संस्थान की वेबसाइट (www.btl.gov.il) पर या अकाउंटेंट से जाँच लें।\n\nभुगतान सीधे ग्राहक से सेवा प्रदाता को जाता है, बिना कमीशन।',
    uk: 'Податки, національне страхування та рахунки:\n\nA&M Clean не є роботодавцем виконавців і не розраховує, не утримує й не сплачує за сторони податки та внески національного страхування. Кожна сторона відповідає за свої обов’язки перед Інститутом національного страхування (Бітуах Леумі) та податковими органами, зокрема за звітність, квитанції та рахунки.\n\nРегулярне прибирання може зробити клієнта роботодавцем. Тоді клієнт може бути зобов’язаний зареєструватися в Інституті національного страхування та сплачувати внески. Перевірте це до початку роботи — на сайті Інституту (www.btl.gov.il) або в бухгалтера.\n\nОплата йде напряму від клієнта виконавцю, без комісії.',
  },
  ratingCleaner: {
    en: 'Ratings:\n\nClients rate you (1–5 stars) after each job. Clients see your rating on your card. Arriving on time, keeping in touch in the chat and finishing what was agreed are what clients mention most.',
    ru: 'Оценки:\n\nКлиенты оценивают вас (1–5 звёзд) после каждой работы. Клиенты видят ваш рейтинг в вашей карточке. Чаще всего клиенты отмечают пунктуальность, связь в чате и выполнение договорённостей.',
    ar: 'التقييمات:\n\nيقيّمك العملاء (من 1 إلى 5 نجوم) بعد كل عمل. يرى العملاء تقييمك في بطاقتك. أكثر ما يذكره العملاء: الالتزام بالموعد، والتواصل في المحادثة، وإنجاز ما تم الاتفاق عليه.',
    fr: "Les notes :\n\nLes clients vous notent (1 à 5 étoiles) après chaque mission. Les clients voient votre note sur votre fiche. La ponctualité, le contact dans la discussion et le respect de ce qui était convenu sont ce que les clients citent le plus.",
    hi: 'रेटिंग:\n\nहर काम के बाद ग्राहक आपको रेट करते हैं (1–5 स्टार)। ग्राहक आपकी रेटिंग आपके कार्ड पर देखते हैं। समय पर पहुँचना, चैट में संपर्क रखना और तय काम पूरा करना — ग्राहक सबसे ज़्यादा इन्हीं का ज़िक्र करते हैं।',
    uk: 'Оцінки:\n\nКлієнти оцінюють вас (1–5 зірок) після кожної роботи. Клієнти бачать ваш рейтинг у вашій картці. Найчастіше клієнти відзначають пунктуальність, зв’язок у чаті й виконання домовленостей.',
  },
};

// ── Helpers ───────────────────────────────────────────────────────────────────

function fill(s: string, vars: Record<string, string | number> = {}): string {
  let out = s;
  for (const [k, v] of Object.entries(vars)) out = out.split(`{${k}}`).join(String(v));
  return out;
}
/** With no name, the greeting without one: "Hi !" and "Здравствуйте, !" stood there for every visitor (24.12.2026). */
const t = (key: string, lang: BotLang, vars?: Record<string, string | number>) =>
  fill(vars?.name === '' ? A[key][lang].replace(/,?(?: يا)? \{name\}/, '') : A[key][lang], vars);
const q = (lang: BotLang, ...keys: string[]) => keys.map((k) => QR[k][lang]);

function norm(s: string): string {
  return ` ${String(s || '').toLowerCase().replace(/[?!.,;:؟،"«»()]/g, ' ').replace(/\s+/g, ' ').trim()} `;
}

/** The quick reply the text is, if it is one — in any language. */
function quickTopic(input: string): string | null {
  const s = String(input || '').trim().toLowerCase();
  for (const [key, labels] of Object.entries(QR)) {
    if (Object.values(labels).some((l) => l.toLowerCase() === s)) return key;
  }
  return null;
}

function topicOf(msg: string, lang: BotLang, order: string[]): string | null {
  for (const topic of order) {
    const words = KW[topic];
    if (!words) continue;
    // The chosen language first, then English (people mix it in).
    const list = [...words[lang], ...(lang === 'en' ? [] : words.en)];
    if (list.some((w) => msg.includes(w.toLowerCase()))) return topic;
  }
  return null;
}

const dateOf = (b: any) => String(b?.bookingDate || b?.date || '');
/** The day as a person writes it, "20/12/2026" — it was read out as stored, "2026-12-20". */
export const botDate = (b: any) => dateOf(b).replace(/^(\d{4})-(\d{2})-(\d{2})$/, '$3/$2/$1') || '—';
const whenOf = (b: any) => `${botDate(b)}${b?.startTime ? ` · ${b.startTime}` : ''}`;
const statusOf = (b: any, lang: BotLang, provider = false) =>
  (provider ? STATUS_PROVIDER[b?.status]?.[lang] : undefined) ?? STATUS[b?.status]?.[lang] ?? String(b?.status ?? '');
const LIVE = ['pending', 'confirmed', 'onway', 'active'];

/**
 * The booking the assistant means by "your booking" — in every language (the
 * Hebrew assistant too) and in both products: the one coming up next, not
 * the one created last. Picking the newest-created live booking answered with a
 * request from yesterday nobody had taken, over a confirmed cleaning tomorrow.
 *
 * Live only, and not behind us: a day already gone is history, and a request
 * nobody answered by its hour is over, not waiting (lib/bookingSlot). A job
 * already under way comes first; then the nearest by day and hour.
 */
export function pickRelevantBooking<B extends { status?: string; bookingDate?: string; date?: string; startTime?: string }>(
  bookings: B[] | null | undefined,
  now: Date = israelNow(),
): B | null {
  const pad = (n: number) => String(n).padStart(2, '0');
  const today = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
  const clock = `${pad(now.getHours())}:${pad(now.getMinutes())}`;
  const hhmm = (b: B) => String(b.startTime || '').padStart(5, '0');
  const ahead = (bookings || []).filter((b) => {
    if (!b || !LIVE.includes(String(b.status))) return false;
    const day = dateOf(b);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(day)) return true;
    if (day < today) return false;
    if (b.status === 'pending' && day === today && b.startTime && hhmm(b) <= clock) return false;
    return true;
  });
  const going = (b: B) => (b.status === 'active' || b.status === 'onway' ? 0 : 1);
  const at = (b: B) => `${/^\d{4}-\d{2}-\d{2}$/.test(dateOf(b)) ? dateOf(b) : '9999-12-31'} ${b.startTime ? hhmm(b) : '99:99'}`;
  ahead.sort((a, b) => going(a) - going(b) || at(a).localeCompare(at(b)));
  return ahead[0] ?? null;
}

// ── Entry points ──────────────────────────────────────────────────────────────

/**
 * The same question in Hebrew: the words that ask it, and the answer, for the two
 * Hebrew assistants. "ביטוח לאומי" got the answer about damage and insurance there.
 */
export const DUES_HE = {
  words: [
    'ביטוח לאומי', 'ביטוח הלאומי', 'מעסיק', 'להעסיק', 'העסקה', 'מועסק', 'יחסי עובד', 'הפרשות', 'פנסיה', 'פיצויי פיטורים',
    // Not the bare "מס": it is "number" too ("מס' הזמנה").
    'חשבונית', 'חשבוניות', 'קבלות', 'מסים', 'מיסים', 'מס הכנסה', 'לשלם מס', 'משלם מס', 'ניכוי מס', 'מעמ', 'עוסק פטור', 'עוסק מורשה', 'תיק עוסק', 'רשות המסים', 'רשות המיסים',
  ],
  text: 'מסים, ביטוח לאומי וחשבוניות:\n\nA&M Clean אינה מעסיקה את נותני השירות, ואינה מחשבת, מנכה או משלמת מסים וביטוח לאומי במקום הצדדים. כל צד אחראי לחובות שלו מול הביטוח הלאומי ורשויות המס, גם לדיווחים, לקבלות ולחשבוניות.\n\nניקיון קבוע עשוי להפוך את הלקוח למעסיק. אז ייתכן שהלקוח חייב להירשם בביטוח הלאומי ולשלם דמי ביטוח. כדאי לבדוק לפני שמתחילים, באתר הביטוח הלאומי (www.btl.gov.il) או אצל רואה חשבון.\n\nהתשלום עובר ישירות מהלקוח לנותן השירות, בלי עמלה.',
};

/**
 * Money, cancelling, a complaint and a provider who did not come, in Hebrew, for the
 * two Hebrew assistants (24.12.2026). They spoke as a cleaning company that holds the money:
 * "full refund / no refund", "we will handle this immediately". Nothing passes
 * through us: what stands here is what the two sides owe each other by the terms
 * (section 6), and the button a person can press.
 */
const NOT_THROUGH_US = 'הכסף לא עובר דרך A&M Clean. לפי התקנון:';
const EARLY = '• הלקוח ביטל עד 24 שעות לפני המועד — לא משלם, ומה ששילם מראש מוחזר לו במלואו';
const LATE = '• הלקוח ביטל מאוחר יותר, או לא היה במקום בלי להודיע — מה ששולם מראש לא מוחזר';
const HIS = '• נותן השירות ביטל או לא הגיע — הלקוח לא משלם, ומה ששילם מראש מוחזר לו במלואו';
const WHO_OWES = `${NOT_THROUGH_US}\n${EARLY}\n${LATE}\n${HIS}\n\nאת הכסף מחזיר נותן השירות, ומתאמים את זה איתו בהודעות. הזכויות לפי חוק הגנת הצרכן נשמרות.`;
export const MONEY_HE = {
  refund: `החזר כספי:\n\n${WHO_OWES}`,
  cancel: (b: any) => `ביטול הזמנה:\n\nבפרופיל, בהזמנה עם ${b?.cleanerName || 'נותן השירות'} ב-${botDate(b)}, לוחצים "בטל הזמנה".\n\n${WHO_OWES}`,
  clientCancelled: `לקוח ביטל הזמנה:\n\n${NOT_THROUGH_US}\n${EARLY}\n${LATE}\n\nמסדרים את זה ישירות מול הלקוח, בהודעות.`,
  noShow: 'נותן השירות לא הגיע?\n\n1 כותבים לו: בפרופיל, בהזמנה, לוחצים "צ\'אט"\n2 לא מגיע? באותו מקום לוחצים "בטל הזמנה". אם שעת הסיום כבר עברה, במסך הבית לוחצים "הניקיון לא התקיים?"\n3 צריך מישהו אחר להיום או למחר? במסך הבית, בכרטיס "מתי צריך ניקיון?", בוחרים שעה ולוחצים "ניקיון דחוף: בקשה אחת לכולם"\n\nמי שלא הגיע לא מקבל תשלום, ומה ששולם לו מראש הוא מחזיר במלואו. הכסף לא עובר דרך A&M Clean.\n\nאפשר לדווח לנו עליו: "דיווח" בתפריט.',
  trouble: 'מצטערים לשמוע!\n\nקודם כותבים לצד השני בצ\'אט, עדיף עוד באותו יום. A&M Clean אינה צד להזמנה: נזק, תלונה ותשלום מסדרים ישירות ביניכם.\n\nכדי לספר לנו על בעיה או על אדם לוחצים "דיווח" בתפריט. חשבון שהפר את התקנון עלול לקבל אזהרה או להיחסם.\n\nגניבה, אלימות או סכנה? מתקשרים קודם למשטרה: 100.',
  price: 'מחירי השירות:\n\nבהזמנה ישירה כל נותן שירות קובע את המחיר שלו לשעה, ורואים אותו בכרטיס שלו במסך הראשי.\nבלוח העבודות ובבקשה דחופה הלקוח מציע את המחיר, ונותן השירות מחליט אם לקבל אותו.\n\n₪0 דמי שירות — משלמים רק לנותן השירות, ישירות.',
  pay: 'שיטות תשלום מקובלות:\n\nמזומן — בסיום העבודה\nBit — העברה מיידית\nPayBox — תשלום מהיר באפליקציית PayBox\nהעברה בנקאית — לחשבון נותן השירות\n\nמשלמים ישירות לנותן השירות, לא דרך A&M Clean. את שיטת התשלום בוחרים בהזמנה.',
};

/**
 * Theft, violence, danger, in Hebrew: `MONEY_HE.trouble`, where the police stands, to both
 * roles and before anything else, as `danger` is in the six languages. A provider who wrote
 * "אלימות" was told "I didn't understand", and so was a client who wrote "המנקה גנבה לי".
 */
export const DANGER_HE = ['גניבה', 'גנב', 'גנבה', 'גנבו', 'נגנב', 'אלימות', 'אלים', 'הטרדה', 'הטריד', 'מטריד', 'סכנה'];

export function isBotLang(lang: string): lang is BotLang {
  return (BOT_LANGS as string[]).includes(lang);
}

export function botWelcomeI18n(ctx: I18nBotCtx, lang: BotLang): I18nBotResp {
  return settle(welcomeFor(ctx, lang), lang);
}

function welcomeFor(ctx: I18nBotCtx, lang: BotLang): I18nBotResp {
  const name = ctx.userName || '';
  if (ctx.role === 'cleaner' || ctx.role === 'admin') {
    return { text: t('welcomeCleaner', lang, { name }), quickReplies: q(lang, 'myBookings', 'earnings', 'gettingPaid', 'availability', 'contact') };
  }
  return { text: t('welcomeClient', lang, { name }), quickReplies: q(lang, 'status', 'cancel', 'price', 'provider', 'urgent', 'contact') };
}

/**
 * A line with no letter of its own ("📅 2026-11-12 · 10:00") takes its
 * direction from the screen, and in the app's mirrored left-to-right layout it
 * came out reversed. A left-to-right mark opens each line; it draws nothing.
 * Arabic reads right to left and is left as it is.
 */
function settle(r: I18nBotResp, lang: BotLang): I18nBotResp {
  if (lang === 'ar') return r;
  return { ...r, text: r.text.replace(/(^|\n)/g, '$1\u200E') };
}

export function botReplyI18n(input: string, ctx: I18nBotCtx, lang: BotLang): I18nBotResp {
  return settle(replyFor(input, ctx, lang), lang);
}

function replyFor(input: string, ctx: I18nBotCtx, lang: BotLang): I18nBotResp {
  const isCleaner = ctx.role === 'cleaner' || ctx.role === 'admin';
  const name = ctx.userName || '';
  const msg = norm(input);
  const clientMenu = q(lang, 'status', 'cancel', 'price', 'provider', 'contact');
  const cleanerMenu = q(lang, 'myBookings', 'earnings', 'gettingPaid', 'availability', 'contact');
  const menu = isCleaner ? cleanerMenu : clientMenu;

  // A tapped button is its own topic; typed text goes through the keywords.
  // Order matters: "my bookings" before "book", "get paid" before "pay",
  // "status" before "my booking". Deleting an account before "account" and, for
  // "إلغاء الحساب", before "cancel"; another date before "availability" (its
  // "schedule"), "cancel", "book" and "my bookings".
  const order = isCleaner
    ? ['danger', 'deleteAccount', 'dues', 'reschedule', 'listOrder', 'earnings', 'gettingPaid', 'commission', 'availability', 'accessibility', 'getJobs', 'invoices', 'myBookings', 'cancel', 'rating', 'safety', 'account', 'language', 'contact', 'thanks', 'greet', 'payment', 'urgent']
    : ['danger', 'accessibility', 'deleteAccount', 'dues', 'reschedule', 'status', 'myBookings', 'cancel', 'urgent', 'price', 'provider', 'gettingPaid', 'payment', 'join', 'book', 'rating', 'included', 'invoices', 'safety', 'account', 'language', 'contact', 'thanks', 'greet'];
  const topic = quickTopic(input) ?? topicOf(msg, lang, order);
  if (topic === 'accessibility') return { text: a11yHelp(lang), quickReplies: menu };
  if (topic === 'menu') return { text: t('menu', lang), quickReplies: menu };

  if (isCleaner) {
    const mine = (ctx.allBookings || []).filter(Boolean);
    switch (topic) {
      case 'myBookings': {
        // Today and on, not a job from last month nobody closed: the oldest live
        // booking came first and was shown as her next job (audit 22.11.2026).
        const now0 = israelNow();
        const todayStr = `${now0.getFullYear()}-${String(now0.getMonth() + 1).padStart(2, '0')}-${String(now0.getDate()).padStart(2, '0')}`;
        const upcoming = mine.filter((b) => LIVE.includes(b.status) && (!dateOf(b) || dateOf(b) >= todayStr))
          .sort((a, b) => `${dateOf(a)} ${a.startTime || ''}`.localeCompare(`${dateOf(b)} ${b.startTime || ''}`));
        if (!upcoming.length) return { text: t('jobsNone', lang), quickReplies: q(lang, 'getJobs', 'availability', 'menu') };
        const n = upcoming[0];
        return {
          text: `${t('jobsHead', lang, { n: upcoming.length })}\n\n${statusOf(n, lang, true)}\n${whenOf(n)}${n.clientName ? `\n${n.clientName}` : ''}\n\n${t('myBookingsMore', lang)}`,
          quickReplies: q(lang, 'earnings', 'menu'),
          navigateTo: '/profile',
        };
      }
      case 'earnings': {
        // This month on Israel's calendar: toISOString is UTC, which still said
        // last month until 02:00–03:00 there on the 1st.
        const nowM = israelNow();
        const ym = `${nowM.getFullYear()}-${String(nowM.getMonth() + 1).padStart(2, '0')}`;
        const today = `${ym}-${String(nowM.getDate()).padStart(2, '0')}`;
        // Done as her profile counts it: a job of yesterday nobody closed is in her
        // earnings there, and was missing here (24.12.2026).
        const done = mine.filter((b) => countsAsDoneWork({ ...b, bookingDate: dateOf(b) }, today));
        // Never below what was agreed: an old close recorded "₪1" (lib/bookingAmount).
        const amount = (b: any) => bookingAmount(b);
        const month = done.filter((b) => dateOf(b).startsWith(ym));
        return {
          text: t('earnings', lang, {
            month: month.reduce((s, b) => s + amount(b), 0), monthJobs: month.length,
            total: done.reduce((s, b) => s + amount(b), 0), jobs: done.length,
          }),
          quickReplies: q(lang, 'gettingPaid', 'menu'),
        };
      }
      case 'gettingPaid': case 'payment':
        return { text: t('gettingPaid', lang), quickReplies: q(lang, 'commission', 'earnings', 'menu') };
      case 'commission': case 'price':
        return { text: t('commission', lang), quickReplies: q(lang, 'gettingPaid', 'menu') };
      case 'availability':
        return { text: t('availability', lang), quickReplies: q(lang, 'menu'), navigateTo: '/profile' };
      case 'listOrder':
        return { text: t('listOrder', lang), quickReplies: q(lang, 'availability', 'menu') };
      case 'getJobs': case 'urgent':
        return { text: t('getJobs', lang), quickReplies: q(lang, 'availability', 'menu') };
      case 'dues':
      case 'invoices':
        return { text: t('invoices', lang), quickReplies: q(lang, 'earnings', 'menu') };
      case 'cancel':
        return { text: t('cancelJob', lang), quickReplies: q(lang, 'myBookings', 'menu') };
      case 'reschedule':
        return { text: t('rescheduleJob', lang), quickReplies: q(lang, 'myBookings', 'menu') };
      case 'deleteAccount':
        return { text: t('deleteAccount', lang), quickReplies: q(lang, 'menu') };
      case 'rating':
        return { text: t('ratingCleaner', lang), quickReplies: q(lang, 'getJobs', 'menu') };
      case 'danger':
      case 'safety':
        return { text: t('safety', lang), quickReplies: q(lang, 'contact', 'menu') };
      case 'account':
        return { text: t('account', lang), quickReplies: q(lang, 'menu') };
      case 'language':
        return { text: t('language', lang), quickReplies: q(lang, 'menu') };
      case 'contact':
        return { text: t('contact', lang), quickReplies: q(lang, 'menu'), action: 'sendEmail' };
      case 'thanks':
        return { text: t('thanks', lang, { name }), quickReplies: cleanerMenu };
      case 'greet':
        return { text: t('greet', lang, { name }), quickReplies: cleanerMenu };
      default:
        return { text: t('fallback', lang), quickReplies: cleanerMenu };
    }
  }

  const b = ctx.activeBooking;
  switch (topic) {
    case 'status':
      if (!b) return { text: t('noActive', lang), quickReplies: q(lang, 'book', 'urgent', 'menu') };
      return {
        text: t('status', lang, { status: statusOf(b, lang), when: whenOf(b), provider: b.cleanerName || '—' }),
        quickReplies: q(lang, 'provider', 'cancel', 'menu'),
      };
    case 'myBookings': {
      const list = (ctx.allBookings || []).slice(0, 3);
      if (!list.length) return { text: t('myBookingsNone', lang), quickReplies: q(lang, 'book', 'menu') };
      return {
        text: `${t('myBookingsHead', lang)}\n\n${list.map((x) => `• ${whenOf(x)} — ${statusOf(x, lang)}`).join('\n')}\n\n${t('myBookingsMore', lang)}`,
        quickReplies: q(lang, 'status', 'menu'),
        navigateTo: '/profile',
      };
    }
    case 'cancel':
      return { text: t('cancel', lang), quickReplies: q(lang, 'status', 'contact', 'menu') };
    case 'reschedule':
      return { text: t('reschedule', lang), quickReplies: q(lang, 'myBookings', 'cancel', 'menu') };
    case 'deleteAccount':
      return { text: t('deleteAccount', lang), quickReplies: q(lang, 'menu') };
    case 'urgent':
      return { text: t(ctx.product === 'app' ? 'urgentApp' : 'urgent', lang), quickReplies: q(lang, 'price', 'menu') };
    case 'price': {
      const active = b && Number(b.total) > 0
        ? `\n\n${t('priceActive', lang, { total: Number(b.total), hours: b.hours ? ` (${settleWords(lang).hours(Number(b.hours))})` : '' })}`
        : '';
      return { text: t('price', lang) + active, quickReplies: q(lang, 'payment', 'book', 'menu') };
    }
    case 'provider':
      // One with no name is a provider still.
      if (!b || !(b.cleanerName || b.cleanerId)) return { text: t('noProvider', lang), quickReplies: q(lang, 'book', 'menu') };
      return { text: t('provider', lang, { provider: b.cleanerName || '—' }), quickReplies: q(lang, 'status', 'menu') };
    case 'gettingPaid': case 'payment':
      return { text: t('payment', lang), quickReplies: q(lang, 'price', 'menu') };
    case 'join':
      return { text: t('join', lang), quickReplies: q(lang, 'menu') };
    case 'book':
      return { text: t('book', lang), quickReplies: q(lang, 'urgent', 'price', 'menu'), navigateTo: '/home' };
    case 'rating':
      return { text: t('rating', lang), quickReplies: q(lang, 'menu') };
    case 'included':
      return { text: t('included', lang), quickReplies: q(lang, 'price', 'menu') };
    case 'dues':
    case 'invoices':
      return { text: t('invoices', lang), quickReplies: q(lang, 'contact', 'menu') };
    case 'danger':
    case 'safety':
      return { text: t('safety', lang), quickReplies: q(lang, 'contact', 'menu') };
    case 'account':
      return { text: t('account', lang), quickReplies: q(lang, 'menu') };
    case 'language':
      return { text: t('language', lang), quickReplies: q(lang, 'menu') };
    case 'contact':
      return { text: t('contact', lang), quickReplies: q(lang, 'menu'), action: 'sendEmail' };
    case 'thanks':
      return { text: t('thanks', lang, { name }), quickReplies: clientMenu };
    case 'greet':
      return { text: t('greet', lang, { name }), quickReplies: clientMenu };
    default:
      return { text: t('fallback', lang), quickReplies: clientMenu };
  }
}
