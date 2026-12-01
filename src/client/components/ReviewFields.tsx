import { suggestFoods } from '../../shared/food';
import { BudgetInput } from './BudgetInput';
import { PlaceFields } from './PlaceFields';
import { TextWarning } from './ui';
import { RatingInput } from './RatingInput';
import { VibePicker } from './VibePicker';

export type ReviewDraft = {
  title: string;
  food: string;
  place: string;
  /** Optional, e.g. "FC Road, Pune". */
  area: string;
  /** Optional link to the place on a maps app. */
  mapLink: string;
  rating: number;
  review: string;
  /** Per person, in rupees; 0 = not given. */
  budget: number;
  vibes: string[];
};

const inputClass =
  'w-full rounded-lg border border-line bg-field px-3 py-2 text-ink placeholder:text-muted focus:outline-none focus:ring-2 focus:ring-cta';
const labelClass = 'flex flex-col gap-1 text-sm font-semibold text-ink';

/** The editable fields of a review, shared by "Add" and post import. */
export const ReviewFields = ({
  draft,
  onChange,
  foods,
  hideTitle = false,
}: {
  draft: ReviewDraft;
  onChange: (patch: Partial<ReviewDraft>) => void;
  /** Existing food categories (most-rated first), offered as quick picks. */
  foods: string[];
  /** Hide the title (it comes from the post when rating your own posts). */
  hideTitle?: boolean;
}) => {
  // Nothing typed: the 5 most-rated. Typing: the 5 closest matches.
  const typing = draft.food.trim() !== '';
  const suggestions = suggestFoods(foods, draft.food);

  return (
    <>
      {!hideTitle && (
        <label className={labelClass}>
          Title
          <input
            className={inputClass}
            value={draft.title}
            maxLength={120}
            placeholder="e.g. Best ramen in town"
            onChange={(e) => onChange({ title: e.target.value })}
          />
          <TextWarning text={draft.title} />
        </label>
      )}

      <div className={labelClass}>
        <label htmlFor="food-category">Food category</label>
        <input
          id="food-category"
          className={inputClass}
          value={draft.food}
          maxLength={60}
          placeholder="e.g. Ramen, Biryani, Pizza"
          onChange={(e) => onChange({ food: e.target.value })}
        />
        <TextWarning text={draft.food} />
        {suggestions.length > 0 && (
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-xs font-normal text-muted">
              {typing ? 'Suggestions:' : 'Popular:'}
            </span>
            {suggestions.map((food) => (
              <button
                key={food}
                type="button"
                onClick={() => onChange({ food })}
                className="rounded-full border border-line bg-soft px-2.5 py-1 text-xs font-semibold text-soft-ink cursor-pointer hover:brightness-95"
              >
                {food}
              </button>
            ))}
          </div>
        )}
      </div>

      <PlaceFields
        place={draft.place}
        area={draft.area}
        mapLink={draft.mapLink}
        onChange={onChange}
      />

      <div className={labelClass}>
        <span>
          Rating <span className="font-normal text-muted">out of 10</span>
        </span>
        <RatingInput
          value={draft.rating}
          onChange={(rating) => onChange({ rating })}
        />
      </div>

      <div className={labelClass}>
        <span>
          Budget{' '}
          <span className="font-normal text-muted">per person (optional)</span>
        </span>
        <BudgetInput
          value={draft.budget}
          onChange={(budget) => onChange({ budget })}
        />
      </div>

      <div className={labelClass}>
        <span>
          Vibes <span className="font-normal text-muted">(optional)</span>
        </span>
        <VibePicker
          value={draft.vibes}
          inputClass={inputClass}
          onChange={(vibes) => onChange({ vibes })}
        />
      </div>

      <label className={labelClass}>
        <span>
          Review <span className="font-normal text-muted">(optional)</span>
        </span>
        <textarea
          className={`${inputClass} min-h-28`}
          value={draft.review}
          maxLength={2000}
          placeholder="What made it good (or bad)?"
          onChange={(e) => onChange({ review: e.target.value })}
        />
        <TextWarning text={draft.review} />
      </label>
    </>
  );
};
