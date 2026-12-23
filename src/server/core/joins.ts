import { redis } from '@devvit/web/server';

/** Usernames that joined the subreddit through the app's Join button. */
const JOINED_KEY = 'community:joined';

/** Remembers that this user joined through the app. */
export const markJoined = async (username: string) => {
  await redis.hSet(JOINED_KEY, { [username]: String(Date.now()) });
};

/**
 * Whether this user ever joined through the app. They then always see "See
 * top posts" instead of Join, even if they later left the subreddit: Reddit
 * doesn't tell apps who is a member.
 */
export const hasJoined = async (username: string) =>
  (await redis.hGet(JOINED_KEY, username)) !== undefined;
