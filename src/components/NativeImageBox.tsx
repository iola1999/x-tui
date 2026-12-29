import type React from 'react'
import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { Box, RawAnsi, Text, registerFrameOverlay, type DOMElement, type FrameOverlay } from '@anthropic/ink'
import sharp from 'sharp'
import { getMediaBuffer } from '../services/mediaCache.js'
import { getTerminalCaps } from '../utils/terminalCaps.js'
import { renderHalfblock } from '../utils/imageEncoders/halfblock.js'
import { useTwitterTheme } from '../theme/twitterTheme.js'
import { LoadingLine } from './Spinner.js'
import {
  buildNativeImageClearSequence,
  buildNativeImageSequence,
  debugNativeImage,
  fitImageCellsIntoBox,
  measureNativeImagePlacement,
  resolveNativeImageProtocol,
  type NativeImageProtocol,
} from '../screens/imageViewerNative.js'

type NativeImage = {
  protocol: NativeImageProtocol
  sequence: string
  widthCells: number
  heightCells: number
}

function NativeImageBox({ protocol, sequence, widthCells, heightCells, label }: NativeImage & {
  label: string
}): React.ReactNode {
  const ref = useRef<DOMElement | null>(null)
  useLayoutEffect(() => {
    const el = ref.current
    if (!el) return
    let last: (FrameOverlay & { row: number; col: number }) | null = null
    return registerFrameOverlay(el, (columns, rows) => {
      const { row, col, visible } = measureNativeImagePlacement(el, rows, columns)
      if (!visible) return null
      if (last?.row === row && last.col === col) return last
      debugNativeImage('draw', { label, protocol, row, col, widthCells, heightCells })
      last = {
        row,
        col,
        clear: buildNativeImageClearSequence(protocol, { row, col, widthCells, heightCells }),
        draw: `\x1b7\x1b[${row};${col}H${sequence}\x1b8`,
      }
      return last
    })
  }, [protocol, sequence, widthCells, heightCells, label])
  return <Box ref={ref} flexShrink={0} width={widthCells} height={heightCells} />
}

type ImageProps = {
  url: string
  maxCols: number
  maxRows: number
  thumbnail?: boolean
}

async function encodeImage({ url, maxCols, maxRows, thumbnail }: ImageProps, signal: AbortSignal) {
  const bytes = await getMediaBuffer(url)
  signal.throwIfAborted()
  const protocol = resolveNativeImageProtocol(getTerminalCaps().protocol)
  if (!protocol) return renderHalfblock(bytes, { cols: Math.min(maxCols, 160), maxRows })
  const { width, height } = await sharp(bytes, { failOn: 'none' }).metadata()
  signal.throwIfAborted()
  const cells = fitImageCellsIntoBox({ maxCols, maxRows, imageWidth: width, imageHeight: height })
  const sequence = await buildNativeImageSequence(protocol, bytes, {
    ...cells,
    thumbnail,
    name: url.split('/').pop(),
  })
  return { protocol, sequence, ...cells }
}

export function ImageBox({ url, maxCols, maxRows, thumbnail }: ImageProps): React.ReactNode {
  const colors = useTwitterTheme()
  const [image, setImage] = useState<Awaited<ReturnType<typeof encodeImage>> | Error | null>(null)
  useEffect(() => {
    const controller = new AbortController()
    const { signal } = controller
    encodeImage({ url, maxCols, maxRows, thumbnail }, signal).then(
      result => { if (!signal.aborted) setImage(result) },
      error => { if (!signal.aborted) setImage(error instanceof Error ? error : new Error(String(error))) },
    )
    return () => controller.abort()
  }, [url, maxCols, maxRows, thumbnail])

  if (!image) return thumbnail ? <Text color={colors.dim}>[loading…]</Text> : <LoadingLine label="Loading image" />
  if (image instanceof Error) {
    return thumbnail ? <Text color={colors.dim}>[unavailable]</Text> : <Text color="error">Error: {image.message}</Text>
  }
  if ('lines' in image) return <RawAnsi lines={image.lines} width={image.width} />
  return <NativeImageBox {...image} label={(thumbnail ? 'thumb:' : 'viewer:') + url} />
}
