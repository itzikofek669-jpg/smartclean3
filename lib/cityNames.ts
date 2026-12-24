// Town names in every language the products speak — shared, byte-identical,
// between the app (lib/cityNames.ts) and the website (src/lib/cityNames.ts).
//
// The keys are the Hebrew names of the town table (CITY_COORDS). Each product's
// dictionary had its own `cities` map, and they covered barely 80 of about 200
// towns: in English, Afula, Kiryat Shmona or Modi'in showed in Hebrew, and
// "Afula" typed in the search found nothing. The dictionaries now start from
// this table (their own names still win), and the search matches a town by its
// name in any of these languages, whatever language the screen is in.
//
// Abbreviations in the town table (תא, פת, ראשלצ…) carry the full town's names.

export type CityLang = 'en' | 'ru' | 'ar' | 'fr' | 'hi' | 'uk';

export const CITY_NAMES: Record<string, Partial<Record<CityLang, string>>> = {
  'תל אביב': { en: 'Tel Aviv', ru: 'Тель-Авив', ar: 'تل أبيب', fr: 'Tel Aviv', hi: 'तेल अवीव', uk: 'Тель-Авів' },
  'חיפה': { en: 'Haifa', ru: 'Хайфа', ar: 'حيفا', fr: 'Haïfa', hi: 'हाइफ़ा', uk: 'Хайфа' },
  'ירושלים': { en: 'Jerusalem', ru: 'Иерусалим', ar: 'القدس', fr: 'Jérusalem', hi: 'यरुशलम', uk: 'Єрусалим' },
  'באר שבע': { en: 'Beer Sheva', ru: 'Беэр-Шева', ar: 'بئر السبع', fr: 'Beer Sheva', hi: 'बेएर शेवा', uk: 'Беер-Шева' },
  'נתניה': { en: 'Netanya', ru: 'Нетания', ar: 'نتانيا', fr: 'Netanya', hi: 'नेतान्या', uk: 'Нетанія' },
  'ראשון לציון': { en: 'Rishon LeZion', ru: 'Ришон-ле-Цион', ar: 'ريشون لتسيون', fr: 'Rishon LeZion', hi: 'रिशोन लेज़ियोन', uk: 'Рішон-ле-Ціон' },
  'אשדוד': { en: 'Ashdod', ru: 'Ашдод', ar: 'أشدود', fr: 'Ashdod', hi: 'अशदोद', uk: 'Ашдод' },
  'אשקלון': { en: 'Ashkelon', ru: 'Ашкелон', ar: 'عسقلان', fr: 'Ashkelon', hi: 'अश्केलोन', uk: 'Ашкелон' },
  'פתח תקוה': { en: 'Petah Tikva', ru: 'Петах-Тиква', ar: 'بتاح تكفا', fr: 'Petah Tikva', hi: 'पेताह तिकवा', uk: 'Петах-Тіква' },
  'כפר סבא': { en: 'Kfar Saba', ru: 'Кфар-Саба', ar: 'كفار سابا', fr: 'Kfar Saba', hi: 'कफ़र साबा', uk: 'Кфар-Саба' },
  'פרדסיה': { en: 'Pardesiya', ru: 'Пардесия', ar: 'برديسيا', fr: 'Pardessiya', hi: 'परदेसिया', uk: 'Пардесія' },
  'רעננה': { en: 'Raanana', ru: 'Раанана', ar: 'رعنانا', fr: 'Raanana', hi: 'रानाना', uk: 'Раанана' },
  'הרצליה': { en: 'Herzliya', ru: 'Герцлия', ar: 'هرتسليا', fr: 'Herzliya', hi: 'हर्ज़लिया', uk: 'Герцлія' },
  'נצרת': { en: 'Nazareth', ru: 'Назарет', ar: 'الناصرة', fr: 'Nazareth', hi: 'नाज़रेथ', uk: 'Назарет' },
  'טבריה': { en: 'Tiberias', ru: 'Тверия', ar: 'طبريا', fr: 'Tibériade', hi: 'तबेरिया', uk: 'Тіверія' },
  'אילת': { en: 'Eilat', ru: 'Эйлат', ar: 'إيلات', fr: 'Eilat', hi: 'एलात', uk: 'Ейлат' },
  'עכו': { en: 'Acre', ru: 'Акко', ar: 'عكا', fr: 'Acre', hi: 'अक्को', uk: 'Акко' },
  'חריש': { en: 'Harish', ru: 'Хариш', ar: 'حريش', fr: 'Harish', hi: 'हरीश', uk: 'Хариш' },
  'רחובות': { en: 'Rehovot', ru: 'Реховот', ar: 'رحوفوت', fr: 'Rehovot', hi: 'रेहोवोत', uk: 'Реховот' },
  'בת ים': { en: 'Bat Yam', ru: 'Бат-Ям', ar: 'بات يام', fr: 'Bat Yam', hi: 'बत याम', uk: 'Бат-Ям' },
  'רמת גן': { en: 'Ramat Gan', ru: 'Рамат-Ган', ar: 'رمات غان', fr: 'Ramat Gan', hi: 'रामत गन', uk: 'Рамат-Ган' },
  'הוד השרון': { en: 'Hod HaSharon', ru: 'Ход-ха-Шарон', ar: 'هود هشارون', fr: 'Hod HaSharon', hi: 'होद हाशारोन', uk: 'Ход-га-Шарон' },
  'עפולה': { en: 'Afula', ru: 'Афула', ar: 'العفولة', fr: 'Afula', hi: 'अफुला', uk: 'Афула' },
  'קריית שמונה': { en: 'Kiryat Shmona', ru: 'Кирьят-Шмона', ar: 'كريات شمونة', fr: 'Kiryat Shmona', hi: 'किर्यात श्मोना', uk: 'Кір\'ят-Шмона' },
  'מודיעין': { en: 'Modi\'in', ru: 'Модиин', ar: 'موديعين', fr: 'Modi\'in', hi: 'मोदिइन', uk: 'Модіїн' },
  'מודיעין עילית': { en: 'Modiin Illit', ru: 'Модиин-Иллит', ar: 'موديعين عيليت', fr: 'Modiin Illit', hi: 'मोदिइन इलित', uk: 'Модіїн-Іліт' },
  'לוד': { en: 'Lod', ru: 'Лод', ar: 'اللد', fr: 'Lod', hi: 'लोद', uk: 'Лод' },
  'רמלה': { en: 'Ramle', ru: 'Рамла', ar: 'الرملة', fr: 'Ramla', hi: 'रामले', uk: 'Рамла' },
  'גבעת שמואל': { en: 'Giv\'at Shmuel', ru: 'Гиват-Шмуэль', ar: 'جفعات شموئيل', fr: 'Givat Shmuel', hi: 'गिवात शमूएल', uk: 'Гіват-Шмуель' },
  'בני ברק': { en: 'Bnei Brak', ru: 'Бней-Брак', ar: 'بني براك', fr: 'Bnei Brak', hi: 'बने ब्राक', uk: 'Бней-Брак' },
  'גבעתיים': { en: 'Givatayim', ru: 'Гиватаим', ar: 'جبعاتيم', fr: 'Givatayim', hi: 'गिवातायिम', uk: 'Гіватаїм' },
  'חולון': { en: 'Holon', ru: 'Холон', ar: 'حولون', fr: 'Holon', hi: 'होलोन', uk: 'Холон' },
  'אור יהודה': { en: 'Or Yehuda', ru: 'Ор-Иехуда', ar: 'أور يهودا', fr: 'Or Yehuda', hi: 'ओर यहूदा', uk: 'Ор-Єгуда' },
  'יבנה': { en: 'Yavne', ru: 'Явне', ar: 'يبنه', fr: 'Yavne', hi: 'यावने', uk: 'Явне' },
  'קריית אתא': { en: 'Kiryat Ata', ru: 'Кирьят-Ата', ar: 'كريات آتا', fr: 'Kiryat Ata', hi: 'किर्यात अता', uk: 'Кір\'ят-Ата' },
  'קריית גת': { en: 'Kiryat Gat', ru: 'Кирьят-Гат', ar: 'كريات جات', fr: 'Kiryat Gat', hi: 'किर्यात गत', uk: 'Кір\'ят-Гат' },
  'קריית מלאכי': { en: 'Kiryat Malakhi', ru: 'Кирьят-Малахи', ar: 'كريات ملاخي', fr: 'Kiryat Malakhi', hi: 'किर्यात मलाखी', uk: 'Кір\'ят-Малахі' },
  'קריית ביאליק': { en: 'Kiryat Bialik', ru: 'Кирьят-Бялик', ar: 'كريات بياليك', fr: 'Kiryat Bialik', hi: 'किर्यात बियालिक', uk: 'Кір\'ят-Бялик' },
  'קריית מוצקין': { en: 'Kiryat Motzkin', ru: 'Кирьят-Моцкин', ar: 'كريات موتسكين', fr: 'Kiryat Motzkin', hi: 'किर्यात मोत्ज़किन', uk: 'Кір\'ят-Моцкін' },
  'קריית ים': { en: 'Kiryat Yam', ru: 'Кирьят-Ям', ar: 'كريات يام', fr: 'Kiryat Yam', hi: 'किर्यात याम', uk: 'Кір\'ят-Ям' },
  'נהריה': { en: 'Nahariya', ru: 'Нагария', ar: 'نهاريا', fr: 'Nahariya', hi: 'नहरिया', uk: 'Нагарія' },
  'נצרת עילית': { en: 'Nof HaGalil', ru: 'Ноф-ха-Галиль', ar: 'نوف هاغليل', fr: 'Nof HaGalil', hi: 'नोफ़ हागलील', uk: 'Ноф-га-Галіль' },
  'ראש העין': { en: 'Rosh HaAyin', ru: 'Рош-ха-Аин', ar: 'روش هعين', fr: 'Rosh HaAyin', hi: 'रोश हाइन', uk: 'Рош-га-Аїн' },
  'אלעד': { en: 'Elad', ru: 'Элад', ar: 'إلعاد', fr: 'Elad', hi: 'एलाद', uk: 'Елад' },
  'יהוד': { en: 'Yehud-Monosson', ru: 'Иегуд-Моноссон', ar: 'يهود-مونوسون', fr: 'Yehud-Monosson', hi: 'येहुद-मोनोसोन', uk: 'Єгуд-Моносон' },
  'מזכרת בתיה': { en: 'Mazkeret Batya', ru: 'Мазкерет-Батья', ar: 'مزكيرت باتيا', fr: 'Mazkeret Batya', hi: 'मज़केरेत बतिया', uk: 'Мазкерет-Батья' },
  'גדרה': { en: 'Gedera', ru: 'Гедера', ar: 'غيديرا', fr: 'Gedera', hi: 'गेदेरा', uk: 'Гедера' },
  'נס ציונה': { en: 'Nes Ziona', ru: 'Нес-Циона', ar: 'نيس تسيونا', fr: 'Nes Ziona', hi: 'नेस ज़ियोना', uk: 'Нес-Ціона' },
  'ראשל"צ': { en: 'Rishon LeZion', ru: 'Ришон-ле-Цион', ar: 'ريشون لتسيون', fr: 'Rishon LeZion', hi: 'रिशोन लेज़ियोन', uk: 'Рішон-ле-Ціон' },
  'ת"א': { en: 'Tel Aviv', ru: 'Тель-Авив', ar: 'تل أبيب', fr: 'Tel Aviv', hi: 'तेल अवीव', uk: 'Тель-Авів' },
  'פ"ת': { en: 'Petah Tikva', ru: 'Петах-Тиква', ar: 'بتاح تكفا', fr: 'Petah Tikva', hi: 'पेताह तिकवा', uk: 'Петах-Тіква' },
  'ר"ג': { en: 'Ramat Gan', ru: 'Рамат-Ган', ar: 'رمات غان', fr: 'Ramat Gan', hi: 'रामत गन', uk: 'Рамат-Ган' },
  'ב"ב': { en: 'Bnei Brak', ru: 'Бней-Брак', ar: 'بني براك', fr: 'Bnei Brak', hi: 'बने ब्राक', uk: 'Бней-Брак' },
  'כ"ס': { en: 'Kfar Saba', ru: 'Кфар-Саба', ar: 'كفار سابا', fr: 'Kfar Saba', hi: 'कफ़र साबा', uk: 'Кфар-Саба' },
  'טירת כרמל': { en: 'Tirat Carmel', ru: 'Тират-Кармель', ar: 'طيرة الكرمل', fr: 'Tirat Carmel', hi: 'तिरात कर्मेल', uk: 'Тірат-Кармель' },
  'דלית אל כרמל': { en: 'Daliyat al-Karmel', ru: 'Далият-эль-Кармель', ar: 'دالية الكرمل', fr: 'Daliyat al-Karmel', hi: 'दलियत अल-कर्मेल', uk: 'Даліят-ель-Кармель' },
  'עמק יזרעאל': { en: 'Jezreel Valley', ru: 'Изреельская долина', ar: 'مرج ابن عامر', fr: 'Vallée de Jezreel', hi: 'यिज्रेल घाटी', uk: 'Ізреельська долина' },
  'בית שמש': { en: 'Beit Shemesh', ru: 'Бейт-Шемеш', ar: 'بيت شيمش', fr: 'Beit Shemesh', hi: 'बेत शेमेश', uk: 'Бейт-Шемеш' },
  'מעלה אדומים': { en: 'Maale Adumim', ru: 'Маале-Адумим', ar: 'معالي أدوميم', fr: 'Maale Adumim', hi: 'माले अदुमिम', uk: 'Маале-Адумім' },
  'אריאל': { en: 'Ariel', ru: 'Ариэль', ar: 'أريئيل', fr: 'Ariel', hi: 'एरियल', uk: 'Аріель' },
  'זכרון יעקב': { en: 'Zichron Yaakov', ru: 'Зихрон-Яаков', ar: 'زخرون يعقوب', fr: 'Zichron Yaakov', hi: 'ज़िक्रोन याकोव', uk: 'Зіхрон-Яаков' },
  'פרדס חנה': { en: 'Pardes Hanna', ru: 'Пардес-Ханна', ar: 'برديس حنا', fr: 'Pardès Hanna', hi: 'परदेस हन्ना', uk: 'Пардес-Хана' },
  'מגדל העמק': { en: 'Migdal HaEmek', ru: 'Мигдаль-ха-Эмек', ar: 'مجدل هعيمق', fr: 'Migdal HaEmek', hi: 'मिगदल हाएमेक', uk: 'Мігдаль-га-Емек' },
  'שדרות': { en: 'Sderot', ru: 'Сдерот', ar: 'سديروت', fr: 'Sderot', hi: 'सदेरोत', uk: 'Сдерот' },
  'נתיבות': { en: 'Netivot', ru: 'Нетивот', ar: 'نتيفوت', fr: 'Netivot', hi: 'नेतीवोत', uk: 'Нетівот' },
  'דימונה': { en: 'Dimona', ru: 'Димона', ar: 'ديمونا', fr: 'Dimona', hi: 'दिमोना', uk: 'Дімона' },
  'ערד': { en: 'Arad', ru: 'Арад', ar: 'عراد', fr: 'Arad', hi: 'अराद', uk: 'Арад' },
  'מצפה רמון': { en: 'Mitzpe Ramon', ru: 'Мицпе-Рамон', ar: 'متسبي رامون', fr: 'Mitzpe Ramon', hi: 'मित्ज़पे रामोन', uk: 'Міцпе-Рамон' },
  'אופקים': { en: 'Ofakim', ru: 'Офаким', ar: 'أوفاكيم', fr: 'Ofakim', hi: 'ओफ़ाकिम', uk: 'Офакім' },
  'נשר': { en: 'Nesher', ru: 'Нешер', ar: 'نيشر', fr: 'Nesher', hi: 'नेशर', uk: 'Нешер' },
  'נוף הגליל': { en: 'Nof HaGalil', ru: 'Ноф-ха-Галиль', ar: 'نوف هاغليل', fr: 'Nof HaGalil', hi: 'नोफ़ हागलील', uk: 'Ноф-га-Галіль' },
  'שפרעם': { en: 'Shfaram', ru: 'Шфарам', ar: 'شفاعمرو', fr: 'Shfaram', hi: 'शफ़रआम', uk: 'Шфарам' },
  'צפת': { en: 'Safed', ru: 'Цфат', ar: 'صفد', fr: 'Safed', hi: 'त्सफ़त', uk: 'Цфат' },
  'בית שאן': { en: 'Beit Shean', ru: 'Бейт-Шеан', ar: 'بيسان', fr: 'Beit Shean', hi: 'बेत शान', uk: 'Бейт-Шеан' },
  'יוקנעם': { en: 'Yokneam', ru: 'Йокнеам', ar: 'يوكنعام', fr: 'Yokneam', hi: 'योकनेम', uk: 'Йокнеам' },
  'סח\'נין': { en: 'Sakhnin', ru: 'Сахнин', ar: 'سخنين', fr: 'Sakhnine', hi: 'सखनीन', uk: 'Сахнін' },
  'טמרה': { en: 'Tamra', ru: 'Тамра', ar: 'طمرة', fr: 'Tamra', hi: 'तमरा', uk: 'Тамра' },
  'אום אל-פחם': { en: 'Umm al-Fahm', ru: 'Умм-эль-Фахм', ar: 'أم الفحم', fr: 'Oum el-Fahm', hi: 'उम्म अल-फ़हम', uk: 'Умм-ель-Фахм' },
  'מג\'ד אל-כרום': { en: 'Majd al-Krum', ru: 'Маджд-эль-Крум', ar: 'مجد الكروم', fr: 'Majd al-Krum', hi: 'मज्द अल-करूम', uk: 'Маджд-ель-Крум' },
  'באקה אל-גרביה': { en: 'Baqa al-Gharbiyye', ru: 'Бака-эль-Гарбийя', ar: 'باقة الغربية', fr: 'Baqa al-Gharbiyye', hi: 'बाका अल-गरबिया', uk: 'Бака-ель-Гарбія' },
  'כפר קאסם': { en: 'Kafr Qasim', ru: 'Кафр-Касем', ar: 'كفر قاسم', fr: 'Kafr Qasim', hi: 'काफ़र कासेम', uk: 'Кфар-Касем' },
  'קלנסווה': { en: 'Qalansawe', ru: 'Калансуа', ar: 'قلنسوة', fr: 'Kalansua', hi: 'कलानसुआ', uk: 'Калансаве' },
  'טייבה': { en: 'Tayibe', ru: 'Тайба', ar: 'الطيبة', fr: 'Tayibe', hi: 'तायबे', uk: 'Тайібе' },
  'אור עקיבא': { en: 'Or Akiva', ru: 'Ор-Акива', ar: 'أور عكيفا', fr: 'Or Akiva', hi: 'ओर अकीवा', uk: 'Ор-Аківа' },
  'פרדס חנה-כרכור': { en: 'Pardes Hanna-Karkur', ru: 'Пардес-Ханна-Каркур', ar: 'برديس حنا-كركور', fr: 'Pardes Hanna-Karkur', hi: 'परदेस हाना-कार्कुर', uk: 'Пардес-Хана-Каркур' },
  'חדרה': { en: 'Hadera', ru: 'Хадера', ar: 'الخضيرة', fr: 'Hadera', hi: 'हदेरा', uk: 'Хадера' },
  'כפר יונה': { en: 'Kfar Yona', ru: 'Кфар-Йона', ar: 'كفار يونا', fr: 'Kfar Yona', hi: 'कफ़र योना', uk: 'Кфар-Йона' },
  'קדימה-צורן': { en: 'Kadima-Zoran', ru: 'Кадима-Цоран', ar: 'كديما-تسوران', fr: 'Kadima-Zoran', hi: 'कदीमा-ज़ोरेन', uk: 'Кадіма-Цоран' },
  'רמת השרון': { en: 'Ramat HaSharon', ru: 'Рамат-ха-Шарон', ar: 'رمات هشارون', fr: 'Ramat HaSharon', hi: 'रामत हाशारोन', uk: 'Рамат-га-Шарон' },
  'יהוד-מונוסון': { en: 'Yehud-Monosson', ru: 'Иегуд-Моноссон', ar: 'يهود-مونوسون', fr: 'Yehud-Monosson', hi: 'येहुद-मोनोसोन', uk: 'Єгуд-Моносон' },
  'גני תקווה': { en: 'Ganei Tikva', ru: 'Ганей-Тиква', ar: 'غاني تكفا', fr: 'Ganei Tikva', hi: 'गने तिकवा', uk: 'Ганей-Тіква' },
  'שוהם': { en: 'Shoham', ru: 'Шохам', ar: 'شوهام', fr: 'Shoham', hi: 'शोहाम', uk: 'Шогам' },
  'אזור': { en: 'Azor', ru: 'Азур', ar: 'أزور', fr: 'Azor', hi: 'अज़ोर', uk: 'Азор' },
  'מבשרת ציון': { en: 'Mevaseret Zion', ru: 'Мевасерет-Цион', ar: 'مفسيرت تسيون', fr: 'Mevaseret Zion', hi: 'मेवासेरेत ज़ियोन', uk: 'Мевасерет-Ціон' },
  'גבעת זאב': { en: 'Givat Zeev', ru: 'Гиват-Зеев', ar: 'جفعات زئيف', fr: 'Givat Zeev', hi: 'गिवात ज़ेएव', uk: 'Гіват-Зеев' },
  'ביתר עלית': { en: 'Beitar Illit', ru: 'Бейтар-Иллит', ar: 'بيتار عيليت', fr: 'Beitar Illit', hi: 'बेतार इलित', uk: 'Бейтар-Іліт' },
  'מודיעין עלית': { en: 'Modiin Illit', ru: 'Модиин-Иллит', ar: 'موديعين عيليت', fr: 'Modiin Illit', hi: 'मोदिइन इलित', uk: 'Модіїн-Іліт' },
  'רהט': { en: 'Rahat', ru: 'Рахат', ar: 'رهط', fr: 'Rahat', hi: 'रहत', uk: 'Рахат' },
  'ירוחם': { en: 'Yeruham', ru: 'Йерухам', ar: 'يروحام', fr: 'Yeruham', hi: 'येरुहाम', uk: 'Єрухам' },
  'כרמיאל': { en: 'Carmiel', ru: 'Кармиэль', ar: 'كرميئيل', fr: 'Carmiel', hi: 'कर्मिएल', uk: 'Кармієль' },
  'מעלות תרשיחא': { en: 'Ma\'alot-Tarshiha', ru: 'Маалот-Таршиха', ar: 'معالوت ترشيحا', fr: 'Maalot-Tarshiha', hi: 'मालोत-तरशीहा', uk: 'Маалот-Таршиха' },
  'סחנין': { en: 'Sakhnin', ru: 'Сахнин', ar: 'سخنين', fr: 'Sakhnin', hi: 'साखनिन', uk: 'Сахнін' },
  'עראבה': { en: 'Arraba', ru: 'Арраба', ar: 'عرابة', fr: 'Arraba', hi: 'अर्राबा', uk: 'Арраба' },
  'מגאר': { en: 'Maghar', ru: 'Мгар', ar: 'المغار', fr: 'Maghar', hi: 'मगर', uk: 'Мгар' },
  'ירכא': { en: 'Yarka', ru: 'Ярка', ar: 'يركا', fr: 'Yarka', hi: 'यरका', uk: 'Ярка' },
  'כפר יאסיף': { en: 'Kafr Yasif', ru: 'Кафр-Ясиф', ar: 'كفر ياسيف', fr: 'Kafr Yasif', hi: 'कफ़्र यासिफ़', uk: 'Кафр-Ясіф' },
  'כאבול': { en: 'Kabul', ru: 'Кабуль', ar: 'كابول', fr: 'Kaboul', hi: 'काबुल', uk: 'Кабуль' },
  'כפר מנדא': { en: 'Kafr Manda', ru: 'Кафр-Манда', ar: 'كفر مندا', fr: 'Kafr Manda', hi: 'कफ़्र मंदा', uk: 'Кафр-Манда' },
  'ריינה': { en: 'Reineh', ru: 'Рейне', ar: 'الرينة', fr: 'Reineh', hi: 'रेइने', uk: 'Рейне' },
  'יפיע': { en: 'Yafa an-Naseriyye', ru: 'Яфа-ан-Насирия', ar: 'يافة الناصرة', fr: 'Yafa an-Naseriyye', hi: 'याफ़ा अन-नासिरिया', uk: 'Яфа-ан-Насірія' },
  'אכסאל': { en: 'Iksal', ru: 'Иксаль', ar: 'إكسال', fr: 'Iksal', hi: 'इक्साल', uk: 'Іксаль' },
  'דאלית אל-כרמל': { en: 'Daliyat al-Karmel', ru: 'Далият-эль-Кармель', ar: 'دالية الكرمل', fr: 'Daliyat al-Karmel', hi: 'दलियत अल-कर्मेल', uk: 'Даліят-ель-Кармель' },
  'עוספיא': { en: 'Isfiya', ru: 'Исфия', ar: 'عسفيا', fr: 'Isfiya', hi: 'इस्फ़िया', uk: 'Ісфія' },
  'קצרין': { en: 'Katzrin', ru: 'Кацрин', ar: 'كتسرين', fr: 'Katzrin', hi: 'कात्ज़रिन', uk: 'Кацрин' },
  'מטולה': { en: 'Metula', ru: 'Метула', ar: 'المطلة', fr: 'Metoula', hi: 'मेटुला', uk: 'Метула' },
  'ראש פינה': { en: 'Rosh Pinna', ru: 'Рош-Пина', ar: 'روش بينا', fr: 'Rosh Pina', hi: 'रोश पिना', uk: 'Рош-Піна' },
  'יקנעם עילית': { en: 'Yokneam Illit', ru: 'Йокнеам-Илит', ar: 'يوكنعام عيليت', fr: 'Yokneam Illit', hi: 'योकनेम इलित', uk: 'Йокнеам-Іліт' },
  'בנימינה': { en: 'Binyamina', ru: 'Биньямина', ar: 'بنيامينا', fr: 'Binyamina', hi: 'बिन्यामिना', uk: 'Біньяміна' },
  'אבן יהודה': { en: 'Even Yehuda', ru: 'Эвен-Иегуда', ar: 'إيفن يهودا', fr: 'Even Yehouda', hi: 'इवन यहूदा', uk: 'Евен-Єгуда' },
  'תל מונד': { en: 'Tel Mond', ru: 'Тель-Монд', ar: 'تل موند', fr: 'Tel Mond', hi: 'तेल मोंड', uk: 'Тель-Монд' },
  'גן יבנה': { en: 'Gan Yavne', ru: 'Ган-Явне', ar: 'جان يفنه', fr: 'Gan Yavne', hi: 'गान यावने', uk: 'Ган-Явне' },
  'קרית עקרון': { en: 'Kiryat Ekron', ru: 'Кирьят-Экрон', ar: 'كريات عكرون', fr: 'Kiryat Ekron', hi: 'किर्यात एक्रोन', uk: 'Кір\'ят-Екрон' },
  'טירה': { en: 'Tira', ru: 'Тира', ar: 'الطيرة', fr: 'Tira', hi: 'तीरा', uk: 'Тіра' },
  'ג\'לג\'וליה': { en: 'Jaljulia', ru: 'Джальджулия', ar: 'جلجولية', fr: 'Jaljulia', hi: 'जलजुलिया', uk: 'Джальджулія' },
  'בית ג\'ן': { en: 'Beit Jann', ru: 'Бейт-Джан', ar: 'بيت جن', fr: 'Beit Jann', hi: 'बेत जान', uk: 'Бейт-Джан' },
  'ג\'דיידה-מכר': { en: 'Judeida-Makr', ru: 'Джудейда-Макр', ar: 'الجديدة المكر', fr: 'Judeida-Makr', hi: 'जुदैदा-मक्र', uk: 'Джудейда-Макр' },
  'אבו סנאן': { en: 'Abu Snan', ru: 'Абу-Снан', ar: 'أبو سنان', fr: 'Abu Snan', hi: 'अबू सनान', uk: 'Абу-Снан' },
  'מיתר': { en: 'Meitar', ru: 'Меитар', ar: 'ميتار', fr: 'Meitar', hi: 'मेतार', uk: 'Меітар' },
  'להבים': { en: 'Lehavim', ru: 'Лехавим', ar: 'لهافيم', fr: 'Lehavim', hi: 'लेहाविम', uk: 'Легавім' },
  'עומר': { en: 'Omer', ru: 'Омер', ar: 'عومر', fr: 'Omer', hi: 'ओमर', uk: 'Омер' },
  'כסייפה': { en: 'Kuseife', ru: 'Кусейфе', ar: 'كسيفة', fr: 'Kseifa', hi: 'कुसैफ़े', uk: 'Кусейфе' },
  'שגב שלום': { en: 'Segev Shalom', ru: 'Сегев-Шалом', ar: 'شقيب السلام', fr: 'Segev Shalom', hi: 'सेगेव शालोम', uk: 'Сегев-Шалом' },
  'חורה': { en: 'Hura', ru: 'Хура', ar: 'حورة', fr: 'Hura', hi: 'हूरा', uk: 'Хура' },
  'כפר ורדים': { en: 'Kfar Vradim', ru: 'Кфар-Врадим', ar: 'كفار فراديم', fr: 'Kfar Vradim', hi: 'कफ़र व्रादिम', uk: 'Кфар-Врадім' },
  'שלומי': { en: 'Shlomi', ru: 'Шломи', ar: 'شلومي', fr: 'Shlomi', hi: 'श्लोमी', uk: 'Шломі' },
  'מעיליא': { en: 'Mi\'ilya', ru: 'Милия', ar: 'معليا', fr: 'Mi\'ilya', hi: 'मिइलिया', uk: 'Мілія' },
  'פקיעין': { en: 'Peki\'in', ru: 'Пкиин', ar: 'البقيعة', fr: 'Peki\'in', hi: 'पेकीइन', uk: 'Пкіїн' },
  'קרית אונו': { en: 'Kiryat Ono', ru: 'Кирьят-Оно', ar: 'كريات أونو', fr: 'Kiryat Ono', hi: 'किर्यात ओनो', uk: 'Кір\'ят-Оно' },
  'קריית אונו': { en: 'Kiryat Ono', ru: 'Кирьят-Оно', ar: 'كريات أونو', fr: 'Kiryat Ono', hi: 'किर्यात ओनो', uk: 'Кір\'ят-Оно' },
  'באר יעקב': { en: 'Be\'er Ya\'akov', ru: 'Беэр-Яаков', ar: 'بئير يعقوب', fr: 'Beer Yaakov', hi: 'बीर याकोव', uk: 'Беер-Яаков' },
  'בית דגן': { en: 'Beit Dagan', ru: 'Бейт-Даган', ar: 'بيت داغان', fr: 'Beit Dagan', hi: 'बेत दागान', uk: 'Бейт-Даган' },
  'סביון': { en: 'Savyon', ru: 'Савьон', ar: 'سافيون', fr: 'Savyon', hi: 'सव्योन', uk: 'Савйон' },
  'כפר שמריהו': { en: 'Kfar Shmaryahu', ru: 'Кфар-Шмарьяху', ar: 'كفار شمرياهو', fr: 'Kfar Shmaryahou', hi: 'कफ़र श्मर्याहू', uk: 'Кфар-Шмарягу' },
  'כוכב יאיר': { en: 'Kochav Yair', ru: 'Кохав-Яир', ar: 'كوخاف يائير', fr: 'Kokhav Yaïr', hi: 'कोखव यायर', uk: 'Кохав-Яїр' },
  'צור יגאל': { en: 'Tzur Yigal', ru: 'Цур-Игаль', ar: 'تسور يغآل', fr: 'Tzour Yigal', hi: 'त्ज़ूर यिगाल', uk: 'Цур-Ігаль' },
  'אלפי מנשה': { en: 'Alfei Menashe', ru: 'Альфей-Менаше', ar: 'ألفي منشيه', fr: 'Alfei Menashe', hi: 'अल्फ़ेई मनश्शे', uk: 'Альфей-Менаше' },
  'אורנית': { en: 'Oranit', ru: 'Оранит', ar: 'أورانيت', fr: 'Oranit', hi: 'ओरानित', uk: 'Оранит' },
  'אלקנה': { en: 'Elkana', ru: 'Элькана', ar: 'إلكانا', fr: 'Elkana', hi: 'एल्काना', uk: 'Елькана' },
  'שערי תקווה': { en: 'Sha\'arei Tikva', ru: 'Шаарей-Тиква', ar: 'شعاري تكفا', fr: 'Shaarei Tikva', hi: 'शारेई तिक्वा', uk: 'Шаарей-Тіква' },
  'קרני שומרון': { en: 'Karnei Shomron', ru: 'Карней-Шомрон', ar: 'كرني شومرون', fr: 'Karnei Shomron', hi: 'कर्नेई शोमरोन', uk: 'Карней-Шомрон' },
  'עמנואל': { en: 'Immanuel', ru: 'Иммануэль', ar: 'عمانوئيل', fr: 'Emmanuel', hi: 'इमानुएल', uk: 'Іммануель' },
  'קדומים': { en: 'Kedumim', ru: 'Кдумим', ar: 'كدوميم', fr: 'Kedoumim', hi: 'केदुमिम', uk: 'Кдумім' },
  'בית אריה': { en: 'Beit Aryeh', ru: 'Бейт-Арье', ar: 'بيت أرييه', fr: 'Beit Arié', hi: 'बेत आर्ये', uk: 'Бейт-Ар\'є' },
  'קיסריה': { en: 'Caesarea', ru: 'Кейсария', ar: 'قيسارية', fr: 'Césarée', hi: 'सीज़ेरिया', uk: 'Кесарія' },
  'עתלית': { en: 'Atlit', ru: 'Атлит', ar: 'عتليت', fr: 'Atlit', hi: 'अत्लित', uk: 'Атліт' },
  'גבעת עדה': { en: 'Giv\'at Ada', ru: 'Гиват-Ада', ar: 'جفعات عادا', fr: 'Givat Ada', hi: 'गिवात अदा', uk: 'Гіват-Ада' },
  'בני עייש': { en: 'Bnei Ayish', ru: 'Бней-Аиш', ar: 'بني عايش', fr: 'Bnei Ayish', hi: 'ब्नेई आयिश', uk: 'Бней-Аїш' },
  'באר טוביה': { en: 'Be\'er Tuvia', ru: 'Беэр-Тувия', ar: 'بئير طوفيا', fr: 'Beer Touvia', hi: 'बीर तुविया', uk: 'Беер-Тувія' },
  'תל שבע': { en: 'Tel Sheva', ru: 'Тель-Шева', ar: 'تل السبع', fr: 'Tel Sheva', hi: 'तेल शेवा', uk: 'Тель-Шева' },
  'לקיה': { en: 'Lakiya', ru: 'Лакия', ar: 'اللقية', fr: 'Lakiya', hi: 'लकिया', uk: 'Лакія' },
  'ערערה בנגב': { en: 'Ar\'arat an-Naqab', ru: 'Арара-ба-Негев', ar: 'عرعرة النقب', fr: 'Ar\'ara-BaNegev', hi: 'अरारा बनेगेव', uk: 'Арара-ба-Негев' },
  'שדה בוקר': { en: 'Sde Boker', ru: 'Сде-Бокер', ar: 'سديه بوكير', fr: 'Sde Boker', hi: 'स्देह बोकेर', uk: 'Сде-Бокер' },
  'אבו גוש': { en: 'Abu Ghosh', ru: 'Абу-Гош', ar: 'أبو غوش', fr: 'Abu Ghosh', hi: 'अबू गोश', uk: 'Абу-Гош' },
  'אפרת': { en: 'Efrat', ru: 'Эфрат', ar: 'إفرات', fr: 'Efrat', hi: 'एफ़्रात', uk: 'Ефрат' },
  'קרית ארבע': { en: 'Kiryat Arba', ru: 'Кирьят-Арба', ar: 'كريات أربع', fr: 'Kiryat Arba', hi: 'किर्यात अरबा', uk: 'Кір\'ят-Арба' },
  'בית אל': { en: 'Beit El', ru: 'Бейт-Эль', ar: 'بيت إيل', fr: 'Beit El', hi: 'बेत एल', uk: 'Бейт-Ель' },
  'כוכב יעקב': { en: 'Kochav Ya\'akov', ru: 'Кохав-Яаков', ar: 'كوخاف يعقوب', fr: 'Kokhav Yaakov', hi: 'कोखव याकोव', uk: 'Кохав-Яаков' },
  'צור הדסה': { en: 'Tzur Hadassah', ru: 'Цур-Хадаса', ar: 'تسور هداسا', fr: 'Tzour Hadassah', hi: 'त्ज़ूर हदस्सा', uk: 'Цур-Гадаса' },
  'תקוע': { en: 'Tekoa', ru: 'Текоа', ar: 'تقوع', fr: 'Tekoa', hi: 'तकोआ', uk: 'Текоа' },
  'קרית טבעון': { en: 'Kiryat Tiv\'on', ru: 'Кирьят-Тивон', ar: 'كريات طبعون', fr: 'Kiryat Tivon', hi: 'किर्यात तिवोन', uk: 'Кір\'ят-Тівон' },
  'קריית טבעון': { en: 'Kiryat Tiv\'on', ru: 'Кирьят-Тивон', ar: 'كريات طبعون', fr: 'Kiryat Tivon', hi: 'किर्यात तिवोन', uk: 'Кір\'ят-Тівон' },
  'רמת ישי': { en: 'Ramat Yishai', ru: 'Рамат-Ишай', ar: 'رمات يشاي', fr: 'Ramat Yishai', hi: 'रामत यिशाई', uk: 'Рамат-Ішай' },
  'כפר תבור': { en: 'Kfar Tavor', ru: 'Кфар-Тавор', ar: 'كفار تافور', fr: 'Kfar Tavor', hi: 'कफ़र तावोर', uk: 'Кфар-Тавор' },
  'יבנאל': { en: 'Yavne\'el', ru: 'Явниэль', ar: 'يفنيئيل', fr: 'Yavnéel', hi: 'यवनेल', uk: 'Явніель' },
  'כפר כמא': { en: 'Kafr Kama', ru: 'Кфар-Кама', ar: 'كفر كما', fr: 'Kfar Kama', hi: 'कफ़र कामा', uk: 'Кфар-Кама' },
  'כפר כנא': { en: 'Kafr Kanna', ru: 'Кафр-Кана', ar: 'كفر كنا', fr: 'Kafr Kanna', hi: 'कफ़्र काना', uk: 'Кафр-Кана' },
  'עילוט': { en: 'Ilut', ru: 'Илут', ar: 'عيلوط', fr: 'Ilout', hi: 'इलूत', uk: 'Ілут' },
  'משהד': { en: 'Mashhad', ru: 'Машхад', ar: 'المشهد', fr: 'Mashhad', hi: 'मशहद', uk: 'Машхад' },
  'דבוריה': { en: 'Daburiyya', ru: 'Дабурия', ar: 'دبورية', fr: 'Daburiyya', hi: 'दबूरिया', uk: 'Дабурія' },
  'עין מאהל': { en: 'Ein Mahil', ru: 'Эйн-Махиль', ar: 'عين ماهل', fr: 'Ein Mahil', hi: 'ऐन माहिल', uk: 'Ейн-Махіль' },
  'בסמת טבעון': { en: 'Basmat Tab\'un', ru: 'Басмат-Табун', ar: 'بسمة طبعون', fr: 'Basmat Tab\'un', hi: 'बसमत ताबुन', uk: 'Басмат-Табун' },
  'זרזיר': { en: 'Zarzir', ru: 'Зарзир', ar: 'زرزير', fr: 'Zarzir', hi: 'ज़रज़ीर', uk: 'Зарзір' },
  'ביר אל-מכסור': { en: 'Bir al-Maksur', ru: 'Бир-эль-Максур', ar: 'بير المكسور', fr: 'Bir al-Maksur', hi: 'बीर अल-मकसूर', uk: 'Бір-ель-Максур' },
  'אעבלין': { en: 'I\'billin', ru: 'Ибиллин', ar: 'عبلين', fr: 'Ibillin', hi: 'इबिल्लिन', uk: 'Ібіллін' },
  'שעב': { en: 'Sha\'ab', ru: 'Шааб', ar: 'شعب', fr: 'Sha\'ab', hi: 'शाब', uk: 'Шааб' },
  'טורעאן': { en: 'Tur\'an', ru: 'Туран', ar: 'طرعان', fr: 'Tur\'an', hi: 'तुरआन', uk: 'Туран' },
  'חצור הגלילית': { en: 'Hatzor HaGlilit', ru: 'Хацор-ха-Глилит', ar: 'حتسور هجليليت', fr: 'Hatzor HaGlilit', hi: 'हत्ज़ोर हगलीलित', uk: 'Хацор-га-Гліліт' },
  'מגדל': { en: 'Migdal', ru: 'Мигдаль', ar: 'مجدال', fr: 'Migdal', hi: 'मिगदल', uk: 'Мігдаль' },
  'טובא-זנגריה': { en: 'Tuba-Zangariyye', ru: 'Туба-Зангария', ar: 'طوبا الزنغرية', fr: 'Tuba-Zangariyye', hi: 'तूबा-ज़ंगरिया', uk: 'Туба-Зангарія' },
  'יסוד המעלה': { en: 'Yesud HaMa\'ala', ru: 'Есуд-ха-Маала', ar: 'يسود همعلاه', fr: 'Yesud HaMaala', hi: 'यसूद हमाला', uk: 'Єсуд-га-Маала' },
  'חורפיש': { en: 'Hurfeish', ru: 'Хурфейш', ar: 'حرفيش', fr: 'Hurfeish', hi: 'हुर्फ़ेश', uk: 'Хурфейш' },
  'ראמה': { en: 'Rameh', ru: 'Рама', ar: 'الرامة', fr: 'Rameh', hi: 'रामा', uk: 'Рама' },
  'דיר חנא': { en: 'Deir Hanna', ru: 'Дейр-Ханна', ar: 'دير حنا', fr: 'Deir Hanna', hi: 'देर हन्ना', uk: 'Дейр-Ханна' },
  'נחף': { en: 'Nahf', ru: 'Нахф', ar: 'نحف', fr: 'Nahf', hi: 'नहफ़', uk: 'Нахф' },
  'דיר אל-אסד': { en: 'Deir al-Asad', ru: 'Дейр-эль-Асад', ar: 'دير الأسد', fr: 'Deir al-Asad', hi: 'देर अल-असद', uk: 'Дейр-ель-Асад' },
  'בענה': { en: 'Bi\'ina', ru: 'Биина', ar: 'البعنة', fr: 'Bi\'ina', hi: 'बीना', uk: 'Біїна' },
  'ג\'וליס': { en: 'Julis', ru: 'Джулис', ar: 'جولس', fr: 'Julis', hi: 'जूलिस', uk: 'Джуліс' },
  'כסרא-סמיע': { en: 'Kisra-Sumei', ru: 'Кисра-Сумей', ar: 'كسرى سميع', fr: 'Kisra-Sumei', hi: 'किसरा-सुमेई', uk: 'Кісра-Сумей' },
  'סאג\'ור': { en: 'Sajur', ru: 'Саджур', ar: 'ساجور', fr: 'Sajur', hi: 'साजूर', uk: 'Саджур' },
  'מסעדה': { en: 'Mas\'ade', ru: 'Масаде', ar: 'مسعدة', fr: 'Mas\'ade', hi: 'मसादे', uk: 'Масаде' },
  'מג\'דל שמס': { en: 'Majdal Shams', ru: 'Мадждаль-Шамс', ar: 'مجدل شمس', fr: 'Majdal Shams', hi: 'मजदल शम्स', uk: 'Мадждаль-Шамс' },
  'בוקעאתא': { en: 'Buq\'ata', ru: 'Букаата', ar: 'بقعاثا', fr: 'Buq\'ata', hi: 'बुकाता', uk: 'Букаата' },
  'ג\'סר א-זרקא': { en: 'Jisr az-Zarqa', ru: 'Джиср-эз-Зарка', ar: 'جسر الزرقاء', fr: 'Jisr az-Zarqa', hi: 'जिस्र अज़-ज़रका', uk: 'Джиср-ез-Зарка' },
  'כפר קרע': { en: 'Kafr Qara', ru: 'Кафр-Кара', ar: 'كفر قرع', fr: 'Kafr Qara', hi: 'कफ़्र क़रा', uk: 'Кафр-Кара' },
  'ערערה': { en: 'Ar\'ara', ru: 'Арара', ar: 'عرعرة', fr: 'Ar\'ara', hi: 'अरारा', uk: 'Арара' },
  'זמר': { en: 'Zemer', ru: 'Земер', ar: 'زيمر', fr: 'Zemer', hi: 'ज़ेमेर', uk: 'Земер' },
  'כפר ברא': { en: 'Kafr Bara', ru: 'Кафр-Бара', ar: 'كفر برا', fr: 'Kafr Bara', hi: 'कफ़्र बरा', uk: 'Кафр-Бара' },
  'קלנסוואה': { en: 'Qalansawe', ru: 'Калансуа', ar: 'قلنسوة', fr: 'Qalansawe', hi: 'क़लनसवा', uk: 'Калансуа' },
};

