// A provider sees their own rating and reviews on their profile, and the star on
// a provider's card opens the profile on the reviews (Ofek, 23.12.2026). The
// same two on the website and in the app.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const read = (p) => fs.readFileSync(new URL(p, import.meta.url), 'utf8');

test('the texts are there in all seven languages', () => {
  const src = read('../lib/translations.ts');
  const block = src.slice(src.indexOf('const REVIEWS_TEXT'), src.indexOf('for (const L of Object.keys(REVIEWS_TEXT))'));
  for (const L of ['he', 'en', 'ru', 'ar', 'fr', 'hi', 'uk']) {
    const row = block.split('\n').find((l) => l.startsWith(`  ${L}: {`)) ?? '';
    for (const re of [/noReviewsYet: '[^']+'/, /reviewsNoText: '[^']+'/, /myReviewsTitle: '[^']+'/, /myReviewsCount: '[^']*\{n\}'/, /myReviewsShow: '[^']+'/, /myReviewsNone: '[^']+'/, /reviewsFailed: '[^']+'/, /a11yOpenReviews: '[^']*\{rating\}[^']*\{n\}[^']*'/]) assert.match(row, re, `${L} ${re}`);
  }
});

test('the provider profile: their own card, only for a provider and only once the profile answered', () => {
  const src = read('../app/profile.tsx');
  assert.match(src, /\{isCleaner && myRating !== null && !!auth\.currentUser\?\.uid && \(\s*<MyReviews uid=\{auth\.currentUser\.uid\} rating=\{myRating\.rating\} count=\{myRating\.count\} \/>/);
  // The count as every other screen reads it.
  assert.match(src, /setMyRating\(\{ rating: Number\(d\.rating\) \|\| 0, count: Number\(d\.reviewCount \?\? d\.reviewsCount \?\? d\.reviews \?\? 0\) \|\| 0 \}\);/);
  const card = read('../lib/MyReviews.tsx');
  // A client wrote these: shaped before they are drawn, newest first, and a failed read is not "none".
  assert.match(card, /shapeReview\(d\.data\(\)\)/);
  assert.match(card, /setReviews\(newestReviews\(/);
  // Offline Firestore answers an empty list from the cache instead of failing: all three readers know it.
  assert.match(card, /if \(snap\.empty && snap\.metadata\.fromCache\) throw/);
  assert.equal(read('../app/home.tsx').split("throw new Error('reviews: no connection')").length - 1, 2);
  assert.match(card, /reviews === 'failed' && \([\s\S]*?t\.reviewsFailed[\s\S]*?t\.tryAgainBtn/);
});

test('the star on the card opens the profile on the reviews; a visitor just the profile', () => {
  const src = read('../app/home.tsx');
  assert.match(src, /onPress=\{\(\) => onReviews\?\.\(cleaner\)\}[\s\S]{0,500}a11yOpenReviews/);
  assert.match(src, /onReviews=\{visitor \? \(cl: any\) => \{ setProfileReviews\(false\); setProfile\(cl\); \} : openProfileReviews\}/);
  assert.match(src, /const openProfileReviews = \(c: any\) => \{ setProfileReviews\(true\); setProfile\(c\); \};/);
  assert.match(src, /\[visible, initialShowReviews, cleaner\?\.id, reviewsState\]/);
});
