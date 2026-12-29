import type React from 'react'
import { Box, Text } from '@anthropic/ink'
import { type BootError, useStore } from '../state/store.js'
import { useTwitterTheme } from '../theme/twitterTheme.js'

/**
 * Content for each BootError kind. Exported so tests can pin the shape
 * without mounting Ink.
 */
export function bootErrorContent(err: BootError): {
  icon: string
  title: string
  body: string[]
  /** Secondary hint line (Ctrl+R etc.). */
  retryHint: string
} {
  switch (err.kind) {
    case 'cliMissing':
      return {
        icon: '🔎',
        title: 'Required command not found',
        body: [
          err.message,
          'For npm or npx, install uv and add it to PATH.',
          '  https://docs.astral.sh/uv/getting-started/installation/',
          'From source, run uv sync --directory vendor/twitter-cli --locked.',
          'If X_TUI_TWITTER_CMD is set, check the executable path.',
        ],
        retryHint: 'Press Ctrl+R to re-check after installing.',
      }
    case 'notLoggedIn':
      return {
        icon: '🔒',
        title: 'Not signed in',
        body: ['Sign in to x.com in a supported browser.'],
        retryHint: 'Press Ctrl+R to check your session.',
      }
    case 'other':
      return {
        icon: '⚠',
        title: 'twitter CLI request failed',
        body: [err.message || 'Unknown error.', '', 'Check your network, then retry.'],
        retryHint: 'Press Ctrl+R to retry.',
      }
  }
}

/**
 * Wraps the active screen. When the boot probe (or any screen) sets a
 * bootError, we replace the screen body with a friendly onboarding panel
 * tailored to the kind (cliMissing / notLoggedIn / other). The shell's
 * global keybindings still work, so the user can switch tabs or quit.
 */
export function BootGate({ children }: { children: React.ReactNode }): React.ReactNode {
  const colors = useTwitterTheme()
  const err = useStore(s => s.bootError)
  if (!err) return <>{children}</>
  const { icon, title, body, retryHint } = bootErrorContent(err)
  return (
    <Box flexDirection="column" alignItems="center" justifyContent="center" flexGrow={1} padding={2}>
      <Text color={colors.blue} bold>
        {icon} {title}
      </Text>
      <Box marginTop={1} flexDirection="column" alignItems="flex-start">
        {body.map((line, i) => (
          <Text key={i} color={line.startsWith('  ') ? colors.blue : undefined}>
            {line || ' '}
          </Text>
        ))}
      </Box>
      <Box marginTop={1}>
        <Text color={colors.dim}>{retryHint}</Text>
      </Box>
    </Box>
  )
}
