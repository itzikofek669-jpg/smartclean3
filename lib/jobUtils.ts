import { cityFromAddress, readTownsWith } from './cityFromAddress';
import { foldText as normText, townNamed } from './cityNames';
import { addressParts } from './addressLine';
/**
 * Pure helpers shared by the app's screens — geography, job time windows and
 * small text utilities.
 *
 * These all used to live inside app/home.tsx, a 6,500-line file where they sat
 * between UI components and Firestore listeners. They are pure functions of
 * their arguments with no React and no I/O, so keeping them there only made the
 * screen harder to read and the helpers impossible to reuse — profile.tsx and
 * support.tsx each reimplemented parts of them.
 *
 * The web app has its own copies of the same logic (A-M-Clean-web/src/lib);
 * they must stay in step, because both write to the same Firestore collections.
 */


// ── Cities & coordinates ─────────────────────────────────────────────────────

export const CITY_COORDS: Record<string, { lat: number; lng: number }> = {
  'תל אביב':        { lat: 32.087, lng: 34.789 }, 'חיפה':           { lat: 32.794, lng: 34.989 },
  'ירושלים':        { lat: 31.782, lng: 35.218 }, 'באר שבע':        { lat: 31.252, lng: 34.791 },
  'נתניה':          { lat: 32.329, lng: 34.857 }, 'ראשון לציון':    { lat: 31.971, lng: 34.789 },
  'אשדוד':          { lat: 31.804, lng: 34.655 }, 'אשקלון':         { lat: 31.668, lng: 34.571 },
  'פתח תקוה':       { lat: 32.089, lng: 34.888 }, 'כפר סבא':        { lat: 32.175, lng: 34.907 },
  'הרצליה':         { lat: 32.165, lng: 34.843 }, 'נצרת':           { lat: 32.699, lng: 35.303 },
  'טבריה':          { lat: 32.795, lng: 35.531 }, 'אילת':           { lat: 29.558, lng: 34.952 },
  'עכו':            { lat: 32.928, lng: 35.082 }, 'חריש':           { lat: 32.458, lng: 35.041 },
  'רחובות':         { lat: 31.894, lng: 34.811 }, 'בת ים':          { lat: 32.022, lng: 34.750 },
  'רמת גן':         { lat: 32.082, lng: 34.813 }, 'הוד השרון':      { lat: 32.150, lng: 34.887 },
  'עפולה':          { lat: 32.607, lng: 35.290 }, 'קריית שמונה':    { lat: 33.207, lng: 35.570 },
  'מודיעין':        { lat: 31.898, lng: 35.010 }, 'מודיעין עילית':  { lat: 31.930, lng: 35.043 },
  'לוד':            { lat: 31.952, lng: 34.895 }, 'רמלה':           { lat: 31.929, lng: 34.874 },
  'גבעת שמואל':     { lat: 32.078, lng: 34.848 }, 'בני ברק':        { lat: 32.084, lng: 34.833 },
  'גבעתיים':        { lat: 32.073, lng: 34.813 }, 'חולון':          { lat: 32.010, lng: 34.779 },
  'אור יהודה':      { lat: 32.029, lng: 34.856 }, 'יבנה':           { lat: 31.877, lng: 34.741 },
  'קריית אתא':      { lat: 32.808, lng: 35.107 }, 'קריית גת':       { lat: 31.607, lng: 34.771 },
  'קריית מלאכי':   { lat: 31.730, lng: 34.737 }, 'קריית ביאליק':   { lat: 32.834, lng: 35.087 },
  'קריית מוצקין':  { lat: 32.835, lng: 35.074 }, 'קריית ים':       { lat: 32.854, lng: 35.066 },
  'נהריה':          { lat: 33.002, lng: 35.098 }, 'נצרת עילית':     { lat: 32.706, lng: 35.318 },
  'ראש העין':       { lat: 32.095, lng: 34.957 }, 'אלעד':           { lat: 32.053, lng: 34.952 },
  'יהוד':           { lat: 32.030, lng: 34.888 }, 'מזכרת בתיה':     { lat: 31.851, lng: 34.841 },
  'גדרה':           { lat: 31.812, lng: 34.779 }, 'נס ציונה':       { lat: 31.930, lng: 34.797 },
  'ראשל"צ':         { lat: 31.971, lng: 34.789 }, 'ת"א':            { lat: 32.087, lng: 34.789 },
  'פ"ת':            { lat: 32.089, lng: 34.888 }, 'ר"ג':            { lat: 32.082, lng: 34.813 },
  'ב"ב':            { lat: 32.084, lng: 34.833 }, 'כ"ס':            { lat: 32.175, lng: 34.907 },
  'טירת כרמל':      { lat: 32.759, lng: 34.970 }, 'דלית אל כרמל':  { lat: 32.703, lng: 35.034 },
  'עמק יזרעאל':    { lat: 32.600, lng: 35.200 }, 'בית שמש':        { lat: 31.743, lng: 34.988 },
  'מעלה אדומים':   { lat: 31.773, lng: 35.296 }, 'אריאל':          { lat: 32.106, lng: 35.185 },
  'זכרון יעקב':    { lat: 32.568, lng: 34.953 }, 'פרדס חנה':       { lat: 32.471, lng: 34.964 },
  'מגדל העמק':      { lat: 32.677, lng: 35.238 },
  'שדרות':          { lat: 31.524, lng: 34.596 }, 'נתיבות':         { lat: 31.421, lng: 34.594 },
  'דימונה':         { lat: 31.069, lng: 35.033 }, 'ערד':            { lat: 31.258, lng: 35.214 },
  'מצפה רמון':     { lat: 30.612, lng: 34.803 }, 'אופקים':         { lat: 31.312, lng: 34.620 },
  // ערים נוספות
  'נשר':            { lat: 32.772, lng: 35.031 }, 'נוף הגליל':      { lat: 32.706, lng: 35.318 },
  'שפרעם':          { lat: 32.804, lng: 35.169 }, 'צפת':            { lat: 32.965, lng: 35.497 },
  'בית שאן':        { lat: 32.498, lng: 35.499 }, 'יוקנעם':         { lat: 32.658, lng: 35.106 },
  'סח\'נין':        { lat: 32.856, lng: 35.302 }, 'טמרה':           { lat: 32.862, lng: 35.197 },
  'אום אל-פחם':     { lat: 32.526, lng: 35.152 }, 'מג\'ד אל-כרום': { lat: 32.908, lng: 35.255 },
  'באקה אל-גרביה':  { lat: 32.418, lng: 35.042 }, 'כפר קאסם':      { lat: 32.116, lng: 34.977 },
  'קלנסווה':        { lat: 32.284, lng: 34.978 }, 'טייבה':          { lat: 32.267, lng: 35.009 },
  'אור עקיבא':      { lat: 32.508, lng: 34.921 }, 'פרדס חנה-כרכור': { lat: 32.471, lng: 34.968 },
  'חדרה':           { lat: 32.435, lng: 34.919 }, 'כפר יונה':       { lat: 32.322, lng: 34.939 },
  'קדימה-צורן':     { lat: 32.276, lng: 34.913 }, 'רמת השרון':      { lat: 32.146, lng: 34.840 },
  'יהוד-מונוסון':   { lat: 32.030, lng: 34.888 }, 'גני תקווה':      { lat: 32.062, lng: 34.875 },
  'שוהם':           { lat: 31.998, lng: 34.942 }, 'אזור':           { lat: 32.020, lng: 34.818 },
  'מבשרת ציון':     { lat: 31.808, lng: 35.156 }, 'גבעת זאב':       { lat: 31.862, lng: 35.169 },
  'ביתר עלית':      { lat: 31.697, lng: 35.120 }, 'מודיעין עלית':   { lat: 31.930, lng: 35.043 },
  'רהט':            { lat: 31.393, lng: 34.754 }, 'ירוחם':          { lat: 30.987, lng: 34.930 },
  // ── Added: northern and Arab-majority towns, Negev townships and small
  //    Sharon/Carmel towns that had no entry. A missing town is not cosmetic:
  //    getCoordsForCleaner falls back to a region centroid, so a real cleaner
  //    living there is drawn tens of kilometres from where they actually are,
  //    and the home-screen city search offers nothing when a client types it.
  'כרמיאל': { lat: 32.916, lng: 35.295 }, 'מעלות תרשיחא': { lat: 33.017, lng: 35.270 },
  'סחנין': { lat: 32.865, lng: 35.300 }, 'עראבה': { lat: 32.851, lng: 35.337 },
  'מגאר': { lat: 32.889, lng: 35.406 }, 'ירכא': { lat: 32.955, lng: 35.200 },
  'כפר יאסיף': { lat: 32.955, lng: 35.162 }, 'כאבול': { lat: 32.868, lng: 35.213 },
  'כפר מנדא': { lat: 32.810, lng: 35.257 }, 'ריינה': { lat: 32.730, lng: 35.310 },
  'יפיע': { lat: 32.690, lng: 35.276 }, 'אכסאל': { lat: 32.680, lng: 35.330 },
  'דאלית אל-כרמל': { lat: 32.695, lng: 35.053 }, 'עוספיא': { lat: 32.708, lng: 35.068 },
  'קצרין': { lat: 32.991, lng: 35.689 }, 'מטולה': { lat: 33.279, lng: 35.579 },
  'ראש פינה': { lat: 32.969, lng: 35.542 }, 'יקנעם עילית': { lat: 32.656, lng: 35.110 },
  'בנימינה': { lat: 32.515, lng: 34.950 }, 'אבן יהודה': { lat: 32.270, lng: 34.888 },
  'תל מונד': { lat: 32.250, lng: 34.918 }, 'גן יבנה': { lat: 31.786, lng: 34.706 },
  'קרית עקרון': { lat: 31.869, lng: 34.820 }, 'טירה': { lat: 32.234, lng: 34.950 },
  "ג'לג'וליה": { lat: 32.150, lng: 34.955 }, "בית ג'ן": { lat: 32.966, lng: 35.379 },
  "ג'דיידה-מכר": { lat: 32.928, lng: 35.144 }, 'אבו סנאן': { lat: 32.956, lng: 35.170 },
  'מיתר': { lat: 31.325, lng: 34.930 }, 'להבים': { lat: 31.371, lng: 34.817 },
  'עומר': { lat: 31.267, lng: 34.848 }, 'כסייפה': { lat: 31.245, lng: 35.095 },
  'שגב שלום': { lat: 31.187, lng: 34.842 }, 'חורה': { lat: 31.294, lng: 34.947 },
  'כפר ורדים': { lat: 32.995, lng: 35.270 }, 'שלומי': { lat: 33.073, lng: 35.147 },
  'מעיליא': { lat: 33.028, lng: 35.258 }, 'פקיעין': { lat: 32.978, lng: 35.334 },

  'רעננה':             { lat: 32.184, lng: 34.871 }, 'קרית אונו':         { lat: 32.064, lng: 34.855 },
  'קריית אונו':        { lat: 32.064, lng: 34.855 }, 'באר יעקב':          { lat: 31.943, lng: 34.833 },
  'בית דגן':           { lat: 32, lng: 34.833 }, 'סביון':             { lat: 32.05, lng: 34.883 },
  'כפר שמריהו':        { lat: 32.189, lng: 34.82 }, 'פרדסיה':            { lat: 32.307, lng: 34.91 },
  'כוכב יאיר':         { lat: 32.22, lng: 34.994 }, 'צור יגאל':          { lat: 32.215, lng: 34.989 },
  'אלפי מנשה':         { lat: 32.173, lng: 35.016 }, 'אורנית':            { lat: 32.131, lng: 34.992 },
  'אלקנה':             { lat: 32.112, lng: 35.035 }, 'שערי תקווה':        { lat: 32.116, lng: 35.029 },
  'קרני שומרון':       { lat: 32.174, lng: 35.096 }, 'עמנואל':            { lat: 32.16, lng: 35.135 },
  'קדומים':            { lat: 32.218, lng: 35.16 }, 'בית אריה':          { lat: 32.036, lng: 35.048 },
  'קיסריה':            { lat: 32.513, lng: 34.906 }, 'עתלית':             { lat: 32.689, lng: 34.94 },
  'גבעת עדה':          { lat: 32.515, lng: 34.99 }, 'בני עייש':          { lat: 31.789, lng: 34.761 },
  'באר טוביה':         { lat: 31.735, lng: 34.723 }, 'תל שבע':            { lat: 31.25, lng: 34.85 },
  'לקיה':              { lat: 31.317, lng: 34.867 }, 'ערערה בנגב':        { lat: 31.16, lng: 35.023 },
  'שדה בוקר':          { lat: 30.874, lng: 34.793 }, 'אבו גוש':           { lat: 31.806, lng: 35.11 },
  'אפרת':              { lat: 31.654, lng: 35.151 }, 'קרית ארבע':         { lat: 31.543, lng: 35.121 },
  'בית אל':            { lat: 31.942, lng: 35.221 }, 'כוכב יעקב':         { lat: 31.881, lng: 35.245 },
  'צור הדסה':          { lat: 31.717, lng: 35.093 }, 'תקוע':              { lat: 31.653, lng: 35.229 },
  'קרית טבעון':        { lat: 32.716, lng: 35.127 }, 'קריית טבעון':       { lat: 32.716, lng: 35.127 },
  'רמת ישי':           { lat: 32.701, lng: 35.166 }, 'כפר תבור':          { lat: 32.688, lng: 35.42 },
  'יבנאל':             { lat: 32.708, lng: 35.504 }, 'כפר כמא':           { lat: 32.723, lng: 35.439 },
  'כפר כנא':           { lat: 32.75, lng: 35.342 }, 'עילוט':             { lat: 32.717, lng: 35.267 },
  'משהד':              { lat: 32.74, lng: 35.325 }, 'דבוריה':            { lat: 32.694, lng: 35.372 },
  'עין מאהל':          { lat: 32.717, lng: 35.35 }, 'בסמת טבעון':        { lat: 32.736, lng: 35.155 },
  'זרזיר':             { lat: 32.733, lng: 35.217 }, 'ביר אל-מכסור':      { lat: 32.776, lng: 35.222 },
  'אעבלין':            { lat: 32.833, lng: 35.183 }, 'שעב':               { lat: 32.891, lng: 35.238 },
  'טורעאן':            { lat: 32.775, lng: 35.375 }, 'חצור הגלילית':      { lat: 32.98, lng: 35.546 },
  'מגדל':              { lat: 32.845, lng: 35.497 }, 'טובא-זנגריה':       { lat: 32.966, lng: 35.594 },
  'יסוד המעלה':        { lat: 33.058, lng: 35.605 }, 'חורפיש':            { lat: 33.017, lng: 35.35 },
  'ראמה':              { lat: 32.939, lng: 35.367 }, 'דיר חנא':           { lat: 32.867, lng: 35.367 },
  'נחף':               { lat: 32.933, lng: 35.317 }, 'דיר אל-אסד':        { lat: 32.933, lng: 35.283 },
  'בענה':              { lat: 32.928, lng: 35.272 }, 'ג\'וליס':           { lat: 32.933, lng: 35.167 },
  'כסרא-סמיע':         { lat: 32.983, lng: 35.317 }, 'סאג\'ור':           { lat: 32.95, lng: 35.317 },
  'מסעדה':             { lat: 33.23, lng: 35.75 }, 'מג\'דל שמס':        { lat: 33.267, lng: 35.767 },
  'בוקעאתא':           { lat: 33.2, lng: 35.76 }, 'ג\'סר א-זרקא':      { lat: 32.536, lng: 34.911 },
  'כפר קרע':           { lat: 32.508, lng: 35.045 }, 'ערערה':             { lat: 32.497, lng: 35.096 },
  'זמר':               { lat: 32.36, lng: 35.03 }, 'כפר ברא':           { lat: 32.131, lng: 34.97 },
  'קלנסוואה':          { lat: 32.286, lng: 34.983 },
};