/** Hebrew town → its name in `lang`, for every town that has one. */
export function cityNamesFor(lang: string): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [city, names] of Object.entries(CITY_NAMES)) {
    const n = names[lang as CityLang];
    if (n) out[city] = n;
  }
  return out;
}

/** Every name a town goes by, Hebrew first. */
export function allCityNames(city: string): string[] {
  return [city, ...Object.values(CITY_NAMES[city] ?? {})];
}

/**
 * What else a town is written as, in any language, under the ONE Hebrew name it
 * is stored, compared and shown by (24.12.2026). Where the table lists a town
 * twice (ת"א and תל אביב, נצרת עילית and נוף הגליל) the second key is here too.
 *
 * Only what the folding below cannot tell by itself: תקווה/תקוה, קרית/קריית,
 * hyphens, quote marks and Qiryat/Kiryat need no line of their own. A name that
 * is mostly a person's or a street's (ביאליק, מוצקין) is never one. A spelling
 * the table above stops using comes here: addresses and profiles hold it.
 */
export const TOWN_ALSO: Record<string, string[]> = {
  'תל אביב': ['ת"א', 'תל אביב יפו', 'ת"א יפו', 'יפו', 'יפו העתיקה', 'נמל יפו', 'Tel Aviv Yafo', 'Tel Aviv Jaffa', 'Yafo', 'Jaffa', 'Тель-Авив-Яффо', 'Тель-Авив-Яффа', 'Яффо', 'Яффа', 'تل أبيب يافا', 'يافا', 'तेल अवीव याफ़ो', 'याफ़ो', 'जाफ़ा'],
  'חיפה': ['קריית חיים', 'Kiryat Haim', 'Кирьят-Хаим', 'Hefa', 'हैफ़ा', 'Гайфа'],
  'ירושלים': ['י-ם', 'Yerushalayim', 'أورشليم القدس', 'أورشليم', 'يروشالايم', 'यरूशलेम', 'यरूशलम', 'जेरूसलम', 'येरुशलम'],
  'באר שבע': ['ב"ש', 'Beersheba', 'Беершеба', 'बीरशेबा', 'बेर शेवा'],
  'נתניה': ['Natanya', 'Натания', 'نتنيا', 'ناتانيا', 'नेतन्या'],
  'ראשון לציון': ['ראשל"צ', 'ראשלצ', 'Ришон-ле-Сион', 'Ришон', 'ريشون ليتسيون', 'ראשון', 'Rishon', 'רשל"צ'],
  'אשדוד': ['اسدود', 'Achdod'],
  'אשקלון': ['Ascalon', 'Аскалон', 'أشكلون', 'Achkelon'],
  'פתח תקוה': ['פ"ת', 'بيتح تكفا', 'بيتاح تكفا', 'بيتح تكفاه', 'पेतह तिकवा', 'פתח תיקווה'],
  'כפר סבא': ['כ"ס', 'Kfar Sava', 'Кфар-Сава', 'كفار سافا', 'कफ़र सबा'],
  'רעננה': ['रआनाना'],
  'הרצליה': ['הרצליה פיתוח', 'Hertzelia', 'Герцелия', 'Герцлія Пітуах', 'Herzliya Pituach', 'هرتسيليا', 'هرتزليا'],
  'נצרת': ['Nazaret', 'Natzrat', 'Нацрат', 'Natzeret', 'Нацерет'],
  'טבריה': ['Tveria', 'Tiberia', 'Тивериада', 'Тібериада', 'طبرية', 'तबरिया'],
  'אילת': ['Elat', 'Элат', 'एइलात'],
  'עכו': ['Akko', 'Acco', 'Akka', 'Saint Jean d\'Acre', 'Акка', 'Акра'],
  'חריש': ['हरिश'],
  'רחובות': ['Rehovoth'],
  'רמת גן': ['ר"ג', 'رامات جان', 'رمات جان', 'رمات جن', 'रामत गान'],
  'הוד השרון': ['Ход-Ашарон', 'Год-га-Шарон'],
  'קריית שמונה': ['Kiryat Chmona', 'Kiryat Shemona'],
  'קריית ביאליק': ['Кирьят-Биалик'],
  'מודיעין': ['מודיעין מכבים רעות', 'מכבים רעות', 'Modiin Maccabim Reut', 'Модиин-Маккабим-Реут', 'موديعين مكابيم ريعوت', 'موديعين-مكابيم-رعوت', 'मोदिइन-मकाबिम-रेउत'],
  'מודיעין עילית': ['מודיעין עלית', 'קריית ספר', 'Modiin Elit', 'Modiin Elite', 'Kiryat Sefer', 'Модиин-Элит', 'मोदीइन एलीत', 'Кирьят-Сефер'],
  'לוד': ['Lydda', 'Лидда'],
  'רמלה': ['Рамле', 'रामला'],
  'גבעת שמואל': ['Guivat Shmuel', 'Givat Chmouel'],
  'בני ברק': ['ב"ב', 'Bene Beraq', 'Bnei Beraq', 'بني باراك', 'بني براق', 'बनेई ब्राक'],
  'גבעתיים': ['جفعتايم', 'غفعتايم', 'جفعاتايم', 'جبعتايم', 'गिवतायिम'],
  'אור יהודה': ['Ор-Иегуда', 'Ор-Ехуда'],
  'יבנה': ['यव्ने'],
  'קריית גת': ['किर्यात गात'],
  'קריית מוצקין': ['किर्यात मोत्सकिन'],
  'נהריה': ['Наария', 'Нахария', 'نهريا'],
  'ראש העין': ['Рош-Аин', 'راس العين', 'راس هعاين', 'रोश हाऐन'],
  'גדרה': ['Gadera', 'جدارة', 'جديرا', 'गदेरा'],
  'נס ציונה': ['नेस त्सियोना'],
  'טירת כרמל': ['טירת הכרמל', 'Tirat HaCarmel', 'Tirat Hakarmel', 'Тират-а-Кармель', 'Тират-ха-Кармель', 'Тірат-га-Кармель', 'Tirat Karmel'],
  'בית שמש': ['Beit Chemech', 'بيت شمس'],
  'מעלה אדומים': ['معاليه أدوميم', 'माअले अदुमीम'],
  'זכרון יעקב': ['זיכרון יעקב', 'Зихрон-Яков', 'Зихрон', 'زخرون يعقوف', 'זכרון', 'זיכרון', 'Zichron', 'زخرون يعكوف'],
  'מגדל העמק': ['Migdal Emek', 'Мигдаль-а-Эмек', 'مجدال هعيمق'],
  'שדרות': ['سيديروت', 'शदेरोत', 'Sderoth', 'स्देरोत', 'Shderot'],
  'נתיבות': ['Netivoth'],
  'דימונה': ['डिमोना', 'ديمونة'],
  'מצפה רמון': ['मित्स्पे रामोन'],
  'אופקים': ['ओफ़किम'],
  'נשר': ['نشر'],
  'נוף הגליל': ['נצרת עילית', 'נצרת עלית', 'נצרת אילית', 'Nazareth Illit', 'Nazareth Elit', 'Natzrat Illit', 'Upper Nazareth', 'Назарет-Иллит', 'Назарет-Элит', 'Нацрат-Иллит', 'Нацерет-Иллит', 'Верхний Назарет', 'Ноф-Агалиль', 'نتسيرت عيليت', 'الناصرة العليا', 'نوف هجليل', 'नोफ़ हगलील', 'Nazaret Illit', 'Natzeret Illit'],
  'שפרעם': ['שפר עם', 'שפא עמר', 'Shefa Amr', 'Shefar Am', 'Шефа-Амр', 'शफ़राम', 'שפאעמר'],
  'צפת': ['Safad', 'Tzfat', 'Zefat', 'Сафед', 'त्सफ़ात', 'सफ़ेद'],
  'בית שאן': ['Beit Shan', 'بيت شان', 'Beit Chean'],
  'סח\'נין': ['סחנין', 'סכנין'],
  'אום אל-פחם': ['אום אלפחם', 'אום פחם', 'Umm el Fahem', 'Ум-эль-Фахем'],
  'מג\'ד אל-כרום': ['מג\'ד אלכרום', 'מגד כרום', 'Majd el Kurum', 'मज्द अल-करुम', 'Мадж-аль-Крум', 'Мадж-ель-Крум'],
  'באקה אל-גרביה': ['באקה', 'באקה אלגרביה', 'Baka al Garbiya', 'Baqa el Gharbiye', 'باقة', 'Бака-эль-Гарбие', 'बाक़ा अल-ग़र्बिय्ये'],
  'כפר קאסם': ['כפר קסם', 'Kafr Kasem', 'कफ़र क़ासिम'],
  'קלנסווה': ['קלנסוואה', 'Kalansua', 'Kalansawa', 'Qalansuwa', 'Калансава', 'Калансауэ'],
  'טייבה': ['טאיבה', 'א-טייבה', 'Tayba', 'Et Tayibe', 'तायिबे', 'טיבה'],
  'אור עקיבא': ['أور عقيبا'],
  'פרדס חנה-כרכור': ['פרדס חנה', 'כרכור', 'Karkur', 'Каркур', 'كركور', 'परदेस हन्ना-कारकुर'],
  'חדרה': ['Хедера', 'حديرة', 'حدارة', 'हादेरा'],
  'קדימה-צורן': ['קדימה', 'צורן', 'Kadima', 'Tzoran', 'Кадима', 'Цоран', 'قديما-تسوران', 'कदीमा-त्सोरेन', 'Кадима-Цорен'],
  'רמת השרון': ['Рамат-Ашарон', 'रामात हाशारोन'],
  'יהוד-מונוסון': ['יהוד', 'Yehud', 'Иегуд', 'Йехуд', 'Єгуд', 'يهود', 'Иехуд-Монасон', 'يهود موناسون', 'यहूद-मोनोसोन', 'Ехуд', 'यहूद'],
  'גני תקווה': ['جاني تكفا', 'गनेई तिक्वा', 'גני תיקווה', 'Гней-Тиква'],
  'אזור': ['अज़ूर'],
  'מבשרת ציון': ['מבשרת', 'Mevasseret', 'Мевасерет', 'مبشيرت تسيون', 'مفاسيريت صيون', 'Mévasséret Sion'],
  'גבעת זאב': ['جبعات زئيف', 'Guivat Zeev'],
  'ביתר עלית': ['ביתר עילית', 'ביתר', 'Betar Illit', 'Beitar', 'बेतार एलीत'],
  'רהט': ['राहट'],
  'ירוחם': ['Yeroham'],
  'כרמיאל': ['Karmi\'el'],
  'מעלות תרשיחא': ['מעלות', 'תרשיחא', 'Maalot', 'Маалот', 'ترشيحا', 'معلوت'],
  'עראבה': ['עראבה אל-בטוף', 'Arabeh'],
  'מגאר': ['מע\'אר', 'מר\'אר', 'Mghar', 'Mrar'],
  'דאלית אל-כרמל': ['דלית אל כרמל', 'דלית אלכרמל', 'דאלית אלכרמל', 'Daliat el Carmel', 'Daliat al Carmel'],
  'עוספיא': ['עספיא', 'עוספיה', 'עיספיא', 'Usfiya', 'Osfiya', 'Усфия'],
  'יקנעם עילית': ['יקנעם', 'יוקנעם', 'יוקנעם עילית', 'יקנעם עלית', 'يقنعام', 'योकनीम इलित'],
  'רמת ישי': ['रमात यिशाई'],
  'בנימינה': ['בנימינה גבעת עדה', 'Benyamina', 'Binyamina Givat Ada', 'Биньямина-Гиват-Ада', 'Беньямина'],
  'ג\'דיידה-מכר': ['ג\'דיידה', 'Jadeidi Makr'],
  'כסייפה': ['Kseife'],
  'שגב שלום': ['שקיב א-סלאם', 'Shaqib al Salam'],
  'קריית אונו': ['קרית אונו'],
  'כוכב יאיר': ['כוכב יאיר צור יגאל', 'Kochav Yair Tzur Yigal'],
  'קיסריה': ['Caesaria', 'Cesarea', 'Kesaria', 'Keysarya'],
  'תל שבע': ['תל א-סבע', 'Tel as Sabi'],
  'ערערה בנגב': ['ערוער'],
  'קרית ארבע': ['Kiryat Arba Hebron'],
  'קריית טבעון': ['קרית טבעון', 'טבעון', 'Tivon', 'Тивон'],
  'טובא-זנגריה': ['טובא', 'Tuba Zangariya'],
  'ג\'סר א-זרקא': ['ג\'סר אל זרקא', 'ג\'סר אזרקא', 'גיסר א זרקא', 'Jisr al Zarqa'],
};

