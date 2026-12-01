/**
 * Checks text members type (ratings, journal entries) before it's saved:
 * no bad words, and no u/ or r/ mentions. Used by the client (warnings, and
 * Save stays disabled) and the server (which refuses the save), so both
 * apply the same rules.
 *
 * Words match whole words only, so "Assam" or "classic" aren't caught by
 * "ass". Common disguises are caught: any case, stretched letters
 * ("fuuuck"), number and symbol swaps ("sh1t", "@ss"), and letters split by
 * spaces or dots ("f.u.c.k"). In the list, * and # stand for a masked
 * letter ("f*ck" catches someone typing "f*ck").
 */

// prettier-ignore
const CURSE_WORDS = [
  // English
  'fuck', 'f*ck', 'f@ck', 'phuck', 'fucked', 'fucker',
  'shit', 'sh*t', 's#it',
  'bitch', 'b*tch',
  'bastard', 'asshole', 'dick', 'pussy',
  'slut', 'whore', 'cunt',
  'motherfucker', 'mothrfucker', 'm*therf*cker',
  'wtf', 'hoe', 'cock', 'beesh', 'sax', 'sux',
  'cuck', 'tits', 'gote', 'mutth', 'mutthi', 'muthi',
  'chodo', 'goo', 'ass', 'vagina', 'butt', 'booty', 'arse',
  'ballsack', 'cameltoe', 'dickhead', 'diddy',
  'fingering', 'fuckdoll', 'goon', 'gyatt', 'mf',
  'molest', 'porn', 'rape', 'sissy',

  // Hindi / Hinglish
  'bhenchod', 'behnchod', 'benchod', 'behenchod',
  'ammichod', 'madarchod', 'maderchod', 'madarchood',
  'madarchoot', 'madarchut', 'madarjaat',
  'mummychod', 'betichod', 'bhenkitaki',
  'behenkelund',
  'chutiya', 'chu**ya', 'chut!ya',
  'chut', 'chutad', 'chuttad', 'choot',
  'chuche', 'chuchi', 'chooche', 'choochi',
  'chudne', 'chudney', 'chudwa', 'chudwaa',
  'chudwaane', 'chodu', 'chakka',
  'gandu', 'g*nd', 'ga*d', 'g@nd',
  'gaand', 'gaandu', 'gand', 'gadhalund',
  'gandfat', 'gandfut', 'gandiya', 'gandiye',
  'bhosdike', 'bhosda', 'bhonsdike',
  'bhosada', 'bhosadchod', 'bhosadchoda',
  'bhosdaa', 'bhosdi', 'bhosdiki',
  'bhosdiwala', 'bhosdiwale',
  'bhadwa', 'bhadwi', 'bhaklandi',
  'bhangi', 'chamar', 'charsi',
  'randi', 'raand', 'rand', 'randia',
  'lund', 'lavda', 'lodu', 'lauda', 'laude',
  'laudey', 'laura', 'loda', 'lode', 'lora',
  'lenda', 'lundi', 'lundkhor',
  'maakalund', 'maakelaude',
  'tatti', 'tatte', 'tatta', 'tattu',
  'kutta', 'kutti', 'kutia', 'kutiya', 'kuttiya',
  'saala', 'harami', 'haramjada', 'haramkhor',
  'haramzyada', 'haraamjaada', 'haraamjaade',
  'haraamkhor', 'haraamzaade', 'haraamzyaada',
  'higra', 'hijra', 'kinnar', 'kinner',
  'kothewali', 'mujeet', 'mutthikhor',
  'pajeet',

  // Abbreviations
  'bc', 'mc', 'bkl', 'tmkc', 'bsdk',
  'mkb', 'mkc', 'tmkb',
];

export const PROFANITY_MESSAGE = 'Please remove inappropriate words.';
export const MENTION_MESSAGE =
  "Usernames and subreddits (u/… or r/…) aren't allowed here.";

