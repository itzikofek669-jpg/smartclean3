/**
 * Demo data for the store screenshots — LOCAL EMULATOR ONLY.
 *
 * The everyday seed (A-M-Clean/scripts/seed-emulator.mjs) is built to break
 * things: names inside city names, a cleaner with no city, one-pixel photos.
 * Screenshots need the opposite — a believable Tel Aviv list with full
 * profiles — so this file seeds that, on its own, into a fresh emulator:
 *
 *   cd ~/Projects/A-M-Clean && npm run emulators          # Java 21
 *   node ~/Projects/smartclean3/store/seed-store-demo.mjs
 *   cd ~/Projects/smartclean3 && EXPO_PUBLIC_USE_EMULATOR=1 npx expo run:ios
 *
 * Every name, rating and review here is invented for the screenshots. Nothing
 * of it may ever be written to the live project: the URLs below are the
 * emulator's, and the emulator is wiped when it stops.
 */
const PROJECT = 'smartclean1-db1fb';
const FIRESTORE = `http://127.0.0.1:8085/v1/projects/${PROJECT}/databases/(default)/documents`;
const AUTH = 'http://127.0.0.1:9099/identitytoolkit.googleapis.com/v1/accounts';

// Emulator-only test values. Short on purpose: the simulator refuses a paste
// from the Mac, so they are typed one on-screen key at a time.
export const DEMO_CLIENT = { email: 'a@a.co', password: 'aaaa1111' };
export const DEMO_CLEANER = { email: 'c@a.co', password: 'aaaa1111' };

function val(v) {
  if (v === null || v === undefined) return { nullValue: null };
  if (typeof v === 'boolean') return { booleanValue: v };
  if (typeof v === 'number') return { doubleValue: v };
  if (typeof v === 'string') return { stringValue: v };
  if (Array.isArray(v)) return { arrayValue: { values: v.map(val) } };
  if (typeof v === 'object') return { mapValue: { fields: fields(v) } };
  throw new Error('unsupported value: ' + typeof v);
}
const fields = (o) => Object.fromEntries(Object.entries(o).map(([k, v]) => [k, val(v)]));

async function put(path, data) {
  const res = await fetch(`${FIRESTORE}/${path}`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json', Authorization: 'Bearer owner' },
    body: JSON.stringify({ fields: fields(data) }),
  });
  if (!res.ok) throw new Error(`${path}: ${res.status} ${await res.text()}`);
}

async function makeUser({ email, password }) {
  const signUp = await fetch(`${AUTH}:signUp?key=fake-api-key`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, password, returnSecureToken: true }),
  });
  if (!signUp.ok) throw new Error(`signUp ${email}: ${await signUp.text()}`);
  const { localId, idToken } = await signUp.json();
  await fetch(`${AUTH}:update?key=fake-api-key`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: 'Bearer owner' },
    body: JSON.stringify({ localId, emailVerified: true, idToken }),
  });
  return localId;
}

const ymdOf = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const inDays = (n) => { const d = new Date(); d.setDate(d.getDate() + n); return ymdOf(d); };
const daysAgoIso = (n) => new Date(Date.now() - n * 86400000).toISOString();

const DAY = (start, end) => ({ active: true, start, end });
const OFF = { active: false, start: 9, end: 18 };
const WEEK = { sun: DAY(8, 17), mon: DAY(8, 17), tue: DAY(8, 17), wed: DAY(8, 17), thu: DAY(8, 15), fri: DAY(8, 13), sat: OFF };