/**
 * Those of the names above that are only a part of the town: a quarter of it, or
 * one of two that were joined. The town is stored by its one name, but a street
 * is looked for in the part that was written (lib/townLookup lookUpStreet).
 */
const TOWN_PARTS = [
  'יפו', 'יפו העתיקה', 'נמל יפו', 'Yafo', 'Jaffa', 'Яффо', 'Яффа', 'يافا', 'याफ़ो', 'जाफ़ा', 'קריית חיים', 'Kiryat Haim', 'Кирьят-Хаим',
  'הרצליה פיתוח', 'Герцлія Пітуах', 'Herzliya Pituach', 'מכבים רעות', 'קריית ספר', 'Kiryat Sefer', 'Кирьят-Сефер',
  'פרדס חנה', 'כרכור', 'Karkur', 'Каркур', 'كركور', 'קדימה', 'צורן', 'Kadima', 'Tzoran', 'Кадима', 'Цоран',
  'יהוד', 'Yehud', 'Иегуд', 'Йехуд', 'Єгуд', 'Ехуд', 'يهود', 'यहूद', 'מעלות', 'תרשיחא', 'Maalot', 'Маалот', 'ترشيحا', 'معلوت',
  'ג\'דיידה', 'טובא',
];

/**
 * Text as people type it, for comparing: accents, niqqud and the vowel marks of
 * Arabic, ״ and ", hyphens and spaces, קרית and קריית, וו and ו, יי and י, and
 * case. Both sides of a comparison go through it. lib/search normText is this.
 */
