#!/usr/bin/env node
/**
 * Prove this repo's copies of the shared files still match the other product's.
 *
 * The two products run on one Firebase project and share five files. A test for
 * that existed and could only run on one laptop: it read the sibling repository
 * through an absolute path, and the repos live under different GitHub accounts.
 *
 * THE FILES ARE BYTE-IDENTICAL, AND THE HASH IS OF THE BYTES. That is the whole
 * design, and it is deliberately stupid. Two earlier versions tried to be clever
 * — strip the comments, so each product could explain itself in its own language
 * — and a review broke both. The character scanner read the `//` inside
 * `/^https?:\/\//` as a comment; the line-based rewrite that replaced it still
 * discarded everything to end-of-file when a line inside a template literal
 * happened to start with a block-comment opener. Each time, two genuinely
 * different files hashed the same, which is the one failure this guard exists to
 * prevent. There is no way to strip comments from JavaScript without parsing it,
 * and a guard that can be fooled is worse than none because everybody stops
 * looking. So the prose is the same in both copies now, and nothing is stripped.
 *
 * WHAT THE FIRST VERSION OF THIS FILE GOT WRONG. It hashed each repo's own
 * copies against each repo's own manifest and claimed that, because the
 * manifest must also match, the other side's CI would fail until it was brought
 * along. That was simply false — the manifest was not one of the compared
 * files, so changing a shared file and running `--write` in one repo left BOTH
 * checks green while the files genuinely differed. A guard that cannot detect
 * the drift it was built for is worse than none, because everyone stops
 * looking.
 *
 * WHAT ACTUALLY WORKS. The mobile app's repository is public, so its manifest
 * can be fetched over plain HTTPS with no credentials. `--cross` does that and
 * compares the two manifests directly. Whichever side edits a shared file, the
 * two manifests diverge and the check fails — both directions, from the one CI
 * job that can see both. The website's repo is private, so the app's CI cannot
 * do the reverse; its local check still catches a file edited without a
 * manifest rewrite, and the website's job is what catches real drift.
 *
 *   node scripts/shared-hash.mjs           # local: files match this manifest
 *   node scripts/shared-hash.mjs --cross   # also: this manifest matches the app's
 *   node scripts/shared-hash.mjs --write   # rewrite it, then copy to BOTH repos
 *
 * Keep this file identical in both repos too.
 */
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync, existsSync } from 'node:fs';

/**
 * Path in the mobile app -> path on the website. One of the two will exist.
 *
 * Exported so test/shared.test.mjs can hold its own list to this one. A file
 * missing from here was simply never hashed: removing `search` from it while
 * changing lib/search.ts passed every check, and the legal terms have been
 * byte-identical in both products without anything comparing them.
 */
