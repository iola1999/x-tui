import type React from 'react'
import { memo, useState } from 'react'
import { Box, Text, instances, type ClickEvent } from '@anthropic/ink'
import type { Tweet } from '../types/tweet.js'
import { openUrl } from '../utils/openUrl.js'
import { Author } from './Author.js'
import { MediaThumbs } from './MediaThumbs.js'
import { TweetText } from './TweetText.js'
import { useTwitterTheme } from '../theme/twitterTheme.js'
import { compactNumber, formatRelative } from '../utils/time.js'

type Props = {
  tweet: Tweet
  width: number
  isFocused?: boolean
  onOpen?: (t: Tweet) => void
  onMedia?: (t: Tweet, photoIndex?: number) => void
  onProfile?: (screenName: string) => void
}

function MetricsRow({ tweet }: { tweet: Tweet }): React.ReactNode {
  const colors = useTwitterTheme()
  const m = tweet.metrics
  const media = tweet.media?.find(item => item.type !== 'photo')
  return (
    <Box flexWrap="wrap" columnGap={2}>
      {media && <Text color={colors.blue}>{media.type === 'animated_gif' ? '▶ GIF' : '▶ Video'}</Text>}
      <Text color={colors.dim}>↩ {compactNumber(m.replies)}</Text>
      <Text color={colors.dim}>⇄ {compactNumber(m.retweets)}</Text>
      <Text color={colors.dim}>♡ {compactNumber(m.likes)}</Text>
      <Text color={colors.dim}>☆ {compactNumber(m.bookmarks)}</Text>
      <Text color={colors.dim}>◉ {compactNumber(m.views)}</Text>
    </Box>
  )
}

export const TweetCard = memo(function TweetCard({
  tweet, width, isFocused, onOpen, onMedia, onProfile,
}: Props): React.ReactNode {
  const colors = useTwitterTheme()
  const [hovered, setHovered] = useState(false)
  if (!tweet?.author) return null
  const accent = isFocused ? colors.blue : hovered ? colors.divider : undefined
  const time = formatRelative(tweet.createdAtISO) || tweet.createdAtLocal

  const open = (event: ClickEvent) => {
    const url = instances.get(process.stdout)?.getHyperlinkAt(event.col, event.row)
    if (url) {
      const handle = url.startsWith('https://x.com/') ? url.slice('https://x.com/'.length) : ''
      if (onProfile && /^[A-Za-z0-9_]{1,30}$/.test(handle)) onProfile(handle)
      else openUrl(url)
      return
    }
    if (!event.cellIsBlank) onOpen?.(tweet)
  }

  return (
    <Box
      width={width}
      flexShrink={0}
      flexDirection="column"
      paddingLeft={accent ? 1 : 2}
      paddingRight={2}
      backgroundColor={isFocused ? colors.selectedBackground : undefined}
      borderStyle={accent ? 'single' : undefined}
      borderColor={accent}
      borderRight={false}
      borderTop={false}
      borderBottom={false}
      onClick={open}
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
    >
      <Author author={tweet.author} time={time} isFocused={isFocused} onProfile={onProfile} />
      <TweetText text={tweet.text} color={isFocused ? colors.selectedText : undefined} />
      {tweet.media?.length ? (
        <MediaThumbs
          media={tweet.media}
          availableWidth={width - 4}
          onOpen={photoIndex => onMedia?.(tweet, photoIndex)}
        />
      ) : null}
      <MetricsRow tweet={tweet} />
    </Box>
  )
})
