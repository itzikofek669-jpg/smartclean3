import test from 'node:test';
import assert from 'node:assert/strict';
import { navigationQuery, wazeUrl, googleMapsUrl } from '../.tsbuild/navigate.mjs';

test('navigation gets the street and town, not the floor and flat', () => {
  // What buildFullAddress writes for a flat, and for a private house.
  assert.equal(navigationQuery('בן יהודה 120, תל אביב, קומה 3, דירה 12'), 'בן יהודה 120, תל אביב');
  assert.equal(navigationQuery('הרצל 5, רמת גן, בית פרטי'), 'הרצל 5, רמת גן');
  assert.equal(navigationQuery('הרצל 5 (בית פרטי), רמת גן'), 'הרצל 5, רמת גן');
  // A street whose name only contains the word is left alone.
  assert.equal(navigationQuery('התקומה 4, ירושלים'), 'התקומה 4, ירושלים');
  assert.equal(navigationQuery('  '), '');
  assert.equal(navigationQuery(undefined), '');
});

test('both links carry the address encoded, and nothing else of it', () => {
  const raw = 'בן יהודה 120, תל אביב, קומה 3, דירה 12';
  const w = new URL(wazeUrl(raw));
  assert.equal(w.hostname, 'waze.com');
  assert.equal(w.searchParams.get('q'), 'בן יהודה 120, תל אביב');
  assert.equal(w.searchParams.get('navigate'), 'yes');
  const g = new URL(googleMapsUrl(raw));
  assert.equal(g.hostname, 'www.google.com');
  assert.equal(g.searchParams.get('destination'), 'בן יהודה 120, תל אביב');
  // An & or # in a street name cannot cut the query short.
  assert.equal(new URL(wazeUrl('A&B #3, חיפה')).searchParams.get('q'), 'A&B #3, חיפה');
});
