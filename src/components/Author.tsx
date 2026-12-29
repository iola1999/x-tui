import type React from 'react'
import { Box, Text } from '@anthropic/ink'
import type { Author as AuthorType } from '../types/tweet.js'
import { useTwitterTheme } from '../theme/twitterTheme.js'

export function Author({
  author,
  onProfile,
  isFocused,
  time,
}: {
  author: AuthorType
  onProfile?: (screenName: string) => void
  isFocused?: boolean
  time?: string
}): React.ReactNode {
  const colors = useTwitterTheme()
  return (
    <Box flexDirection="row" flexShrink={1}>
      <Box
        flexShrink={1}
        onClick={onProfile ? event => {
          event.stopImmediatePropagation()
          onProfile(author.screenName)
        } : undefined}
      >
        <Text wrap="truncate-end">
          <Text bold color={isFocused ? colors.blue : undefined}>{author.name}</Text>
          {author.verified && <Text color={colors.blue}>{' ✓'}</Text>}
          <Text color={colors.dim}>{author.name ? ' ' : ''}@{author.screenName}</Text>
        </Text>
      </Box>
      {time && <Box flexShrink={0}><Text color={colors.dim}> · {time}</Text></Box>}
    </Box>
  )
}
