/**
 * Whom to write to when something is hard to use, and what is there today
 * (decision 31, 24.12.2026): the public page /accessibility, the end of the
 * accessibility window of both products and the help bot. The name and the address are
 * written here and nowhere else.
 *
 * It names no standard and no level: none was tested.
 *
 * Shared: byte-identical in the app (lib/) and the website (src/lib/).
 */
export const A11Y_EMAIL = 'cleantouchapp@gmail.com';
export const A11Y_UPDATED = '2026-12-24';

export interface A11yText {
  title: string;
  intro: string;
  sections: { h: string; p: string[] }[];
  /** "Accessibility contact", and the name after it. */
  contact: string;
  name: string;
  updated: string;
  /** The help bot's line, before the name. */
  ask: string;
}

export const ACCESSIBILITY: Record<'he' | 'en' | 'ru' | 'ar' | 'fr' | 'hi' | 'uk', A11yText> = {
  he: {
    title: 'הצהרת נגישות',
    intro: 'אנחנו רוצים שלכולם יהיה נוח להשתמש באתר ובאפליקציה של A&M Clean.',
    sections: [
      { h: 'מה יש היום', p: ['באפליקציה, בתפריט "נגישות": גודל טקסט, ניגודיות גבוהה ומצב שמאלי.', 'באתר, בתפריט "נגישות": גודל טקסט וניגודיות גבוהה. אפשר גם להשתמש במקלדת.', 'בשניהם: שבע שפות.'] },
      { h: 'מה עוד לא מושלם', p: ['חלק מהמסכים עוד בהתאמה, וייתכן שקורא מסך לא יקריא בהם הכול.'] },
      { h: 'משהו לא נגיש?', p: ['אפשר לכתוב לנו מה קרה, באיזה מסך ובאיזה מכשיר, ונטפל בזה.'] },
    ],
    contact: 'איש קשר לנגישות', name: 'אופק', updated: 'עודכן', ask: 'לכל שאלה או בעיה בנגישות',
  },
  en: {
    title: 'Accessibility statement',
    intro: 'We want the A&M Clean website and app to be easy for everyone to use.',
    sections: [
      { h: 'What there is today', p: ['In the app, in the "Accessibility" menu: text size, high contrast and left-handed mode.', 'On the website, in the "Accessibility" menu: text size and high contrast. You can also use the keyboard.', 'In both: seven languages.'] },
      { h: 'What is not perfect yet', p: ['Some screens are still being adapted, and a screen reader may not read everything on them.'] },
      { h: 'Something is not accessible?', p: ['Write to us what happened, on which screen and on which device, and we will take care of it.'] },
    ],
    contact: 'Accessibility contact', name: 'Ofek', updated: 'Updated', ask: 'For any accessibility question or problem',
  },
  ru: {
    title: 'Заявление о доступности',
    intro: 'Мы хотим, чтобы сайтом и приложением A&M Clean было удобно пользоваться всем.',
    sections: [
      { h: 'Что есть сегодня', p: ['В приложении, в меню «Доступность»: размер текста, высокий контраст и режим для левшей.', 'На сайте, в меню «Доступность»: размер текста и высокий контраст. Можно также пользоваться клавиатурой.', 'И там, и там: семь языков.'] },
      { h: 'Что ещё не идеально', p: ['Некоторые экраны ещё дорабатываются, и программа чтения с экрана может прочитать на них не всё.'] },
      { h: 'Что-то недоступно?', p: ['Напишите нам, что произошло, на каком экране и на каком устройстве, и мы это исправим.'] },
    ],
    contact: 'Контакт по вопросам доступности', name: 'Офек', updated: 'Обновлено', ask: 'По любому вопросу или проблеме с доступностью',
  },
  ar: {
    title: 'بيان إمكانية الوصول',
    intro: 'نريد أن يكون استخدام موقع وتطبيق A&M Clean مريحًا للجميع.',
    sections: [
      { h: 'ما الموجود اليوم', p: ['في التطبيق، في قائمة "إمكانية الوصول": حجم النص، تباين عالٍ ووضع اليد اليسرى.', 'في الموقع، في قائمة "إمكانية الوصول": حجم النص وتباين عالٍ. ويمكن أيضًا استخدام لوحة المفاتيح.', 'في كليهما: سبع لغات.'] },
      { h: 'ما الذي لم يكتمل بعد', p: ['بعض الشاشات ما زالت قيد الملاءمة، وقد لا يقرأ قارئ الشاشة كل ما فيها.'] },
      { h: 'هل هناك شيء يصعب الوصول إليه؟', p: ['يمكن أن تكتبوا لنا ماذا حدث، في أي شاشة وعلى أي جهاز، وسنعالج الأمر.'] },
    ],
    contact: 'جهة الاتصال لإمكانية الوصول', name: 'أوفيك', updated: 'آخر تحديث', ask: 'لأي سؤال أو مشكلة في إمكانية الوصول',
  },
  fr: {
    title: 'Déclaration d’accessibilité',
    intro: 'Nous voulons que le site et l’application A&M Clean soient faciles à utiliser pour tout le monde.',
    sections: [
      { h: 'Ce qui existe aujourd’hui', p: ['Dans l’application, dans le menu « Accessibilité » : taille du texte, contraste élevé et mode gaucher.', 'Sur le site, dans le menu « Accessibilité » : taille du texte et contraste élevé. Vous pouvez aussi utiliser le clavier.', 'Dans les deux : sept langues.'] },
      { h: 'Ce qui n’est pas encore parfait', p: ['Certains écrans sont encore en cours d’adaptation, et un lecteur d’écran peut ne pas tout y lire.'] },
      { h: 'Quelque chose n’est pas accessible ?', p: ['Écrivez-nous ce qui s’est passé, sur quel écran et sur quel appareil, et nous nous en occuperons.'] },
    ],
    contact: 'Contact pour l’accessibilité', name: 'Ofek', updated: 'Mis à jour', ask: 'Pour toute question ou tout problème d’accessibilité',
  },
  hi: {
    title: 'सुलभता विवरण',
    intro: 'हम चाहते हैं कि A&M Clean की वेबसाइट और ऐप सभी के लिए इस्तेमाल में आसान हों।',
    sections: [
      { h: 'आज क्या उपलब्ध है', p: ['ऐप में, "सुलभता" मेनू में: टेक्स्ट आकार, उच्च कंट्रास्ट और बाएं हाथ का मोड।', 'वेबसाइट पर, "सुलभता" मेनू में: टेक्स्ट आकार और उच्च कंट्रास्ट। कीबोर्ड से भी काम किया जा सकता है।', 'दोनों में: सात भाषाएँ।'] },
      { h: 'अभी क्या पूरा नहीं है', p: ['कुछ स्क्रीन पर अभी काम चल रहा है, और हो सकता है कि स्क्रीन रीडर उन पर सब कुछ न पढ़े।'] },
      { h: 'कुछ इस्तेमाल करने में दिक्कत है?', p: ['हमें लिखें कि क्या हुआ, किस स्क्रीन पर और किस डिवाइस पर, और हम इसे ठीक करेंगे।'] },
    ],
    contact: 'सुलभता के लिए संपर्क', name: 'ओफ़ेक', updated: 'अपडेट किया गया', ask: 'सुलभता से जुड़े किसी भी सवाल या समस्या के लिए',
  },
  uk: {
    title: 'Заява про доступність',
    intro: 'Ми хочемо, щоб сайтом і застосунком A&M Clean було зручно користуватися всім.',
    sections: [
      { h: 'Що є сьогодні', p: ['У застосунку, у меню «Доступність»: розмір тексту, високий контраст і режим для лівші.', 'На сайті, у меню «Доступність»: розмір тексту й високий контраст. Можна також користуватися клавіатурою.', 'І там, і там: сім мов.'] },
      { h: 'Що ще не ідеально', p: ['Деякі екрани ще допрацьовуються, і програма читання з екрана може прочитати на них не все.'] },
      { h: 'Щось недоступно?', p: ['Напишіть нам, що сталося, на якому екрані й на якому пристрої, і ми це виправимо.'] },
    ],
    contact: 'Контакт з питань доступності', name: 'Офек', updated: 'Оновлено', ask: 'З будь-якого питання чи проблеми з доступністю',
  },
};

/** The name before the address, with the language's own comma. */
export const a11yName = (lang: keyof typeof ACCESSIBILITY) => `${ACCESSIBILITY[lang].name}${lang === 'ar' ? '،' : ','} `;

/** The help bot's answer, the same in both products. */
export const a11yHelp = (lang: keyof typeof ACCESSIBILITY) =>
  `${ACCESSIBILITY[lang].ask}: ${a11yName(lang)}${A11Y_EMAIL}.`;

/** How the Hebrew assistants are asked about it. */
export const A11Y_WORDS = ['נגישות', 'נגיש', 'קורא מסך', 'accessibility'];
