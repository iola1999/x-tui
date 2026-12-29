import React from 'react'
import { Box, Text, useKeybinding } from '@anthropic/ink'
import { useTwitterTheme } from '../theme/twitterTheme.js'

function RenderError({ error, retry }: { error: Error; retry: () => void }): React.ReactNode {
  const colors = useTwitterTheme()
  useKeybinding('app:refresh', retry)
  return (
    <Box flexDirection="column" padding={2} gap={1}>
      <Text color="error" bold>Could not display this screen.</Text>
      <Text color={colors.dim}>{error.message}</Text>
      <Text color={colors.blue}>Press Esc to go back, Ctrl+R to reload.</Text>
    </Box>
  )
}

type State = { error: Error | null }

export class ErrorBoundary extends React.Component<{ children: React.ReactNode }, State> {
  state: State = { error: null }

  static getDerivedStateFromError(error: Error): State {
    return { error }
  }

  componentDidCatch(error: Error, info: React.ErrorInfo): void {
    console.error('[x-tui] render error:', error, info.componentStack)
  }

  render(): React.ReactNode {
    if (!this.state.error) return this.props.children
    return <RenderError error={this.state.error} retry={() => this.setState({ error: null })} />
  }
}
