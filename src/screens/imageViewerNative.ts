import type { DOMElement } from '@anthropic/ink'
import { appendFileSync } from 'node:fs'
import sharp from 'sharp'
import { encodeITerm2 } from '../utils/imageEncoders/iterm2.js'
import { deleteKittyPlacementAtCell, encodeKitty } from '../utils/imageEncoders/kitty.js'
import type { ImageProtocol } from '../utils/terminalCaps.js'

export type NativeImageProtocol = Extract<ImageProtocol, 'iterm2' | 'kitty'>
const CELL_ASPECT = 2
const NATIVE_IMAGE_DEBUG_LOG = '/tmp/x-tui-native-images.log'

type NativeImageDebugValue = boolean | number | string | undefined

export function resolveNativeImageProtocol(
  protocol: ImageProtocol,
): NativeImageProtocol | null {
  return protocol === 'iterm2' || protocol === 'kitty' ? protocol : null
}

export async function buildNativeImageSequence(
  protocol: NativeImageProtocol,
  imageBytes: Uint8Array,
  opts: { widthCells: number; heightCells: number; name?: string; thumbnail?: boolean },
): Promise<string> {
  debugNativeImage('encode-sequence', {
    protocol,
    widthCells: opts.widthCells,
    heightCells: opts.heightCells,
    name: opts.name,
    bytes: imageBytes.byteLength,
  })

  // The same thumbnail may move on every scroll frame. Keep the original for the viewer.
  if (opts.thumbnail || protocol === 'kitty') {
    const image = sharp(imageBytes, { failOn: 'none' })
    if (opts.thumbnail) {
      image.resize(opts.widthCells * 16, opts.heightCells * 32, {
        fit: 'inside',
        withoutEnlargement: true,
      })
    }
    // A moved thumbnail is retransmitted in full by the terminal protocol.
    const bytes = await image.png(opts.thumbnail ? { palette: true, quality: 85, effort: 2 } : {}).toBuffer()
    if (protocol === 'kitty') return encodeKitty(bytes, opts)
    return encodeITerm2(bytes, opts)
  }
  return encodeITerm2(imageBytes, opts)
}

export function buildNativeImageClearSequence(
  protocol: NativeImageProtocol,
  opts: { row: number; col: number; widthCells: number; heightCells: number },
): string {
  if (protocol === 'kitty') {
    return deleteKittyPlacementAtCell({ row: opts.row, col: opts.col })
  }

  const width = Math.max(1, opts.widthCells)
  const height = Math.max(1, opts.heightCells)
  const blankLine = ' '.repeat(width)
  const parts = ['\x1b7']

  for (let offset = 0; offset < height; offset += 1) {
    parts.push(`\x1b[${opts.row + offset};${opts.col}H${blankLine}`)
  }

  parts.push('\x1b8')
  return parts.join('')
}

function nativeImageDebugEnabled(): boolean {
  const value = process.env.X_TUI_DEBUG_NATIVE_IMAGES?.toLowerCase()
  return value === '1' || value === 'true' || value === 'yes' || value === 'on'
}

export function debugNativeImage(
  event: string,
  details: Record<string, NativeImageDebugValue>,
): void {
  if (!nativeImageDebugEnabled()) return

  const line = JSON.stringify({
    ts: new Date().toISOString(),
    event,
    ...details,
  })

  try {
    appendFileSync(NATIVE_IMAGE_DEBUG_LOG, `${line}\n`)
  } catch {
    // Debug logging must never break rendering.
  }
}

export function fitImageCellsIntoBox(opts: {
  maxCols: number
  maxRows: number
  imageWidth: number
  imageHeight: number
}): {
  widthCells: number
  heightCells: number
} {
  const maxCols = Math.max(1, opts.maxCols)
  const maxRows = Math.max(1, opts.maxRows)
  const imageWidth = Math.max(1, opts.imageWidth)
  const imageHeight = Math.max(1, opts.imageHeight)
  const imageAspect = imageWidth / imageHeight
  const boxAspect = maxCols / (maxRows * CELL_ASPECT)

  let widthCells: number
  let heightCells: number

  if (imageAspect >= boxAspect) {
    widthCells = maxCols
    heightCells = Math.max(1, Math.round(widthCells / imageAspect / CELL_ASPECT))
  } else {
    heightCells = maxRows
    widthCells = Math.max(1, Math.round(heightCells * imageAspect * CELL_ASPECT))
  }

  return {
    widthCells: Math.min(maxCols, widthCells),
    heightCells: Math.min(maxRows, heightCells),
  }
}

export function measureNativeImagePlacement(
  el: DOMElement,
  terminalRows: number,
  terminalColumns = Infinity,
): { row: number; col: number; height: number; visible: boolean } {
  let top = el.yogaNode?.getComputedTop() ?? 0
  let left = el.yogaNode?.getComputedLeft() ?? 0
  const height = el.yogaNode?.getComputedHeight() ?? 0
  const width = el.yogaNode?.getComputedWidth() ?? 0
  let visible = !el.isHidden && height > 0 && width > 0
  for (let parent = el.parentNode; parent; parent = parent.parentNode) {
    top -= parent.renderedScrollTop ?? parent.scrollTop ?? 0
    const yoga = parent.yogaNode
    if (parent.isHidden) visible = false
    if (!yoga) continue
    // Terminal image protocols bypass Ink's clipping. Check each ancestor in its own coordinates.
    const overflowY = parent.style?.overflowY ?? parent.style?.overflow
    const overflowX = parent.style?.overflowX ?? parent.style?.overflow
    if (overflowY === 'scroll' || overflowY === 'hidden') {
      if (top < 0 || top + height > yoga.getComputedHeight()) visible = false
    }
    if (overflowX === 'scroll' || overflowX === 'hidden') {
      if (left < 0 || left + width > yoga.getComputedWidth()) visible = false
    }
    top += yoga.getComputedTop()
    left += yoga.getComputedLeft()
  }
  return {
    row: top + 1,
    col: left + 1,
    height,
    visible: visible && top >= 0 && top + height <= terminalRows && left >= 0 && left + width <= terminalColumns,
  }
}