// A town by any of its names, in every language, wherever this table is asked (24.12.2026).
readTownsWith(CITY_COORDS, townNamed);

/** Where a listed town is, by its key; null for any other text ("constructor" included). */
function pointOf(town: string): { lat: number; lng: number } | null {
  return Object.prototype.hasOwnProperty.call(CITY_COORDS, town) ? CITY_COORDS[town] : null;
}

export const REGION_CENTER: Record<string, { lat: number; lng: number }> = {
  north:  { lat: 32.8,  lng: 35.2  },
  center: { lat: 32.0,  lng: 34.85 },
  south:  { lat: 31.0,  lng: 34.8  },
};

/**
 * Is this point one of the region centres getCoordsForCleaner falls back to?
 *
 * That fallback is a guess, not a location: a provider with no saved position
 * and no town the table lists sits at the middle of her region. A search
 * measured from there hid her — 36 km from Netanya — although nothing said she
 * was far away, and an urgent request rang her, or did not, by a place she
 * never named: one placed so is not rung for it, and her home screen asks her
 * for her address (Ofek, 22.12.2026). The website's isRegionCentre
 * (src/lib/cityCoords) is the same test.
 */
export function isRegionGuess(p: { lat?: number; lng?: number }): boolean {
  return Object.values(REGION_CENTER).some((r) => r.lat === p.lat && r.lng === p.lng);
}

