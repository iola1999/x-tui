import { useEffect, useLayoutEffect, useState, type RefObject } from 'react'
import { Box, ScrollBox, Text, type ScrollBoxHandle } from '@anthropic/ink'
import type { Tweet } from '../types/tweet.js'
import { getListEntry } from '../state/listCache.js'
import { useTweetThread } from '../state/useTweetThread.js'
import { useTwitterTheme } from '../theme/twitterTheme.js'
import type { makeTweetActions } from '../services/tweetActions.js'
import { TweetCard } from './TweetCard.js'
import { LoadingLine } from './Spinner.js'

type Props = {
  listKey: string
  tweet: Tweet
  width: number
  scrollRef: RefObject<ScrollBoxHandle | null>
  actions: ReturnType<typeof makeTweetActions>
}

// Keyed by tweet id. Render the selected post immediately and wait for navigation to settle
// before sending another request to the serial CLI process.
export function ThreadPreview({ tweet, width, scrollRef, listKey, actions }: Props) {
  const colors = useTwitterTheme()
  const [ready, setReady] = useState(() => !!getListEntry(`replies:${tweet.id}`))
  useEffect(() => {
    if (ready || !tweet.metrics.replies) return
    const timer = setTimeout(() => setReady(true), 300)
    return () => clearTimeout(timer)
  }, [ready, tweet.metrics.replies])
  const { entry, loading, error } = useTweetThread(ready ? tweet.id : null, true)
  const replies = entry?.tweets.slice(1) ?? []
  useLayoutEffect(() => {
    const offset = getListEntry(listKey)?.position?.preview
    if (offset) scrollRef.current?.scrollTo(offset)
  }, [listKey, scrollRef])

  return (
    <ScrollBox ref={scrollRef} flexGrow={1} flexDirection="column" stickyScroll={false}>
      <Box width={width} alignSelf="center" flexDirection="column" flexShrink={0} paddingY={1}>
        <TweetCard width={width} tweet={entry?.tweets[0] ?? tweet} {...actions} />
        {(tweet.metrics.replies > 0 || replies.length > 0) && (
          <Box paddingX={2} paddingY={1} marginTop={1} gap={2}
            borderStyle="single" borderColor={colors.divider} borderBottom={false} borderLeft={false} borderRight={false}>
            <Text color={colors.dim} bold>Replies · {entry?.tweets.length ? replies.length : tweet.metrics.replies}</Text>
            {loading && <LoadingLine label="Loading replies" />}
          </Box>
        )}
        {error && <Box paddingX={2}><Text color="error">{error} · Ctrl+R to retry</Text></Box>}
        {replies.map((reply, index) => (
          <Box key={reply.id} flexDirection="column" flexShrink={0} paddingBottom={1} paddingTop={index ? 1 : 0}
            borderStyle={index ? 'single' : undefined} borderColor={colors.divider}
            borderBottom={false} borderLeft={false} borderRight={false}>
            <TweetCard tweet={reply} width={width} {...actions} />
          </Box>
        ))}
      </Box>
    </ScrollBox>
  )
}
