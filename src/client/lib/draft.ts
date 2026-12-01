import type {
  CreateReviewRequest,
  UpdateReviewRequest,
} from '../../shared/api';
import { isValidRating } from '../../shared/food';
import { cleanMapLink } from '../../shared/placeLink';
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
 * Food category, place and rating are required; the rest is optional (a
 * location link, if given, must be from a maps app).
 */
export const isDraftComplete = (draft: ReviewDraft) =>
  Boolean(
    draft.food.trim() &&
    draft.place.trim() &&
    isValidRating(draft.rating) &&
    (!draft.mapLink.trim() || cleanMapLink(draft.mapLink))
  );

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