const CLEANERS = [
  { name: 'מיכל אברהם', city: 'תל אביב', lat: 32.0809, lng: 34.7806, price: 75,
    types: ['ניקיון רגיל', 'חלונות', 'ניקוי לפסח'], languages: ['he', 'en'], payment: ['cash', 'bit', 'paybox'],
    bio: 'מנקה כבר 8 שנים בתל אביב והסביבה. יסודית, דייקנית ומביאה חומרים משלי. מתמחה בדירות ובניקיון לפני מעבר.',
    rating: 4.9, reviewCount: 38, bringSupplies: true },
  { name: 'אולגה קוזלוב', city: 'רמת גן', lat: 32.0823, lng: 34.8140, price: 70,
    types: ['ניקיון רגיל', 'לאחר שיפוץ', 'ניקיון משרדים'], languages: ['he', 'ru'], payment: ['cash', 'bit'],
    bio: 'ניסיון של 12 שנה בבתים ובמשרדים. אחרי שיפוץ — מורידה אבק וצבע עד שהדירה מוכנה לכניסה.',
    rating: 4.8, reviewCount: 52, bringSupplies: true },
  { name: 'סמיר חורי', city: 'גבעתיים', lat: 32.0717, lng: 34.8106, price: 80,
    types: ['חלונות', 'ניקוי חדר מדרגות', 'ניקיון משרדים'], languages: ['he', 'ar', 'en'], payment: ['cash', 'bit', 'paybox'],
    bio: 'חלונות בכל גובה, חדרי מדרגות ומשרדים קטנים. עובד עם ציוד מקצועי ומגיע בזמן.',
    rating: 4.7, reviewCount: 27, bringSupplies: true },
  { name: 'רונית שגיא', city: 'תל אביב', lat: 32.0705, lng: 34.7745, price: 85,
    types: ['ניקיון רגיל', 'סידורי בגדים וארונות', 'ניקיון אחרי אירוע'], languages: ['he', 'fr'], payment: ['bit', 'paybox'],
    bio: 'אוהבת בית מסודר. ניקיון שבועי, סידור ארונות וניקיון אחרי אירוע — הכול במקום אחד.',
    rating: 5, reviewCount: 19, bringSupplies: false },
  { name: 'טטיאנה מלניק', city: 'בת ים', lat: 32.0167, lng: 34.7500, price: 65,
    types: ['ניקיון רגיל', 'ניקוי לפסח'], languages: ['he', 'uk', 'ru'], payment: ['cash'],
    bio: 'ניקיון בית שבועי או חד־פעמי. עבודה שקטה ומסודרת, עם המלצות מלקוחות קבועים.',
    rating: 4.6, reviewCount: 14, bringSupplies: false },
  { name: 'דניאל פרץ', city: 'הרצליה', lat: 32.1663, lng: 34.8436, price: 90,
    types: ['ניקיון משרדים', 'לאחר שיפוץ', 'מחסן ועליית גג'], languages: ['he', 'en'], payment: ['bit', 'paybox', 'bank'],
    bio: 'ניקיון משרדים בערבים וניקיון אחרי שיפוץ. אפשר לתאם גם לשבוע הבא.',
    rating: 4.8, reviewCount: 31, bringSupplies: true },
];

const REVIEWS = [
  ['שירה ל.', 5, 'הגיעה בדיוק בזמן, הבית מבריק. כבר קבענו לשבוע הבא.'],
  ['אבי מ.', 5, 'עבודה יסודית מאוד, גם במקומות שאף אחד לא מנקה.'],
  ['נטע כ.', 5, 'נעימה, מקצועית וזריזה. ממליצה בלב שלם.'],
  ['יונתן ר.', 4, 'עבודה טובה. הגיע עשר דקות באיחור אבל עדכן מראש בצ׳אט.'],
  ['הדס ב.', 5, 'אחרי שיפוץ הדירה הייתה מוכנה לכניסה באותו יום.'],
];

const cleanerUids = [];
for (const [i, c] of CLEANERS.entries()) {
  const uid = await makeUser({ email: `demo-cleaner${i}@test.local`, password: DEMO_CLIENT.password });
  await put(`users/${uid}`, {
    role: 'cleaner', name: c.name, city: c.city, region: 'center', workAreas: ['center'],
    types: c.types, price: c.price, rating: c.rating, reviewCount: c.reviewCount,
    available: true, emailVerified: true, identityVerified: true,
    availability: WEEK, availabilitySet: true, maxDistance: 25, isMobile: true,
    lat: c.lat, lng: c.lng, bio: c.bio, languages: c.languages, payment: c.payment,
    bringSupplies: c.bringSupplies, showPhone: false,
  });
  for (const [k, [who, stars, text]] of REVIEWS.slice(0, 3 + (i % 3)).entries()) {
    await put(`users/${uid}/reviews/demo${k}`, {
      authorId: `demo-author-${k}`, stars, rating: stars, text,
      authorName: who, clientName: who, createdAt: daysAgoIso(3 + k * 9 + i),
    });
  }
  cleanerUids.push({ uid, ...c });
}

const clientUid = await makeUser(DEMO_CLIENT);
await put(`users/${clientUid}`, { role: 'client', name: 'נועה כהן', city: 'תל אביב', emailVerified: true });

// The provider's side: a profile to sign in as, with a diary and a board.
const me = await makeUser(DEMO_CLEANER);
await put(`users/${me}`, {
  role: 'cleaner', name: 'יעל דהן', city: 'רמת השרון', region: 'center', workAreas: ['center'],
  types: ['ניקיון רגיל', 'חלונות'], price: 75, rating: 4.9, reviewCount: 84,
  // A level as the server would have written it, so the diary does not open on "no level yet".
  level: 'silver',
  levelStats: { good: 82, reviews: 84, rating: 4.9, reviews90: 12, rating90: 4.9, jobs: 90, cancels: 1, months: 8 },
  available: true, emailVerified: true, availability: WEEK, availabilitySet: true,
  maxDistance: 25, lat: 32.1461, lng: 34.8394, languages: ['he', 'en'], payment: ['cash', 'bit'],
  bio: 'מנקה כבר 8 שנים בתל אביב והסביבה.',
});

