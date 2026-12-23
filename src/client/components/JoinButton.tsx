import { navigateTo, showLoginPrompt, showToast } from '@devvit/web/client';
import { useRef, useState } from 'react';
import { joinSubreddit } from '../lib/api';
import { ExternalLinkIcon, PlusIcon, UpvoteIcon } from './icons';

type JoinStatus = 'idle' | 'joining' | 'joined' | 'failed';

const BUTTON =
  'liquid-glass flex h-11 min-w-0 flex-1 items-center justify-center gap-1.5 rounded-full px-2.5 text-[15px] font-bold text-ink cursor-pointer transition hover:brightness-110 sm:px-3 sm:text-base [@media(max-height:360px)]:h-10';

/**
 * Joins the subreddit in one tap, as the person tapping (never on its own),
 * then offers the subreddit's top posts. If Reddit refuses, it opens the
 * subreddit so they can join there.
 *
 * Someone who once joined through the app always gets the top posts, even if
 * they left the subreddit later: Reddit doesn't tell apps who is a member.
 */
export const JoinButton = ({
  name,
  loggedIn,
  joined,
}: {
  /** Without the r/ in front. */
  name: string;
  loggedIn: boolean;
  /** They joined through the app before. */
  joined: boolean;
}) => {
  const [status, setStatus] = useState<JoinStatus>(joined ? 'joined' : 'idle');
  // A second tap while joining would only send the same request again.
  const busy = useRef(false);

  const join = () => {
    if (busy.current) return;
    if (!loggedIn) {
      showLoginPrompt();
      return;
    }
    busy.current = true;
    setStatus('joining');
    joinSubreddit()
      .then(() => {
        setStatus('joined');
        showToast(`You're in r/${name}!`);
      })
      .catch((error: unknown) => {
        console.error('Join failed', error);
        setStatus('failed');
        showToast(
          "Reddit didn't let us join for you. Join from the subreddit instead."
        );
      })
      .finally(() => {
        busy.current = false;
      });
  };

  if (status === 'joined') {
    return (
      <button
        onClick={() =>
          navigateTo(`https://www.reddit.com/r/${name}/top/?t=week`)
        }
        aria-label={`See the top posts of r/${name}`}
        className={BUTTON}
      >
        <UpvoteIcon className="h-4.5 w-4.5 shrink-0 text-cta" />
        <span className="truncate">See top posts</span>
      </button>
    );
  }
  if (status === 'failed') {
    return (
      <button
        onClick={() => navigateTo(`https://www.reddit.com/r/${name}/`)}
        className={BUTTON}
      >
        <span className="truncate">Open r/{name}</span>
        <ExternalLinkIcon className="h-4 w-4 shrink-0" />
      </button>
    );
  }
  return (
    <button
      onClick={join}
      disabled={status === 'joining'}
      aria-busy={status === 'joining'}
      className={`${BUTTON} disabled:cursor-default disabled:opacity-80`}
    >
      {status === 'joining' ? (
        'Joining…'
      ) : (
        <>
          <PlusIcon className="h-4.5 w-4.5 shrink-0" />
          <span className="truncate">Join r/{name}</span>
        </>
      )}
    </button>
  );
};