export const SHARED = [
  { name: 'verifyRule',     app: 'lib/verifyRule.ts',     web: 'src/lib/verifyRule.ts' },
  { name: 'displayOrder',   app: 'lib/displayOrder.ts',   web: 'src/lib/displayOrder.ts' },
  { name: 'urgentRequest',  app: 'lib/urgentRequest.ts',  web: 'src/lib/urgentRequest.ts' },
  { name: 'urgentReach',    app: 'lib/urgentReach.ts',    web: 'src/lib/urgentReach.ts' },
  { name: 'townLookup',     app: 'lib/townLookup.ts',     web: 'src/lib/townLookup.ts' },
  { name: 'cleanerTraits',  app: 'lib/cleanerTraits.ts',  web: 'src/lib/cleanerTraits.ts' },
  { name: 'bookingSlot',    app: 'lib/bookingSlot.ts',    web: 'src/lib/bookingSlot.ts' },
  { name: 'bookingActions', app: 'lib/bookingActions.ts', web: 'src/lib/bookingActions.ts' },
  { name: 'bookingOrigin',  app: 'lib/bookingOrigin.ts',  web: 'src/lib/bookingOrigin.ts' },
  { name: 'cityFromAddress', app: 'lib/cityFromAddress.ts', web: 'src/lib/cityFromAddress.ts' },
  { name: 'homeTown',       app: 'lib/homeTown.ts',       web: 'src/lib/homeTown.ts' },
  // A town by one name, whatever it was written in (24.12.2026).
  { name: 'townName',       app: 'lib/townName.ts',       web: 'src/lib/townName.ts' },
  // …and where one is that the towns table does not list.
  { name: 'townPoints',     app: 'lib/townPoints.ts',     web: 'src/lib/townPoints.ts' },
  // The colours of words that were too pale (24.12.2026).
  { name: 'textColors',     app: 'lib/textColors.ts',     web: 'src/lib/textColors.ts' },
  // Whom to write to about accessibility (decision 31).
  { name: 'accessibilityStatement', app: 'lib/accessibilityStatement.ts', web: 'src/lib/accessibilityStatement.ts' },
  { name: 'jobSearch',      app: 'lib/jobSearch.ts',      web: 'src/lib/jobSearch.ts' },
  { name: 'search',         app: 'lib/search.ts',         web: 'src/lib/search.ts' },
  { name: 'terms',          app: 'lib/terms.ts',          web: 'src/lib/terms.ts' },
  { name: 'cityNames',      app: 'lib/cityNames.ts',      web: 'src/lib/cityNames.ts' },
  { name: 'serviceLines',   app: 'lib/serviceLines.ts',   web: 'src/lib/serviceLines.ts' },
  { name: 'supportBotI18n', app: 'lib/supportBotI18n.ts', web: 'src/lib/supportBotI18n.ts' },
  // What a job is worth and the extension the client approves (12.11.2026):
  // both products show and sum the same amount, and build the writes the rules check.
  { name: 'bookingAmount',  app: 'lib/bookingAmount.ts',  web: 'src/lib/bookingAmount.ts' },
  // Who comes back (18.11.2026): the offer to book the same cleaner again after
  // a good rating, and the admin screens' count of pairs that stopped.
  { name: 'retention',      app: 'lib/retention.ts',      web: 'src/lib/retention.ts' },
  // The cleaner's work diary (18.11.2026): private visits, their busy hours, the agenda.
  { name: 'workDiary',      app: 'lib/workDiary.ts',      web: 'src/lib/workDiary.ts' },
  // "התפנה לי מקום" (21.11.2026): which openings are on offer and what may be put up.
  { name: 'freeSlots',      app: 'lib/freeSlots.ts',      web: 'src/lib/freeSlots.ts' },
  { name: 'addressText',    app: 'lib/addressText.ts',    web: 'src/lib/addressText.ts' },
  { name: 'nextJob',        app: 'lib/nextJob.ts',        web: 'src/lib/nextJob.ts' },
  { name: 'navigate',       app: 'lib/navigate.ts',       web: 'src/lib/navigate.ts' },
  // A regular cleaning as a series approved once (17.12.2026): the dates the
  // client sees, the provider approves and the server books are the same.
  { name: 'recurringSeries', app: 'lib/recurringSeries.ts', web: 'src/lib/recurringSeries.ts' },
  // A new time for a visit of one (17.12.2026): the days and hours on offer,
  // a busy hour never among them, the same on both.
  { name: 'reschedulePick', app: 'lib/reschedulePick.ts', web: 'src/lib/reschedulePick.ts' },
  // …and for a one-off booking (23.12.2026): which one may be asked about, the
  // same for the button on both and for the server that moves it.
  { name: 'rescheduleOneOff', app: 'lib/rescheduleOneOff.ts', web: 'src/lib/rescheduleOneOff.ts' },
  // How long a start waits for the sign-in server (23.12.2026).
  { name: 'authWait', app: 'lib/authWait.ts', web: 'src/lib/authWait.ts' },
  // Two approvals, or two ratings, in the same moment (20.12.2026).
  { name: 'crossing',       app: 'lib/crossing.ts',       web: 'src/lib/crossing.ts' },
  // What a screen reads of a document someone else wrote (20.12.2026): one
  // account with a map for a name took the cleaner list down for every client.
  { name: 'docShape',       app: 'lib/docShape.ts',       web: 'src/lib/docShape.ts' },
  // Which chat messages are translated, and the device side of /translate.
  { name: 'chatTranslate',  app: 'lib/chatTranslate.ts',  web: 'src/lib/chatTranslate.ts' },
  // How many rooms the home has (21.12.2026): the question, the hours it
  // fills in, and the provider's tag, in the same words on both.
  { name: 'rooms',          app: 'lib/rooms.ts',          web: 'src/lib/rooms.ts' },
  // What an order remembers of the one before it, and what is usual to pay (30.12.2026).
  { name: 'orderMemory',    app: 'lib/orderMemory.ts',    web: 'src/lib/orderMemory.ts' },
  // What an open form has shown stays (30.12.2026).
  { name: 'useShown',       app: 'lib/useShown.ts',       web: 'src/lib/useShown.ts' },
  { name: 'usualPrice',     app: 'lib/usualPrice.ts',     web: 'src/lib/usualPrice.ts' },
  // What an alert about the client's own job on the board opens, and what is said of
  // an urgent request's alert at night (30.12.2026).
  { name: 'jobNews',        app: 'lib/jobNews.ts',        web: 'src/lib/jobNews.ts' },
  { name: 'urgentNight',    app: 'lib/urgentNight.ts',    web: 'src/lib/urgentNight.ts' },
  { name: 'holidays',       app: 'lib/holidays.ts',       web: 'src/lib/holidays.ts' },
  // When no alert rings, until when one rings in a chat, and both in words (2.1.2027).
  { name: 'quietHours',     app: 'lib/quietHours.ts',     web: 'src/lib/quietHours.ts' },
  { name: 'chatHours',      app: 'lib/chatHours.ts',      web: 'src/lib/chatHours.ts' },
  // Her bookings that can hold hours on a day (21.12.2026): that day's and the
  // day either side, as the same two-equality query on both products.
  { name: 'bookingsAround', app: 'lib/bookingsAround.ts', web: 'src/lib/bookingsAround.ts' },
  // What an order goes by: her profile as it is at the press (1.1.2027).
  { name: 'orderFacts',     app: 'lib/orderFacts.ts',     web: 'src/lib/orderFacts.ts' },
  // Her hours, taken in the same transaction that makes a job hers (1.1.2027).
  { name: 'herHours',       app: 'lib/herHours.ts',       web: 'src/lib/herHours.ts' },
  // Has this client another cleaning at these hours (24.12.2026): the reads, and
  // what is said. Which hold their hours is lib/bookingSlot, for the server too.
  { name: 'clientClash',    app: 'lib/clientClash.ts',    web: 'src/lib/clientClash.ts' },
  // The client's own "post again" (21.12.2026): written at the id the notify
  // Worker gives its copy, in a transaction, so the job is never up twice.
  { name: 'repostCopy',     app: 'lib/repostCopy.ts',     web: 'src/lib/repostCopy.ts' },
  // The language a first launch opens in, and the account's after sign-in
  // (21.12.2026): the phone's or the browser's, read the same way on both.
  { name: 'deviceLang',     app: 'lib/deviceLang.ts',     web: 'src/lib/deviceLang.ts' },
  // The client's banner on a booked cleaning (23.12.2026): how to pay and what
  // "I paid" writes, when pay and rate open and the banner goes, the one way to
  // the rating window, and all of its words. The server keeps its own copy of
  // the ways and the links (worker/notify.js payDetails).
  { name: 'payWays',        app: 'lib/payWays.ts',        web: 'src/lib/payWays.ts' },
  { name: 'jobBanner',      app: 'lib/jobBanner.ts',      web: 'src/lib/jobBanner.ts' },
  // How long a cleaning that is over stays on it (2.1.2027).
  { name: 'bannerTurn',     app: 'lib/bannerTurn.ts',     web: 'src/lib/bannerTurn.ts' },
  { name: 'bitLine',        app: 'lib/bitLine.ts',        web: 'src/lib/bitLine.ts' },
  { name: 'jobPhotoRoom',   app: 'lib/jobPhotoRoom.ts',   web: 'src/lib/jobPhotoRoom.ts' },
  { name: 'rateAsk',        app: 'lib/rateAsk.ts',        web: 'src/lib/rateAsk.ts' },
  { name: 'settleWords',    app: 'lib/settleWords.ts',    web: 'src/lib/settleWords.ts' },
  { name: 'typing', app: 'lib/typing.ts', web: 'src/lib/typing.ts' },
  // Her own payment details as the edit form holds and saves them (24.12.2026): a copy in each product, compared by nothing until now.
  { name: 'payForm',        app: 'lib/payForm.ts',        web: 'src/lib/payForm.ts' },
  // The booking a payment or rating window stands on, as it is now (24.12.2026).
  { name: 'liveJob',        app: 'lib/liveJob.ts',        web: 'src/lib/liveJob.ts' },
  // What an address still lacks for the provider to reach the door (24.12.2026):
  // the booking form of both products and both boards ask here.
  { name: 'addressLine', app: 'lib/addressLine.ts', web: 'src/lib/addressLine.ts' },
  // What a provider charges, shown, filtered, booked and saved (24.12.2026).
  { name: 'providerPrice', app: 'lib/providerPrice.ts', web: 'src/lib/providerPrice.ts' },
  // How long a save is waited for before "no reception" is said (24.12.2026).
  { name: 'within', app: 'lib/within.ts', web: 'src/lib/within.ts' },
  // A press that changes a booking, and what is said when it did not go through (24.12.2026).
  { name: 'statusChange', app: 'lib/statusChange.ts', web: 'src/lib/statusChange.ts' },
  // Cancellations a provider was never told about (24.12.2026).
  { name: 'missedCancels', app: 'lib/missedCancels.ts', web: 'src/lib/missedCancels.ts' },
  // A chat message that has not left the device (24.12.2026).
  { name: 'chatPending', app: 'lib/chatPending.ts', web: 'src/lib/chatPending.ts' },
  // An empty list told from one that did not load, when a message was sent, and
  // whose name stands over a chat (24.12.2026).
  { name: 'listLoad', app: 'lib/listLoad.ts', web: 'src/lib/listLoad.ts' },
  { name: 'bubbleTime', app: 'lib/bubbleTime.ts', web: 'src/lib/bubbleTime.ts' },
  // A link and a phone number in a chat message, to be pressed (24.12.2026).
  { name: 'chatLinks', app: 'lib/chatLinks.ts', web: 'src/lib/chatLinks.ts' },
  { name: 'chatName', app: 'lib/chatName.ts', web: 'src/lib/chatName.ts' },
  // A job a provider took and did not approve in time (24.12.2026).
  { name: 'heldReleased', app: 'lib/heldReleased.ts', web: 'src/lib/heldReleased.ts' },
  // Which place the distances on a client's home screen are from (24.12.2026).
  { name: 'homePlace', app: 'lib/homePlace.ts', web: 'src/lib/homePlace.ts' },
  // The street, phone and notes of old bookings, moved to their private half (24.12.2026).
  { name: 'detailsMove', app: 'lib/detailsMove.ts', web: 'src/lib/detailsMove.ts' },
  // What blocking an account calls off, and what the management is told (24.12.2026).
  { name: 'adminBlock', app: 'lib/adminBlock.ts', web: 'src/lib/adminBlock.ts' },
  { name: 'reportKinds', app: 'lib/reportKinds.ts', web: 'src/lib/reportKinds.ts' },
  { name: 'firstName', app: 'lib/firstName.ts', web: 'src/lib/firstName.ts' },
  { name: 'profileSplit', app: 'lib/profileSplit.ts', web: 'src/lib/profileSplit.ts' },
  { name: 'afterJob', app: 'lib/afterJob.ts', web: 'src/lib/afterJob.ts' },
  { name: 'chatPhoto', app: 'lib/chatPhoto.ts', web: 'src/lib/chatPhoto.ts' },
  { name: 'chatBlock', app: 'lib/chatBlock.ts', web: 'src/lib/chatBlock.ts' },
  // A change of a booking that is saved or said, a lost answer included (24.12.2026).
  { name: 'bookingChange', app: 'lib/bookingChange.ts', web: 'src/lib/bookingChange.ts' },
  // A save whose answer never came, and the three presses that go by it: the end of
  // a job, more time, and somebody else for the same hour (24.12.2026).
  { name: 'ownSave', app: 'lib/ownSave.ts', web: 'src/lib/ownSave.ts' },
  { name: 'endJob', app: 'lib/endJob.ts', web: 'src/lib/endJob.ts' },
  { name: 'jobExtension', app: 'lib/jobExtension.ts', web: 'src/lib/jobExtension.ts' },
  { name: 'replaceRequest', app: 'lib/replaceRequest.ts', web: 'src/lib/replaceRequest.ts' },
  // An account with no profile, told from one that was not read (24.12.2026).
  { name: 'noRole', app: 'lib/noRole.ts', web: 'src/lib/noRole.ts' },
  // An edit of a profile writes only what was changed (24.12.2026).
  { name: 'profileEdit', app: 'lib/profileEdit.ts', web: 'src/lib/profileEdit.ts' },
  // A provider's personal link (1.1.2027): written, read, and what each product does with it.
  { name: 'personalLink', app: 'lib/personalLink.ts', web: 'src/lib/personalLink.ts' },
  // The guard itself. Two copies of this script that disagree are two
  // different ideas of what "in step" means.
  { name: 'sharedHash',     app: 'scripts/shared-hash.mjs', web: 'scripts/shared-hash.mjs' },
  // …and what compares the two dictionaries (24.12.2026).
  { name: 'sharedTexts',    app: 'scripts/shared-texts.mjs', web: 'scripts/shared-texts.mjs' },
  { name: 'firestoreRules', app: 'firestore.rules',       web: 'firestore.rules' },
  // What the rules say next, once the server closed the old bookings (24.12.2026).
  { name: 'rulesPartB',     app: 'firestore.rules.part-b.md', web: 'firestore.rules.part-b.md' },
];

