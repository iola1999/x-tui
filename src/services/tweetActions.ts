/**
 * Shared action handlers for tweet lists and tweet details.
 * Optimistic updates + toast on error. Used by FeedScreen / TweetDetail /
 * UserPosts / Bookmarks / Search — centralized so the keybinding behavior
 * stays consistent everywhere.
 */
import type { Tweet } from '../types/tweet.js'
import {
  bookmark as apiBookmark,
  follow as apiFollow,
  like as apiLike,
  retweet as apiRetweet,
  unbookmark as apiUnbookmark,
  unfollow as apiUnfollow,
  unlike as apiUnlike,
  unretweet as apiUnretweet,
} from '../services/twitterCli.js'
import { getListEntry, invalidateList } from '../state/listCache.js'
import { currentScreen, push, showToast } from '../state/store.js'
import { tweetUrl } from '../types/tweet.js'

export type MutateTweet = (id: string, updater: (t: Tweet) => Tweet) => void

export function makeTweetActions(mutate: MutateTweet): {
  onLike: (t: Tweet) => void
  onRetweet: (t: Tweet) => void
  onBookmark: (t: Tweet) => void
  onFollow: (t: Tweet) => void
  onReply: (t: Tweet) => void
  onQuote: (t: Tweet) => void
  onCopyLink: (t: Tweet) => void
  onCopyText: (t: Tweet) => void
  onMedia: (t: Tweet, photoIndex?: number) => void
  onProfile: (handle: string) => void
  onOpen: (t: Tweet) => void
} {
  return {
    onOpen: t => {
      const current = currentScreen()
      if (current.kind !== 'tweet' || current.id !== t.id) push({ kind: 'tweet', id: t.id })
    },
    onProfile: handle => {
      const name = handle.replace(/^@/, '')
      const current = currentScreen()
      if (current.kind === 'profile') {
        const active = current.handle ?? getListEntry('user-posts:')?.user?.screenName
        if (active?.toLowerCase() === name.toLowerCase()) return
      }
      push({ kind: 'profile', handle: name })
    },
    onReply: (t: Tweet) =>
      push({
        kind: 'compose',
        mode: { kind: 'reply', inReplyTo: { id: t.id, text: t.text, author: t.author.screenName } },
      }),
    onQuote: (t: Tweet) =>
      push({
        kind: 'compose',
        mode: { kind: 'quote', quoted: { id: t.id, text: t.text, author: t.author.screenName } },
      }),
    onMedia: (t: Tweet, photoIndex = 0) => {
      const urls = (t.media ?? []).filter(m => m.type === 'photo').map(m => m.url)
      if (urls.length === 0) {
        showToast('info', 'No photos on this tweet.')
        return
      }
      const index = Math.max(0, Math.min(photoIndex, urls.length - 1))
      push({ kind: 'imageViewer', urls, index, tweetId: t.id })
    },
    onCopyLink: (t: Tweet) => {
      const url = tweetUrl(t)
      // OSC 52 clipboard — works in iTerm2, Kitty, WezTerm, Ghostty, tmux (if enabled).
      process.stdout.write(`\x1b]52;c;${Buffer.from(url).toString('base64')}\x07`)
      showToast('success', `Link copied: ${url}`)
    },
    onCopyText: (t: Tweet) => {
      const payload = `${t.text}\n\n${tweetUrl(t)}`
      process.stdout.write(`\x1b]52;c;${Buffer.from(payload).toString('base64')}\x07`)
      showToast('success', 'Tweet + link copied')
    },
    onLike: t => void changeMetric(t.id, mutate, 'likes', 1, apiLike, 'Liked', 'Like'),
    onRetweet: t => void changeMetric(t.id, mutate, 'retweets', 1, apiRetweet, 'Retweeted', 'Retweet'),
    onBookmark: t => void changeMetric(t.id, mutate, 'bookmarks', 1, apiBookmark, 'Bookmarked', 'Bookmark'),
    onFollow: t => void changeFollow(t.author.screenName, true),
  }
}

type Change = { action: string; success: string; run: () => Promise<void> }
const pending = new Map<string, { latest: Change; done: Promise<void> }>()

// Coalesce repeated keys. Only send a reversal after the first write succeeds.
function change(key: string, next: Change): Promise<void> {
  const active = pending.get(key)
  if (active) {
    active.latest = next
    return active.done
  }
  const state = { latest: next, done: Promise.resolve() }
  pending.set(key, state)
  state.done = (async () => {
    let current = next
    try {
      while (true) {
        await current.run()
        if (current.action === state.latest.action) break
        current = state.latest
      }
      showToast('success', current.success)
    } catch (error) {
      showToast('error', `${current.action} failed: ${(error as Error).message}`)
    } finally {
      pending.delete(key)
    }
  })()
  return state.done
}

// Each server refresh supplies new tweet objects. Keep the previous counts
// only on optimistic copies, including concurrent changes to other metrics.
const originalCounts = new WeakMap<Tweet, Partial<Tweet['metrics']>>()

function changeMetric(
  id: string,
  mutate: MutateTweet,
  metric: 'likes' | 'retweets' | 'bookmarks',
  delta: 1 | -1,
  write: (id: string) => Promise<void>,
  success: string,
  action: string,
): Promise<void> {
  return change(`${metric}:${id}`, {
    action,
    success,
    async run() {
      mutate(id, tweet => {
        const count = Math.max(0, tweet.metrics[metric] + delta)
        const next = { ...tweet, metrics: { ...tweet.metrics, [metric]: count } }
        originalCounts.set(next, { ...originalCounts.get(tweet), [metric]: tweet.metrics[metric] })
        return next
      })
      try {
        await write(id)
      } catch (error) {
        mutate(id, tweet => {
          const previous = originalCounts.get(tweet)
          if (previous?.[metric] === undefined) return tweet
          const next = { ...tweet, metrics: { ...tweet.metrics, [metric]: previous[metric] } }
          originalCounts.set(next, previous)
          return next
        })
        throw error
      }
      if (metric === 'bookmarks') invalidateList('bookmarks')
    },
  })
}

export function unlikeTweet(id: string, mutate: MutateTweet): Promise<void> {
  return changeMetric(id, mutate, 'likes', -1, apiUnlike, 'Unliked', 'Unlike')
}

export function unretweetTweet(id: string, mutate: MutateTweet): Promise<void> {
  return changeMetric(id, mutate, 'retweets', -1, apiUnretweet, 'Unretweeted', 'Unretweet')
}

export function unbookmarkTweet(id: string, mutate: MutateTweet): Promise<void> {
  return changeMetric(id, mutate, 'bookmarks', -1, apiUnbookmark, 'Unbookmarked', 'Unbookmark')
}

function changeFollow(handle: string, follow: boolean): Promise<void> {
  return change(`follow:${handle.toLowerCase()}`, {
    action: follow ? 'Follow' : 'Unfollow',
    success: (follow ? 'Following @' : 'Unfollowed @') + handle,
    run: () => follow ? apiFollow(handle) : apiUnfollow(handle),
  })
}

export function unfollowUser(handle: string): Promise<void> {
  return changeFollow(handle, false)
}
