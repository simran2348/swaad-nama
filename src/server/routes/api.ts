import { Hono, type Context } from 'hono';
import { context, reddit } from '@devvit/web/server';
import type {
  CategoriesResponse,
  CreateReviewRequest,
  FavouritesResponse,
  JournalResponse,
  AdminJournalSection,
  AdminResetJournalResponse,
  JournalEntriesResponse,
  SaveJournalRequest,
  SaveJournalResponse,
  FansResponse,
  SaveFavouriteRequest,
  SaveFavouriteUserRequest,
  CreateReviewResponse,
  FoodReview,
  AdminDeletePostsResponse,
  AdminResetRatingsResponse,
  AdminStatsResponse,
  PostDetailResponse,
  UpdateReviewRequest,
  ErrorResponse,
  JoinResponse,
  ImportPostResponse,
  MyPostsResponse,
  InitResponse,
  TeamResponse,
  RatersResponse,
  RaterSearchResponse,
  RaterCard,
  TopRatedResponse,
  FoodRater,
  FoodRatersResponse,
  TrendingResponse,
  ProfileResponse,
  SaveModeRequest,
  SaveThemeRequest,
  UserReviewsResponse,
  PlaceSuggestionsResponse,
} from '../../shared/api';
import { canUseApp } from '../../shared/access';
import { getAppStatus } from '../core/access';
import { hasJoined, markJoined } from '../core/joins';
import { isTrackEvent } from '../../shared/stats';
import {
  backfillRater,
  getAdminStats,
  recordEvent,
  recordOpen,
  resetStats,
} from '../core/stats';
import { TEAM_USERNAMES } from '../../shared/team';
import { isAppMode, isPaletteId } from '../../shared/theme';
import { cleanVibes, isValidBudget, isValidRating } from '../../shared/food';
import { cleanArea, cleanMapLink } from '../../shared/placeLink';
import { canSuggestPlaces, suggestPlaces } from '../../shared/placeSuggest';
import { ratingTextProblem } from '../../shared/profanity';
import { journalComments, ratingComment } from '../../shared/comments';
import { commentAsUser, linkComments } from '../core/userComments';
import {
  getTrendingPosts,
  getPostDetail,
  importPost,
  listMyPosts,
} from '../core/external';
import { postUrl } from '../core/post';
import {
  getJournalEntries,
  hasJournalPost,
  removeJournalEntries,
  saveJournalEntries,
  removeJournalEntryIds,
  indexJournalPlaces,
} from '../core/journal';
import { planJournalEntries } from '../../shared/journal';
import { getAvatarUrl } from '../core/avatars';
import { backfillRaters } from '../core/raterBackfill';
import { deletePosts, resetRatings } from '../core/admin';
import { getModAccess } from '../core/modAccess';
import { getPlaces, indexUserPlaces } from '../core/places';
import {
  getUserMode,
  getUserTheme,
  saveUserMode,
  saveUserTheme,
} from '../core/preferences';
import {
  deleteReview,
  getReview,
  updateReview,
  getTopFoods,
  getUserCategories,
  getUserReviews,
  getFoodRatings,
  getTopRatedFoods,
  searchFoods,
  getFavouriteFoods,
  getFavouriteUsers,
  countFavouriteUsers,
  setFavourite,
  setFavouriteUser,
  getFanSummary,
  getFansAndMarkSeen,
  indexUserReviews,
  indexRater,
  indexFans,
  getRecentRaters,
  getTopRaters,
  countRatings,
  saveReview,
  setReviewCommentId,
} from '../core/reviews';

const MAX_TEXT = { title: 120, food: 60, place: 80, review: 2000 };

/**
 * Puts the chosen photo first (ratings show their first photo). Only one of
 * the post's own photos can be chosen.
 */
const withCoverFirst = (images: string[], cover: unknown): string[] =>
  typeof cover === 'string' && images.includes(cover)
    ? [cover, ...images.filter((url) => url !== cover)]
    : images;

const errorMessage = (error: unknown) =>
  error instanceof Error ? error.message : 'Unknown error';

