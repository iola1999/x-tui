import { useCallback, useEffect, useSyncExternalStore } from 'react'
import { TwitterCliError } from '../services/twitterCli.js'
import type { Tweet, UserResponse } from '../types/tweet.js'
import { setBootError } from './store.js'

type Page = {
  tweets: Tweet[]
  nextCursor?: string
  user?: UserResponse['data']['user']
}

type ListPosition = {
  reading?: number
  summary?: number
  preview?: number
  // A wheel-scrolled index may be far away from the selected tweet.
  browseTop?: number
}

export type ListEntry = Page & {
  fetchedAt: number
  focusedIndex: number
  position?: ListPosition
  error: string | null
  pending?: { cursor?: string }
}

type Fetcher = (cursor?: string) => Promise<Page>
type HeadFetcher = () => Promise<Tweet>

const cache = new Map<string, ListEntry>()
const listeners = new Map<string, Set<() => void>>()
const DEFAULT_TTL_MS = 60_000

function notify(key: string): void {
  const set = listeners.get(key)
  if (set) for (const l of set) l()
}

function publish(key: string, entry: ListEntry): void {
  cache.set(key, entry)
  notify(key)
}

export function getListEntry(key: string): ListEntry | null {
  return cache.get(key) ?? null
}

export function setFocusedIndex(key: string, idx: number): void {
  const entry = cache.get(key)
  if (entry && entry.focusedIndex !== idx) publish(key, { ...entry, focusedIndex: idx, position: undefined })
}

// Scroll offsets are only read when remounting. The ScrollBox owns live updates.
export function savePosition(key: string, pane: keyof ListPosition, offset: number): void {
  const entry = cache.get(key)
  if (!entry) return
  entry.position ??= {}
  if (pane === 'summary') delete entry.position.browseTop
  entry.position[pane] = offset
}

export function invalidateList(key: string): void {
  cache.delete(key)
  notify(key)
}

export function mutateTweetInList(key: string, tweetId: string, updater: (t: Tweet) => Tweet): void {
  const entry = cache.get(key)
  if (!entry) return
  const index = entry.tweets.findIndex(t => t.id === tweetId)
  if (index < 0) return
  const tweets = [...entry.tweets]
  tweets[index] = updater(tweets[index]!)
  publish(key, { ...entry, tweets })
}

export function mutateTweetEverywhere(tweetId: string, updater: (t: Tweet) => Tweet): void {
  for (const key of cache.keys()) mutateTweetInList(key, tweetId, updater)
}

export function clearAllListCache(): void {
  cache.clear()
  for (const key of listeners.keys()) notify(key)
}

export function __seedForTest(key: string, tweets: Tweet[]): void {
  publish(key, { tweets, fetchedAt: Date.now(), focusedIndex: 0, error: null })
}

/** The request object stays on the entry across focus changes. Invalidating the
 * list or starting a refresh during pagination detaches the previous request. */
export async function loadList(
  key: string,
  fetcher: Fetcher,
  { append, fetchHead }: { append?: boolean; fetchHead?: HeadFetcher } = {},
): Promise<void> {
  const initial = cache.get(key)
  const cursor = append ? initial?.nextCursor : undefined
  if (append && !cursor) return
  if (initial?.pending && (append || !initial.pending.cursor)) return
  const pending = { cursor }
  publish(key, {
    tweets: [],
    fetchedAt: 0,
    focusedIndex: 0,
    ...initial,
    error: null,
    pending,
  })
  try {
    if (fetchHead && !initial?.tweets.length) {
      // The full thread can still load if the standalone tweet lookup fails.
      const head = await fetchHead().catch(error => {
        if (error instanceof TwitterCliError && error.kind !== 'other') throw error
        return null
      })
      const current = cache.get(key)
      if (current?.pending !== pending) return
      if (head) publish(key, { ...current, tweets: [head] })
    }
    const result = await fetcher(cursor)
    const current = cache.get(key)
    if (current?.pending !== pending) return
    const tweets = cursor ? [...current.tweets] : []
    const ids = new Set(tweets.map(t => t.id))
    for (const tweet of result.tweets) {
      if (ids.has(tweet.id)) continue
      ids.add(tweet.id)
      tweets.push(tweet)
    }
    const focusedId = current.tweets[current.focusedIndex]?.id
    const restored = focusedId ? tweets.findIndex(t => t.id === focusedId) : -1
    const focusedIndex = restored >= 0 ? restored : Math.max(0, Math.min(current.focusedIndex, tweets.length - 1))
    publish(key, {
      tweets,
      user: result.user,
      nextCursor: result.nextCursor === cursor ? undefined : result.nextCursor,
      fetchedAt: cursor ? current.fetchedAt : Date.now(),
      focusedIndex,
      position: restored >= 0 ? current.position : undefined,
      error: null,
    })
  } catch (error) {
    const current = cache.get(key)
    if (current?.pending !== pending) return
    if (listeners.has(key) && error instanceof TwitterCliError && error.kind !== 'other') {
      setBootError({ kind: error.kind, message: error.message })
    }
    publish(key, {
      ...current,
      pending: undefined,
      error: error instanceof Error ? error.message : String(error),
    })
  }
}

export function useListEntry(key: string | null) {
  const subscribe = useCallback(
    (listener: () => void) => {
      if (!key) return () => {}
      const set = listeners.get(key) ?? new Set<() => void>()
      listeners.set(key, set)
      set.add(listener)
      return () => {
        set.delete(listener)
        if (!set.size) listeners.delete(key)
      }
    },
    [key],
  )
  return useSyncExternalStore(subscribe, () => (key ? getListEntry(key) : null))
}

export function useListData(
  key: string | null,
  fetcher: Fetcher,
  { ttl = DEFAULT_TTL_MS, fetchHead }: { ttl?: number; fetchHead?: HeadFetcher } = {},
) {
  const entry = useListEntry(key)
  const refresh = useCallback(() => {
    if (key) void loadList(key, fetcher, { fetchHead })
  }, [key, fetcher, fetchHead])
  const loadMore = useCallback(() => {
    if (key) void loadList(key, fetcher, { append: true })
  }, [key, fetcher])
  const missing = !entry
  useEffect(() => {
    if (!key) return
    const current = cache.get(key)
    if (missing || !current || current.error || Date.now() - current.fetchedAt >= ttl) refresh()
  }, [key, missing, refresh, ttl])

  return {
    entry,
    loading: !!key && (!entry || !!entry.pending),
    loadingMore: !!entry?.pending?.cursor,
    error: entry?.error ?? null,
    refresh,
    loadMore,
  }
}
