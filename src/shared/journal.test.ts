import { test } from 'node:test';
import assert from 'node:assert/strict';
import { journalProblem, planJournalEntries } from './journal.ts';

const photo = (image: string, dish: string, recipe = '') => ({
  image,
  dish,
  recipe,
});

test('a trip is one entry with every photo and the place', () => {
  const result = planJournalEntries(
    {
      kind: 'travel',
      place: ' Goa ',
      body: 'Great trip',
      photos: [photo('b', 'Fish thali', 'ignored'), photo('a', 'Bebinca')],
    },
    'p1',
    ['a', 'b']
  );
  assert.ok(result.ok);
  assert.equal(result.entries.length, 1);
  const [entry] = result.entries;
  assert.equal(entry?.place, 'Goa');
  // In the post's own order; trips keep no recipes.
  assert.deepEqual(entry?.photos, [
    photo('a', 'Bebinca'),
    photo('b', 'Fish thali'),
  ]);
});

test('a trip needs its place and every dish', () => {
  const noPlace = planJournalEntries(
    { kind: 'travel', place: ' ', photos: [photo('a', 'Vada pav')] },
    'p1',
    ['a']
  );
  assert.deepEqual(noPlace, {
    ok: false,
    message: 'Add the café or restaurant name.',
  });
  const missingPhoto = planJournalEntries(
    { kind: 'travel', place: 'Mumbai', photos: [photo('a', 'Vada pav')] },
    'p1',
    ['a', 'b']
  );
  assert.equal(missingPhoto.ok, false);
});

test('home-made photos are saved separately; ones with a recipe go to Recipes', () => {
  const result = planJournalEntries(
    {
      kind: 'home',
      photos: [photo('a', 'Dal'), photo('b', 'Roti', 'Knead the dough…')],
    },
    'p1',
    ['a', 'b']
  );
  assert.ok(result.ok);
  assert.deepEqual(
    result.entries.map((e) => [e.kind, e.photos[0]?.dish]),
    [
      ['home', 'Dal'],
      ['recipe', 'Roti'],
    ]
  );
});

test('a recipe needs one for every photo', () => {
  assert.equal(
    journalProblem('recipe', '', [
      photo('a', 'Dal', 'Boil'),
      photo('b', 'Roti'),
    ]),
    'Add a recipe for every photo.'
  );
  assert.equal(journalProblem('home', '', [photo('a', 'Dal')]), null);
});

test('a post without photos is one entry with no image', () => {
  const result = planJournalEntries(
    { kind: 'home', photos: [photo('', 'Poha')] },
    'p1',
    []
  );
  assert.ok(result.ok);
  assert.equal(result.entries[0]?.photos[0]?.image, '');
});

test('one dish in many photos is one entry with the first photo’s recipe', () => {
  const result = planJournalEntries(
    {
      kind: 'recipe',
      oneDish: true,
      photos: [photo('a', 'Paneer', 'Cook it'), photo('b', ''), photo('c', '')],
    },
    'p1',
    ['a', 'b', 'c']
  );
  assert.ok(result.ok);
  assert.equal(result.entries.length, 1);
  assert.equal(result.entries[0]?.kind, 'recipe');
  assert.deepEqual(
    result.entries[0]?.photos.map((p) => [p.image, p.dish, p.recipe]),
    [
      ['a', 'Paneer', 'Cook it'],
      ['b', 'Paneer', 'Cook it'],
      ['c', 'Paneer', 'Cook it'],
    ]
  );
  // Home-made without a recipe stays home-made.
  const home = planJournalEntries(
    {
      kind: 'home',
      oneDish: true,
      photos: [photo('a', 'Dal'), photo('b', '')],
    },
    'p1',
    ['a', 'b']
  );
  assert.ok(home.ok);
  assert.equal(home.entries[0]?.kind, 'home');
});

test('a trip keeps its area and maps link; other links are refused', () => {
  const trip = planJournalEntries(
    {
      kind: 'travel',
      place: "Britto's",
      area: '  Baga,   Goa ',
      mapLink: 'https://maps.app.goo.gl/abc',
      photos: [photo('a', 'Fish thali')],
    },
    'p1',
    ['a']
  );
  assert.ok(trip.ok);
  assert.equal(trip.entries[0]?.area, 'Baga, Goa');
  assert.equal(trip.entries[0]?.mapLink, 'https://maps.app.goo.gl/abc');
  const bad = planJournalEntries(
    {
      kind: 'travel',
      place: "Britto's",
      mapLink: 'https://example.com',
      photos: [photo('a', 'Fish thali')],
    },
    'p1',
    ['a']
  );
  assert.equal(bad.ok, false);
  // Optional: none given, none saved.
  const plain = planJournalEntries(
    { kind: 'travel', place: "Britto's", photos: [photo('a', 'Fish thali')] },
    'p1',
    ['a']
  );
  assert.ok(plain.ok);
  assert.equal('area' in (plain.entries[0] ?? {}), false);
});

test('bad words and u/ mentions are refused', () => {
  const rude = planJournalEntries(
    { kind: 'home', photos: [photo('a', 'Dal')], body: 'shit day' },
    'p1',
    ['a']
  );
  assert.deepEqual(rude, {
    ok: false,
    message: 'Notes: Please remove inappropriate words.',
  });
  const mention = planJournalEntries(
    {
      kind: 'travel',
      place: 'Cafe by u/someone',
      photos: [photo('a', 'Dal')],
    },
    'p1',
    ['a']
  );
  assert.equal(mention.ok, false);
});
