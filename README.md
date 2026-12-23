# SwaadNama

SwaadNama turns a food subreddit into a shared tier list. Members rate the
food they've already posted about, and the app ranks the best places for
every dish, for each person and for the whole community.

It's made for food communities like r/punefoodporn: people who post what
they ate and want a simple way to remember, rank and share their favourite
spots.

## How it works

1. A moderator creates the SwaadNama custom post in the subreddit.
2. Members open the post and pick their own food posts from the subreddit.
3. For each post they add the dish, the café or restaurant name, a rating
   out of 10 and, optionally, the area, a location link, a short review,
   budget and tags.
4. Ratings are grouped by dish and ranked into tiers (S, A, B, C, D).

Only a member's own posts from this subreddit can be rated. The original
Reddit posts are never changed.

## Features

- **My List**: your posts in the subreddit. Select one or more and tap
  "Add to tier" to rate them. A Trending row at the top shows this week's
  most popular photo posts in the subreddit.
- **Ratings**: your dishes, each with a ranked list of places. At the top,
  "Recently rated" shows who rated something lately; tap anyone to see their
  ratings, or "Show more" for the top raters and a search to find anyone.
  "Top rated" shows the dishes the community rates highest; tap one to see
  everyone who rated it.
- **Journal**: your food trips (as a trail), home-made food and recipes,
  made from your own posts. Search anyone's journal, and see your fans and
  favourites.
- **Settings**: light or dark mode, how tiers work, and a link to message the
  subreddit's moderators with feedback.
- **Join from the post**: the post in the feed has a short note on what
  SwaadNama does and a **Join** button next to Explore. Join subscribes the
  member to the subreddit, and only when they tap it; the button then opens
  the subreddit's top posts of the week.

You can edit or delete any of your own ratings at any time.

## Setup for moderators

1. Install the app in your subreddit.
2. From the subreddit's menu, choose **Create SwaadNama post**.
3. Optional: set **App status** to **Closed** in the app's settings to show
   "Coming Soon" to members while you get ready. The subreddit's moderators
   can still use it to try it out. Set it back to **Open** to let everyone
   in. Open is the default. Join still works while the app is Closed.

## Places

When rating, and when adding a trip to their journal, members type the
place themselves:

- **Café / restaurant name** (required)
- **Area** (optional), for example "FC Road, Pune"
- **Location link** (optional): a link pasted from a maps app (Google Maps,
  Apple Maps, OpenStreetMap, Mappls or Bing Maps). Other links aren't
  accepted.

**Suggestions:** after 3 letters of a name, up to 5 places other members
have already rated or added as trips show under the box (closest first, then most-rated).
Tapping one fills the name, plus its area and link if those are still
empty. A place drops out of suggestions when no ratings or trips name it any
more, so a deleted or removed one takes its place with it.

There is no map or place search inside the app, and the app calls no
outside services: everything stays on Reddit. The name, area and link are
part of the comment posted from the member's account (see [Data](#data)),
and anyone can open the link from the rating.

## Admin tab (moderators)

Moderators of the subreddit get an **Admin** tab. Access is checked with
Reddit on every request using the moderator's permissions in _this_
subreddit. No username is hardcoded, and the app's developer has no access
to subreddits they don't moderate.

| Action                                                                                                                                                                                    | Mod permission needed                           |
| ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------- |
| See the **Admin** tab and the **usage overview** for this subreddit (ratings, active and new users, weekly activity, how many people finish adding ratings, feature usage, top raters)    | Any (you must be a moderator of this subreddit) |
| Use the app while **App status** is Closed                                                                                                                                                | Any                                             |
| **Create SwaadNama post** (subreddit menu)                                                                                                                                                | Any                                             |
| **Remove posts** in this subreddit by id or link. Members' posts are mod-removed, like removing them on Reddit, and their SwaadNama ratings go too. Posts in other subreddits are refused | **Manage Posts & Comments**, or **Everything**  |
| **Reset a member's ratings**                                                                                                                                                              | **Manage Posts & Comments**, or **Everything**  |
| **Reset a member's journal** (Travel, Home-made, Recipes or all of it)                                                                                                                    | **Manage Posts & Comments**, or **Everything**  |
| **Reset the usage overview**                                                                                                                                                              | **Manage Posts & Comments**, or **Everything**  |

Members never see the Admin tab, and the server rejects these requests
from anyone without the needed permission. Each tool in the tab also shows
the permission it needs.

Settings lists the app's makers (the Team section) as a credit. Those
usernames are only displayed and give no access.

Each subreddit's data is kept separately. The app also records anonymous
usage events with Reddit's Devvit Journeys (for example, when someone
starts and finishes adding ratings). These include no usernames or other
personal data.

