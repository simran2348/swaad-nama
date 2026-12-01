import { useEffect, useState } from 'react';
import type { PlaceSuggestion } from '../../shared/api';
import { cleanMapLink, PLACE_LIMITS } from '../../shared/placeLink';
import { canSuggestPlaces } from '../../shared/placeSuggest';
import { suggestPlaces } from '../lib/api';
import { TextWarning } from './ui';

const inputClass =
  'w-full rounded-lg border border-line bg-field px-3 py-2 text-ink placeholder:text-muted focus:outline-none focus:ring-2 focus:ring-cta';
const labelClass = 'flex flex-col gap-1 text-sm font-semibold text-ink';

/**
 * Places others have rated matching what's typed: nothing until 3 letters,
 * at most 5, fetched a moment after typing stops.
 */
const usePlaceSuggestions = (typed: string): PlaceSuggestion[] => {
  const [places, setPlaces] = useState<PlaceSuggestion[]>([]);
  const ready = canSuggestPlaces(typed);
  useEffect(() => {
    if (!ready) return;
    let cancelled = false;
    const timer = setTimeout(() => {
      suggestPlaces(typed)
        .then((res) => !cancelled && setPlaces(res.places))
        .catch(() => !cancelled && setPlaces([]));
    }, 250);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [typed, ready]);
  return ready ? places : [];
};

export type PlacePatch = { place?: string; area?: string; mapLink?: string };

/**
 * Where you ate, typed in: café / restaurant name (with suggestions from
 * places others have named), an optional area and an optional link from a
 * maps app. Used when rating and for journal trips.
 */
export const PlaceFields = ({
  place,
  area,
  mapLink,
  onChange,
  idPrefix = 'place',
}: {
  place: string;
  area: string;
  mapLink: string;
  onChange: (patch: PlacePatch) => void;
  /** Keeps ids unique if a page has more than one. */
  idPrefix?: string;
}) => {
  const placeSuggestions = usePlaceSuggestions(place);
  return (
    <>
      <div className={labelClass}>
        <label htmlFor={`${idPrefix}-name`}>Café / restaurant name</label>
        <input
          id={`${idPrefix}-name`}
          className={inputClass}
          value={place}
          maxLength={80}
          placeholder="e.g. Vaishali"
          onChange={(e) => onChange({ place: e.target.value })}
        />
        <TextWarning text={place} />
        {placeSuggestions.length > 0 && (
          <span className="flex flex-wrap items-center gap-1.5">
            <span className="text-xs font-normal text-muted">Suggestions:</span>
            {placeSuggestions.map((suggestion) => (
              <button
                key={suggestion.name}
                type="button"
                // Fills the name, and the area and link if still empty.
                onClick={() =>
                  onChange({
                    place: suggestion.name,
                    area: area.trim() ? area : suggestion.area,
                    mapLink: mapLink.trim() ? mapLink : suggestion.mapLink,
                  })
                }
                className="rounded-full border border-line bg-soft px-2.5 py-1 text-left text-xs font-semibold text-soft-ink cursor-pointer hover:brightness-95"
              >
                {suggestion.name}
                {suggestion.area && (
                  <span className="font-normal text-muted">
                    {' '}
                    · {suggestion.area}
                  </span>
                )}
              </button>
            ))}
          </span>
        )}
      </div>

      <label className={labelClass}>
        <span>
          Area <span className="font-normal text-muted">(optional)</span>
        </span>
        <input
          className={inputClass}
          value={area}
          maxLength={PLACE_LIMITS.area}
          placeholder="e.g. FC Road, Pune"
          onChange={(e) => onChange({ area: e.target.value })}
        />
        <TextWarning text={area} />
      </label>

      <label className={labelClass}>
        <span>
          Location link{' '}
          <span className="font-normal text-muted">(optional)</span>
        </span>
        <input
          className={inputClass}
          type="url"
          inputMode="url"
          autoCapitalize="none"
          autoCorrect="off"
          spellCheck={false}
          value={mapLink}
          maxLength={PLACE_LIMITS.mapLink}
          placeholder="Paste a Google Maps or Apple Maps link"
          onChange={(e) => onChange({ mapLink: e.target.value })}
        />
        {mapLink.trim() && !cleanMapLink(mapLink) && (
          <span className="text-xs font-normal text-rose-600 dark:text-rose-400">
            Paste a link from a maps app, like Google Maps or Apple Maps.
          </span>
        )}
      </label>
    </>
  );
};