/**
 * Does anything real place this provider — a position she saved, or a town the
 * table lists in her city, her address or her areas? Asked of the PROFILE, not
 * of the point getCoordsForCleaner gives: a saved position is rounded to 0.01°
 * and each region's centre sits on that grid, so one saved in north Kfar Chabad
 * (32.00, 34.85) read as a guess — never rung, and shown a notice she could not
 * clear (review 23.12.2026). The website's hasKnownPlace (src/lib/cityCoords)
 * and the notify server (providerPlace) ask the same way.
 */
export function hasKnownPlace(d: any): boolean {
  if (typeof d?.lat === 'number' && typeof d?.lng === 'number' && !isNaN(d.lat) && !isNaN(d.lng)) return true;
  return !isRegionGuess(getCoordsForCleaner(d ?? {}));
}

// city names sorted longest-first so e.g. "קריית אתא" matches before "אתא"
export const CITY_KEYS_BY_LEN = Object.keys(CITY_COORDS).sort((a, b) => b.length - a.length);

/** North / centre / south from a latitude. */
export function regionFromLat(lat: number): string { if (lat >= 32.4) return 'north'; if (lat <= 31.6) return 'south'; return 'center'; }

// ── Geography ────────────────────────────────────────────────────────────────

export // Extract just the city name from a cleaner's city/address (e.g. "רקפת 50 חריש" → "חריש")
function cityNameOf(cleaner: any): string {
  const raw = String(cleaner?.city || cleaner?.cleanerAddress || cleaner?.address || '').trim();
  if (!raw) return '';
  // Read as every other town is, by its one Hebrew name (lib/cityFromAddress,
  // 24.12.2026): any town's name inside the text did, so "מגדל העמק" typed a
  // little differently came out as מגדל, and "פתח תקווה" as no town of ours.
  const town = cityFromAddress(raw, CITY_COORDS);
  if (town) return town;
  const parts = raw.split(/[,]+/).map(p => p.trim()).filter(Boolean);
  return parts.length ? parts[parts.length - 1] : raw;
}

