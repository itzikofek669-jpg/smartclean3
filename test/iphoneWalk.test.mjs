// What was seen on an iPhone on 31.12.2026, walking the app as a guest, a client and a
// provider: a gallery that never opened again once refused, a list of addresses behind the
// keyboard, a provider's map from Cairo to Damascus, a town picked with the keyboard still
// over "show", and a clock of twelve hours in one language of the seven.
// The order forms are in orderForms and urgentEdit, the diary in chats, the pay sheet in settleWindows.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import translations from '../.tsbuild/translations.mjs';
import { cut } from './miniReact.mjs';
import { elements, keyboard, loadLib, mount, parts, screenPart, wordsOf } from './drawn.mjs';

const read = (p) => fs.readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');
const home = read('app/home.tsx'), register = read('app/register.tsx');
const FILES = ['app', 'lib'].flatMap((dir) => fs.readdirSync(new URL(`../${dir}`, import.meta.url), { recursive: true }).filter((f) => /\.tsx?$/.test(f)).map((f) => `${dir}/${f}`));
const he = translations.he;
const trNow = (k) => he[k];
const LANGS = ['he', 'en', 'ru', 'ar', 'fr', 'hi', 'uk'];

// ── A photo, on a phone that refused ─────────────────────────────────────────

/** lib/JobPhotos on a phone of `OS`; `log`: what was asked for, opened and said. */
function photos(OS, granted) {
  const log = { asked: [], opened: [], said: [] };
  const ask = (what) => async () => { log.asked.push(what); return { granted }; };
  const launch = (what) => async () => { log.opened.push(what); return { canceled: true, assets: null }; };
  const lib = loadLib('lib/JobPhotos.tsx', {
    react: {}, 'react-native-safe-area-context': {}, 'expo-image': {}, './trNow': { trNow }, './logError': { logError() {} }, 'expo-image-manipulator': {}, './jobPhotoRoom': {}, './LanguageContext': {}, './afterJob': {},
    'react-native': parts({ Platform: { OS }, Alert: { alert: (...a) => log.said.push(a) }, Linking: { openSettings: async () => { log.opened.push('settings'); } } }),
    'expo-image-picker': { MediaTypeOptions: {}, requestCameraPermissionsAsync: ask('camera'), requestMediaLibraryPermissionsAsync: ask('library'), launchCameraAsync: launch('camera'), launchImageLibraryAsync: launch('library') },
  });
  return { lib, log };
}

test('a photo from the gallery: an iPhone asks for nothing, and so one that refused opens it too', async () => {
  const { lib, log } = photos('ios', false);
  await lib.pickJobPhoto(he, 'library');
  assert.deepEqual(log, { asked: [], opened: ['library'], said: [] });
  // Android is asked where the system wants it, as before.
  const droid = photos('android', true);
  await droid.lib.pickJobPhoto(he, 'library');
  assert.deepEqual(droid.log, { asked: ['library'], opened: ['library'], said: [] });
});

test('refused, what was refused is said, with a way to the phone\'s settings', async () => {
  for (const [OS, source, words] of [['ios', 'camera', he.cameraPermDenied], ['android', 'camera', he.cameraPermDenied], ['android', 'library', he.galleryPermDenied]]) {
    const { lib, log } = photos(OS, false), at = `${OS} ${source}`;
    assert.equal(await lib.mayPick(source), false, at);
    assert.equal(await lib.pickJobPhoto(he, source), null, at);
    assert.deepEqual([log.asked, log.opened, log.said.length], [[source, source], [], 2], `${at}: nothing is opened`);
    const [title, text, buttons] = log.said[0];
    assert.deepEqual([title, text, buttons.map((b) => b.text)], [he.error, words, [he.cancel, he.openSettingsBtn]], at);
    buttons[1].onPress();
    assert.deepEqual(log.opened, ['settings'], at);
  }
  const { lib } = photos('ios', true);
  assert.equal(await lib.mayPick('camera'), true);
});

test('every place that takes a photo asks in that one way', () => {
  for (const ask of ['requestMediaLibraryPermissionsAsync(', 'requestCameraPermissionsAsync(']) assert.deepEqual(FILES.flatMap((f) => Array(read(f).split(ask).length - 1).fill(f)), ['lib/JobPhotos.tsx'], ask);
});

