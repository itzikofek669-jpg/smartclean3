// lib/addressText — a saved address in the reader's language (Ofek, 28.11.2026).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { addressText } from '../.tsbuild/addressText.mjs';

test('floor, apartment and the town read in the reader\'s language; the street stays', () => {
  assert.equal(addressText('הרצל 5, תל אביב, קומה 2, דירה 5', 'en'), 'הרצל 5, Tel Aviv, floor 2, apt 5');
  assert.equal(addressText('הרצל 5, תל אביב, קומה 2, דירה 5', 'ru'), 'הרצל 5, Тель-Авив, этаж 2, кв. 5');
});

test('Hebrew is shown as it was saved', () => {
  assert.equal(addressText('הרצל 5, תל אביב, קומה 2, דירה 5', 'he'), 'הרצל 5, תל אביב, קומה 2, דירה 5');
  assert.equal(addressText('רמת גן (בית פרטי)', 'he'), 'רמת גן (בית פרטי)');
  // Not even its spacing is touched.
  assert.equal(addressText('הרצל 5 ,תל אביב,קומה 2', 'he'), 'הרצל 5 ,תל אביב,קומה 2');
  // A language the table does not know shows it as saved too.
  assert.equal(addressText('הרצל 5, תל אביב', 'xx'), 'הרצל 5, תל אביב');
});

test('a private house, in both shapes the app has saved it', () => {
  assert.equal(addressText('רמת גן (בית פרטי)', 'en'), 'Ramat Gan (private house)');
  assert.equal(addressText('גבעתיים, בית פרטי', 'fr'), 'Givatayim, maison individuelle');
});

test('a street that only contains the word is left alone', () => {
  assert.equal(addressText('התקומה 3, חולון, קומה 1', 'en'), 'התקומה 3, Holon, floor 1');
  assert.equal(addressText('הדירה הישנה 4', 'en'), 'הדירה הישנה 4');
});

test('text typed in another language, empty values, unknown languages', () => {
  assert.equal(addressText('5 Bialik St, Ramat Gan, floor 2, apt 5', 'he'), '5 Bialik St, Ramat Gan, floor 2, apt 5');
  assert.equal(addressText('', 'en'), '');
  assert.equal(addressText(null, 'en'), '');
  assert.equal(addressText('חולון, קומה 1', 'xx'), 'חולון, קומה 1');
  assert.equal(addressText('__proto__, קומה 1', 'en'), '__proto__, floor 1');
});
