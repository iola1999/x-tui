// At 128 columns the index has 43 cells and the reader has 80 text cells.
export const SPLIT_COLUMNS = 128

export function restoreOffset(offset: number, height: number, viewport: number) {
  // Negative offsets keep preceding entries in view. Positive offsets let a long post start mid-page.
  if (offset >= height - 1) return 0
  return Math.max(Math.min(0, height - viewport), offset)
}

export function timelineLayout(columns: number, detail = false) {
  const split = !detail && columns >= SPLIT_COLUMNS
  const listWidth = split ? Math.floor(columns * 0.34) : Math.min(columns, 100)
  const readerWidth = split ? Math.min(100, columns - listWidth - 1) : listWidth
  return { split, listWidth, readerWidth }
}