// ── The address, signing up ──────────────────────────────────────────────────

test('signing up: the address goes to the top as it is written in, and what is suggested leaves with it', async (ctx) => {
  ctx.mock.timers.enable({ apis: ['setTimeout', 'Date'], now: 1000 });
  const went = [], asks = [];
  const src = `function Screen() {
    ${cut(register, "const [city, ", ';', 'the address').replace(/;$/, ';')}
    ${cut(register, 'const [addrSuggestions, ', '    fetchAddrSuggestions(text);\n  };', 'its list')}
    formRef.current = { scrollTo: (to) => went.push(to.y) };
    addrY.current = 512;
    const submitAttempted = false;
    return <View>${cut(register, '<TextInput\n                  style={[s.input, (submitAttempted && city.trim().length < 5)', '/>', 'the field')}${cut(register, '{addrSuggestions.length > 0 && (', '\n                )}\n', 'the list')}</View>;
  }`;
  let keys;
  const rig = mount((hooks) => { keys = keyboard(hooks); return screenPart(src, 'Screen', {
    ...hooks, View: 'View', TextInput: 'TextInput', TouchableOpacity: 'TouchableOpacity', T: 'T', s: {}, C: {}, t: he, isRTL: true, went,
    useFieldOnTop: keys.useFieldOnTop, suggestAddresses: (text, signal) => new Promise((ok) => asks.push({ text, signal, ok })), offerText: (x) => x,
  }); }, {});
  const field = () => rig.all().find((e) => e.type === 'TextInput').props;
  const list = () => { rig.draw(); return rig.texts(); };
  const settle = async (ms) => { ctx.mock.timers.tick(ms); await rig.answered(); };
  field().onFocus(); keys.comes(); rig.draw();
  await settle(300);
  assert.deepEqual([...new Set(went)], [504], 'the field, just under the top of the form');
  field().onChangeText('הרצל 5'); rig.draw();
  await settle(350); asks[0].ok(['הרצל, חולון', 'הרצל, תל אביב']); await settle(0);
  assert.deepEqual(list(), ['הרצל, חולון', 'הרצל, תל אביב']);
  // A press on a line of it: the field may lose its cursor first, and the line is still there.
  field().onBlur(); await settle(100);
  assert.equal(list().length, 2);
  rig.press('הרצל, חולון');
  assert.deepEqual([field().value, list()], ['הרצל 5, חולון', []]);
  // On to the floor with nothing picked: the list goes, and an answer that comes later opens nothing.
  await settle(200);
  field().onFocus(); field().onChangeText('הרצל 7'); rig.draw(); await settle(350); asks[1].ok(['הרצל, חולון']); await settle(0);
  assert.equal(list().length, 1);
  field().onChangeText('הרצל 71'); rig.draw(); await settle(350);
  field().onBlur(); await settle(200);
  assert.deepEqual([list(), field().value], [[], 'הרצל 71']);
  asks[2].ok(['הרצל, חולון']); await settle(0);
  assert.deepEqual(list(), []);
  rig.leave();
});

// ── The provider's map ───────────────────────────────────────────────────────

test('a provider whose phone gives no place: her map opens on the place of her profile, once', () => {
  const lines = cut(home, 'const ownPlaceShown = useRef(false);', '}, [mapReady, myCleanerCoords, myPlaceUnknown, userCoords]);', 'the map');
  const HER = { lat: 32.08, lng: 34.78 };
  const open = (props) => {
    const went = [];
    const rig = mount((hooks) => (now) => screenPart(`function Map() { ${lines} return null; }`, 'Map', { ...hooks, mapRef: { current: { animateToRegion: (r) => went.push([r.latitude, r.longitude, r.latitudeDelta]) } }, visitorMapFitted: { current: false }, blocked: false, setMapReady() {}, mapReady: true, myCleanerCoords: null, myPlaceUnknown: false, userCoords: null, ...now })(), props);
    return { rig, went };
  };
  const { rig, went } = open({ mapReady: false });
  rig.set({ myCleanerCoords: HER });
  assert.deepEqual(went, [], 'no map yet');
  rig.set({ mapReady: true });
  assert.deepEqual(went, [[32.08, 34.78, 0.5]], 'as wide as around the phone\'s own place');
  rig.set({ myCleanerCoords: { lat: 32.09, lng: 34.79 } });
  assert.equal(went.length, 1, 'once: the map is hers from then on');
  // Not over the phone's own place, nor where her profile has none, nor over a map she has moved.
  for (const over of [{ userCoords: { lat: 31, lng: 35 } }, { myPlaceUnknown: true }, { visitorMapFitted: { current: true } }]) assert.deepEqual(open({ myCleanerCoords: HER, ...over }).went, [], JSON.stringify(over));
});