export function getCoordsForCleaner(d: any): { lat: number; lng: number } {
  // קואורדינטות מדויקות מהכתובת (גיאוקודינג שנשמר) — עדיפות עליונה
  if (typeof d.lat === 'number' && typeof d.lng === 'number' && !isNaN(d.lat) && !isNaN(d.lng)) return { lat: d.lat, lng: d.lng };
  // נסה למצוא שם עיר ידוע בתוך העיר/הכתובת המלאה (מנקה שומר כתובת ב-cleanerAddress)
  // כמו שהיא נכתבת (lib/cityFromAddress), כמו באתר: "שדרות ירושלים 5, חריש" הוא
  // בחריש. כל שם עיר שהופיע בטקסט הספיק, והטווח נמדד מעיר אחרת (22.12.2026).
  for (const field of [d.city, d.cleanerAddress, d.address]) {
    const at = pointOf(cityFromAddress(String(field || ''), CITY_COORDS));
    if (at) return at;
  }
  // נסה עיר ראשונה בworkAreas
  // A list only: a profile is its owner's to write, and one whose areas were a
  // map threw here — in the loop that decides whom an urgent request rings, so
  // nobody was rung at all (23.12.2026).
  const areas = Array.isArray(d.workAreas) ? d.workAreas : [];
  for (const area of areas) {
    const at = typeof area === 'string' ? pointOf(townNamed(area) || area) : null;
    if (at) return at;
  }
  const area = (typeof areas[0] === 'string' && areas[0]) || d.region;
  const base = REGION_CENTER[area] || REGION_CENTER.center;
  return { lat: base.lat, lng: base.lng };
}

