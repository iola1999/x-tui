import { type ReactNode, useLayoutEffect, useRef, useState } from 'react'
import {
  Box,
  type DOMElement,
  measureElement,
  Text,
  useInput,
  useKeybinding,
  useRegisterKeybindingContext,
  useTerminalSize,
} from '@anthropic/ink'
import { currentScreen, pop, updateCurrentImageViewerIndex } from '../state/store.js'
import { ImageBox } from '../components/NativeImageBox.js'
import { useTwitterTheme } from '../theme/twitterTheme.js'

type Props = {
  urls: string[]
  index: number
  tweetId?: string
}

function stepImage(delta: number) {
  const screen = currentScreen()
  if (screen.kind !== 'imageViewer' || !screen.urls.length) return
  const count = screen.urls.length
  updateCurrentImageViewerIndex((screen.index + delta % count + count) % count)
}

export function ImageViewerScreen({ urls, index, tweetId }: Props): ReactNode {
  const colors = useTwitterTheme()
  useRegisterKeybindingContext('ImageViewer', true)
  // Subscribe to resizes, but measure the space left after the title and bars wrap.
  useTerminalSize()
  const body = useRef<DOMElement | null>(null)
  const [bounds, setBounds] = useState({ width: 0, height: 0 })
  useLayoutEffect(() => {
    if (!body.current) return
    const next = measureElement(body.current)
    if (bounds.width !== next.width || bounds.height !== next.height) setBounds(next)
  })
  const maxCols = Math.max(1, bounds.width - 6)
  const maxRows = Math.max(1, bounds.height - 1)
  const url = urls[index]

  useInput((input, key, event) => {
    if (event.keypress.isPasted || key.ctrl || key.meta || input.length < 2) return
    if (/^(h+|l+)$/.test(input)) stepImage(input[0] === 'l' ? input.length : -input.length)
  })

  useKeybinding('image:close', () => { pop() }, { context: 'ImageViewer' })
  useKeybinding('image:prev', () => stepImage(-1), { context: 'ImageViewer' })
  useKeybinding('image:next', () => stepImage(1), { context: 'ImageViewer' })

  return (
    <Box flexDirection="column" width="100%" height="100%" padding={1}>
      <Box flexShrink={0} flexDirection="row" justifyContent="space-between">
        <Text color={colors.blue} bold>
          Image {index + 1} / {urls.length}
          {tweetId ? ` · tweet ${tweetId}` : ''}
        </Text>
        <Text color={colors.dim}>h/← prev · l/→ next · Esc close</Text>
      </Box>
      <Box ref={body} flexGrow={1} flexBasis={0} alignItems="center" justifyContent="center">
        {!url ? <Text color={colors.dim}>[unavailable]</Text> : bounds.width > 0 && bounds.height > 0 && (
          <ImageBox key={`${url}:${maxCols}:${maxRows}`} url={url} maxCols={maxCols} maxRows={maxRows} />
        )}
      </Box>
    </Box>
  )
}
