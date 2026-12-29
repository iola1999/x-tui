import React, { useCallback, useLayoutEffect, useRef } from 'react'
import {
  Box, ScrollBox, Text, measureElement, useInput, useTerminalSize, useKeybindings, useRegisterKeybindingContext,
  type DOMElement, type ScrollBoxHandle,
} from '@anthropic/ink'
import type { Tweet } from '../types/tweet.js'
import { getListEntry, mutateTweetEverywhere, invalidateList, savePosition, setFocusedIndex } from '../state/listCache.js'
import { currentScreen, replaceRoot, setActiveTab, updateSearch } from '../state/store.js'
import {
  makeTweetActions, unbookmarkTweet, unfollowUser, unlikeTweet, unretweetTweet,
} from '../services/tweetActions.js'
import { TweetCard } from './TweetCard.js'
import { LoadingLine, Spinner } from './Spinner.js'
import { useTwitterTheme } from '../theme/twitterTheme.js'

import { restoreOffset, timelineLayout } from './timelineLayout.js'
import { TweetSummary } from './TweetSummary.js'
import { ThreadPreview } from './ThreadPreview.js'

type Props = {
  listKey: string
  tweets: Tweet[]
  loading?: boolean
  error?: string | null
  emptyMessage?: string
  detail?: boolean
  onReachEnd?: () => void
  onRefresh: () => void
}

const actions = makeTweetActions(mutateTweetEverywhere)

