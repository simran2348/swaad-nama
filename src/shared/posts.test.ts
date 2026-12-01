import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  DAY_MS,
  isImageLink,
  parsePostId,
  pickTrending,
  postImageUrls,
  trendingRank,
} from './posts.ts';

// ---------- Reddit posts ----------

test('parsePostId reads reddit.com and redd.it links', () => {
  assert.equal(
    parsePostId('https://www.reddit.com/r/pune/comments/1Ab2cd/best_misal/'),
    '1ab2cd'
  );
  assert.equal(parsePostId('reddit.com/comments/xyz9'), 'xyz9');
  assert.equal(parsePostId('  https://redd.it/abc123  '), 'abc123');
});

test('parsePostId rejects other links and text', () => {
  assert.equal(parsePostId('https://example.com/comments/abc'), null);
  assert.equal(parsePostId('https://www.reddit.com/r/pune/'), null);
  assert.equal(parsePostId('not a link'), null);
  assert.equal(parsePostId(''), null);
});

test('isImageLink spots direct image links', () => {
  assert.equal(isImageLink('https://i.redd.it/abc.jpeg'), true);
  assert.equal(isImageLink('https://i.imgur.com/abc'), true);
  assert.equal(isImageLink('https://example.com/photo.webp?x=1'), true);
  assert.equal(
    isImageLink('https://www.reddit.com/r/pune/comments/abc/'),
    false
  );
  assert.equal(isImageLink('https://example.com/photo.jpeg.html'), false);
});

test('postImageUrls prefers the gallery and unescapes preview URLs', () => {
  assert.deepEqual(
    postImageUrls({
      gallery: [
        { url: 'https://preview.redd.it/a.jpg?width=640&amp;s=1' },
        { url: 'https://preview.redd.it/b.jpg' },
      ],
      url: 'https://i.redd.it/ignored.jpg',
    }),
    [
      'https://preview.redd.it/a.jpg?width=640&s=1',
      'https://preview.redd.it/b.jpg',
    ]
  );
});

test('postImageUrls falls back to an image link, then the thumbnail', () => {
  assert.deepEqual(
    postImageUrls({ gallery: [], url: 'https://i.redd.it/x.png' }),
    ['https://i.redd.it/x.png']
  );
  assert.deepEqual(
    postImageUrls({
      gallery: [],
      url: 'https://www.reddit.com/r/pune/comments/abc/',
      thumbnail: { url: 'https://b.thumbs.redditmedia.com/t.jpg' },
    }),
    ['https://b.thumbs.redditmedia.com/t.jpg']
  );
  assert.deepEqual(
    postImageUrls({
      gallery: [],
      url: 'https://www.reddit.com/r/pune/comments/abc/',
    }),
    []
  );
});

// ---------- Trending ----------

const NOW = Date.parse('2026-11-20T12:00:00Z');
const post = (id: string, daysAgo: number, score = 1, comments = 0) => ({
  postId: id,
  title: id,
  image: `https://i.redd.it/${id}.jpg`,
  author: 'cook',
  score,
  comments,
  postedAt: NOW - daysAgo * DAY_MS,
});

test('trendingRank counts a comment as two upvotes', () => {
  assert.equal(trendingRank({ score: 10, comments: 3 }), 16);
});

test('pickTrending uses 3 days when there are 10 posts in them', () => {
  const posts = Array.from({ length: 12 }, (_, i) => post(`p${i}`, 1, i));
  const result = pickTrending([...posts, post('old', 4, 999)], NOW);
  assert.equal(result.days, 3);
  assert.equal(result.posts.length, 10);
  assert.equal(result.posts[0]?.postId, 'p11');
  assert.ok(!result.posts.some((p) => p.postId === 'old'));
});

test('pickTrending widens to 5, then 7 days for quiet subreddits', () => {
  const recent = Array.from({ length: 6 }, (_, i) => post(`r${i}`, 1));
  const middle = Array.from({ length: 4 }, (_, i) => post(`m${i}`, 4));
  assert.equal(pickTrending([...recent, ...middle], NOW).days, 5);
  const few = [post('a', 1), post('b', 6)];
  const result = pickTrending(few, NOW);
  assert.equal(result.days, 7);
  assert.equal(result.posts.length, 2);
});

test('pickTrending ranks by upvotes plus weighted comments', () => {
  const result = pickTrending(
    [post('upvotes', 1, 10, 0), post('talked', 1, 4, 4)],
    NOW
  );
  assert.deepEqual(
    result.posts.map((p) => p.postId),
    ['talked', 'upvotes']
  );
});

test('pickTrending handles no posts', () => {
  assert.deepEqual(pickTrending([], NOW), { days: 7, posts: [] });
});