/**
 * Where the map goes for what is typed in the search, or null to stay where it
 * is (24.12.2026). The town the text names, the one the list is filtered by. With
 * none, and unless the text is a provider's name, the first on the list whose own
 * town has the text in it: a town the table does not hold. She used to be asked
 * first, and the map followed "רמת" to whoever stood first and lives in a רמת, or
 * flew off for a person whose name is inside a town's.
 */
export function mapGoesTo(typed: string, place: { lat: number; lng: number } | null, isName: boolean, list: readonly any[], shown: (city: string) => string = () => ''): { lat: number; lng: number } | null {
  if (place) return { lat: place.lat, lng: place.lng };
  const q = normText(typed);
  if (isName || q.length < 2) return null;
  const at = list.find((c) => normText(c.city).includes(q) || normText(shown(c.city)).includes(q));
  return typeof at?.lat === 'number' && typeof at?.lng === 'number' ? { lat: at.lat, lng: at.lng } : null;
}

/**
 * Resolve a JOB's coordinates, or null when they genuinely can't be determined.
 *
 * Unlike `getCoordsForCleaner` — which always falls back to a region centre so a
 * cleaner still lands somewhere on the map — a job with an unrecognised city must
 * yield null. Otherwise it inherits a fabricated centre-of-country distance and
 * can sort ahead of jobs that are actually nearby (and slip past the max-distance
 * filter). Callers treat null as "unknown distance" and sort those last.
 */