export function foldText(s: string | null | undefined): string {
  return bareText(s).replace(/וו/g, 'ו').replace(/יי/g, 'י');
}

/** The same without the doubled vav and yod: ריינה is a town, and רינה a woman's name. */
export function bareText(s: string | null | undefined): string {
  return String(s ?? '')
    // The hidden marks that come along with copied right-to-left text.
    .replace(/[\u200b-\u200f\u202a-\u202e\u2066-\u2069\ufeff]/g, '')
    // Letters apart from their marks: accents (Pardès, Césarée), Hebrew niqqud
    // (but not the maqaf, a hyphen), the Devanagari dot, й/ё — each matches
    // its plain spelling.
    .normalize('NFD')
    .replace(/[\u0300-\u036f\u0591-\u05BD\u05BF-\u05C7]/g, '')
    // The gershayim of a Hebrew abbreviation — the mark before a word's last
    // letter, in ת"א, ראשל"צ, כ"ס — is kept, as one plain ": typed ״, ” or ",
    // it is the same abbreviation. Dropping it made ת"א the letters תא, which
    // also sit inside "קריית אתא" and at the start of "תאיר": the abbreviation
    // found the wrong town's cleaners, and two letters of a name jumped the
    // map to Tel Aviv.
    // (Two apostrophes typed for it count as the same mark.)
    .replace(/([\u05D0-\u05EA])(?:[״”“"]|''|׳׳)([\u05D0-\u05EA])(?![\u05D0-\u05EA])/g, '$1\uE000$2')
    // Every other quote mark and apostrophe goes: ג'לג'וליה is גלגוליה, Be'er
    // is Beer, Кір'ят and Кірʼят are one spelling.
    .replace(/[״”“"׳’‘ʼ'`´]/g, '')
    .replace(/\uE000/g, '"')
    // Arabic: alef with or without hamza, final ya, ta marbuta, and the
    // vowel marks and stretching that do not change a word.
    .replace(/[أإآٱ]/g, 'ا').replace(/ى/g, 'ي').replace(/ة/g, 'ه')
    .replace(/[\u064B-\u065F\u0670ـ]/g, '')
    // Devanagari nukta (ज़ / ज), Russian ё.
    .replace(/\u093C/g, '').replace(/ё/g, 'е').replace(/Ё/g, 'Е')
    .replace(/[-־–—\u2011]/g, ' ')
    .replace(/קריית/g, 'קרית')
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase();
}

/**
 * One word of a town's name in another language, to the spelling its variants
 * share: Qiryat/Kiriat, Petach/Petah, Tikvah/Tikva, Tzfat/Tsfat, Кирьят/Кір'ят,
 * الناصرة/ناصرة. Used only to compare one name with another, never to show one.
 */
function sharedSpelling(word: string): string {
  if (UPPER.test(word)) return 'עילית';
  if (/[a-z]/.test(word)) {
    return word.replace(/q/g, 'k').replace(/w/g, 'v').replace(/[ck]h/g, 'h').replace(/gh/g, 'g').replace(/t[sz]/g, 'z').replace(/ou/g, 'u')
      .replace(/y/g, 'i').replace(/([aeiou])h$/, '$1').replace(/^(?:kafr|kufr|kefar)$/, 'kfar').replace(/^(?:bet|beth|bait)$/, 'beit');
  }
  if (/[\u0400-\u04ff]/.test(word)) {
    return word.replace(/[ьъ]/g, '').replace(/э|є/g, 'е').replace(/і/g, 'и').replace(/ґ/g, 'г')
      .replace(/ия/g, 'я').replace(/^кириат$/, 'кирят').replace(/^(?:кафр|кефар)$/, 'кфар').replace(/^бет$/, 'беит');
  }
  if (/[\u0620-\u064a]/.test(word)) {
    // غ and ج: both are written for the Hebrew ג (كريات غات, كريات جات).
    return word.replace(/^(?:قريات|قريه|كيريات|كريت)$/, 'كريات').replace(/^كفار$/, 'كفر').replace(/^ال(?=..)/, '').replace(/غ/g, 'ج');
  }
  return word.replace(/^(?:किर्यत|किरयात|किरयत)$/, 'किर्यात');
}
/**
 * "Upper", in every spelling people use: Illit, Elit, Eilit, Элит, عليت, इलित. It
 * makes another town of the name before it — נצרת עילית is נוף הגליל, not נצרת —
 * and "Nazareth Eilit" was read as נצרת (review 24.12.2026). אילת is not one.
 */
const UPPER = /^(?:עי?לית|אי?לית|[ei]+l+ite?|[еэєиі]+л+[иі]т|(?:عي?|ا?ي)ليت|[इईएऐ]ल(?:्ल)?[िी]त)$/;

/** A name as it is looked up. In Hebrew word by word (בתים is not בת ים); in other scripts the spaces do not count (Rishon LeZion, Rishon le Zion). */
function townKey(folded: string): string {
  const words = folded.split(/[\s,.;:()/!?]+/).filter(Boolean);
  if (words.length === 0) return '';
  if (/[\u05D0-\u05EA]/.test(folded)) return words.map((w) => (UPPER.test(w) ? 'עילית' : w)).join(' ');
  // "Umm el-Fahm" is "Umm al-Fahm"; El-Ad and Karmi-el are names of their own.
  return words.map((w, i) => (w === 'el' && i > 0 && i < words.length - 1 ? 'al' : sharedSpelling(w))).join('').replace(/([a-z\u0400-\u04ff])\1+/g, '$1');
}

/**
 * One word of a town whose name has more (ביתר, מעלות, צורן, Rishon): another
 * place has it in its name too — מבוא ביתר, a moshav, came out as ביתר עלית
 * (review 24.12.2026). Not an abbreviation, and not a name the table has itself.
 */
const isShort = (name: string, town: string): boolean => /[\s-]/.test(town) && !/[\s\-"]/.test(name)
  && !Object.prototype.hasOwnProperty.call(CITY_NAMES, name) && !WHOLE.includes(name);
const WHOLE = ['ראשלצ', 'Beersheba', 'Беершеба', 'बीरशेबा'];
/** Hindi for "white" as well: a white house is not in צפת, though a line that says only this is. */
const WORDS = ['सफ़ेद'];
const shortNames = new Set<string>();
const partNames = new Set<string>();

let spellings: Map<string, string> | null = null;
function townSpellings(): Map<string, string> {
  if (spellings) return spellings;
  const map = new Map<string, string>();
  const add = (name: string, town: string) => {
    const bare = townKey(bareText(name));
    if (bare && !map.has(bare)) map.set(bare, town);
    // A short name with a letter fewer is another word (רינה): only as written.
    const folded = townKey(foldText(name));
    if (folded.length >= 5 && !map.has(folded)) map.set(folded, town);
  };
  // The one name of each town first, then what it is also called, then the rest of the table.
  const oneName: Record<string, string> = {};
  for (const [town, also] of Object.entries(TOWN_ALSO)) for (const n of also) if (Object.prototype.hasOwnProperty.call(CITY_NAMES, n)) oneName[n] = town;
  for (const city of Object.keys(CITY_NAMES)) add(city, oneName[city] ?? city);
  for (const city of Object.keys(CITY_NAMES)) for (const n of Object.values(CITY_NAMES[city])) add(n, oneName[city] ?? city);
  for (const [town, also] of Object.entries(TOWN_ALSO)) for (const n of also) { add(n, town); if (isShort(n, town) || WORDS.includes(n)) shortNames.add(townKey(bareText(n))); }
  for (const n of TOWN_PARTS) partNames.add(townKey(bareText(n)));
  return (spellings = map);
}

/** How this text is found among the names; '' when it is none of them. */
function nameKey(text: string | null | undefined): string {
  const s = String(text ?? '');
  // No town's name is longer, and any account can write a text of any length.
  if (!s || s.length > 60) return '';
  const map = townSpellings();
  const bare = townKey(bareText(s));
  if (map.has(bare)) return bare;
  // Under five letters the folded text is another word: איילת, a woman's name and
  // the first word of the kibbutz איילת השחר, was read as אילת (review 24.12.2026).
  const folded = townKey(foldText(s));
  return folded.length >= 5 && map.has(folded) ? folded : '';
}

/**
 * The one Hebrew name of the town this text names, in any accepted spelling and
 * any of the seven languages; '' when the text is not a listed town's name, and
 * nothing else. The town inside an address is read by lib/cityFromAddress, which
 * asks here; everything that saves or compares a town goes through one of the
 * two (24.12.2026: פתח תקווה, Хайфа and Haifa were each a town of their own).
 *
 * `inside`: the text stands beside other words, in a longer name. One word of a
 * town's name is not the town there (isShort).
 */
export function townNamed(text: string | null | undefined, inside?: boolean): string {
  const key = nameKey(text);
  return key && !(inside === true && shortNames.has(key)) ? townSpellings().get(key) ?? '' : '';
}

/** Is this a name of only a part of its town — יפו, קריית חיים, צורן? (TOWN_PARTS) */
export function partOfTown(text: string | null | undefined): boolean {
  const key = nameKey(text);
  return !!key && partNames.has(key);
}

/** The names a town goes by besides those of the table: the same place in the search. */
export function otherTownNames(city: string): string[] {
  return Object.prototype.hasOwnProperty.call(TOWN_ALSO, city) ? TOWN_ALSO[city] : [];
}

/**
 * A town as it is stored — in Hebrew, whichever of its names was typed. Only
 * from Hebrew can every screen name it in its own reader's language. What is
 * not one of our towns stays as typed.
 */
export function townInHebrew(typed: string): string {
  const v = String(typed ?? '').trim();
  return townNamed(v) || v;
}