export function TweetList({
  listKey, tweets, loading, error, emptyMessage, detail, onReachEnd, onRefresh,
}: Props): React.ReactNode {
  const colors = useTwitterTheme()
  useRegisterKeybindingContext('List', true)
  const size = useTerminalSize()
  const { split, listWidth, readerWidth } = timelineLayout(size.columns, detail)
  const viewport = useRef<DOMElement>(null)
  const pane = split ? 'summary' : 'reading'
  const previewRef = useRef<ScrollBoxHandle>(null)
  const scrollRef = useRef<ScrollBoxHandle>(null)
  const cards = useRef<Array<DOMElement | null>>([])
  const last = tweets.length - 1
  const focused = Math.min(last, getListEntry(listKey)?.focusedIndex ?? 0)
  const selected = tweets[focused]

  useLayoutEffect(() => {
    const scroll = scrollRef.current
    const entry = getListEntry(listKey)
    if (!scroll || entry?.tweets !== tweets) return
    if (pane === 'summary' && entry.position?.browseTop !== undefined) {
      scroll.scrollTo(entry.position.browseTop)
      return
    }
    const card = cards.current[entry.focusedIndex]
    if (!card?.yogaNode) return
    // Relative offsets survive wrapping changes above the selected post.
    const offset = entry.position?.[pane] ?? 0
    const height = card.yogaNode.getComputedHeight()
    const available = viewport.current ? measureElement(viewport.current).height : size.rows
    scroll.scrollToElement(card, restoreOffset(offset, height, available))
  }, [listKey, tweets, pane, size])

  const select = useCallback((index: number) => {
    const scroll = scrollRef.current
    const node = cards.current[index]?.yogaNode
    if (!scroll || !node) return
    setFocusedIndex(listKey, index)
    savePosition(listKey, pane, scroll.getScrollTop() - node.getComputedTop())
  }, [listKey, pane])

  function scrollTo(target: number, index?: number) {
    const scroll = scrollRef.current
    if (!scroll) return
    const max = Math.max(0, scroll.getFreshScrollHeight() - scroll.getViewportHeight())
    const top = Math.min(max, Math.max(0, target))
    const moved = scroll.getScrollTop() !== top
    if (moved) scroll.scrollTo(top)
    if (index !== undefined) {
      select(index)
    } else if (split) {
      if (moved) savePosition(listKey, 'browseTop', top)
    } else if (moved) {
      const first = cards.current.findIndex(card => {
        const node = card?.yogaNode
        return node && node.getComputedTop() + node.getComputedHeight() - 1 > top
      })
      if (first >= 0) select(first)
    }
    if (top === max && target > 0 && !loading && !error) onReachEnd?.()
  }

  function scrollPreview(delta: number) {
    const scroll = previewRef.current
    if (!scroll) return
    const max = Math.max(0, scroll.getFreshScrollHeight() - scroll.getViewportHeight())
    const top = Math.max(0, Math.min(max, scroll.getScrollTop() + delta))
    if (top === scroll.getScrollTop()) return
    scroll.scrollTo(top)
    savePosition(listKey, 'preview', top)
  }

  function moveBy(delta: number) {
    const scroll = scrollRef.current
    if (!scroll) return
    const index = Math.min(last, Math.max(0, (getListEntry(listKey)?.focusedIndex ?? 0) + delta))
    const node = cards.current[index]?.yogaNode
    if (!node) return
    const top = node.getComputedTop()
    const bottom = top + node.getComputedHeight()
    const height = scroll.getViewportHeight()
    const current = scroll.getScrollTop()
    const target = top < current ? top : Math.min(top, Math.max(current, bottom - height))
    scrollTo(target, index)
  }

  function page(direction: number) {
    const scroll = scrollRef.current
    if (!scroll) return
    const delta = direction * Math.max(1, scroll.getViewportHeight() - 2)
    if (split) scrollPreview(delta)
    else scrollTo(scroll.getScrollTop() + delta)
  }

  const current = (action: (tweet: Tweet) => void) => () => {
    const tweet = tweets[getListEntry(listKey)?.focusedIndex ?? 0]
    if (tweet) action(tweet)
  }
  useInput((input, key, event) => {
    if (key.wheelDown || key.wheelUp) {
      if (split && (event.keypress.wheelColumn ?? 1) > listWidth) {
        scrollPreview(key.wheelDown ? 1 : -1)
        return
      }
      const top = scrollRef.current?.getScrollTop() ?? 0
      scrollTo(top + (key.wheelDown ? 1 : -1))
      return
    }
    // A terminal read can contain several navigation keys. Never replay a paste as actions.
    if (event.keypress.isPasted || key.ctrl || key.meta || input.length < 2) return
    if (input === 'gg') scrollTo(0, 0)
    else if (/^(j+|k+)$/.test(input)) moveBy(input[0] === 'j' ? input.length : -input.length)
  })
  useKeybindings({
    'list:down': () => moveBy(1),
    'list:up': () => moveBy(-1),
    'list:pageDown': () => page(1),
    'list:pageUp': () => page(-1),
    'list:top': () => scrollTo(0, 0),
    'list:bottom': () => scrollTo(Infinity, last),
    'list:open': current(actions.onOpen),
    'list:media': current(actions.onMedia),
    'list:like': current(actions.onLike),
    'list:retweet': current(actions.onRetweet),
    'list:bookmark': current(actions.onBookmark),
    'list:reply': current(actions.onReply),
    'list:quote': current(actions.onQuote),
    'list:follow': current(actions.onFollow),
    'list:copyLink': current(actions.onCopyLink),
    'list:copyText': current(actions.onCopyText),
    'list:unlike': current(t => void unlikeTweet(t.id, mutateTweetEverywhere)),
    'list:unretweet': current(t => void unretweetTweet(t.id, mutateTweetEverywhere)),
    'list:unbookmark': current(t => void unbookmarkTweet(t.id, mutateTweetEverywhere)),
    'list:unfollow': current(t => void unfollowUser(t.author.screenName)),
    'list:search': () => {
      if (currentScreen().kind === 'search') return false
      replaceRoot('search', { kind: 'search' })
      updateSearch({ inputting: true })
      setActiveTab('search')
    },
    'app:refresh': () => {
      if (split && selected) invalidateList(`replies:${selected.id}`)
      onRefresh()
    },
  }, { context: 'List' })

  if (!tweets.length) {
    return (
      <Box padding={2} flexDirection="column">
        {error ? <Text color="error">Error: {error} · Ctrl+R to retry</Text>
          : loading ? <LoadingLine label={detail ? 'Loading tweet' : 'Loading timeline'} />
          : <Text color={colors.dim}>{emptyMessage ?? 'No tweets.'}</Text>}
      </Box>
    )
  }

  return (
    <Box ref={viewport} flexDirection="row" flexGrow={1} flexBasis={0} justifyContent="center">
      <ScrollBox ref={scrollRef} width={listWidth} flexShrink={0} flexDirection="column" stickyScroll={false}>
        {tweets.map((tweet, i) => (
          <React.Fragment key={tweet.id}>
            <Box
              ref={el => { cards.current[i] = el }}
              flexShrink={0}
              flexDirection="column"
              paddingY={split ? 0 : 1}
              backgroundColor={!split && i === focused ? colors.selectedBackground : undefined}
              borderStyle={i && !(detail && i === 1) ? 'single' : undefined}
              borderColor={colors.divider}
              borderBottom={false}
              borderLeft={false}
              borderRight={false}
            >
              {split ? (
                <TweetSummary width={listWidth} tweet={tweet} index={i} selected={i === focused} onSelect={select} />
              ) : (
                <TweetCard width={listWidth} tweet={tweet} isFocused={i === focused} {...actions} />
              )}
            </Box>
            {detail && i === 0 && (
              <Box paddingX={2} paddingTop={1} gap={1} borderStyle="single" borderColor={colors.divider}
                borderLeft={false} borderRight={false} borderBottom={false}>
                <Text color={colors.blue} bold>Replies · {last}</Text>
                {loading && <Spinner />}
              </Box>
            )}
          </React.Fragment>
        ))}
        {error && <Box paddingX={2}><Text color="error">Error: {error} · Ctrl+R to retry</Text></Box>}
        {loading && !detail && <Box padding={1}><LoadingLine label="Loading more…" /></Box>}
      </ScrollBox>
      {split && selected && (
        <Box flexGrow={1} flexBasis={0} flexDirection="column" borderStyle="single" borderColor={colors.divider}
          borderTop={false} borderRight={false} borderBottom={false}>
          <ThreadPreview key={selected.id} tweet={selected} listKey={listKey} scrollRef={previewRef}
            width={readerWidth} actions={actions} />
        </Box>
      )}
    </Box>
  )
}
