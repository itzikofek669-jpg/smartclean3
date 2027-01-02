import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import url from 'node:url';
import { SHARED } from '../scripts/shared-hash.mjs';

// The two products share one Firebase project. Where they claim to agree, a
// difference is not a style issue — it lets an account blocked on one side in
// through the other.

/**
 * Where the website repo sits. Absolute paths used to be baked in here, which
 * meant these comparisons could only ever run on one laptop and never in CI —
 * the two repos live under different GitHub accounts, so no job can check out
 * both. `../A-M-Clean` is the layout on that machine; SITE_REPO overrides it.
 *
 * When it is not there the cross-repo checks skip rather than fail, because in
 * CI they are not the guard that matters: scripts/shared-hash.mjs compares each
 * repo's own copies against a manifest both repos carry, which needs no access
 * to the other side at all. These tests are the sharper version of the same
 * check, for when both repos are in front of you.
 */
const SITE = process.env.SITE_REPO
  ?? path.resolve(path.dirname(url.fileURLToPath(import.meta.url)), '..', '..', 'A-M-Clean');
const APP = path.resolve(path.dirname(url.fileURLToPath(import.meta.url)), '..');
const haveSite = fs.existsSync(path.join(SITE, 'package.json'));
const crossRepo = { skip: haveSite ? false : `website repo not found at ${SITE}` };

const read = p => fs.readFileSync(p, 'utf8');
const appFile = rel => path.join(APP, rel);
const siteFile = rel => path.join(SITE, rel);
const cutoff = src => src.match(/VERIFY_REQUIRED_FROM = Date\.parse\('([^']+)'\)/)?.[1];

test('both products use the same email-verification cutoff', crossRepo, () => {
  const app  = cutoff(read(appFile('lib/verifyRule.ts')));
  const site = cutoff(read(siteFile('src/lib/verifyRule.ts')));
  assert.ok(app, 'the app declares a cutoff');
  assert.equal(app, site, 'a differing cutoff lets a blocked account in through the other product');
});

