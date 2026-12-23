import type { ModAccess } from './modAccess';
import type { AppMode, PaletteId } from './theme';

export type FoodReview = {
  id: string;
  username: string;
  /** Short headline; for imported posts, the post's title. */
  title: string;
  food: string;
  /** Café / restaurant name. */
  place: string;
  /** The area it's in, e.g. "FC Road, Pune" (optional). */
  area?: string;
  /** A link to the place on a maps app, pasted by the user (optional). */
  mapLink?: string;
  /** Out of {@link MAX_RATING} (10). */
  rating: number;
  review: string;
  /** Rough spend per person, in rupees (see `MAX_BUDGET` for "or more"). */
  budget?: number;
  /** Short tags like "Hidden gem" (up to 10). */
  vibes: string[];
  /** Photo URLs (Reddit-hosted), from an imported post. */
  images: string[];
  /** When the review was saved in SwaadNama. */
  createdAt: number;
  /** When the meal was posted; for imports, the original post's date. */
  postedAt: number;
  postId?: string;
  /**
   * The Reddit comment the rating was posted as (from its author, on their
   * post), where anyone can report it.
   */
  commentUrl?: string;
};

/** A food category with its best-rated place. */
export type FoodCategory = {
  food: string;
  /** Number of ratings in this category. */
  count: number;
  /** Average of these ratings, out of 10 (one decimal). */
  average: number;
  top: { place: string; rating: number; image: string | null } | null;
};

export type CategoriesResponse = {
  /** Whose ratings these are (the viewer unless one was searched). */
  username: string | null;
  categories: FoodCategory[];
};

export type ErrorResponse = {
  status: 'error';
  message: string;
};

/** What the inline splash needs: kept small so the feed view loads fast. */
export type ProfileResponse = {
  username: string | null;
  avatarUrl: string | null;
  /** The user's saved palette, if they've picked one. */
  theme: PaletteId | null;
  /** False while a mod has set "App status" to Closed (mods excepted). */
  canUse: boolean;
  /** Without the r/ in front, for the Join button. */
  subredditName: string;
  /**
   * This user once joined through the app's Join button, so the post shows
   * "See top posts" instead (even if they've since left the subreddit).
   */
  joined: boolean;
};

/** The reply to a successful join. */
export type JoinResponse = {
  joined: true;
};

export type InitResponse = {
  username: string | null;
  subredditName: string;
  /** The user's saved light/dark choice, if they've made one. */
  mode: AppMode | null;
  /** False while a mod has set "App status" to Closed (mods excepted). */
  canUse: boolean;
  /** The user's mod access in this subreddit (for Mod tools). */
  mod: ModAccess;
  myList: FoodReview[];
  foods: string[];
};

export type UserReviewsResponse = {
  username: string;
  reviews: FoodReview[];
};

export type SaveThemeRequest = {
  palette: PaletteId;
};

export type SaveModeRequest = {
  mode: AppMode;
};

/** Rate one of your existing posts (from My List). */
export type CreateReviewRequest = {
  title: string;
  food: string;
  place: string;
  /** Optional; '' or left out when not given. */
  area?: string;
  /** Optional; left out when not given. */
  mapLink?: string;
  rating: number;
  review: string;
  budget?: number;
  vibes?: string[];
  importedPostId: string;
  /** Which of the post's photos to show for the rating (defaults to the first). */
  coverImage?: string;
};

/** The fields a user can change on their own rating. */
export type UpdateReviewRequest = {
  title: string;
  food: string;
  place: string;
  /** Left out to clear it. */
  area?: string;
  /** Left out to clear it. */
  mapLink?: string;
  rating: number;
  review: string;
  /** Left out to clear it. */
  budget?: number;
  vibes: string[];
};

/** A post's content, for the popup viewer. */
export type PostDetailResponse = {
  postId: string;
  title: string;
  body: string;
  images: string[];
  postedAt: number;
  author: string;
};

export type AdminDeletePostsResponse = {
  results: {
    id: string;
    /** deleted = removed for good (app's own post); removed = mod-removed. */
    status: 'deleted' | 'removed' | 'failed';
    message?: string;
  }[];
};

export type AdminResetRatingsResponse = {
  username: string;
  removed: number;
};

/** Which journal entries an admin reset removes. */
export type AdminJournalSection = 'travel' | 'home' | 'recipe' | 'all';

export type AdminResetJournalResponse = {
  username: string;
  removed: number;
};

/** An existing Reddit post, pre-filled into the add form. */
export type ImportPostResponse = {
  postId: string;
  title: string;
  body: string;
  images: string[];
  postedAt: number;
};

/** A user's posts in this subreddit (yours can be added to the tier). */
export type MyPostsResponse = {
  /** Whose posts these are. */
  username: string;
  posts: {
    postId: string;
    title: string;
    image: string | null;
    postedAt: number;
    /** The owner's rating of this post, or null if not rated yet. */
    rating: number | null;
  }[];
  /** Pass as `after` to load the next page; null when there are no more. */
  nextCursor: string | null;
};

/** A food category ranked by everyone's average rating. */
export type TopRatedFood = {
  food: string;
  /** Average of everyone's ratings, out of 10 (one decimal). */
  average: number;
  /** How many ratings it has. */
  count: number;
  /** Photo from its best rating. */
  image: string | null;
};

export type TopRatedResponse = {
  foods: TopRatedFood[];
};

/** Your favourite food categories and people, newest first. */
export type FavouritesResponse = {
  foods: TopRatedFood[];
  users: RaterCard[];
};

/** Adds a food category to your favourites (or removes it). */
export type SaveFavouriteRequest = {
  food: string;
  favourite: boolean;
};

