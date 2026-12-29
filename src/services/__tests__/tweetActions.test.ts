import { afterEach, beforeEach, describe, expect, it, spyOn } from 'bun:test'
import { __seedForTest, clearAllListCache, getListEntry, mutateTweetEverywhere } from '../../state/listCache.js'
import { currentScreen, getState, pop, setActiveTab } from '../../state/store.js'
import { makeTweetActions, unlikeTweet, unbookmarkTweet } from '../tweetActions.js'
import * as twitter from '../twitterCli.js'
import type { Tweet } from '../../types/tweet.js'

function resetStore(): void {
  setActiveTab('feed')
  for (const tab of ['feed', 'search', 'bookmarks', 'profile'] as const) {
    setActiveTab(tab)
    while (getState().stacks[tab].length > 1) pop()
  }
  setActiveTab('feed')
}

function makeTweet(media: Tweet['media']): Tweet {
  return {
    id: 'tweet-1',
    text: 'hello',
    author: { id: 'author-1', name: 'Alice', screenName: 'alice' },
    metrics: { likes: 0, retweets: 0, replies: 0, quotes: 0, views: 0, bookmarks: 0 },
    media,
  }
}

describe('makeTweetActions', () => {
  beforeEach(resetStore)
  afterEach(resetStore)
  afterEach(clearAllListCache)

  it('coalesces duplicate likes and waits for confirmation before undoing a like', async () => {
    const response = Promise.withResolvers<void>()
    const like = spyOn(twitter, 'like').mockImplementation(() => response.promise)
    const unlike = spyOn(twitter, 'unlike').mockResolvedValue(undefined)
    try {
      const tweet = makeTweet([])
      __seedForTest('feed', [tweet])
      const actions = makeTweetActions(mutateTweetEverywhere)
      actions.onLike(tweet)
      actions.onLike(tweet)
      const done = unlikeTweet(tweet.id, mutateTweetEverywhere)
      expect(like.mock.calls).toHaveLength(1)
      expect(unlike.mock.calls).toHaveLength(0)
      expect(getListEntry('feed')!.tweets[0]!.metrics.likes).toBe(1)
      response.resolve()
      await done
      expect(unlike.mock.calls).toEqual([[tweet.id]])
      expect(getListEntry('feed')!.tweets[0]!.metrics.likes).toBe(0)
    } finally {
      like.mockRestore()
      unlike.mockRestore()
    }
  })

  it('stops queued actions after an unknown write result and restores the count', async () => {
    const like = spyOn(twitter, 'like').mockRejectedValue(new Error('Connection lost'))
    const unlike = spyOn(twitter, 'unlike').mockResolvedValue(undefined)
    try {
      const tweet = makeTweet([])
      __seedForTest('feed', [tweet])
      makeTweetActions(mutateTweetEverywhere).onLike(tweet)
      await unlikeTweet(tweet.id, mutateTweetEverywhere)
      expect(like.mock.calls).toHaveLength(1)
      expect(unlike.mock.calls).toHaveLength(0)
      expect(getListEntry('feed')!.tweets[0]!.metrics.likes).toBe(0)
    } finally {
      like.mockRestore()
      unlike.mockRestore()
    }
  })

  it('invalidates the bookmarks list after a confirmed removal', async () => {
    const unbookmark = spyOn(twitter, 'unbookmark').mockResolvedValue(undefined)
    try {
      const tweet = makeTweet([])
      __seedForTest('bookmarks', [tweet])
      await unbookmarkTweet(tweet.id, mutateTweetEverywhere)
      expect(getListEntry('bookmarks')).toBeNull()
    } finally {
      unbookmark.mockRestore()
    }
  })

  it('keeps one screen for repeated clicks on the active profile or tweet', () => {
    const actions = makeTweetActions(() => {})
    actions.onProfile('Alice')
    actions.onProfile('@alice')
    actions.onOpen(makeTweet([]))
    actions.onOpen(makeTweet([]))
    pop()
    expect(currentScreen()).toEqual({ kind: 'profile', handle: 'Alice' })
    pop()
    expect(currentScreen()).toEqual({ kind: 'feed' })
  })

  it('opens the image viewer at the requested photo index', () => {
    const actions = makeTweetActions(() => {})
    const tweet = makeTweet([
      { type: 'photo', url: 'https://img/1.jpg' },
      { type: 'photo', url: 'https://img/2.jpg' },
      { type: 'photo', url: 'https://img/3.jpg' },
    ])

    actions.onMedia(tweet, 2)

    expect(currentScreen()).toEqual({
      kind: 'imageViewer',
      urls: ['https://img/1.jpg', 'https://img/2.jpg', 'https://img/3.jpg'],
      index: 2,
      tweetId: 'tweet-1',
    })
  })

  it('still defaults to the first photo for keyboard open', () => {
    const actions = makeTweetActions(() => {})
    const tweet = makeTweet([
      { type: 'photo', url: 'https://img/1.jpg' },
      { type: 'photo', url: 'https://img/2.jpg' },
    ])

    actions.onMedia(tweet)

    expect(currentScreen()).toEqual({
      kind: 'imageViewer',
      urls: ['https://img/1.jpg', 'https://img/2.jpg'],
      index: 0,
      tweetId: 'tweet-1',
    })
  })
})
