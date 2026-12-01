import { redis } from '@devvit/web/server';
import type {
  AdminJournalSection,
  JournalEntry,
  JournalPhoto,
} from '../../shared/api';
import { isJournalKind, type PlannedEntry } from '../../shared/journal';
import { cleanArea, cleanMapLink } from '../../shared/placeLink';
import { countPlace } from './places';

const keys = {
  /** A user's journal entries: id → the entry as JSON. */
  entries: (username: string) => `user:${username}:journal`,
  /** The same entries' ids, scored by when they were added. */
  order: (username: string) => `user:${username}:journal:order`,
  /** Set once a user's older trips are counted in the places list. */
  placesIndexed: (username: string) => `user:${username}:journal:places:v1`,
};

const text = (value: unknown) => (typeof value === 'string' ? value : '');

const parsePhoto = (value: unknown): JournalPhoto | null => {
  if (typeof value !== 'object' || value === null) return null;
  const { image, dish, recipe } = { image: '', dish: '', recipe: '', ...value };
  return { image: text(image), dish: text(dish), recipe: text(recipe) };
};

const parseEntry = (value: string | undefined): JournalEntry | null => {
  if (!value) return null;
  let data: unknown;
  try {
    data = JSON.parse(value);
  } catch {
    return null;
  }
  if (typeof data !== 'object' || data === null) return null;
  const {
    id,
    kind,
    postId,
    place,
    area,
    mapLink,
    body,
    photos,
    at,
    commentUrl,
  } = {
    id: '',
    kind: '',
    postId: '',
    place: '',
    area: '',
    mapLink: '',
    body: '',
    photos: [],
    at: 0,
    commentUrl: '',
    ...data,
  };
  if (!isJournalKind(kind) || typeof id !== 'string' || !id) return null;
  const cleanedArea = cleanArea(area);
  const cleanedLink = cleanMapLink(mapLink);
  return {
    id,
    kind,
    postId: text(postId),
    place: text(place),
    ...(cleanedArea ? { area: cleanedArea } : {}),
    ...(cleanedLink ? { mapLink: cleanedLink } : {}),
    body: text(body),
    photos: Array.isArray(photos)
      ? photos.flatMap((p: unknown) => parsePhoto(p) ?? [])
      : [],
    at: typeof at === 'number' ? at : 0,
    ...(text(commentUrl) ? { commentUrl: text(commentUrl) } : {}),
  };
};

/** Takes removed trips' cafés out of the places list (one use each). */
const uncountTrips = async (entries: readonly JournalEntry[]) => {
  for (const entry of entries) {
    if (entry.kind === 'travel') await countPlace(entry, -1);
  }
};

/**
 * Counts a user's older trips (saved before trips fed the places list) in
 * it, once. Run when they open the app.
 */
export const indexJournalPlaces = async (username: string) => {
  if (await redis.get(keys.placesIndexed(username))) return;
  const trips = (await getJournalEntries(username)).filter(
    (entry) => entry.kind === 'travel'
  );
  for (const trip of trips) await countPlace(trip, 1);
  await redis.set(keys.placesIndexed(username), '1');
};

/** Your journal entries, newest first. */
export const getJournalEntries = async (
  username: string
): Promise<JournalEntry[]> => {
  const ids = await redis.zRange(keys.order(username), 0, -1, {
    by: 'rank',
    reverse: true,
  });
  if (ids.length === 0) return [];
  const values = await redis.hMGet(
    keys.entries(username),
    ids.map((entry) => entry.member)
  );
  return values.flatMap((value) => parseEntry(value ?? undefined) ?? []);
};

/** Whether this post is already in your journal. */
export const hasJournalPost = async (username: string, postId: string) =>
  (await getJournalEntries(username)).some((entry) => entry.postId === postId);

/** Saves entries to your journal (all at the same time, in order). */
export const saveJournalEntries = async (
  username: string,
  planned: readonly PlannedEntry[],
  commentUrl: string
): Promise<JournalEntry[]> => {
  const now = Date.now();
  // Later entries a hair newer, so newest-first keeps the post's order
  // reversed consistently.
  const entries = planned.map((entry, i) => ({
    ...entry,
    id: `${now.toString(36)}${i}${Math.random().toString(36).slice(2, 7)}`,
    at: now + i,
    commentUrl,
  }));
  await redis.hSet(
    keys.entries(username),
    Object.fromEntries(entries.map((e) => [e.id, JSON.stringify(e)]))
  );
  for (const entry of entries) {
    await redis.zAdd(keys.order(username), {
      member: entry.id,
      score: entry.at,
    });
    // Trips' cafés become suggestions for everyone.
    if (entry.kind === 'travel') await countPlace(entry, 1);
  }
  return entries;
};

/**
 * Removes a user's journal entries in one section (or all of them).
 * Returns how many were removed.
 */
export const removeJournalEntries = async (
  username: string,
  section: AdminJournalSection
): Promise<number> => {
  const all = await getJournalEntries(username);
  if (section === 'all') {
    await uncountTrips(all);
    await redis.del(keys.entries(username), keys.order(username));
    return all.length;
  }
  const removed = all.filter((entry) => entry.kind === section);
  const ids = removed.map((entry) => entry.id);
  if (ids.length > 0) {
    await uncountTrips(removed);
    await redis.hDel(keys.entries(username), ids);
    await redis.zRem(keys.order(username), ids);
  }
  return ids.length;
};

/** Removes some of a user's journal entries by id. */
export const removeJournalEntryIds = async (
  username: string,
  ids: readonly string[]
) => {
  if (ids.length === 0) return;
  const removed = await redis.hMGet(keys.entries(username), [...ids]);
  await uncountTrips(
    removed.flatMap((value) => parseEntry(value ?? undefined) ?? [])
  );
  await redis.hDel(keys.entries(username), [...ids]);
  await redis.zRem(keys.order(username), [...ids]);
};