export function getJobCoords(j: any): { lat: number; lng: number } | null {
  if (typeof j?.lat === 'number' && typeof j?.lng === 'number' && !isNaN(j.lat) && !isNaN(j.lng)) {
    return { lat: j.lat, lng: j.lng };
  }
  // העיר נקראת כמו שהיא נכתבת — ראה lib/cityFromAddress. כל שם עיר שהופיע
  // בשלושת השדות יחד הספיק, כך שעבודה ברחוב שנקרא על שם עיר אחרת נמדדה משם.
  for (const field of [j?.addrCity, j?.city, j?.address]) {
    const at = pointOf(cityFromAddress(String(field || ''), CITY_COORDS));
    if (at) return at;
  }
  return null;
}

/**
 * Map points for a list of jobs, with stacked ones fanned out.
 *
 * A job is placed by its city, so every job in one town lands on exactly the
 * same point and only the top pin can be tapped — the others cannot be picked
 * from the map at all. Repeats go on small rings (about 300 m, six to a ring)
 * around the shared point, in list order, so each one can be reached once the
 * map is zoomed to the town. Jobs with no known place are left out.
 */
export function spreadStacked<T>(
  items: T[],
  coordsOf: (item: T) => { lat: number; lng: number } | null,
): { item: T; lat: number; lng: number }[] {
  const seen = new Map<string, number>();
  const out: { item: T; lat: number; lng: number }[] = [];
  for (const item of items) {
    const c = coordsOf(item);
    if (!c) continue;
    const key = `${c.lat.toFixed(5)},${c.lng.toFixed(5)}`;
    const n = seen.get(key) ?? 0;
    seen.set(key, n + 1);
    if (n === 0) { out.push({ item, lat: c.lat, lng: c.lng }); continue; }
    const ring = Math.floor((n - 1) / 6) + 1;
    const angle = ((n - 1) % 6) * (Math.PI / 3) + (ring - 1) * (Math.PI / 6);
    const r = 0.003 * ring;
    out.push({
      item,
      lat: c.lat + r * Math.sin(angle),
      // A degree of longitude is shorter away from the equator; without this
      // the ring is an ellipse, squashed east–west.
      lng: c.lng + (r * Math.cos(angle)) / Math.cos((c.lat * Math.PI) / 180),
    });
  }
  return out;
}

