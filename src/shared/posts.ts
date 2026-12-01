import type { TrendingPost } from './api';

/**
 * Pure rules behind the server's Reddit post code
 * (src/server/core/external.ts): reading post links and photos, and the
 * trending pick. Kept free of Devvit so they can be unit tested
 * (posts.test.ts).
 */

// ---------------------------------------------------------------------------
// Reddit posts
// ---------------------------------------------------------------------------

const POST_ID_PATTERNS = [
  /reddit\.com\/(?:r\/[^/]+\/)?comments\/([a-z0-9]+)/i,
  /redd\.it\/([a-z0-9]+)/i,
];

/** The post id (lowercase, no t3_) from a reddit.com or redd.it link. */
export const parsePostId = (input: string): string | null => {
  const url = input.trim();
  for (const pattern of POST_ID_PATTERNS) {
    const id = url.match(pattern)?.[1];
    if (id) return id.toLowerCase();
  }
  return null;
};

/** Reddit preview URLs come HTML-escaped. */
export const cleanImageUrl = (url: string) => url.replace(/&amp;/g, '&');

/** A link straight to an image file (e.g. i.redd.it or Imgur). */
export const isImageLink = (url: string) =>
  /^https:\/\/(i\.redd\.it|i\.imgur\.com)\//i.test(url) ||
  /\.(jpe?g|png|webp|gif)(\?|$)/i.test(url);

/** The parts of a Reddit post its photos come from. */
export type PostImageSource = {
  gallery: readonly { url: string }[];
  url: string;
  thumbnail?: { url: string } | undefined;
};

/**
 * A post's photos. Reddit's preview usually has them, but it can be missing
 * (e.g. on brand-new posts), so fall back to the post's own link when it
 * points straight at an image, then to the thumbnail.
 */
export const postImageUrls = (post: PostImageSource): string[] => {
  const images = post.gallery.map((media) => cleanImageUrl(media.url));
  if (images.length > 0) return images;
  if (isImageLink(post.url)) return [cleanImageUrl(post.url)];
  if (post.thumbnail) return [cleanImageUrl(post.thumbnail.url)];
  return [];
};

// ---------------------------------------------------------------------------
// Trending
// ---------------------------------------------------------------------------

/**
 * Windows tried in turn, in days: the first with enough photo posts wins,
 * so quiet subreddits still get a full row.
 */
export const TRENDING_WINDOWS_DAYS = [3, 5, 7];
/** Widen until a full row (TRENDING_COUNT) is found. */
export const TRENDING_MIN_POSTS = 10;
export const TRENDING_COUNT = 10;
/** A comment takes more effort than an upvote, so it counts for more. */
export const COMMENT_WEIGHT = 2;
export const DAY_MS = 24 * 60 * 60 * 1000;

/** How a post ranks in Trending: upvotes plus comments (weighted). */
export const trendingRank = (post: { score: number; comments: number }) =>
  post.score + post.comments * COMMENT_WEIGHT;

/**
 * Up to 10 posts, highest trendingRank first, from the narrowest window
 * (3, 5, then 7 days) that has at least 10 posts, else the widest.
 */
export const pickTrending = (
  candidates: readonly TrendingPost[],
  now: number
): { days: number; posts: TrendingPost[] } => {
  const maxDays = TRENDING_WINDOWS_DAYS[TRENDING_WINDOWS_DAYS.length - 1] ?? 7;
  const days =
    TRENDING_WINDOWS_DAYS.find(
      (d) =>
        candidates.filter((p) => p.postedAt >= now - d * DAY_MS).length >=
        TRENDING_MIN_POSTS
    ) ?? maxDays;
  const since = now - days * DAY_MS;
  const posts = candidates
    .filter((p) => p.postedAt >= since)
    .sort((a, b) => trendingRank(b) - trendingRank(a))
    .slice(0, TRENDING_COUNT);
  return { days, posts };
};
