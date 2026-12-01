import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { PlaceSuggestion } from './api.ts';
import {
  canSuggestPlaces,
  mergePlaceInfo,
  parsePlaceInfo,
  suggestPlaces,
} from './placeSuggest.ts';

const place = (name: string, area = '', mapLink = ''): PlaceSuggestion => ({
  name,
  area,
  mapLink,
});

const places = [
  place('Vaishali', 'FC Road'),
  place('Vohuman Cafe'),
  place('Vadeshwar'),
  place('Cafe Goodluck', 'Deccan'),
  place('Cafe Peter'),
  place('Cafe Durga'),
  place('Cafe Mocha'),
  place('Cafe Paashh'),
];

test('nothing is suggested before 3 letters', () => {
  assert.deepEqual(suggestPlaces(places, ''), []);
  assert.deepEqual(suggestPlaces(places, 'va'), []);
  assert.deepEqual(suggestPlaces(places, '  v a '), []);
  assert.equal(canSuggestPlaces('vai'), true);
});

test('closest matches first, with their area and link', () => {
  assert.deepEqual(
    suggestPlaces(places, 'vai')[0],
    place('Vaishali', 'FC Road')
  );
});

test('at most 5 suggestions', () => {
  const found = suggestPlaces(places, 'cafe');
  assert.equal(found.length, 5);
  assert.ok(found.every((p) => /cafe/i.test(p.name)));
});

test('the exact place typed is left out', () => {
  assert.deepEqual(suggestPlaces(places, 'Vaishali'), []);
});

test('stored details are read safely', () => {
  assert.deepEqual(
    parsePlaceInfo(
      '{"name":" Vaishali ","area":"FC Road","mapLink":"https://maps.app.goo.gl/x"}'
    ),
    place('Vaishali', 'FC Road', 'https://maps.app.goo.gl/x')
  );
  // A link that isn't from a maps app is dropped.
  assert.deepEqual(
    parsePlaceInfo('{"name":"Vaishali","mapLink":"https://evil.com"}'),
    place('Vaishali')
  );
  assert.equal(parsePlaceInfo('{"name":""}'), null);
  assert.equal(parsePlaceInfo('oops'), null);
  assert.equal(parsePlaceInfo(undefined), null);
});

test('the first name stays; newer area and link win, empty ones keep the old', () => {
  const stored = place('Vaishali', 'FC Road', 'https://maps.app.goo.gl/a');
  assert.deepEqual(
    mergePlaceInfo(stored, place('vaishali', '', 'https://maps.app.goo.gl/b')),
    place('Vaishali', 'FC Road', 'https://maps.app.goo.gl/b')
  );
  assert.deepEqual(
    mergePlaceInfo(null, place('Vaishali', 'Deccan')),
    place('Vaishali', 'Deccan')
  );
});
