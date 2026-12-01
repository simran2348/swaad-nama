import { context, reddit, redis, type Post } from '@devvit/web/server';
import { cleanPostBody } from '../../shared/text';
import {
  DAY_MS,
  pickTrending,
  postImageUrls,
  TRENDING_WINDOWS_DAYS,
} from '../../shared/posts';
import type {
  ImportPostResponse,
  TrendingPost,
  TrendingResponse,
  MyPostsResponse,
  PostDetailResponse,
} from '../../shared/api';

// ---------------------------------------------------------------------------
// Importing an existing Reddit post
// ---------------------------------------------------------------------------

/**
 * ⚠️ TEST-BYPASS: imports are limited to the subreddit the app is installed
 * in. Subreddits listed here are allowed too, for testing in a dev subreddit.
 * Comment out the entries (leave the list empty) before publishing.
 */
const TEST_IMPORT_SUBREDDITS: string[] = [
  // ⚠️ TESTING ONLY: add dev subreddits here; keep empty when publishing
];

/**
 * For testing only: read trending posts from this subreddit instead of the
 * one the app is installed in. Keep '' in published builds.
 */
const TRENDING_SUBREDDIT_OVERRIDE = ''; // ⚠️ TESTING ONLY: empty this before publishing

const trendingSubreddit = () =>
  TRENDING_SUBREDDIT_OVERRIDE || (context.subredditName ?? '');

/** Whether posts from `name` may be imported. */
const canImportFrom = (name: string) => {
  const subreddit = name.toLowerCase();
  return (
    subreddit === (context.subredditName ?? '').toLowerCase() ||
    TEST_IMPORT_SUBREDDITS.some((s) => s.toLowerCase() === subreddit)
  );
};

export { parsePostId } from '../../shared/posts';

/**
 * Removed (by mods, Reddit or AutoModerator), spam or deleted posts still
 * show in the author's history; they shouldn't be listed or rated.
 */
const isGone = (post: Post) =>
  post.removed || post.spam || post.removedByCategory !== undefined;

/** A post's photos (see postImageUrls). */
const postImages = (post: Post): string[] => postImageUrls(post);

/**
 * Loads one of `username`'s posts from this subreddit so it can be turned
 * into a review.
 */
export const importPost = async (
  postId: string,
  username: string
): Promise<ImportPostResponse> => {
  const post = await reddit.getPostById(`t3_${postId}`);
  if (!canImportFrom(post.subredditName)) {
    throw new Error(
      `You can only import posts from r/${context.subredditName ?? ''}.`
    );
  }
  if (post.authorName.toLowerCase() !== username.toLowerCase()) {
    throw new Error('You can only import your own posts.');
  }
  if (isGone(post)) throw new Error('That post has been removed.');
  const images = postImages(post);
  return {
    postId: post.id,
    title: post.title,
    body: cleanPostBody(post.body ?? ''),
    images,
    postedAt: post.createdAt.getTime(),
  };
};

/** Any post from this subreddit, for the popup viewer. */
export const getPostDetail = async (
  postId: string
): Promise<PostDetailResponse> => {
  const post = await reddit.getPostById(`t3_${postId.replace(/^t3_/, '')}`);
  // Trending posts can come from the trending subreddit (see the override).
  const fromTrending =
    post.subredditName.toLowerCase() === trendingSubreddit().toLowerCase();
  if (!canImportFrom(post.subredditName) && !fromTrending) {
    throw new Error('That post is from another subreddit.');
  }
  if (isGone(post)) throw new Error('That post has been removed.');
  const images = postImages(post);
  return {
    postId: post.id,
    title: post.title,
    body: cleanPostBody(post.body ?? ''),
    images,
    postedAt: post.createdAt.getTime(),
    author: post.authorName,
  };
};

/** Posts returned per "load more". */
const MY_POSTS_PAGE_SIZE = 10;
/** Most of the user's history (all subreddits) scanned per request. */
const MY_POSTS_SCAN_LIMIT = 200;

