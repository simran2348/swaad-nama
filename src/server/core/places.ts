import { redis } from '@devvit/web/server';
import type { FoodReview, PlaceSuggestion } from '../../shared/api';
import { normalizeName } from '../../shared/food';
import { mergePlaceInfo, parsePlaceInfo } from '../../shared/placeSuggest';

/**
 * The cafés and restaurants named in ratings and journal trips, counted so
 * they can be suggested while someone types a place name (see
 * shared/placeSuggest.ts).
 */

const keys = {
  /** Every named café / restaurant (by normalized name), scored by uses. */
  places: () => 'places',
  /** A place's name, area and link (JSON), for suggestions. */
  placeInfo: () => 'places:info',
  /** Set once a user's older ratings are counted in the places list. */
  placesIndexed: (username: string) => `user:${username}:places:v1`,
};

/** What a rating or trip says about its place. */
export type PlaceDetails = Pick<FoodReview, 'place' | 'area' | 'mapLink'>;

/**
 * Adjusts how many ratings and trips name a place, dropping it when none are
 * left (so a deleted or removed one takes its place out of suggestions).
 * When counting up, its details are updated from the rating or trip.
 */
export const countPlace = async (review: PlaceDetails, delta: number) => {
  const key = normalizeName(review.place);
  if (!key) return;
  const count = await redis.zIncrBy(keys.places(), key, delta);
  if (count <= 0) {
    await redis.zRem(keys.places(), [key]);
    await redis.hDel(keys.placeInfo(), [key]);
    return;
  }
  if (delta <= 0) return;
  const stored = parsePlaceInfo(await redis.hGet(keys.placeInfo(), key));
  const info = mergePlaceInfo(stored, {
    name: review.place.trim(),
    area: review.area ?? '',
    mapLink: review.mapLink ?? '',
  });
  await redis.hSet(keys.placeInfo(), { [key]: JSON.stringify(info) });
};

/** Every rated place, most-rated first, with its details. */
export const getPlaces = async (): Promise<PlaceSuggestion[]> => {
  const all = await redis.zRange(keys.places(), 0, -1, {
    by: 'rank',
    reverse: true,
  });
  if (all.length === 0) return [];
  const infos = await redis.hMGet(
    keys.placeInfo(),
    all.map(({ member }) => member)
  );
  return infos.flatMap((info) => parsePlaceInfo(info) ?? []);
};

/**
 * Counts a user's older ratings (saved before places were listed) in the
 * places list, once. Run when they open the app.
 */
export const indexUserPlaces = async (
  username: string,
  reviews: readonly PlaceDetails[]
) => {
  if (await redis.get(keys.placesIndexed(username))) return;
  for (const review of reviews) await countPlace(review, 1);
  await redis.set(keys.placesIndexed(username), '1');
};
