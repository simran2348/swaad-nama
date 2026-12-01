import type { PlaceSuggestion } from './api';
import { normalizeName, suggestFoods } from './food.ts';
import { cleanArea, cleanMapLink } from './placeLink.ts';

/**
 * Places other members have rated, offered as suggestions while typing a
 * café / restaurant name. Pure rules; the server keeps the list in Redis
 * (src/server/core/reviews.ts).
 */

/** Letters (not counting spaces) typed before any suggestions show. */
export const PLACE_SUGGEST_MIN_CHARS = 3;
/** Most suggestions shown at once. */
export const PLACE_SUGGEST_LIMIT = 5;

/** Whether enough has been typed to suggest places. */
export const canSuggestPlaces = (typed: string) =>
  normalizeName(typed).replace(/ /g, '').length >= PLACE_SUGGEST_MIN_CHARS;

/**
 * Places matching what's typed, closest first (ties keep the list's order,
 * i.e. most-rated first); none until 3 letters are typed, at most 5. The
 * place already typed exactly is left out.
 */
export const suggestPlaces = (
  places: readonly PlaceSuggestion[],
  typed: string
): PlaceSuggestion[] => {
  if (!canSuggestPlaces(typed)) return [];
  const byName = new Map(places.map((p) => [normalizeName(p.name), p]));
  return suggestFoods(
    places.map((p) => p.name),
    typed,
    PLACE_SUGGEST_LIMIT
  ).flatMap((name) => byName.get(normalizeName(name)) ?? []);
};

/** A place's stored details (JSON), or null when unreadable. */
export const parsePlaceInfo = (
  value: string | null | undefined
): PlaceSuggestion | null => {
  if (!value) return null;
  let data: unknown;
  try {
    data = JSON.parse(value);
  } catch {
    return null;
  }
  if (typeof data !== 'object' || data === null) return null;
  const { name, area, mapLink } = { name: '', area: '', mapLink: '', ...data };
  if (typeof name !== 'string' || !name.trim()) return null;
  return {
    name: name.trim(),
    area: cleanArea(area),
    mapLink: cleanMapLink(mapLink) ?? '',
  };
};

/**
 * A place's details after another rating of it: the first name it was
 * given stays; a newer area or link replaces the old one, and an empty one
 * keeps it.
 */
export const mergePlaceInfo = (
  stored: PlaceSuggestion | null,
  next: PlaceSuggestion
): PlaceSuggestion => ({
  name: stored?.name || next.name,
  area: next.area || stored?.area || '',
  mapLink: next.mapLink || stored?.mapLink || '',
});
