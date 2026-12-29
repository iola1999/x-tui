import { useCallback } from 'react'
import { Box, Text, useInput } from '@anthropic/ink'
import { search as runSearch } from '../services/twitterCli.js'
import { TweetList } from '../components/TweetList.js'
import { LoadingLine } from '../components/Spinner.js'
import { useListData } from '../state/listCache.js'
import { getState, updateSearch, useStore } from '../state/store.js'
import { useTwitterTheme } from '../theme/twitterTheme.js'

export function SearchScreen(): React.ReactNode {
  const colors = useTwitterTheme()
  const { draft, query, inputting, tab, hasImages, hasLinks } = useStore(s => s.search)
  const listKey = !inputting && query ? `search:${JSON.stringify([query, tab, hasImages, hasLinks])}` : null
  const fetcher = useCallback(
    () => runSearch(query, { tab, max: 30, hasImages, hasLinks }),
    [query, tab, hasImages, hasLinks],
  )
  const { entry, loading, error, refresh } = useListData(listKey, fetcher, { ttl: 30_000 })
  const tweets = entry?.tweets ?? []

  useInput((input, key, event) => {
    // Several keystrokes can arrive in one read before React renders again.
    const search = getState().search
    if (search.inputting) {
      if (key.escape) {
        updateSearch({ draft: search.query, inputting: false })
      } else if (key.return) {
        const submitted = search.draft.trim()
        updateSearch({ draft: submitted, query: submitted, inputting: false })
      } else if (key.backspace || key.delete) {
        updateSearch({ draft: Array.from(search.draft).slice(0, -1).join('') })
      } else if (input && !key.ctrl && !key.meta) {
        updateSearch({ draft: search.draft + input })
      } else {
        return
      }
    } else if (key.ctrl || key.meta) {
      return
    } else if (input === '/') {
      updateSearch({ inputting: true })
    } else if (input === 'O') {
      updateSearch({ tab: search.tab === 'Latest' ? 'Top' : 'Latest' })
    } else if (input === 'I') {
      updateSearch({ hasImages: !search.hasImages })
    } else if (input === 'U') {
      updateSearch({ hasLinks: !search.hasLinks })
    } else {
      return
    }
    event.stopImmediatePropagation()
  })

  return (
    <Box flexDirection="column" flexGrow={1}>
      <Box paddingX={2} paddingTop={1} flexDirection="column">
        <Box flexDirection="row" gap={1}>
          <Text color={colors.blue} bold>
            {inputting ? '› ' : '/ '}
          </Text>
          <Text>{draft || (inputting ? '…type a query, Enter to search' : '(no query)')}</Text>
          {inputting && <Text color={colors.blue}>▍</Text>}
        </Box>
        <Box flexDirection="row" gap={2} marginTop={1}>
          <Text color={tab === 'Latest' ? colors.blue : colors.dim}>[O] {tab}</Text>
          <Text color={hasImages ? colors.blue : colors.dim}>[I] images{hasImages ? ' ✓' : ''}</Text>
          <Text color={hasLinks ? colors.blue : colors.dim}>[U] links{hasLinks ? ' ✓' : ''}</Text>
          <Text color={colors.dim}>· Enter to search · Esc to cancel · / to edit</Text>
        </Box>
      </Box>
      <Box paddingX={2} paddingY={1} flexDirection="row" gap={1}>
        {listKey ? (
          <>
            <Text color={colors.dim}>{tweets.length} results</Text>
            {loading && tweets.length > 0 && <LoadingLine label="searching" />}
          </>
        ) : (
          <Text color={colors.dim}>{inputting ? 'Type a query then Enter.' : 'Press / to search.'}</Text>
        )}
      </Box>
      {listKey && (
        <TweetList
          key={listKey}
          listKey={listKey}
          tweets={tweets}
          loading={loading && !tweets.length}
          error={error}
          emptyMessage={`No tweets match "${query}".`}
          onRefresh={refresh}
        />
      )}
    </Box>
  )
}