/**
 * One page of the user's posts in this subreddit, newest first. The user's
 * history spans every subreddit, so this scans forward from `after` until it
 * has a page of matches (or gives up for this request) and returns a cursor
 * to continue from.
 */
export const listMyPosts = async (
  username: string,
  /** The owner's ratings, by post id. */
  ratings: Map<string, number>,
  after: string | undefined
): Promise<MyPostsResponse> => {
  const listing = reddit.getPostsByUser({
    username,
    sort: 'new',
    pageSize: 50,
    limit: MY_POSTS_SCAN_LIMIT,
    ...(after ? { after } : {}),
  });

  const posts: MyPostsResponse['posts'] = [];
  let lastScanned: string | null = null;
  let scanned = 0;
  for await (const post of listing) {
    lastScanned = post.id;
    scanned++;
    if (canImportFrom(post.subredditName) && !isGone(post)) {
      posts.push({
        postId: post.id,
        title: post.title,
        image: postImages(post)[0] ?? null,
        postedAt: post.createdAt.getTime(),
        rating: ratings.get(post.id) ?? null,
      });
      if (posts.length === MY_POSTS_PAGE_SIZE) break;
    }
  }

  // Stopped early (full page or scan limit hit): there may be more.
  const mayHaveMore =
    posts.length === MY_POSTS_PAGE_SIZE || scanned === MY_POSTS_SCAN_LIMIT;
  return {
    username,
    posts,
    nextCursor: mayHaveMore ? lastScanned : null,
  };
};

// ---------------------------------------------------------------------------
// Trending: the last day's posts with the most upvotes and comments
// ---------------------------------------------------------------------------

/** Most of the newest posts checked (a busy week can have more). */
const TRENDING_SCAN_LIMIT = 300;
/** Shared by everyone for this long, so Reddit isn't asked on every open. */
const TRENDING_CACHE_MS = 10 * 60 * 1000;

const parseTrending = (value: string | undefined): TrendingResponse | null => {
  if (!value) return null;
  try {
    const cached: TrendingResponse = JSON.parse(value);
    return cached;
  } catch {
    return null;
  }
};

/**
 * Up to 10 recent photo posts, most upvoted and discussed first. Uses the
 * last 3 days, widening to 5 then 7 days when there are fewer than 10.
 */
export const getTrendingPosts = async (): Promise<TrendingResponse> => {
  const subredditName = trendingSubreddit();
  const cacheKey = `trending:v3:${subredditName.toLowerCase()}`;
  const cached = parseTrending(await redis.get(cacheKey));
  if (cached) return cached;

  const maxDays = TRENDING_WINDOWS_DAYS[TRENDING_WINDOWS_DAYS.length - 1] ?? 7;
  const oldest = Date.now() - maxDays * DAY_MS;
  // Newest first, back to the widest window.
  const found: TrendingPost[] = [];
  const listing = reddit.getNewPosts({
    subredditName,
    limit: TRENDING_SCAN_LIMIT,
    pageSize: 100,
  });
  for await (const post of listing) {
    const postedAt = post.createdAt.getTime();
    if (postedAt < oldest) break;
    // Pinned posts (like the SwaadNama hub) and removed ones don't count.
    if (post.stickied || isGone(post)) continue;
    // The cards are photos, so posts without one are left out.
    const image = postImages(post)[0];
    if (!image) continue;
    found.push({
      postId: post.id,
      title: post.title,
      image,
      author: post.authorName,
      score: post.score,
      comments: post.numberOfComments,
      postedAt,
    });
  }

  // The narrowest window with enough posts (else the widest), ranked.
  const { days, posts } = pickTrending(found, Date.now());

  const result: TrendingResponse = { subredditName, days, posts };
  await redis.set(cacheKey, JSON.stringify(result), {
    expiration: new Date(Date.now() + TRENDING_CACHE_MS),
  });
  return result;
};