test('blocked and let in again: the map is a new one, and it goes to her place as the first did', () => {
  // The strip is drawn in place of the map, so the map leaves the screen and comes back new.
  assert.ok(home.indexOf('{blocked ? <BlockedStrip /> : (<>') < home.indexOf('<MapView ref={mapRef}') && home.indexOf('<MapView ref={mapRef}') > 0);
  const lines = cut(home, '    if (nearbyMode && userCoords && mapRef.current) {', '}, [mapReady, myCleanerCoords, myPlaceUnknown, userCoords]);', 'the map').replace(/^/, '  useEffect(() => {\n');
  for (const [what, place, width] of [['the place of her profile', { myCleanerCoords: { lat: 32.08, lng: 34.78 } }, 0.5], ['the phone\'s own', { nearbyMode: true, userCoords: { lat: 32.08, lng: 34.78 } }, 0.5]]) {
    const went = [], mapRef = { current: null }, visitorMapFitted = { current: false };
    const map = { animateToRegion: (r) => went.push([r.latitude, r.longitude, r.latitudeDelta]) };
    let ready;
    const rig = mount((hooks) => (now) => {
      const [mapReady, setMapReady] = hooks.useState(false);
      ready = () => { mapRef.current = map; setMapReady(true); };
      return screenPart(`function Map() { ${lines} return null; }`, 'Map', { ...hooks, mapRef, visitorMapFitted, mapReady, setMapReady, nearbyMode: false, myCleanerCoords: null, myPlaceUnknown: false, userCoords: null, blocked: false, ...now })();
    }, place);
    ready(); rig.draw();
    assert.deepEqual(went, [[32.08, 34.78, width]], what);
    visitorMapFitted.current = true;                       // she moved it
    // React empties the ref first. Her profile, which says so, brings her place anew in the same render.
    mapRef.current = null; rig.set({ blocked: true, ...(place.myCleanerCoords ? { myCleanerCoords: { ...place.myCleanerCoords } } : {}) });
    assert.equal(went.length, 1);
    rig.set({ blocked: false });
    assert.equal(went.length, 1, 'not before it is there');
    ready(); rig.draw();
    assert.deepEqual(went[1], [32.08, 34.78, width], `${what}: it stayed from Cairo to Damascus`);
  }
});

test('the location button says that it is looking, until the phone answers', async () => {
  let answer, asked = 0;
  const from = home.lastIndexOf('<TouchableOpacity', home.indexOf('onPress={pressRecenter}'));
  const src = `function Map() { ${cut(home, 'const [finding, setFinding] = useState(false);', 'setFinding(false)); };', 'the press')}
    return ${cut(home.slice(from - 1), '<TouchableOpacity', '</TouchableOpacity>', 'the button')}; }`;
  const rig = mount((hooks) => screenPart(src, 'Map', { ...hooks, TouchableOpacity: 'TouchableOpacity', ActivityIndicator: 'ActivityIndicator', MaterialIcons: 'MaterialIcons', t: he, handleRecenter: () => { asked++; return new Promise((ok) => { answer = ok; }); } }), {});
  const seen = () => { const b = rig.all()[0].props; return [rig.all().at(-1).type, b.disabled, b.accessibilityState.busy]; };
  assert.deepEqual(seen(), ['MaterialIcons', false, false]);
  rig.all()[0].props.onPress(); rig.draw();
  assert.deepEqual([seen(), asked], [['ActivityIndicator', true, true], 1]);
  answer(); await rig.answered();
  assert.deepEqual(seen(), ['MaterialIcons', false, false]);
});