## Data

The app stores ratings, journal entries, favourites, a user's colour theme
and light/dark choice, and simple usage counts in Reddit's storage for the
app. It also keeps the usernames of members who joined through the app's
Join button. The app sends nothing outside Reddit.

**Join.** The Join button subscribes the member to the subreddit as
themselves, using Reddit's `SUBSCRIBE_TO_SUBREDDIT` permission. It only
happens when they tap it, never on its own. After a successful join the
app remembers the member's username and shows them **See top posts** (the
subreddit's top posts of the week) instead of Join from then on, even if
they later leave the subreddit: Reddit doesn't tell apps who is a member.

When a member saves a rating or a journal entry, the text they typed is also
posted as a Reddit comment **from their account** on their own post, so it's
attributed to them and can be reported. The save screen says so before they
save. If that comment is deleted or removed by a moderator, the rating or
entry is removed from the app too.

**What members can type.** Ratings and journal entries can't contain words
from the app's blocked-words list (English, Hindi and Hinglish), checked as
whole words, including disguised spellings like "sh1t" or "f.u.c.k". They
also can't mention users or subreddits (`u/…`, `r/…`). A warning shows
under the box and Save stays disabled until it's fixed; the server checks
again before saving. Search boxes and the Admin tab's username fields
aren't checked. The list is in `src/shared/profanity.ts`.

See the [Privacy Policy](PRIVACY.md) and [Terms & Conditions](TERMS.md).

## For developers

Built with Devvit Web: React 19 and Tailwind on the client, a Hono server,
and Redis for storage. Requires Node 24 (see `.nvmrc`).

### Commands

| Command              | What it does                                                     |
| -------------------- | ---------------------------------------------------------------- |
| `npm run dev`        | Playtest live in the dev subreddit                               |
| `npm run build`      | Build client and server                                          |
| `npm run test:types` | Type check                                                       |
| `npm run lint`       | Lint                                                             |
| `npm run test`       | Unit tests (`src/shared/*.test.ts`, Node's built-in test runner) |
| `npm run deploy`     | Type check, lint and unit tests, then upload a new version       |
| `npm run launch`     | Deploy and publish for review                                    |

CI (`.github/workflows/ci.yaml`) runs the type check, lint, unit tests and
build on every push.

### Testing

The rules are kept as pure functions in `src/shared/` (no Devvit or Redis),
so they can be tested on their own; the server and client call them.

| Test file              | Covers                                                                                               |
| ---------------------- | ---------------------------------------------------------------------------------------------------- |
| `food.test.ts`         | Name matching, tiers, rating and budget limits, tags, food suggestions, ranking ties                 |
| `ratings.test.ts`      | Reading saved ratings (including old 5-point ones), per-dish summaries, top-rated order, dish search |
| `posts.test.ts`        | Reddit post links and photos, Trending (3/5/7-day windows and ranking)                               |
| `placeLink.test.ts`    | Which location links are accepted (maps apps only) and cleaning up the area                          |
| `placeSuggest.test.ts` | Place suggestions: 3 letters first, at most 5, and how a place's details update                      |
| `profanity.test.ts`    | Blocked words (whole words, disguised spellings, no false hits like "Assam") and u/ / r/ mentions    |
| `modAccess.test.ts`    | Which mod permissions unlock the Admin tab and its tools                                             |
| `journal.test.ts`      | Turning posts into journal entries (trips, home-made, recipes)                                       |
| `comments.test.ts`     | The Reddit comments posted for ratings and journal entries, and splitting long ones                  |
| `commentLinks.test.ts` | Linking those comments back to their rating or entry, so removing a comment removes it from the app  |
| `access.test.ts`       | The App status setting and who may use a closed app                                                  |
| `stats.test.ts`        | India-time days and weeks for usage numbers, which events the client may report                      |
| `theme.test.ts`        | Valid colour themes and light/dark choices                                                           |

Code that only talks to Reddit or Redis (for example saving a rating or
posting its comment) isn't unit tested; it's checked by playtesting.

### Project structure

```
src/
  client/          React app: splash.tsx (feed view), game.tsx (expanded app), components/
  server/
    index.ts       Hono server entry
    routes/        api.ts (app API), menu.ts, triggers.ts, telemetry.ts
    core/          Redis and Reddit work: reviews, journal, external (Reddit posts),
                   userComments, modAccess, joins, stats, admin, ...
  shared/          Types (api.ts) and the pure, unit-tested rules (*.test.ts beside them)
devvit.json        App config: entry points, settings, menu, triggers, permissions
```
