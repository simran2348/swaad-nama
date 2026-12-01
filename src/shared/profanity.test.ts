import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  fieldsProblem,
  hasMention,
  hasProfanity,
  MENTION_MESSAGE,
  PROFANITY_MESSAGE,
  textProblem,
} from './profanity.ts';

test('catches listed words in any case', () => {
  assert.equal(hasProfanity('This is shit'), true);
  assert.equal(hasProfanity('FUCK this'), true);
  assert.equal(hasProfanity('total chutiya place'), true);
  assert.equal(hasProfanity('bsdk'), true);
});

test('whole words only: normal words containing one are fine', () => {
  for (const text of [
    'Assam tea',
    'a classic dish',
    'Hello there',
    'Scunthorpe',
    'cocktail bar',
    'Butter chicken',
    'Grand hotel',
    'Shell petrol pump',
    'hell of a meal',
    'damn good',
    "Mc Donald's",
    'McDonalds',
    'Mc. Donalds burger',
    'Mac Donalds',
    'Dickens',
    'Mumbai',
  ]) {
    assert.equal(hasProfanity(text), false, text);
  }
});

test('catches common disguises', () => {
  for (const text of [
    'fuuuuck',
    'sh1t food',
    '@ss',
    'f.u.c.k',
    'f u c k',
    'f-u-c-k',
    'f*ck',
    'sh*t',
    's#it',
    'chu**ya',
    'chut!ya',
    'g@nd',
  ]) {
    assert.equal(hasProfanity(text), true, text);
  }
});

test('stretched letters need at least the listed count', () => {
  // "ass" needs two s; "as" is a normal word.
  assert.equal(hasProfanity('as good as it gets'), false);
  assert.equal(hasProfanity('go for it'), false);
  assert.equal(hasProfanity('gooo'), true);
});

test('numbers on their own are not read as letters', () => {
  assert.equal(hasProfanity('Table for 455'), false);
  assert.equal(hasProfanity('₹500 per person'), false);
});

test('catches u/ and r/ mentions', () => {
  for (const text of [
    'u/someone',
    'thanks /u/someone',
    'see r/punefoodporn',
    'U/Someone',
    '(u/someone)',
  ]) {
    assert.equal(hasMention(text), true, text);
  }
  for (const text of ['you/me', 'menu/specials', 'u /x', 'u/', 'and/or']) {
    assert.equal(hasMention(text), false, text);
  }
});

test('textProblem gives the message to show', () => {
  assert.equal(textProblem(''), null);
  assert.equal(textProblem('Lovely place'), null);
  assert.equal(textProblem('shit'), PROFANITY_MESSAGE);
  assert.equal(textProblem('ask u/x'), MENTION_MESSAGE);
});

test('fieldsProblem names the first field with a problem', () => {
  assert.equal(
    fieldsProblem([
      ['Title', 'Nice'],
      ['Review', 'shit service'],
      ['Notes', 'u/x'],
    ]),
    `Review: ${PROFANITY_MESSAGE}`
  );
  assert.equal(fieldsProblem([['Title', 'Nice']]), null);
});

test('mc is still caught on its own', () => {
  assert.equal(hasProfanity('mc'), true);
  assert.equal(hasProfanity("mc, Mc Donald's"), true);
});