const MANIFEST = 'shared-files.sha256';
const APP_MANIFEST_URL =
  'https://raw.githubusercontent.com/itzikofek669-jpg/smartclean3/main/shared-files.sha256';

/**
 * Only run the checks when invoked as a command, so test/shared.test.mjs can
 * import from here without the module exiting the process underneath it.
 */
const RUN_AS_CLI = process.argv[1] && process.argv[1].endsWith('shared-hash.mjs');

function hashesHere() {
  const out = {};
  for (const f of SHARED) {
    const path = existsSync(f.app) ? f.app : f.web;
    if (!existsSync(path)) {
      console.error(`shared-hash: neither ${f.app} nor ${f.web} exists here.`);
      process.exit(1);
    }
    out[f.name] = createHash('sha256').update(readFileSync(path)).digest('hex');
  }
  return out;
}

const parse = (text) => Object.fromEntries(
  text.trim().split('\n').map((l) => l.trim().split(/\s+/))
    .filter((p) => p.length === 2).map(([hash, name]) => [name, hash]),
);

if (RUN_AS_CLI) {
  if (process.argv.includes('--write')) {
    const body = Object.entries(hashesHere()).map(([k, v]) => `${v}  ${k}`).join('\n') + '\n';
    writeFileSync(MANIFEST, body);
    console.log(`Wrote ${MANIFEST}:\n${body}`);
    console.log('Copy this file to the other repo unchanged, and commit both.');
    process.exit(0);
  }

  if (!existsSync(MANIFEST)) {
    console.error(`shared-hash: ${MANIFEST} is missing. Run: node scripts/shared-hash.mjs --write`);
    process.exit(1);
  }

  const expected = parse(readFileSync(MANIFEST, 'utf8'));
  const actual = hashesHere();
  let bad = 0;
  // A name in the manifest that the list above no longer has: something was
  // un-registered, and from then on nothing would hash it.
  for (const name of Object.keys(expected)) {
    if (!(name in actual)) {
      bad += 1;
      console.error(`  DRIFT ${name} — in ${MANIFEST} but not in SHARED`);
    }
  }
  for (const [name, hash] of Object.entries(actual)) {
    if (expected[name] === hash) console.log(`  ok    ${name}`);
    else {
      bad += 1;
      console.error(`  DRIFT ${name}`);
      console.error(`        manifest:  ${expected[name] ?? '(absent)'}`);
      console.error(`        this repo: ${hash}`);
    }
  }
  if (bad) {
    console.error(`\n${bad} shared file(s) differ from this repo's manifest.`);
    console.error('Either a shared file changed here — make the same change in the other repo —');
    console.error('or the manifest is stale. When both copies match again, run --write and copy');
    console.error(`${MANIFEST} to BOTH repos.`);
    process.exit(1);
  }
  console.log('\nShared files match this repo\'s manifest.');

  // ── The half that actually catches drift ──────────────────────────────────
  if (process.argv.includes('--cross')) {
    const res = await fetch(APP_MANIFEST_URL).catch((err) => ({ ok: false, err }));
    if (!res.ok) {
      console.error(`\n::error::Could not fetch the mobile app's manifest (${APP_MANIFEST_URL}).`);
      console.error('Without it this job proves only that this repo agrees with itself.');
      process.exit(1);
    }
    const theirs = parse(await res.text());
    const mine = parse(readFileSync(MANIFEST, 'utf8'));
    let diff = 0;
    // The UNION of both manifests. Iterating only our own keys meant a file the
  // app had added and this repo had not was never compared at all.
  for (const name of new Set([...Object.keys(mine), ...Object.keys(theirs)])) {
      if (mine[name] !== theirs[name]) {
        diff += 1;
        console.error(`  DRIFT ${name} — differs from the mobile app`);
        console.error(`        here: ${mine[name] ?? '(absent — the app has a shared file this repo does not)'}`);
        console.error(`        app:  ${theirs[name] ?? '(absent)'}`);
      }
    }
    if (diff) {
      console.error(`\n::error::${diff} shared file(s) have drifted between the two products.`);
      console.error('One side changed a shared file and the other did not follow. For');
      console.error('firestore.rules this matters most: one Firebase project, and whichever');
      console.error('product deploys last wins.');
      process.exit(1);
    }
    console.log('Manifest matches the mobile app\'s. The two products are in step.');
  }
}