/** Numbers and symbols people swap in for letters. */
const SWAPS: Record<string, string> = {
  '0': 'o',
  '1': 'i',
  '3': 'e',
  '4': 'a',
  '5': 's',
  '7': 't',
  '8': 'b',
  '@': 'a',
  $: 's',
  '!': 'i',
};

/** Characters that count as part of a word (masks included). */
const WORD_CHAR = /[a-z0-9@$!*#]/;

/** One list word as a pattern: each letter may repeat, * and # are masks. */
const toPattern = (word: string) => {
  let pattern = '';
  for (const char of word) {
    const letter = SWAPS[char] ?? char;
    pattern += letter === '*' || letter === '#' ? '[*#]+' : `${letter}+`;
  }
  return new RegExp(`^${pattern}$`);
};

const PATTERNS = [...new Set(CURSE_WORDS)].map(toPattern);

/** A word typed, with swapped numbers and symbols turned back into letters. */
const unswap = (token: string) =>
  // All digits is a number, not a disguised word.
  /^\d+$/.test(token)
    ? token
    : [...token].map((char) => SWAPS[char] ?? char).join('');

/**
 * The words in some text to check: each word as typed, plus runs of three
 * or more single letters joined up ("f u c k", "f.u.c.k" → "fuck").
 */
const candidates = (text: string): string[] => {
  const tokens: string[] = [];
  let current = '';
  for (const char of text.toLowerCase()) {
    if (WORD_CHAR.test(char)) current += char;
    else if (current) {
      tokens.push(current);
      current = '';
    }
  }
  if (current) tokens.push(current);
  const words = tokens.map(unswap);
  const joined: string[] = [];
  let run: string[] = [];
  for (const word of [...words, '']) {
    if (word.length === 1) run.push(word);
    else {
      if (run.length >= 3) joined.push(run.join(''));
      run = [];
    }
  }
  return [...words, ...joined];
};

/** Whether text has a word from the list. */
/**
 * Normal names that contain a listed word, cleared before checking, e.g.
 * "Mc Donald's" ("mc" is on the list as an abbreviation).
 */
const ALLOWED_PHRASES = [/\bmc\s*[-.']?\s*donald/gi];

export const hasProfanity = (text: string): boolean => {
  const cleared = ALLOWED_PHRASES.reduce(
    (rest, phrase) => rest.replace(phrase, ' '),
    text
  );
  return candidates(cleared).some((word) =>
    PATTERNS.some((pattern) => pattern.test(word))
  );
};

/** Whether text mentions a user or subreddit (u/name, /r/name, …). */
export const hasMention = (text: string): boolean =>
  /(^|[^a-z0-9_])\/?[ur]\/[a-z0-9_-]/i.test(text);

/** What's wrong with one piece of text, or null when it's fine. */
export const textProblem = (text: string): string | null => {
  if (!text.trim()) return null;
  if (hasMention(text)) return MENTION_MESSAGE;
  if (hasProfanity(text)) return PROFANITY_MESSAGE;
  return null;
};

/**
 * The first problem among labelled fields, as "<Label>: <problem>", or
 * null when every one is fine. Empty fields are skipped.
 */
export const fieldsProblem = (
  fields: readonly (readonly [label: string, text: string])[]
): string | null => {
  for (const [label, text] of fields) {
    const problem = textProblem(text);
    if (problem) return `${label}: ${problem}`;
  }
  return null;
};

/**
 * The first problem in a rating's typed text, or null. The title is only
 * checked when given (a title taken from the member's own Reddit post isn't).
 * The location link isn't: it can only be a maps app link, and those have
 * words like "goo" (maps.app.goo.gl) in them.
 */
export const ratingTextProblem = (rating: {
  title?: string;
  food: string;
  place: string;
  area?: string;
  review: string;
  vibes: readonly string[];
}): string | null =>
  fieldsProblem([
    ['Title', rating.title ?? ''],
    ['Food category', rating.food],
    ['Café / restaurant name', rating.place],
    ['Area', rating.area ?? ''],
    ['Review', rating.review],
    ...rating.vibes.map((vibe): [string, string] => ['Vibes', vibe]),
  ]);
