import type React from 'react'
import { Box } from '@anthropic/ink'
import type { Media } from '../types/tweet.js'
import { ImageBox } from './NativeImageBox.js'

const MAX_THUMBS = 4
const THUMB_MAX_WIDTH = 16

export function MediaThumbs({
  media,
  availableWidth,
  onOpen,
}: {
  media: Media[]
  availableWidth: number
  onOpen?: (photoIndex: number) => void
}): React.ReactNode {
  const photos = media.filter(m => m.type === 'photo').slice(0, MAX_THUMBS)
  if (!photos.length) return null
  const available = availableWidth - (photos.length - 1)
  const width = Math.max(1, Math.min(THUMB_MAX_WIDTH, Math.floor(available / photos.length)))
  const height = Math.ceil(width / 2)

  return (
    <Box flexDirection="row" gap={1} marginTop={1}>
      {photos.map((photo, i) => (
        <Box
          key={`${photo.url}:${i}`}
          width={width}
          height={height}
          flexShrink={0}
          justifyContent="center"
          alignItems="center"
          flexDirection="column"
          onClick={onOpen ? event => {
            event.stopImmediatePropagation()
            onOpen(i)
          } : undefined}
        >
          <ImageBox key={width} thumbnail url={photo.url} maxCols={width} maxRows={height} />
        </Box>
      ))}
    </Box>
  )
}
