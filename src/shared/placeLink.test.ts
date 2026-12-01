import { test } from 'node:test';
import assert from 'node:assert/strict';
import { cleanArea, cleanMapLink } from './placeLink.ts';

test('accepts links from maps apps', () => {
  for (const link of [
    'https://maps.app.goo.gl/AbC123',
    'https://www.google.com/maps/place/Vaishali/@18.5,73.8,17z',
    'https://google.co.in/maps?q=Vaishali+Pune',
    'https://maps.google.com/?cid=123',
    'https://goo.gl/maps/xyz',
    'https://maps.apple.com/?q=Vaishali',
    'https://www.openstreetmap.org/node/1',
    'https://mappls.com/abc',
    'https://www.bing.com/maps?q=pune',
  ]) {
    assert.ok(cleanMapLink(link), link);
  }
});

test('upgrades http links and trims', () => {
  assert.equal(
    cleanMapLink('  http://maps.app.goo.gl/AbC123 '),
    'https://maps.app.goo.gl/AbC123'
  );
});

test('rejects anything that is not a maps link', () => {
  for (const link of [
    '',
    'Vaishali, FC Road',
    'https://example.com/maps',
    'https://www.google.com/search?q=vaishali',
    'https://goo.gl/abc',
    'https://maps.app.goo.gl.evil.com/x',
    'javascript:alert(1)',
    'ftp://maps.google.com/x',
    'https://user:pw@maps.google.com/x',
    `https://maps.app.goo.gl/${'a'.repeat(400)}`,
    42,
    null,
  ]) {
    assert.equal(cleanMapLink(link), null, String(link));
  }
});

test('cleanArea trims, squashes spaces and cuts to length', () => {
  assert.equal(cleanArea('  FC   Road, Pune '), 'FC Road, Pune');
  assert.equal(cleanArea(undefined), '');
  assert.equal(cleanArea('x'.repeat(100)).length, 80);
});
