import { useCallback } from 'react'
import { Box, Text } from '@anthropic/ink'
import { userPosts, userProfile, whoami } from '../services/twitterCli.js'
import type { UserResponse } from '../types/tweet.js'
import { TweetList } from '../components/TweetList.js'
import { LoadingLine } from '../components/Spinner.js'
import { useListData } from '../state/listCache.js'
import { useTwitterTheme } from '../theme/twitterTheme.js'
import { compactNumber } from '../utils/time.js'

type User = UserResponse['data']['user']

function UserHeader({ user }: { user: User }): React.ReactNode {
  const colors = useTwitterTheme()
  return (
    <Box flexDirection="column" paddingX={2} paddingTop={1}>
      <Box flexDirection="row" gap={1}>
        <Text bold>{user.name}</Text>
        {user.verified && <Text color={colors.blue}>✓</Text>}
        <Text color={colors.dim}>@{user.screenName}</Text>
      </Box>
      {user.bio ? (
        <Box marginTop={0}>
          <Text>{user.bio}</Text>
        </Box>
      ) : null}
      <Box marginTop={0} flexDirection="row" gap={2}>
        {user.location ? <Text color={colors.dim}>📍 {user.location}</Text> : null}
        {user.url ? <Text color={colors.dim}>🔗 {user.url}</Text> : null}
      </Box>
      <Box marginTop={0} flexDirection="row" gap={3}>
        <Text>
          <Text bold>{compactNumber(user.following ?? 0)}</Text>
          <Text color={colors.dim}> Following</Text>
        </Text>
        <Text>
          <Text bold>{compactNumber(user.followers ?? 0)}</Text>
          <Text color={colors.dim}> Followers</Text>
        </Text>
        {user.tweets !== undefined && (
          <Text>
            <Text bold>{compactNumber(user.tweets)}</Text>
            <Text color={colors.dim}> Tweets</Text>
          </Text>
        )}
      </Box>
    </Box>
  )
}

export function UserProfileScreen({ handle }: { handle?: string }): React.ReactNode {
  const colors = useTwitterTheme()
  const listKey = `user-posts:${handle?.toLowerCase() ?? ''}`
  const fetchProfile = useCallback(async () => {
    const user = await (handle ? userProfile(handle) : whoami())
    const { tweets } = await userPosts(user.screenName, { max: 30 })
    return { user, tweets }
  }, [handle])
  const { entry, loading, error, refresh } = useListData(listKey, fetchProfile)
  const tweets = entry?.tweets ?? []

  return (
    <Box flexDirection="column" flexGrow={1}>
      {entry?.user && <UserHeader user={entry.user} />}
      <Box paddingX={2} paddingY={1} flexDirection="row" gap={1}>
        <Text color={colors.dim}>Latest tweets · {tweets.length}</Text>
        {loading && tweets.length > 0 && <LoadingLine label="refreshing" />}
      </Box>
      <TweetList
        listKey={listKey}
        tweets={tweets}
        loading={loading && !tweets.length}
        error={error}
        emptyMessage="No tweets yet."
        onRefresh={refresh}
      />
    </Box>
  )
}
