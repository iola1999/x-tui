import React from 'react'
import { Box, ScrollBox, Text, useInput, type ScrollBoxHandle } from '@anthropic/ink'
import { BINDING_HELP } from '../keybindings/bindings.js'
import { useTwitterTheme } from '../theme/twitterTheme.js'

export function HelpOverlay(): React.ReactNode {
  const colors = useTwitterTheme()
  const scroll = React.useRef<ScrollBoxHandle>(null)
  useInput((input, key) => {
    const box = scroll.current
    if (!box) return
    if (key.wheelDown || key.downArrow || input === 'j') box.scrollBy(1)
    if (key.wheelUp || key.upArrow || input === 'k') box.scrollBy(-1)
    if (key.pageDown || input === ' ') box.scrollBy(box.getViewportHeight() - 1)
    if (key.pageUp) box.scrollBy(1 - box.getViewportHeight())
  })
  return (
    <ScrollBox ref={scroll} flexDirection="column" flexGrow={1}>
    <Box flexDirection="column" padding={2}>
      <Text bold color={colors.blue}>
        Keyboard reference
      </Text>
      <Box marginTop={1} flexDirection="column" gap={1}>
        {BINDING_HELP.map(section => (
          <Box key={section.section} flexDirection="column">
            <Text bold>{section.section}</Text>
            <Box flexDirection="column" paddingLeft={2}>
              {section.rows.map(row => (
                <Box key={row.keys} flexDirection="row">
                  <Box width={28}>
                    <Text color={colors.blue}>{row.keys}</Text>
                  </Box>
                  <Text color={colors.dim}>{row.action}</Text>
                </Box>
              ))}
            </Box>
          </Box>
        ))}
      </Box>
      <Box marginTop={2}>
        <Text color={colors.dim}>Press Esc to close.</Text>
      </Box>
    </Box>
    </ScrollBox>
  )
}
