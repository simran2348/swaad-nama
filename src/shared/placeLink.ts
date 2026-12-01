/**
 * Where a rated place is: an optional area (typed) and an optional link to
 * the place on a maps app, pasted by the user. No map or place search runs
 * in the app.
 */

export const PLACE_LIMITS = { area: 80, mapLink: 300 };

/** Hosts a location link may point to (and their subdomains). */
const MAP_HOSTS = [
  'maps.app.goo.gl',
  'maps.google.com',
  'maps.apple.com',
  'maps.apple',
  'openstreetmap.org',
  'osm.org',
  'mappls.com',
  'mapmyindia.com',
];

/** Hosts that are only map links on a /maps path (e.g. google.com/maps). */
const MAPS_PATH_HOSTS = ['goo.gl', 'bing.com'];

const isGoogle = (host: string) =>
  /^(www\.)?google\.[a-z]{2,3}(\.[a-z]{2})?$/.test(host);

const onHost = (host: string, base: string) =>
  host === base || host.endsWith(`.${base}`);

/**
 * A pasted location link, cleaned up, or null when it isn't a web link to a
 * maps app (Google Maps, Apple Maps, OpenStreetMap, Mappls or Bing Maps).
 */
export const cleanMapLink = (value: unknown): string | null => {
  if (typeof value !== 'string') return null;
  const text = value.trim();
  if (!text || text.length > PLACE_LIMITS.mapLink) return null;
  let url: URL;
  try {
    url = new URL(text);
  } catch {
    return null;
  }
  if (url.protocol !== 'https:' && url.protocol !== 'http:') return null;
  if (url.username || url.password) return null;
  const host = url.hostname.toLowerCase();
  const mapsPath = url.pathname.startsWith('/maps');
  const ok =
    MAP_HOSTS.some((base) => onHost(host, base)) ||
    (isGoogle(host) && mapsPath) ||
    (MAPS_PATH_HOSTS.some((base) => onHost(host, base)) && mapsPath);
  if (!ok) return null;
  url.protocol = 'https:';
  return url.toString();
};

/** A typed area, trimmed and cut to length ('' when not given). */
export const cleanArea = (value: unknown): string =>
  typeof value === 'string'
    ? value.trim().replace(/\s+/g, ' ').slice(0, PLACE_LIMITS.area)
    : '';