test('registration is never followed by a sign-out', crossRepo, () => {
  // The bug: signing the new account out meant a verification email that never
  // arrived left the account unreachable — nobody could complete a signup.
  for (const p of [appFile('app/register.tsx'),
                   siteFile('src/pages/Register.tsx')]) {
    // But for an account that has its profile already, or may have: signed in to
    // only to ask that, when the email was found taken (24.12.2026).
    const rest = read(p).replace(/if \(there !== false\) \{[\s\S]*?\n\s*\}/, '');
    assert.ok(!/signOut\(/.test(rest), `${p} signs the new account out`);
  }
});

test('both products enforce the same Firestore rules', crossRepo, () => {
  // One project, one rules file. Whichever product deploys last wins, so a
  // difference here means the deployed rules depend on deploy order.
  const app  = read(appFile('firestore.rules'));
  const site = read(siteFile('firestore.rules'));
  assert.equal(app, site, 'firestore.rules differs; the deployed rules depend on which product deployed last');
});

// ── The drift guard's own guard ────────────────────────────────────────────
// A comparison that can be fooled is worse than none: it reports "identical"
// and everyone stops looking. Each case below defeated the regex version.

const OPEN  = '/' + '*';
const CLOSE = '*' + '/';

// ── The shared files themselves ───────────────────────────────────────────
// Comment-stripping is gone. Two versions of it were written and a review broke
// both — a character scanner read the `//` inside `/^https?:\\/\\//` as a comment,
// and the line-based rewrite that replaced it still swallowed everything to
// end-of-file when a line inside a template literal began with a block-comment
// opener. Both times two different files hashed the same, which is the one
// outcome this guard exists to prevent. The copies carry identical prose now and
// the comparison is over raw bytes, so there is nothing left to fool.

const SHARED_PAIRS = [
  ['lib/herHours.ts', 'src/lib/herHours.ts'],
  ['lib/orderFacts.ts', 'src/lib/orderFacts.ts'],
  ['lib/verifyRule.ts',    'src/lib/verifyRule.ts'],
  ['lib/displayOrder.ts',  'src/lib/displayOrder.ts'],
  ['lib/cityFromAddress.ts', 'src/lib/cityFromAddress.ts'],
  ['lib/homeTown.ts', 'src/lib/homeTown.ts'],
  ['lib/townName.ts', 'src/lib/townName.ts'],
  ['lib/townPoints.ts', 'src/lib/townPoints.ts'],
  ['lib/urgentRequest.ts', 'src/lib/urgentRequest.ts'],
  ['lib/urgentReach.ts', 'src/lib/urgentReach.ts'],
  ['lib/townLookup.ts', 'src/lib/townLookup.ts'],
  ['lib/cleanerTraits.ts', 'src/lib/cleanerTraits.ts'],
  ['lib/bookingSlot.ts',   'src/lib/bookingSlot.ts'],
  ['lib/bookingActions.ts', 'src/lib/bookingActions.ts'],
  // Added after an audit found it duplicated and unguarded: occupiesCleanerTime
  // and bookingOrigin answered the same question opposite ways, and only one of
  // them was in this list.
  ['lib/bookingOrigin.ts', 'src/lib/bookingOrigin.ts'],
  // Both job boards search through it; they had drifted into matching
  // neither client names nor jobs whose documents name no town.
  ['lib/textColors.ts', 'src/lib/textColors.ts'],
  ['lib/accessibilityStatement.ts', 'src/lib/accessibilityStatement.ts'],
  ['lib/jobSearch.ts',     'src/lib/jobSearch.ts'],
  // The client's cleaner search. The site showed everyone for a town and the
  // app showed no one; one rule now, in one file.
  ['lib/search.ts',        'src/lib/search.ts'],
  ['lib/terms.ts',         'src/lib/terms.ts'],
  ['lib/cityNames.ts',     'src/lib/cityNames.ts'],
  // "What the cleaning includes" in every language (translation sweep, 11.11.2026).
  ['lib/serviceLines.ts',  'src/lib/serviceLines.ts'],
  // The support assistant in the six languages that are not Hebrew (11.11.2026).
  ['lib/supportBotI18n.ts', 'src/lib/supportBotI18n.ts'],
  // What a job is worth, and the extension the client approves (12.11.2026).
  ['lib/bookingAmount.ts', 'src/lib/bookingAmount.ts'],
  // Who comes back (18.11.2026): the offer to book again and the admin's count.
  ['lib/retention.ts',     'src/lib/retention.ts'],
  ['lib/workDiary.ts',     'src/lib/workDiary.ts'],
  ['lib/freeSlots.ts',     'src/lib/freeSlots.ts'],
  ['lib/addressText.ts',   'src/lib/addressText.ts'],
  // The provider's next job and the navigation links (12.12.2026): one card and
  // one "ניווט" on both products.
  ['lib/nextJob.ts',       'src/lib/nextJob.ts'],
  ['lib/recurringSeries.ts', 'src/lib/recurringSeries.ts'],
  ['lib/reschedulePick.ts', 'src/lib/reschedulePick.ts'],
  ['lib/rescheduleOneOff.ts', 'src/lib/rescheduleOneOff.ts'],
  ['lib/authWait.ts', 'src/lib/authWait.ts'],
  ['lib/crossing.ts',      'src/lib/crossing.ts'],
  ['lib/docShape.ts',      'src/lib/docShape.ts'],
  ['lib/chatTranslate.ts', 'src/lib/chatTranslate.ts'],
  ['lib/rooms.ts',         'src/lib/rooms.ts'],
  // What an order remembers of the one before it, and what is usual to pay (30.12.2026).
  ['lib/orderMemory.ts',   'src/lib/orderMemory.ts'],
  // …and what an open form has shown.
  ['lib/useShown.ts',      'src/lib/useShown.ts'],
  ['lib/usualPrice.ts',    'src/lib/usualPrice.ts'],
  ['lib/jobNews.ts',       'src/lib/jobNews.ts'],
  ['lib/urgentNight.ts',   'src/lib/urgentNight.ts'],
  ['lib/holidays.ts',      'src/lib/holidays.ts'],
  ['lib/quietHours.ts',    'src/lib/quietHours.ts'],
  ['lib/chatHours.ts',     'src/lib/chatHours.ts'],
  ['lib/bookingsAround.ts', 'src/lib/bookingsAround.ts'],
  ['lib/clientClash.ts', 'src/lib/clientClash.ts'],
  ['lib/repostCopy.ts', 'src/lib/repostCopy.ts'],
  ['lib/deviceLang.ts', 'src/lib/deviceLang.ts'],
  // The client's banner: pay, rate, and their words (23.12.2026).
  ['lib/payWays.ts', 'src/lib/payWays.ts'],
  ['lib/jobBanner.ts', 'src/lib/jobBanner.ts'],
  ['lib/bannerTurn.ts', 'src/lib/bannerTurn.ts'],
  // A first name until approval, and what closes after a cleaning (24.12.2026).
  ['lib/firstName.ts', 'src/lib/firstName.ts'],
  ['lib/profileSplit.ts', 'src/lib/profileSplit.ts'],
  ['lib/afterJob.ts', 'src/lib/afterJob.ts'],
  ['lib/chatPhoto.ts', 'src/lib/chatPhoto.ts'],
  // The Bit line of a chat, and the photos of a job, read the same in both products (24.12.2026).
  ['lib/bitLine.ts', 'src/lib/bitLine.ts'],
  ['lib/jobPhotoRoom.ts', 'src/lib/jobPhotoRoom.ts'],
  ['lib/rateAsk.ts', 'src/lib/rateAsk.ts'],
  ['lib/settleWords.ts', 'src/lib/settleWords.ts'],
  ['lib/payForm.ts', 'src/lib/payForm.ts'],
  ['lib/liveJob.ts', 'src/lib/liveJob.ts'],
  ['lib/addressLine.ts', 'src/lib/addressLine.ts'],
  ['lib/providerPrice.ts', 'src/lib/providerPrice.ts'],
  ['lib/within.ts', 'src/lib/within.ts'],
  ['lib/statusChange.ts', 'src/lib/statusChange.ts'],
  ['lib/missedCancels.ts', 'src/lib/missedCancels.ts'],
  ['lib/chatPending.ts', 'src/lib/chatPending.ts'],
  ['lib/typing.ts', 'src/lib/typing.ts'],
  ['lib/listLoad.ts', 'src/lib/listLoad.ts'],
  ['lib/bubbleTime.ts', 'src/lib/bubbleTime.ts'],
  ['lib/chatLinks.ts', 'src/lib/chatLinks.ts'],
  ['lib/chatName.ts', 'src/lib/chatName.ts'],
  ['lib/heldReleased.ts', 'src/lib/heldReleased.ts'],
  ['lib/homePlace.ts', 'src/lib/homePlace.ts'],
  ['lib/detailsMove.ts', 'src/lib/detailsMove.ts'],
  ['lib/adminBlock.ts', 'src/lib/adminBlock.ts'],
  ['lib/reportKinds.ts', 'src/lib/reportKinds.ts'],
  ['lib/chatBlock.ts', 'src/lib/chatBlock.ts'],
  ['lib/bookingChange.ts', 'src/lib/bookingChange.ts'],
  ['lib/ownSave.ts', 'src/lib/ownSave.ts'],
  ['lib/endJob.ts', 'src/lib/endJob.ts'],
  ['lib/jobExtension.ts', 'src/lib/jobExtension.ts'],
  ['lib/replaceRequest.ts', 'src/lib/replaceRequest.ts'],
  ['lib/noRole.ts', 'src/lib/noRole.ts'],
  ['lib/profileEdit.ts', 'src/lib/profileEdit.ts'],
  ['lib/personalLink.ts', 'src/lib/personalLink.ts'],
  ['lib/navigate.ts',      'src/lib/navigate.ts'],
  ['scripts/shared-hash.mjs', 'scripts/shared-hash.mjs'],
  ['scripts/shared-texts.mjs', 'scripts/shared-texts.mjs'],
  ['firestore.rules',      'firestore.rules'],
  ['firestore.rules.part-b.md', 'firestore.rules.part-b.md'],
];

test('every shared file is byte-identical between the products', crossRepo, () => {
  for (const [appPath, sitePath] of SHARED_PAIRS) {
    assert.equal(
      read(appFile(appPath)),
      read(siteFile(sitePath)),
      `${appPath} differs from ${sitePath}`,
    );
  }
});

test('the manifest covers every file that is supposed to be shared', () => {
  // A shared file left out of the manifest is one nothing checks. This caught
  // cleanerTraits.ts, which carried a header saying the two copies must agree
  // while nothing compared them.
  // By NAME, not by count. Comparing lengths passed for a manifest holding the
  // right number of wrong names, or a duplicate — and this list is the third
  // hardcoded copy of the shared set, alongside SHARED in shared-hash.mjs.
  const manifest = read(appFile('shared-files.sha256'));
  const inManifest = manifest.trim().split('\n')
    .map(l => l.trim().split(/\s+/)[1])
    .filter(Boolean)
    .sort();
  const expected = SHARED.map((f) => f.name).sort();
  assert.deepEqual(inManifest, expected,
    'the manifest and shared-hash.mjs disagree about which files are shared');
  assert.equal(inManifest.length, new Set(inManifest).size, 'the manifest lists a file twice');
});

test("this test's pairs are exactly the guard's list", () => {
  // Three hand-kept lists — SHARED in the script, the manifest, and the pairs
  // above — and only two were ever compared. Now all three are.
  const fromScript = SHARED.map((f) => `${f.app} = ${f.web}`).sort();
  const fromHere = SHARED_PAIRS.map(([a, w]) => `${a} = ${w}`).sort();
  assert.deepEqual(fromHere, fromScript,
    'SHARED_PAIRS here and SHARED in scripts/shared-hash.mjs name different files');
});

test('both products derive a busy window with the same default length', crossRepo, () => {
  // The bug: the claim path wrote the window through bookingSlot, whose default
  // is two hours, and both overlap checks defaulted to one. A booking with no
  // stated length was written 10:00–12:00 and read 10:00–11:00, so a second
  // booking at 11:00 was approved and genuinely collided. One function in the
  // shared lib/bookingSlot since 24.12.2026: neither may go back to its own.
  assert.match(read(appFile('lib/bookingSlot.ts')), /e: s \+ bookingHours\(j\) \* 60/);
  for (const [label, src] of [
    ['app',  read(appFile('lib/jobUtils.ts'))],
    ['site', read(siteFile('src/lib/bookings.ts'))],
  ]) {
    assert.match(src, /export \{ bookingBusyWindow \}/, `${label} has a busy window of its own`);
    assert.doesNotMatch(src, /function bookingBusyWindow/, `${label} has a busy window of its own`);
  }
});

test('both products hide the same profile fields', crossRepo, () => {
  // One Firebase project: if the website keeps writing a phone or a home
  // address onto the public user document, moving it in the app buys nothing.
  // The lists are one shared file (lib/profileSplit); each product's own door to it
  // (lib/profileFields) brings its city list and may say nothing of its own.
  const lists = (src) => {
    const grab = (name) => {
      const m = src.match(new RegExp(`const ${name} = \\[([\\s\\S]*?)\\];`));
      assert.ok(m, `${name} not found`);
      return [...m[1].matchAll(/'([^']+)'/g)].map((x) => x[1]).sort();
    };
    return { always: grab('ALWAYS_PRIVATE'), client: grab('CLIENT_PRIVATE') };
  };
  const app = lists(read(appFile('lib/profileSplit.ts')));
  const site = lists(read(siteFile('src/lib/profileSplit.ts')));
  assert.deepEqual(app, site, 'the two products disagree about which profile fields are private');
  // And the list is not quietly empty.
  assert.ok(app.always.includes('email') && app.always.includes('phone') && app.client.includes('lat'));
  for (const door of [read(appFile('lib/profileFields.ts')), read(siteFile('src/lib/profileFields.ts'))]) {
    assert.match(door, /name: firstNameOf/);
    assert.doesNotMatch(door, /'email'|'phone'|'lat'/);
  }
  // How she is paid: left out of the list, it lands on her public profile.
  for (const k of ['bitPhone', 'bitLink', 'payboxLink', 'bankName', 'bankNum', 'bankBranch', 'bankAccount']) {
    assert.ok(app.always.includes(k), `${k} belongs in the private half`);
  }
});