// ── The filter ───────────────────────────────────────────────────────────────

test('a town picked in the filter: the keyboard goes, and "show" is seen', () => {
  const log = [];
  const list = screenPart(`const it = <View>${cut(home, '{showFilterCitySugg && filterCitySugg.length > 0 && (', '\n              )}\n', 'the towns')}</View>;`, 'it', {
    View: 'View', T: 'T', TouchableOpacity: 'TouchableOpacity', s: {}, C: {}, showFilterCitySugg: true, filterCitySugg: ['חולון', 'חולדה'], Keyboard: { dismiss: () => log.push('keyboard') },
    setFilterCity: (x) => log.push(x), setShowFilterCitySugg: (x) => log.push(x), setFilterCitySugg: (x) => log.push(x.length), focusCityRef: { current: (x) => log.push(`map: ${x}`) },
  });
  [...elements(list)].find((e) => e.type === 'TouchableOpacity' && wordsOf(e) === 'חולון').props.onPress();
  assert.deepEqual(log.sort(), [0, false, 'חולון', 'keyboard', 'map: חולון'].sort());
});

// ── The clock ────────────────────────────────────────────────────────────────

test('a time of day is of 24 hours in every language: in the list of chats and on a booking, as in the chat itself', () => {
  const at = new Date(); at.setHours(17, 12, 0, 0);
  const night = new Date(at); night.setHours(0, 5);
  const LOCALE_MAP = { he: 'he-IL', en: 'en-GB', ru: 'ru-RU', ar: 'ar', fr: 'fr-FR', hi: 'hi-IN', uk: 'uk-UA' };
  const booking = screenPart(cut(read('app/profile.tsx'), 'function formatTime(', '\n}\n', 'on a booking'), 'formatTime', { LOCALE_MAP });
  for (const lang of LANGS) {
    const list = screenPart(cut(read('app/messages.tsx'), 'const fmtTime = ', '\n  };\n', 'in the list'), 'fmtTime', { LOCALE_MAP, lang, t: he });
    assert.deepEqual([list(at.toISOString()), booking(at.toISOString(), lang)], ['17:12', '17:12'], lang);
    assert.deepEqual([list(night.toISOString()), booking(night.toISOString(), lang)], ['00:05', '00:05'], lang);
  }
  for (const f of FILES) assert.doesNotMatch(read(f), /toLocaleTimeString\((?!'he-IL')/, f);
});

// ── The languages of the app on a Hebrew iPhone ──────────────────────────────

// With Hebrew among the app's own languages (locales/he.json) a Hebrew iPhone turns a plain
// `left` over in a tree that is mirrored for English (app/_layout LayoutDirection).
test('the guest\'s language button is at the left in every language, by the tree\'s own direction', () => {
  for (const isRTL of [true, false]) {
    const rig = mount((hooks) => screenPart(cut(home, 'function LangFab(', '\n}\n', 'the button'), 'LangFab', {
      ...hooks, View: 'View', T: 'T', TouchableOpacity: 'TouchableOpacity', Modal: 'Modal', MaterialIcons: 'MaterialIcons', StyleSheet: { absoluteFill: 'fill' }, useAppColors: () => ({}), useSafeAreaInsets: () => ({ bottom: 0 }), rtlRows: (x) => x, createLangSheetS: () => ({}),
      LANGS: LANGS.map((code) => ({ code, nativeName: code, flag: '' })), useLanguage: () => ({ t: he, lang: 'he', setLang() {}, isRTL }), trNow,
    }), { onOpenChange() {} });
    const { left, right, start, end } = rig.all().find((e) => e.type === 'TouchableOpacity').props.style;
    // The root's direction is ltr for Hebrew and Arabic, rtl for the others.
    assert.deepEqual({ left, right, start, end }, isRTL ? { left: undefined, right: undefined, start: 12, end: undefined } : { left: undefined, right: undefined, start: undefined, end: 12 });
  }
  assert.match(read('app/_layout.tsx'), /direction: isRTL \? 'ltr' : 'rtl'/);
});
