import { memo } from 'react'
import { Box, Text } from '@anthropic/ink'
import type { Tweet } from '../types/tweet.js'
import { useTwitterTheme } from '../theme/twitterTheme.js'
import { formatRelative } from '../utils/time.js'
import { Author } from './Author.js'

type Props = {
  tweet: Tweet
  width: number
  index: number
  selected: boolean
  onSelect: (index: number) => void
}

export const TweetSummary = memo(function TweetSummary({ tweet, width, index, selected, onSelect }: Props) {
  const colors = useTwitterTheme()
  const { author, media } = tweet
  const time = formatRelative(tweet.createdAtISO) || tweet.createdAtLocal
  const video = media?.some(m => m.type === 'video' || m.type === 'animated_gif')
  const summary = tweet.text.replace(/\s+/g, ' ').trim()
  return (
    <Box
      width={width}
      onClick={() => onSelect(index)}
      backgroundColor={selected ? colors.selectedBackground : undefined}
      flexDirection="row"
      gap={1}
      paddingX={1}
      paddingY={1}
      flexShrink={0}
    >
      <Box width={3} flexShrink={0}>
        <Text color={selected ? colors.blue : colors.dim}>{selected ? '▶' : String(index + 1).padStart(2, '0')}</Text>
      </Box>
      <Box width={width - 6} flexDirection="column">
        <Box flexDirection="row" gap={1}>
          <Author author={author} isFocused={selected} time={time} />
          {media?.length ? (
            <Box flexShrink={0}>
              <Text color={colors.blue}>{video ? '▶' : '▧'} {media.length}</Text>
            </Box>
          ) : null}
        </Box>
        <Text wrap="truncate-end" color={selected ? colors.selectedText : undefined}>{summary || (video ? 'Video' : 'Photo')}</Text>
      </Box>
    </Box>
  )
})
