import { redis } from '@devvit/web/server';

/** Usernames that joined the subreddit through the app's Join button. */
const JOINED_KEY = 'community:joined';

/** Remembers that this user joined through the app, for the Joined badge. */
export const markJoined = async (username: string) => {
  await redis.hSet(JOINED_KEY, { [username]: String(Date.now()) });
};

/**
 * Whether this user joined through the app. Reddit doesn't tell apps who is
 * a member, so people who joined another way still see Join (tapping it
 * changes nothing for them).
 */
export const hasJoined = async (username: string) =>
  (await redis.hGet(JOINED_KEY, username)) !== undefined;