/** Great-circle distance in kilometres. */
export function getDistanceKm(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const R = 6371;
  const dLat = (lat2 - lat1) * Math.PI / 180;
  const dLon = (lon2 - lon1) * Math.PI / 180;
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(lat1 * Math.PI / 180) * Math.cos(lat2 * Math.PI / 180) *
    Math.sin(dLon / 2) * Math.sin(dLon / 2);
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

/** Great-circle distance in metres. */
export function getDistanceMeters(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const R = 6371000;
  const dLat = (lat2 - lat1) * Math.PI / 180;
  const dLon = (lon2 - lon1) * Math.PI / 180;
  const a = Math.sin(dLat / 2) ** 2 + Math.cos(lat1 * Math.PI / 180) * Math.cos(lat2 * Math.PI / 180) * Math.sin(dLon / 2) ** 2;
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

// ── Job time windows ─────────────────────────────────────────────────────────

/**
 * Format a stored ISO date (`YYYY-MM-DD`) as day-first `DD/MM/YYYY`, the order
 * Hebrew readers expect. Anything not matching that shape is returned unchanged.
 */
export function formatJobDate(iso: string): string {
  const m = String(iso || '').trim().match(/^(\d{4})-(\d{2})-(\d{2})$/);
  return m ? `${m[3]}/${m[2]}/${m[1]}` : String(iso || '');
}

/** A busy window: a day plus start/end as minutes from midnight. */
export interface BusyWindow { date: string; s: number; e: number }

export { bookingBusyWindow } from './bookingSlot';

export // Do two busy windows overlap (same day + intersecting minute ranges)?
function windowsOverlap(a: { date: string; s: number; e: number }, b: { date: string; s: number; e: number }): boolean {
  // ציר זמן רציף של דקות, לא "אותו תאריך". עבודה 23:00–01:00 נשמרת כ-
  // { date: D, s: 1380, e: 1500 } ותופסת גם את השעה הראשונה של D+1; השוואת
  // תאריכים בלבד נתנה להזמנה שנייה ב-00:00 של D+1 לעבור.
  const day = (d: string) => {
    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(d);
    return m ? Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])) / 86400000 : NaN;
  };
  const da = day(a.date), db = day(b.date);
  if (Number.isNaN(da) || Number.isNaN(db)) return a.date === b.date && a.s < b.e && a.e > b.s;
  return da * 1440 + a.s < db * 1440 + b.e && da * 1440 + a.e > db * 1440 + b.s;
}

// ── Text ─────────────────────────────────────────────────────────────────────

/**
 * Drop emoji/pictographs from a label. The header pills are tight on a phone —
 * decorative icons cost real characters and were truncating "ניקיון בזמן שלך".
 * The dictionary strings keep their emoji for use elsewhere (modals, menus).
 */
export function stripEmoji(s: string): string {
  return String(s || '')
    .replace(/[\u{1F000}-\u{1FFFF}\u{2600}-\u{27BF}\u{2B00}-\u{2BFF}\u{FE0F}\u{200D}]/gu, '')
    .trim();
}

export function countWords(text: string): number {
  return String(text || '').trim().split(/\s+/).filter(Boolean).length;
}

/**
 * Clamp free text to `max` words as the user types. Below the cap the raw input
 * is kept so a trailing space (mid-typing) survives; exactly at the cap the text
 * is collapsed so no further word can be started; above it (a paste) it's cut.
 */
export function limitWords(text: string, max: number): string {
  const words = String(text || '').trim().split(/\s+/).filter(Boolean);
  if (words.length < max) return text;
  if (words.length === max) return words.join(' ');
  return words.slice(0, max).join(' ');
}

export function buildFullAddress(city: string, street: string, floor: string, apt: string, isPrivate: boolean): string {
  const parts: string[] = [];
  if (street.trim()) parts.push(street.trim());
  if (city.trim()) parts.push(city.trim());
  // Once: a saved address of one line, whole in the street, may say it already (30.12.2026).
  if (isPrivate) { if (!addressParts(street, {}).isPrivate) parts.push('בית פרטי'); }
  else { if (floor.trim()) parts.push(`קומה ${floor.trim()}`); if (apt.trim()) parts.push(`דירה ${apt.trim()}`); }
  return parts.join(', ');
}