/** Your profile at the top of Journal. */
export type JournalResponse = {
  username: string | null;
  avatarUrl: string | null;
  /** How many ratings you've added. */
  ratings: number;
  /** How many food categories you've rated. */
  categories: number;
  /** How many people have added you to their favourites. */
  fans: number;
  /** Someone added you since you last opened your fans list. */
  newFans: boolean;
  /** How many people you've added to your favourites. */
  favs: number;
};

/** Journal sections: food from a trip, home-cooked food, or a recipe. */
export type JournalKind = 'travel' | 'home' | 'recipe';

/** One photo in a journal entry, with the dish in it. */
export type JournalPhoto = {
  /** The post photo's URL ('' when the post had none). */
  image: string;
  dish: string;
  /** How it's made ('' when not given). */
  recipe: string;
};

/**
 * A journal entry made from one of your posts. A trip keeps all the post's
 * photos, each with its dish; home-made food and recipes are one dish, in
 * one photo or several (each photo then has the same dish and recipe).
 */
export type JournalEntry = {
  id: string;
  kind: JournalKind;
  postId: string;
  /** Where the trip was: the café / restaurant (trips only, '' otherwise). */
  place: string;
  /** The area it's in (trips only; left out when not given). */
  area?: string;
  /** A link to it on a maps app (trips only; left out when not given). */
  mapLink?: string;
  /** Anything else you wrote. */
  body: string;
  photos: JournalPhoto[];
  /** When it was added (ms). */
  at: number;
  /**
   * The Reddit comment the entry was posted as (from its author, on their
   * post), where anyone can report it.
   */
  commentUrl?: string;
};

/** Your journal, newest first. */
export type JournalEntriesResponse = {
  entries: JournalEntry[];
};

/**
 * Adds a post to your journal. For a trip, every photo is one entry with a
 * place; otherwise each photo is saved on its own, and a home-made photo
 * with a recipe goes in Recipes.
 */
export type SaveJournalRequest = {
  postId: string;
  kind: JournalKind;
  place: string;
  /** Trips: the area (optional). */
  area?: string;
  /** Trips: a link from a maps app (optional). */
  mapLink?: string;
  body: string;
  photos: JournalPhoto[];
  /**
   * Home-made food and recipes: every photo shows the same dish, saved as
   * one entry with one dish name and recipe (the first photo's).
   */
  oneDish?: boolean;
};

export type SaveJournalResponse = {
  entries: JournalEntry[];
};

/** Someone who added you to their favourites. */
export type Fan = {
  username: string;
  avatarUrl: string | null;
  /** When they added you (ms). */
  at: number;
};

/** People who added you to their favourites, newest first. */
export type FansResponse = {
  fans: Fan[];
};

/** Adds someone to your favourite people (or removes them). */
export type SaveFavouriteUserRequest = {
  username: string;
  favourite: boolean;
};

/** One person who rated a food, with their best rating of it. */
export type FoodRater = {
  username: string;
  avatarUrl: string | null;
  /** How many of this food they've rated. */
  count: number;
  /** Their average for this food, out of 10 (one decimal). */
  average: number;
  best: { place: string; rating: number; image: string | null };
};

/** Everyone who rated one food category, with totals across all of them. */
export type FoodRatersResponse = {
  food: string;
  /** Average of every rating of this food, out of 10 (one decimal). */
  average: number;
  /** Ratings of this food, from everyone. */
  count: number;
  /** Best rating first. */
  raters: FoodRater[];
};

/** Someone who has rated food here, for the rater lists on Ratings. */
export type RaterCard = {
  username: string;
  avatarUrl: string | null;
  /** How many ratings they have. */
  count: number;
};

export type RatersResponse = {
  raters: RaterCard[];
};

export type RaterSearchResponse = {
  rater: RaterCard;
};

/** The SwaadNama team, with their Reddit avatars. */
export type TeamResponse = {
  members: { username: string; avatarUrl: string | null }[];
};

/** A popular recent post, for the trending row on My List. */
export type TrendingPost = {
  postId: string;
  title: string;
  image: string;
  author: string;
  /** Upvotes (Reddit's score). */
  score: number;
  comments: number;
  postedAt: number;
};

export type TrendingResponse = {
  /** Where the posts come from. */
  subredditName: string;
  /** How far back the posts go: 3, 5 or 7 days (widened on quiet days). */
  days: number;
  posts: TrendingPost[];
};

/** A place other members have rated, suggested while typing a name. */
export type PlaceSuggestion = {
  name: string;
  /** '' when never given. */
  area: string;
  /** '' when never given. */
  mapLink: string;
};

export type PlaceSuggestionsResponse = {
  places: PlaceSuggestion[];
};

/** The Admin overview: totals, recent days and usage. */
export type AdminStatsResponse = {
  totals: {
    /** Every rating saved. */
    ratings: number;
    categories: number;
    /** People with at least one rating. */
    raters: number;
    /** People who've opened the app since tracking began. */
    users: number;
  };
  /** Whole weeks, Monday to Sunday, oldest first (India time). */
  days: {
    date: string;
    /** Later this week: no data yet. */
    upcoming: boolean;
    activeUsers: number;
    newUsers: number;
    ratings: number;
  }[];
  topRaters: { username: string; count: number }[];
  /** Totals over the same weeks, by event name (see shared/stats). */
  features: { event: string; count: number }[];
  /** Add-to-tier steps in order, over the same weeks. */
  funnel: { event: string; count: number }[];
  edits: number;
  deletes: number;
};

export type CreateReviewResponse = {
  review: FoodReview;
  postUrl: string | null;
};
