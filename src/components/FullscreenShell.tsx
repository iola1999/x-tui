import type React from 'react'
import { AlternateScreen, Box, useKeybinding, useKeybindings } from '@anthropic/ink'
import { BootGate } from './BootGate.js'
import { BootProbe } from './BootProbe.js'
import { ErrorBoundary } from './ErrorBoundary.js'
import { SelectionCopyManager } from './SelectionCopyManager.js'
import { TabBar } from './TabBar.js'
import { StatusBar } from './StatusBar.js'
import { TimelineScreen } from '../screens/TimelineScreen.js'
import { SearchScreen } from '../screens/SearchScreen.js'
import { UserProfileScreen } from '../screens/UserProfileScreen.js'
import { TweetDetailScreen } from '../screens/TweetDetailScreen.js'
import { ComposeScreen } from '../screens/ComposeScreen.js'
import { ImageViewerScreen } from '../screens/ImageViewerScreen.js'
import { HelpOverlay } from '../screens/HelpOverlay.js'
import { currentScreen, pop, push, setActiveTab, useStore } from '../state/store.js'
import { isMouseTrackingEnabled } from '../utils/fullscreen.js'

function ScreenRouter(): React.ReactNode {
  const screen = useStore(currentScreen)
  switch (screen.kind) {
    case 'feed':
      return <TimelineScreen key="feed" source="feed" />
    case 'search':
      return <SearchScreen />
    case 'bookmarks':
      return <TimelineScreen key="bookmarks" source="bookmarks" />
    case 'profile':
      return <UserProfileScreen handle={screen.handle} />
    case 'tweet':
      return <TweetDetailScreen id={screen.id} />
    case 'compose':
      return <ComposeScreen mode={screen.mode} />
    case 'imageViewer':
      return <ImageViewerScreen urls={screen.urls} index={screen.index} tweetId={screen.tweetId} />
    case 'help':
      return <HelpOverlay />
  }
}

/**
 * Root layout used inside AlternateScreen. Column:
 *   1. TabBar (top, fixed)
 *   2. Active screen (grows; each screen owns its own ScrollBox if it needs one)
 *   3. StatusBar (bottom, fixed)
 */
export function FullscreenShell({ onExit }: { onExit: () => void }): React.ReactNode {
  const screen = useStore(currentScreen)
  const inputting = useStore(s => s.search.inputting)
  const typing = screen.kind === 'compose' || (screen.kind === 'search' && inputting)
  const screenKey = screen.kind === 'tweet' ? screen.id : screen.kind === 'profile' ? screen.handle : ''
  useKeybinding('app:interrupt', onExit)
  useKeybindings({
    'app:quit': () => {
      if (screen.kind === 'imageViewer') pop()
      else onExit()
    },
    'app:help': () => {
      if (screen.kind === 'help') pop()
      else push({ kind: 'help' })
    },
    'app:compose': () => push({ kind: 'compose', mode: { kind: 'new' } }),
    'app:tabFeed': () => setActiveTab('feed'),
    'app:tabSearch': () => setActiveTab('search'),
    'app:tabBookmarks': () => setActiveTab('bookmarks'),
    'app:tabProfile': () => setActiveTab('profile'),
    'app:back': () => { pop() },
  }, { isActive: !typing })

  return (
    <AlternateScreen mouseTracking={isMouseTrackingEnabled()}>
      <Box flexDirection="column" width="100%" height="100%">
        <BootProbe />
        <SelectionCopyManager />
        <TabBar />
        <Box flexGrow={1} flexDirection="column" overflow="hidden">
          <BootGate>
            <ErrorBoundary key={screen.kind + screenKey}>
              <ScreenRouter />
            </ErrorBoundary>
          </BootGate>
        </Box>
        <StatusBar />
      </Box>
    </AlternateScreen>
  )
}
