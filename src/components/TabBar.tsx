import type React from 'react'
import { Box, Text, useTerminalSize } from '@anthropic/ink'
import { useListEntry } from '../state/listCache.js'
import { currentScreen, setActiveTab, useStore, type TabName } from '../state/store.js'
import { useTwitterTheme } from '../theme/twitterTheme.js'

const TABS: ReadonlyArray<{ id: TabName; label: string; hint: string }> = [
  { id: 'feed', label: 'Feed', hint: '1' },
  { id: 'search', label: 'Search', hint: '2' },
  { id: 'bookmarks', label: 'Bookmarks', hint: '3' },
  { id: 'profile', label: 'Profile', hint: '4' },
]

/**
 * Top bar. Each tab is clickable (ink-box onClick) and bound to 1/2/3/4.
 * Active tab gets a bold blue accent; inactive dim.
 */
export function TabBar(): React.ReactNode {
  const colors = useTwitterTheme()
  const activeTab = useStore(s => s.activeTab)
  const screen = useStore(currentScreen)
  const entry = useListEntry(screen.kind === 'feed' || screen.kind === 'bookmarks' ? screen.kind : null)
  const { columns } = useTerminalSize()
  const compact = columns < 56

  return (
    <Box
      flexShrink={0}
      flexDirection="row"
      paddingX={1}
      paddingY={0}
      borderStyle="single"
      borderColor={colors.divider}
      borderTop={false}
      borderLeft={false}
      borderRight={false}
    >
      <Text color={colors.blue} bold>
        𝕏{' '}
      </Text>
      {TABS.map((tab, i) => {
        const active = tab.id === activeTab
        return (
          <Box key={tab.id} marginRight={compact ? 1 : 2}>
            <Box onClick={screen.kind === 'compose' ? undefined : () => setActiveTab(tab.id)}>
              <Text color={active ? colors.blue : colors.dim} bold={active}>
                {active ? '● ' : compact ? '' : '  '}
                {tab.hint}{!compact || active ? ` ${tab.label}` : ''}
              </Text>
            </Box>
            {!compact && i < TABS.length - 1 && <Text color={colors.divider}> </Text>}
          </Box>
        )
      })}
      {entry && columns >= 72 && (
        <Box flexGrow={1} justifyContent="flex-end">
          <Text color={colors.dim}>{entry.pending ? 'Loading…' : `${entry.tweets.length} tweets`}</Text>
        </Box>
      )}
    </Box>
  )
}
