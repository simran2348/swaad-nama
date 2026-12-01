import type {
  CreateReviewRequest,
  UpdateReviewRequest,
} from '../../shared/api';
import { isValidRating } from '../../shared/food';
import { cleanMapLink } from '../../shared/placeLink';
import { ratingTextProblem } from '../../shared/profanity';
import type { ReviewDraft } from '../components/ReviewFields';

export const emptyDraft = (): ReviewDraft => ({
  title: '',
  food: '',
  place: '',
  area: '',
  mapLink: '',
  rating: 0,
  review: '',
  budget: 0,
  vibes: [],
});

/**
 * What stops a draft being saved, or null when it's ready. Food category,
 * place and rating are required; a location link, if given, must be from a
 * maps app; no typed text may have bad words or u/ and r/ mentions. The
 * title is skipped when it isn't shown (taken from the post).
 */
export const draftProblem = (
  draft: ReviewDraft,
  checkTitle = true
): string | null => {
  if (
    !draft.food.trim() ||
    !draft.place.trim() ||
    !isValidRating(draft.rating)
  ) {
    return 'Add a food category, café and rating to continue.';
  }
  if (draft.mapLink.trim() && !cleanMapLink(draft.mapLink)) {
    return 'The location link must be from a maps app, like Google Maps.';
  }
  return ratingTextProblem({
    ...draft,
    title: checkTitle ? draft.title : '',
  });
};

export const isDraftComplete = (draft: ReviewDraft, checkTitle = true) =>
  draftProblem(draft, checkTitle) === null;

/** Rate an existing post. */
export const draftToRequest = (
  { area, mapLink, budget, ...draft }: ReviewDraft,
  importedPostId: string,
  coverImage?: string
): CreateReviewRequest => ({
  ...draft,
  ...(area.trim() ? { area: area.trim() } : {}),
  ...(mapLink.trim() ? { mapLink: mapLink.trim() } : {}),
  ...(budget ? { budget } : {}),
  importedPostId,
  ...(coverImage ? { coverImage } : {}),
});

/** Edit an existing rating. */
export const draftToUpdate = ({
  title,
  food,
  place,
  area,
  mapLink,
  rating,
  review,
  budget,
  vibes,
}: ReviewDraft): UpdateReviewRequest => ({
  title,
  food,
  place,
  ...(area.trim() ? { area: area.trim() } : {}),
  ...(mapLink.trim() ? { mapLink: mapLink.trim() } : {}),
  rating,
  review,
  ...(budget ? { budget } : {}),
  vibes,
});