// The client's bookings: one approved for tomorrow, one done and rated.
const michal = cleanerUids[0];
const olga = cleanerUids[1];
await put('bookings/demo-upcoming', {
  status: 'confirmed', open: false, clientUid, clientName: 'נועה כהן',
  cleanerId: michal.uid, cleanerName: michal.name,
  bookingDate: inDays(1), startTime: '09:00', hours: 3,
  serviceType: 'ניקיון רגיל', serviceTypes: ['ניקיון רגיל'], addrCity: 'תל אביב',
  pricePerHour: 75, total: 225, createdAt: daysAgoIso(2),
});
await put('bookings/demo-upcoming/private/details', { address: 'שלמה המלך 40, תל אביב', notes: 'קומה 3, יש מעלית' });
await put('bookings/demo-done', {
  status: 'done', open: false, clientUid, clientName: 'נועה כהן',
  cleanerId: olga.uid, cleanerName: olga.name,
  bookingDate: inDays(-6), startTime: '10:00', hours: 4,
  serviceType: 'לאחר שיפוץ', serviceTypes: ['לאחר שיפוץ'], addrCity: 'תל אביב',
  pricePerHour: 70, total: 280, createdAt: daysAgoIso(9),
  cleanerRating: 5, cleanerReviewText: 'הדירה מוכנה לכניסה. תודה!', reviewRequired: false, reviewedAt: daysAgoIso(5),
});
await put('bookings/demo-done/private/details', { address: 'שלמה המלך 40, תל אביב', notes: '' });

// A conversation with the provider booked for tomorrow.
const chatId = [clientUid, michal.uid].sort().join('_');
const CHAT = [
  [clientUid, 'היי מיכל, אפשר מחר ב-9:00? שלושה חדרים ומרפסת', 140],
  [michal.uid, 'בשמחה! אני מביאה חומרים. יש חניה ליד הבניין?', 132],
  [clientUid, 'יש כחול־לבן ברחוב, ואני משאירה מפתח אצל השכנה בקומה 3', 120],
  [michal.uid, 'מעולה, נתראה מחר ב-9:00 👍', 6],
];
for (const [k, [from, text, minsAgo]] of CHAT.entries()) {
  await put(`chats/${chatId}/messages/demo${k}`, {
    type: 'text', text, fromUid: from, createdAt: new Date(Date.now() - minsAgo * 60000).toISOString(),
  });
}
await put(`chats/${chatId}`, {
  participants: [clientUid, michal.uid],
  participantNames: { [clientUid]: 'נועה כהן', [michal.uid]: michal.name },
  lastMessage: CHAT[CHAT.length - 1][1],
  lastMessageAt: new Date(Date.now() - 6 * 60000).toISOString(),
  unreadBy: [clientUid],
});

// The board the provider sees: open jobs around Tel Aviv, city only.
const JOBS = [
  { client: 'רותם ל.', city: 'תל אביב', svc: 'ניקיון רגיל', lat: 32.0853, lng: 34.7818, day: 1, at: '10:00', h: 3, pph: 80 },
  { client: 'אורן כ.', city: 'רמת גן', svc: 'ניקיון משרדים', lat: 32.0684, lng: 34.8248, day: 4, at: '17:00', h: 2, pph: 85 },
  { client: 'גלית ש.', city: 'גבעתיים', svc: 'חלונות', lat: 32.0717, lng: 34.8106, day: 5, at: '08:00', h: 2, pph: 80 },
  { client: 'משה א.', city: 'חולון', svc: 'ניקוי לפסח', lat: 32.0158, lng: 34.7874, day: 6, at: '09:00', h: 5, pph: 75 },
];
for (const [i, j] of JOBS.entries()) {
  await put(`bookings/demo-job${i}`, {
    open: true, status: 'pending', cleanerId: '', cleanerName: '',
    // Someone else's jobs: under the demo client they would fill her own bookings screen.
    clientUid: `demo-board-client-${i}`, clientName: j.client, bookingDate: inDays(j.day), startTime: j.at, hours: j.h,
    serviceType: j.svc, serviceTypes: [j.svc], addrCity: j.city, lat: j.lat, lng: j.lng,
    pricePerHour: j.pph, total: j.pph * j.h, createdAt: new Date(Date.now() - i * 900000).toISOString(), origin: 'board',
  });
}
// The provider's own diary: an approved job tomorrow afternoon.
await put('bookings/demo-mine', {
  // Another client, so the demo client's own bookings screen shows only her booking with Michal.
  status: 'confirmed', open: false, clientUid: 'demo-diary-client', clientName: 'דנה לוי',
  cleanerId: me, cleanerName: 'יעל דהן',
  bookingDate: inDays(1), startTime: '14:00', hours: 3,
  serviceType: 'ניקיון רגיל', serviceTypes: ['ניקיון רגיל'], addrCity: 'תל אביב',
  pricePerHour: 75, total: 225, createdAt: daysAgoIso(1),
});
await put('bookings/demo-mine/private/details', { address: 'בן יהודה 120, תל אביב', notes: 'יש חתול, הוא ידידותי' });

console.log(`demo: ${CLEANERS.length} providers, client ${DEMO_CLIENT.email}, provider ${DEMO_CLEANER.email} (password in this file)`);