/** Strips a leading "u/" and resolves the exact casing reviews are keyed by. */
const resolveUsername = async (input: string): Promise<string | null> => {
  const name = input.trim().replace(/^\/?u\//i, '');
  if (!name) return null;
  const user = await reddit.getUserByUsername(name).catch(() => undefined);
  return user?.username ?? null;
};

/** How many food category names the app gets for the dish suggestions. */
const FOOD_SUGGESTION_POOL = 200;

export const api = new Hono();

/**
 * Whether the current user may use the app ("App status" setting): everyone
 * when Open; when Closed, only this subreddit's moderators (to try it out).
 */
const currentUserCanUse = async () => {
  const status = await getAppStatus();
  if (canUseApp(status, false)) return true;
  return canUseApp(status, (await getModAccess()).isMod);
};

// While the app is Closed, only this subreddit's mods can use it. The splash (/profile)
// and /init still answer, so they can show "Coming Soon", and Join still works.
api.use('*', async (c, next) => {
  const path = c.req.path.replace(/^\/api/, '');
  if (path === '/profile' || path === '/init' || path === '/join') {
    return next();
  }
  if (await currentUserCanUse()) return next();
  return c.json<ErrorResponse>(
    { status: 'error', message: 'SwaadNama is coming soon.' },
    403
  );
});

api.get('/profile', async (c) => {
  try {
    const username = (await reddit.getCurrentUsername()) ?? null;
    const [avatarUrl, theme, joined] = await Promise.all([
      username
        ? reddit.getSnoovatarUrl(username).catch(() => undefined)
        : Promise.resolve(undefined),
      username ? getUserTheme(username) : Promise.resolve(null),
      username ? hasJoined(username).catch(() => false) : false,
    ]);
    return c.json<ProfileResponse>({
      username,
      avatarUrl: avatarUrl ?? null,
      theme,
      canUse: await currentUserCanUse(),
      subredditName: context.subredditName,
      joined,
    });
  } catch (error) {
    console.error('API profile error:', error);
    return c.json<ErrorResponse>(
      { status: 'error', message: errorMessage(error) },
      500
    );
  }
});

/** Joins the subreddit as the person who tapped Join, never on its own. */
api.post('/join', async (c) => {
  const username = await reddit.getCurrentUsername();
  if (!username) {
    return c.json<ErrorResponse>(
      { status: 'error', message: 'Log in to join.' },
      401
    );
  }
  try {
    await reddit.subscribeToCurrentSubreddit();
  } catch (error) {
    console.error(`Join failed: ${errorMessage(error)}`);
    return c.json<ErrorResponse>(
      { status: 'error', message: "Couldn't join for you." },
      502
    );
  }
  // They're in either way; this only keeps the Joined badge for next time.
  await markJoined(username).catch((error: unknown) => {
    console.error(`Joined, but couldn't remember it: ${errorMessage(error)}`);
  });
  return c.json<JoinResponse>({ joined: true });
});

api.get('/init', async (c) => {
  try {
    const username = (await reddit.getCurrentUsername()) ?? null;
    const mod = await getModAccess();
    if (!(await currentUserCanUse())) {
      return c.json<InitResponse>({
        username,
        subredditName: context.subredditName ?? '',
        mode: null,
        canUse: false,
        mod,
        myList: [],
        foods: [],
      });
    }
    const [myList, foods, mode] = await Promise.all([
      username ? getUserReviews(username) : Promise.resolve([]),
      // Plenty, so typing a dish can match less-rated ones too.
      getTopFoods(FOOD_SUGGESTION_POOL),
      username ? getUserMode(username) : Promise.resolve(null),
    ]);
    // Adds the user's older ratings to the community index (once).
    if (username) {
      await indexUserReviews(username, myList).catch((err: unknown) =>
        console.error('Index ratings error:', err)
      );
      await indexRater(username, myList).catch((err: unknown) =>
        console.error('Index rater error:', err)
      );
      // Counts older ratings' places for suggestions (once).
      await indexUserPlaces(username, myList).catch((err: unknown) =>
        console.error('Index places error:', err)
      );
      await indexJournalPlaces(username).catch((err: unknown) =>
        console.error('Index journal places error:', err)
      );
      // Counts favourites from before fans were tracked (once).
      await indexFans(username).catch((err: unknown) =>
        console.error('Index fans error:', err)
      );
      // Analytics: active today (and new), plus their rating count.
      await recordOpen(username);
      await backfillRater(username, myList.length).catch((err: unknown) =>
        console.error('Count ratings error:', err)
      );
    }
    return c.json<InitResponse>({
      username,
      subredditName: context.subredditName ?? '',
      mode,
      canUse: true,
      mod,
      myList,
      foods,
    });
  } catch (error) {
    console.error('API init error:', error);
    return c.json<ErrorResponse>(
      { status: 'error', message: errorMessage(error) },
      500
    );
  }
});

api.get('/users/:username/reviews', async (c) => {
  const input = c.req.param('username');
  try {
    const username = await resolveUsername(input);
    if (!username) {
      return c.json<ErrorResponse>(
        { status: 'error', message: `u/${input.trim()} not found` },
        404
      );
    }
    return c.json<UserReviewsResponse>({
      username,
      reviews: await getUserReviews(username),
    });
  } catch (error) {
    console.error(`API user reviews error for ${input}:`, error);
    return c.json<ErrorResponse>(
      { status: 'error', message: errorMessage(error) },
      500
    );
  }
});

api.post('/theme', async (c) => {
  const username = await reddit.getCurrentUsername();
  if (!username) {
    return c.json<ErrorResponse>(
      { status: 'error', message: 'You must be logged in' },
      401
    );
  }
  const body = await c.req.json<Partial<SaveThemeRequest>>();
  const palette = body.palette;
  if (!isPaletteId(palette)) {
    return c.json<ErrorResponse>(
      { status: 'error', message: 'Unknown theme' },
      400
    );
  }
  try {
    await saveUserTheme(username, palette);
    return c.json({ status: 'ok' });
  } catch (error) {
    console.error(`API save theme error for ${username}:`, error);
    return c.json<ErrorResponse>(
      { status: 'error', message: errorMessage(error) },
      500
    );
  }
});

/** Saves the expanded app's light/dark choice to the user's account. */
api.post('/mode', async (c) => {
  const username = await reddit.getCurrentUsername();
  if (!username) return unauthorized(c);
  const { mode } = await c.req.json<Partial<SaveModeRequest>>();
  if (!isAppMode(mode)) {
    return c.json<ErrorResponse>(
      { status: 'error', message: 'Unknown appearance' },
      400
    );
  }
  try {
    await saveUserMode(username, mode);
    return c.json({ status: 'ok' });
  } catch (error) {
    return failure(c, error, 'save appearance');
  }
});

api.get('/import', async (c) => {
  const username = await reddit.getCurrentUsername();
  if (!username) {
    return c.json<ErrorResponse>(
      { status: 'error', message: 'You must be logged in' },
      401
    );
  }
  try {
    const postId = c.req.query('id')?.replace(/^t3_/, '');
    if (!postId) {
      return c.json<ErrorResponse>(
        { status: 'error', message: 'Pick a post to rate' },
        400
      );
    }
    return c.json<ImportPostResponse>(await importPost(postId, username));
  } catch (error) {
    console.error('API import error:', error);
    return c.json<ErrorResponse>(
      { status: 'error', message: errorMessage(error) },
      400
    );
  }
});

api.get('/my-posts', async (c) => {
  const username = await reddit.getCurrentUsername();
  if (!username) {
    return c.json<ErrorResponse>(
      { status: 'error', message: 'You must be logged in' },
      401
    );
  }
  try {
    // `?user=` views someone else's posts (read-only on the client).
    const requested = c.req.query('user')?.trim();
    const owner = requested ? await resolveUsername(requested) : username;
    if (!owner) {
      return c.json<ErrorResponse>(
        { status: 'error', message: `u/${requested} not found` },
        404
      );
    }
    const reviews = await getUserReviews(owner);
    const ratings = new Map<string, number>();
    for (const review of reviews) {
      if (review.postId) ratings.set(review.postId, review.rating);
    }
    const after = c.req.query('after')?.trim() || undefined;
    return c.json<MyPostsResponse>(await listMyPosts(owner, ratings, after));
  } catch (error) {
    console.error('API my-posts error:', error);
    return c.json<ErrorResponse>(
      { status: 'error', message: errorMessage(error) },
      500
    );
  }
});

/**
 * Places other members have rated that match what's typed (3+ letters, at
 * most 5), for suggestions while rating.
 */
api.get('/places/suggest', async (c) => {
  const typed = (c.req.query('q') ?? '').slice(0, 80);
  if (!canSuggestPlaces(typed)) {
    return c.json<PlaceSuggestionsResponse>({ places: [] });
  }
  try {
    return c.json<PlaceSuggestionsResponse>({
      places: suggestPlaces(await getPlaces(), typed),
    });
  } catch (error) {
    return failure(c, error, 'place suggestions');
  }
});

/** Food categories with the best average rating across everyone. */
api.get('/top-rated', async (c) => {
  try {
    return c.json<TopRatedResponse>({ foods: await getTopRatedFoods() });
  } catch (error) {
    return failure(c, error, 'top rated');
  }
});

/** Your favourite food categories, newest first. */
api.get('/favourites', async (c) => {
  const username = await reddit.getCurrentUsername();
  if (!username) return c.json<FavouritesResponse>({ foods: [], users: [] });
  try {
    const [foods, users] = await Promise.all([
      getFavouriteFoods(username),
      getFavouriteUsers(username).then(withAvatars),
    ]);
    return c.json<FavouritesResponse>({ foods, users });
  } catch (error) {
    return failure(c, error, 'favourites');
  }
});

/** Adds a food category to your favourites, or removes it. */
api.post('/favourites', async (c) => {
  const username = await reddit.getCurrentUsername();
  if (!username) return unauthorized(c);
  const body = await c.req.json<Partial<SaveFavouriteRequest>>();
  const food = String(body.food ?? '').slice(0, 60);
  try {
    if (!(await setFavourite(username, food, body.favourite === true))) {
      return c.json<ErrorResponse>(
        { status: 'error', message: 'Unknown category' },
        400
      );
    }
    return c.json<{ status: 'ok' }>({ status: 'ok' });
  } catch (error) {
    return failure(c, error, 'save favourite');
  }
});

/** Your profile for the top of Journal: avatar and three counts. */
/**
 * Someone's journal profile: yours, or another user's with `?user=`.
 * Only your own shows whether you have new fans.
 */
api.get('/journal', async (c) => {
  const me = await reddit.getCurrentUsername();
  const other = c.req.query('user');
  const username = other ? await resolveUsername(other) : me;
  if (other && !username) {
    return c.json<ErrorResponse>(
      { status: 'error', message: `Couldn't find u/${other.trim()}` },
      404
    );
  }
  if (!username) {
    return c.json<JournalResponse>({
      username: null,
      avatarUrl: null,
      ratings: 0,
      categories: 0,
      fans: 0,
      newFans: false,
      favs: 0,
    });
  }
  try {
    const [avatarUrl, reviews, fans, favs] = await Promise.all([
      reddit.getSnoovatarUrl(username).catch(() => undefined),
      getUserReviews(username),
      getFanSummary(username),
      countFavouriteUsers(username),
    ]);
    return c.json<JournalResponse>({
      username,
      avatarUrl: avatarUrl ?? null,
      ratings: reviews.length,
      categories: getUserCategories(reviews).length,
      fans: fans.count,
      newFans: username === me && fans.hasNew,
      favs,
    });
  } catch (error) {
    return failure(c, error, 'journal');
  }
});

/**
 * People who added you to their favourites, newest first. Opening it marks
 * them all as seen, so Journal's red dot only returns for someone new.
 */
api.get('/fans', async (c) => {
  const username = await reddit.getCurrentUsername();
  if (!username) return c.json<FansResponse>({ fans: [] });
  try {
    const fans = await getFansAndMarkSeen(username);
    return c.json<FansResponse>({
      fans: await Promise.all(
        fans.map(async (fan) => ({
          ...fan,
          avatarUrl: await getAvatarUrl(fan.username),
        }))
      ),
    });
  } catch (error) {
    return failure(c, error, 'fans');
  }
});

/** Adds someone to your favourite people, or removes them. */
api.post('/favourites/users', async (c) => {
  const username = await reddit.getCurrentUsername();
  if (!username) return unauthorized(c);
  const body = await c.req.json<Partial<SaveFavouriteUserRequest>>();
  const other = String(body.username ?? '')
    .trim()
    .slice(0, 30);
  try {
    if (!(await setFavouriteUser(username, other, body.favourite === true))) {
      return c.json<ErrorResponse>(
        { status: 'error', message: "Can't add this person" },
        400
      );
    }
    return c.json<{ status: 'ok' }>({ status: 'ok' });
  } catch (error) {
    return failure(c, error, 'save favourite user');
  }
});

/** Everyone who rated a food, best rating first, with overall totals. */
/** Food categories by name (most-rated first); no query = the most-rated. */
api.get('/foods/search', async (c) => {
  const query = (c.req.query('q') ?? '').trim().slice(0, 60);
  try {
    return c.json<TopRatedResponse>({ foods: await searchFoods(query) });
  } catch (error) {
    return failure(c, error, 'food search');
  }
});

api.get('/foods/:food/raters', async (c) => {
  const food = c.req.param('food').trim();
  if (!food) {
    return c.json<ErrorResponse>(
      { status: 'error', message: 'Pick a food category' },
      400
    );
  }
  try {
    // Best first, so each person's first rating seen is their best.
    const reviews = await getFoodRatings(food, 500);
    const byUser = new Map<
      string,
      Omit<FoodRater, 'avatarUrl' | 'average'> & { total: number }
    >();
    for (const r of reviews) {
      const key = r.username.toLowerCase();
      const seen = byUser.get(key);
      if (seen) {
        seen.count++;
        seen.total += r.rating;
      } else {
        byUser.set(key, {
          username: r.username,
          count: 1,
          total: r.rating,
          best: {
            place: r.place,
            rating: r.rating,
            image: r.images[0] ?? null,
          },
        });
      }
    }
    const raters = await Promise.all(
      [...byUser.values()].map(async ({ total, ...rater }) => ({
        ...rater,
        average: Math.round((total / rater.count) * 10) / 10,
        avatarUrl: await getAvatarUrl(rater.username),
      }))
    );
    const total = reviews.reduce((sum, r) => sum + r.rating, 0);
    return c.json<FoodRatersResponse>({
      food: reviews[0]?.food ?? food,
      average: reviews.length
        ? Math.round((total / reviews.length) * 10) / 10
        : 0,
      count: reviews.length,
      raters,
    });
  } catch (error) {
    return failure(c, error, 'food raters');
  }
});

/** The team's avatars (Settings). */
/** Adds each person's Snoo avatar to a rater list. */
const withAvatars = (raters: { username: string; count: number }[]) =>
  Promise.all(
    raters.map(async (rater): Promise<RaterCard> => ({
      ...rater,
      avatarUrl: await getAvatarUrl(rater.username),
    }))
  );

/** Finds earlier raters once, so the lists aren't missing anyone. */
const ensureRatersBackfilled = () =>
  backfillRaters().catch((err: unknown) =>
    console.error('Rater backfill error:', err)
  );

/** People who rated something most recently (the row on Ratings). */
api.get('/raters/recent', async (c) => {
  try {
    await ensureRatersBackfilled();
    return c.json<RatersResponse>({
      raters: await withAvatars(await getRecentRaters(10)),
    });
  } catch (error) {
    return failure(c, error, 'recent raters');
  }
});

/** People with the most ratings (the "Show more" screen). */
api.get('/raters/top', async (c) => {
  try {
    await ensureRatersBackfilled();
    return c.json<RatersResponse>({
      raters: await withAvatars(await getTopRaters(20)),
    });
  } catch (error) {
    return failure(c, error, 'top raters');
  }
});

/** Finds one Redditor, with how many ratings they have here. */
api.get('/raters/search', async (c) => {
  const input = c.req.query('q') ?? '';
  try {
    const username = await resolveUsername(input);
    if (!username) {
      return c.json<ErrorResponse>(
        {
          status: 'error',
          message: `Couldn't find u/${input.trim().replace(/^\/?u\//i, '')}`,
        },
        404
      );
    }
    const [count, avatarUrl] = await Promise.all([
      countRatings(username),
      getAvatarUrl(username),
    ]);
    return c.json<RaterSearchResponse>({
      rater: { username, avatarUrl, count },
    });
  } catch (error) {
    return failure(c, error, 'rater search');
  }
});

api.get('/team', async (c) => {
  try {
    const members = await Promise.all(
      TEAM_USERNAMES.map(async (username) => ({
        username,
        avatarUrl: await getAvatarUrl(username),
      }))
    );
    return c.json<TeamResponse>({ members });
  } catch (error) {
    return failure(c, error, 'team');
  }
});

/** The last day's most upvoted and discussed posts (My List's top row). */
api.get('/trending', async (c) => {
  try {
    return c.json<TrendingResponse>(await getTrendingPosts());
  } catch (error) {
    return failure(c, error, 'trending');
  }
});

api.get('/categories', async (c) => {
  const input = c.req.query('user')?.trim() ?? '';
  try {
    // Without `?user=`, show the viewer's own ratings.
    const username = input
      ? await resolveUsername(input)
      : ((await reddit.getCurrentUsername()) ?? null);
    if (!input && !username) {
      return c.json<CategoriesResponse>({ username: null, categories: [] });
    }
    if (!username) {
      return c.json<ErrorResponse>(
        { status: 'error', message: `u/${input} not found` },
        404
      );
    }
    const reviews = await getUserReviews(username);
    return c.json<CategoriesResponse>({
      username,
      categories: getUserCategories(reviews),
    });
  } catch (error) {
    console.error('API categories error:', error);
    return c.json<ErrorResponse>(
      { status: 'error', message: errorMessage(error) },
      500
    );
  }
});

/** Validated rating fields from a request body, or an error message. */
const readRating = (
  body: Partial<UpdateReviewRequest>
):
  { ok: true; value: UpdateReviewRequest } | { ok: false; message: string } => {
  const food = body.food?.trim() ?? '';
  const place = body.place?.trim() ?? '';
  const review = body.review?.trim() ?? '';
  const title = body.title?.trim() || `${food} at ${place}`;
  const rating = Number(body.rating);
  const budget = body.budget === undefined ? undefined : Number(body.budget);
  const area = cleanArea(body.area);
  const mapLinkInput =
    typeof body.mapLink === 'string' ? body.mapLink.trim() : '';
  const mapLink = cleanMapLink(mapLinkInput);
  if (budget !== undefined && !isValidBudget(budget)) {
    return { ok: false, message: 'Budget is out of range' };
  }
  if (mapLinkInput && !mapLink) {
    return {
      ok: false,
      message:
        'The location link must be a link from a maps app (e.g. Google Maps).',
    };
  }
  if (!food || !place || !isValidRating(rating)) {
    return {
      ok: false,
      message: 'Food category, place and a 1–10 rating are required',
    };
  }
  if (
    title.length > MAX_TEXT.title ||
    food.length > MAX_TEXT.food ||
    place.length > MAX_TEXT.place ||
    review.length > MAX_TEXT.review
  ) {
    return { ok: false, message: 'One of the fields is too long' };
  }
  return {
    ok: true,
    value: {
      title,
      food,
      place,
      ...(area ? { area } : {}),
      ...(mapLink ? { mapLink } : {}),
      rating,
      review,
      ...(budget !== undefined ? { budget } : {}),
      vibes: cleanVibes(body.vibes),
    },
  };
};

const unauthorized = (c: Context) =>
  c.json<ErrorResponse>(
    { status: 'error', message: 'You must be logged in' },
    401
  );

const failure = (c: Context, error: unknown, label: string) => {
  console.error(`API ${label} error:`, error);
  return c.json<ErrorResponse>(
    { status: 'error', message: errorMessage(error) },
    500
  );
};

/** Journal entries, newest first: yours, or another user's with `?user=`. */
api.get('/journal/entries', async (c) => {
  const other = c.req.query('user');
  const username = other
    ? await resolveUsername(other)
    : await reddit.getCurrentUsername();
  if (!username) return c.json<JournalEntriesResponse>({ entries: [] });
  try {
    return c.json<JournalEntriesResponse>({
      entries: await getJournalEntries(username),
    });
  } catch (error) {
    return failure(c, error, 'journal entries');
  }
});

/** Adds one of your posts to your journal (from My List). */
api.post('/journal/entries', async (c) => {
  const username = await reddit.getCurrentUsername();
  if (!username) return unauthorized(c);
  const body = await c.req.json<Partial<SaveJournalRequest>>();
  if (!body.postId) {
    return c.json<ErrorResponse>(
      { status: 'error', message: 'Pick a post to add' },
      400
    );
  }
  try {
    // Only your own posts, with their own photos.
    const source = await importPost(body.postId.replace(/^t3_/, ''), username);
    const plan = planJournalEntries(body, source.postId, source.images);
    if (!plan.ok) {
      return c.json<ErrorResponse>(
        { status: 'error', message: plan.message },
        400
      );
    }
    if (await hasJournalPost(username, source.postId)) {
      return c.json<ErrorResponse>(
        { status: 'error', message: 'This post is already in your journal.' },
        409
      );
    }
    // Posted as the user first, so nothing is saved without its comment.
    const comment = await commentAsUser(
      source.postId,
      journalComments(plan.entries)
    );
    const entries = await saveJournalEntries(
      username,
      plan.entries,
      comment.url
    );
    await linkComments(comment.ids, {
      kind: 'journal',
      username,
      ids: entries.map((entry) => entry.id),
    });
    return c.json<SaveJournalResponse>({ entries });
  } catch (error) {
    return failure(c, error, 'save journal');
  }
});

/** Deletes one of your journal entries (its Reddit comment stays). */
api.delete('/journal/entries/:id', async (c) => {
  const username = await reddit.getCurrentUsername();
  if (!username) return unauthorized(c);
  try {
    const id = c.req.param('id');
    const mine = await getJournalEntries(username);
    if (!mine.some((entry) => entry.id === id)) {
      return c.json<ErrorResponse>(
        { status: 'error', message: 'Journal entry not found' },
        404
      );
    }
    await removeJournalEntryIds(username, [id]);
    return c.json({ status: 'ok' });
  } catch (error) {
    return failure(c, error, 'delete journal entry');
  }
});

/** Rate one of your existing posts (from My List). */
api.post('/reviews', async (c) => {
  const username = await reddit.getCurrentUsername();
  if (!username) return unauthorized(c);

  const body = await c.req.json<Partial<CreateReviewRequest>>();
  const fields = readRating(body);
  if (!fields.ok) {
    return c.json<ErrorResponse>(
      { status: 'error', message: fields.message },
      400
    );
  }
  if (!body.importedPostId) {
    return c.json<ErrorResponse>(
      { status: 'error', message: 'Pick a post to rate' },
      400
    );
  }
  try {
    // Ratings keep the original post (and its photos and date).
    const source = await importPost(
      body.importedPostId.replace(/^t3_/, ''),
      username
    );
    const existing = await getUserReviews(username);
    if (existing.some((r) => r.postId === source.postId)) {
      return c.json<ErrorResponse>(
        { status: 'error', message: "You've already rated this post." },
        409
      );
    }
    // No bad words or u/ mentions (a title kept from the post isn't checked).
    const textProblem = ratingTextProblem({
      ...fields.value,
      title: fields.value.title === source.title ? '' : fields.value.title,
    });
    if (textProblem) {
      return c.json<ErrorResponse>(
        { status: 'error', message: textProblem },
        400
      );
    }
    // Posted as the user first, so nothing is saved without its comment.
    const comment = await commentAsUser(source.postId, [
      ratingComment(fields.value),
    ]);
    const saved = await saveReview({
      username,
      ...fields.value,
      commentUrl: comment.url,
      images: withCoverFirst(source.images, body.coverImage),
      postedAt: source.postedAt,
      postId: source.postId,
    });
    await setReviewCommentId(saved.id, comment.ids[0] ?? '');
    await linkComments(comment.ids, { kind: 'review', id: saved.id });
    return c.json<CreateReviewResponse>({
      review: saved,
      postUrl: postUrl(source.postId),
    });
  } catch (error) {
    return failure(c, error, 'create review');
  }
});

/** Edit one of your own ratings. */
api.put('/reviews/:id', async (c) => {
  const username = await reddit.getCurrentUsername();
  if (!username) return unauthorized(c);
  const fields = readRating(await c.req.json<Partial<UpdateReviewRequest>>());
  if (!fields.ok) {
    return c.json<ErrorResponse>(
      { status: 'error', message: fields.message },
      400
    );
  }
  try {
    const review = await getReview(c.req.param('id'));
    if (!review || review.username !== username) {
      return c.json<ErrorResponse>(
        { status: 'error', message: 'Rating not found' },
        404
      );
    }
    const edit = fields.value;
    // No bad words or u/ mentions (an unchanged title isn't checked).
    const textProblem = ratingTextProblem({
      ...edit,
      title: edit.title === review.title ? '' : edit.title,
    });
    if (textProblem) {
      return c.json<ErrorResponse>(
        { status: 'error', message: textProblem },
        400
      );
    }
    // The edit goes on Reddit too, as a new comment (the app can't edit the
    // user's own comment).
    const changed = ratingComment(edit) !== ratingComment(review);
    // Text is only saved with its comment: a very old rating with no post
    // to comment on can't have its text changed.
    if (changed && !review.postId) {
      return c.json<ErrorResponse>(
        {
          status: 'error',
          message:
            "This rating isn't linked to a Reddit post, so it can't be edited. Delete it and rate the post again.",
        },
        400
      );
    }
    let commentUrl = review.commentUrl;
    if (changed && review.postId) {
      const comment = await commentAsUser(review.postId, [
        ratingComment(edit, true),
      ]);
      commentUrl = comment.url;
      // From now on the rating goes with its new comment.
      await setReviewCommentId(review.id, comment.ids[0] ?? '');
      await linkComments(comment.ids, { kind: 'review', id: review.id });
    }
    return c.json<FoodReview>(
      await updateReview(review, {
        ...edit,
        ...(commentUrl ? { commentUrl } : {}),
      })
    );
  } catch (error) {
    return failure(c, error, 'update review');
  }
});

/** Delete one of your own ratings (the Reddit post stays). */
api.delete('/reviews/:id', async (c) => {
  const username = await reddit.getCurrentUsername();
  if (!username) return unauthorized(c);
  try {
    const review = await getReview(c.req.param('id'));
    if (!review || review.username !== username) {
      return c.json<ErrorResponse>(
        { status: 'error', message: 'Rating not found' },
        404
      );
    }
    await deleteReview(review);
    return c.json({ status: 'ok' });
  } catch (error) {
    return failure(c, error, 'delete review');
  }
});

/** A post's content for the popup viewer (this subreddit only). */
api.get('/posts/:id', async (c) => {
  try {
    return c.json<PostDetailResponse>(await getPostDetail(c.req.param('id')));
  } catch (error) {
    console.error('API post detail error:', error);
    return c.json<ErrorResponse>(
      { status: 'error', message: errorMessage(error) },
      404
    );
  }
});

/** Analytics: counts a feature tap or an add-to-tier step. */
api.post('/stats/event', async (c) => {
  const body: unknown = await c.req.json().catch(() => null);
  const event =
    typeof body === 'object' && body !== null
      ? Reflect.get(body, 'event')
      : undefined;
  if (!isTrackEvent(event)) {
    return c.json<ErrorResponse>(
      { status: 'error', message: 'Unknown event' },
      400
    );
  }
  await recordEvent(event);
  return c.json({ status: 'ok' });
});

/**
 * Mod tools are for this subreddit's moderators only, checked with Reddit on
 * every call: 'view' needs any mod permission, 'manage' needs "Manage Posts &
 * Comments" (or "Everything"). Returns the error response, or null if allowed.
 */
const requireMod = async (c: Context, need: 'view' | 'manage') => {
  const access = await getModAccess();
  if (need === 'manage' ? access.canManage : access.isMod) return null;
  return c.json<ErrorResponse>(
    {
      status: 'error',
      message:
        need === 'manage'
          ? 'You need the "Manage Posts & Comments" mod permission for this.'
          : 'Only moderators of this subreddit can use mod tools.',
    },
    403
  );
};

/** Mods only: the analytics overview for this subreddit. */
api.get('/admin/stats', async (c) => {
  const denied = await requireMod(c, 'view');
  if (denied) return denied;
  const weeks = Number(c.req.query('weeks')) === 4 ? 4 : 1;
  try {
    return c.json<AdminStatsResponse>(await getAdminStats(weeks));
  } catch (error) {
    return failure(c, error, 'admin stats');
  }
});

/** Mods who manage posts: clears our analytics counters (not ratings). */
api.post('/admin/reset-stats', async (c) => {
  const denied = await requireMod(c, 'manage');
  if (denied) return denied;
  try {
    await resetStats();
    return c.json({ status: 'ok' });
  } catch (error) {
    return failure(c, error, 'admin reset stats');
  }
});

/** Mods who manage posts: removes posts in this subreddit by id. */
api.post('/admin/delete-posts', async (c) => {
  const denied = await requireMod(c, 'manage');
  if (denied) return denied;
  const { ids } = await c.req.json<{ ids?: string }>();
  try {
    return c.json<AdminDeletePostsResponse>(await deletePosts(ids ?? ''));
  } catch (error) {
    return failure(c, error, 'admin delete posts');
  }
});

/** Mods who manage posts: clears every rating a user has. */
api.post('/admin/reset-ratings', async (c) => {
  const denied = await requireMod(c, 'manage');
  if (denied) return denied;
  const { username: input } = await c.req.json<{ username?: string }>();
  try {
    const username = await resolveUsername(input ?? '');
    if (!username) {
      return c.json<ErrorResponse>(
        { status: 'error', message: `u/${input ?? ''} not found` },
        404
      );
    }
    return c.json<AdminResetRatingsResponse>(await resetRatings(username));
  } catch (error) {
    return failure(c, error, 'admin reset ratings');
  }
});

const isAdminJournalSection = (value: unknown): value is AdminJournalSection =>
  value === 'travel' ||
  value === 'home' ||
  value === 'recipe' ||
  value === 'all';

/** Mods who manage posts: removes a user's journal entries (a section, or all). */
api.post('/admin/reset-journal', async (c) => {
  const denied = await requireMod(c, 'manage');
  if (denied) return denied;
  const { username: input, section } = await c.req.json<{
    username?: string;
    section?: string;
  }>();
  if (!isAdminJournalSection(section)) {
    return c.json<ErrorResponse>(
      { status: 'error', message: 'Pick what to remove' },
      400
    );
  }
  try {
    const username = await resolveUsername(input ?? '');
    if (!username) {
      return c.json<ErrorResponse>(
        { status: 'error', message: `u/${input ?? ''} not found` },
        404
      );
    }
    return c.json<AdminResetJournalResponse>({
      username,
      removed: await removeJournalEntries(username, section),
    });
  } catch (error) {
    return failure(c, error, 'admin reset journal');
  }
});
