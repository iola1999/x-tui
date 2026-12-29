import { describe, expect, it } from 'bun:test'
import sharp from 'sharp'
import {
  buildNativeImageClearSequence,
  buildNativeImageSequence,
  fitImageCellsIntoBox,
  measureNativeImagePlacement,
  resolveNativeImageProtocol,
} from '../imageViewerNative.js'

describe('resolveNativeImageProtocol', () => {
  it('returns a native protocol only for terminals we can actually encode for', () => {
    expect(resolveNativeImageProtocol('iterm2')).toBe('iterm2')
    expect(resolveNativeImageProtocol('kitty')).toBe('kitty')
    expect(resolveNativeImageProtocol('halfblock')).toBeNull()
    expect(resolveNativeImageProtocol('sixel')).toBeNull()
  })
})

describe('fitImageCellsIntoBox', () => {
  it('preserves portrait aspect ratio inside a fixed thumbnail box', () => {
    expect(
      fitImageCellsIntoBox({
        maxCols: 16,
        maxRows: 8,
        imageWidth: 900,
        imageHeight: 1600,
      }),
    ).toEqual({
      widthCells: 9,
      heightCells: 8,
    })
  })

  it('preserves landscape aspect ratio inside a fixed thumbnail box', () => {
    expect(
      fitImageCellsIntoBox({
        maxCols: 16,
        maxRows: 8,
        imageWidth: 1600,
        imageHeight: 900,
      }),
    ).toEqual({
      widthCells: 16,
      heightCells: 5,
    })
  })
})

describe('measureNativeImagePlacement', () => {
  it('marks boxes below the viewport as not visible so they are not painted', () => {
    const leaf = {
      yogaNode: {
        getComputedTop: () => 30,
        getComputedLeft: () => 6,
        getComputedHeight: () => 8,
        getComputedWidth: () => 16,
      },
      parentNode: {
        yogaNode: {
          getComputedTop: () => 10,
          getComputedLeft: () => 2,
        },
        parentNode: undefined,
      },
    }

    expect(measureNativeImagePlacement(leaf as never, 24)).toEqual({
      row: 41,
      col: 9,
      height: 8,
      visible: false,
    })
  })

  it('marks boxes intersecting the viewport as visible after scrollTop is applied', () => {
    const leaf = {
      yogaNode: {
        getComputedTop: () => 20,
        getComputedLeft: () => 4,
        getComputedHeight: () => 8,
        getComputedWidth: () => 16,
      },
      parentNode: {
        yogaNode: {
          getComputedTop: () => 2,
          getComputedLeft: () => 1,
        },
        scrollTop: 10,
        parentNode: undefined,
      },
    }

    expect(measureNativeImagePlacement(leaf as never, 24)).toEqual({
      row: 13,
      col: 6,
      height: 8,
      visible: true,
    })
  })

  it('uses the rendered scroll offset when virtual scroll clamps the visual frame', () => {
    const leaf = {
      yogaNode: {
        getComputedTop: () => 20,
        getComputedLeft: () => 4,
        getComputedHeight: () => 8,
        getComputedWidth: () => 16,
      },
      parentNode: {
        yogaNode: {
          getComputedTop: () => 2,
          getComputedLeft: () => 1,
        },
        scrollTop: 100,
        renderedScrollTop: 10,
        parentNode: undefined,
      },
    }

    expect(measureNativeImagePlacement(leaf as never, 24)).toEqual({
      row: 13,
      col: 6,
      height: 8,
      visible: true,
    })
  })

  it('does not paint boxes that are only partially visible above the viewport', () => {
    const leaf = {
      yogaNode: {
        getComputedTop: () => 2,
        getComputedLeft: () => 4,
        getComputedHeight: () => 8,
        getComputedWidth: () => 16,
      },
      parentNode: {
        yogaNode: {
          getComputedTop: () => 1,
          getComputedLeft: () => 1,
        },
        scrollTop: 5,
        parentNode: undefined,
      },
    }

    expect(measureNativeImagePlacement(leaf as never, 24)).toEqual({
      row: -1,
      col: 6,
      height: 8,
      visible: false,
    })
  })

  it('does not paint boxes that are only partially visible below the viewport', () => {
    const leaf = {
      yogaNode: {
        getComputedTop: () => 20,
        getComputedLeft: () => 4,
        getComputedHeight: () => 8,
        getComputedWidth: () => 16,
      },
      parentNode: {
        yogaNode: {
          getComputedTop: () => 1,
          getComputedLeft: () => 1,
        },
        parentNode: undefined,
      },
    }

    expect(measureNativeImagePlacement(leaf as never, 24)).toEqual({
      row: 22,
      col: 6,
      height: 8,
      visible: false,
    })
  })
})

describe('buildNativeImageClearSequence', () => {
  it('falls back to blanking the previously painted cell rectangle for iTerm2', () => {
    expect(
      buildNativeImageClearSequence('iterm2', {
        row: 3,
        col: 5,
        widthCells: 4,
        heightCells: 2,
      }),
    ).toBe('\x1b7\x1b[3;5H    \x1b[4;5H    \x1b8')
  })

  it('uses kitty placement deletion when the terminal supports it', () => {
    expect(
      buildNativeImageClearSequence('kitty', {
        row: 3,
        col: 5,
        widthCells: 4,
        heightCells: 2,
      }),
    ).toBe('\x1b_Ga=d,d=P,x=5,y=3,q=2\x1b\\')
  })
})

it('clips images to the scroll area and terminal width', () => {
  const image = {
    yogaNode: {
      getComputedTop: () => 8,
      getComputedLeft: () => 2,
      getComputedWidth: () => 16,
      getComputedHeight: () => 8,
    },
    parentNode: {
      style: { overflowY: 'scroll' },
      yogaNode: {
        getComputedTop: () => 4,
        getComputedLeft: () => 0,
        getComputedHeight: () => 14,
      },
      renderedScrollTop: 1,
    },
  }
  expect(measureNativeImagePlacement(image as never, 24, 80).visible).toBe(false)
  image.parentNode.renderedScrollTop = 2
  expect(measureNativeImagePlacement(image as never, 24, 80).visible).toBe(true)
  expect(measureNativeImagePlacement(image as never, 24, 17).visible).toBe(false)
  image.parentNode.renderedScrollTop = 9
  expect(measureNativeImagePlacement(image as never, 24, 80).visible).toBe(false)
})

it('bounds the native thumbnail payload without shrinking the viewer source', async () => {
  const bytes = await sharp({
    create: { width: 1600, height: 1200, channels: 3, background: 'blue' },
  }).png().toBuffer()
  for (const thumbnail of [true, false]) {
    const result = await buildNativeImageSequence('iterm2', bytes, { widthCells: 16, heightCells: 6, thumbnail })
    const data = Buffer.from(result.slice(result.indexOf(':') + 1, -1), 'base64')
    const { width, height } = await sharp(data).metadata()
    expect([width, height]).toEqual(thumbnail ? [256, 192] : [1600, 1200])
  }
})
