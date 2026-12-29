import { expect, test } from 'bun:test'
import { restoreOffset, timelineLayout } from '../timelineLayout.js'

test('the reader splits at 128 columns and retains a single column for explicit detail', () => {
  expect(timelineLayout(127).split).toBe(false)
  expect(timelineLayout(128)).toEqual({ split: true, listWidth: 43, readerWidth: 84 })
  expect(timelineLayout(200).readerWidth).toBe(100)
  expect(timelineLayout(160, true).split).toBe(false)
  expect(timelineLayout(42).listWidth).toBe(42)
})

test('a shorter pane keeps the selected summary visible without resetting a long post', () => {
  expect(restoreOffset(-20, 5, 11)).toBe(-6)
  expect(restoreOffset(-3, 5, 11)).toBe(-3)
  expect(restoreOffset(17, 35, 11)).toBe(17)
  expect(restoreOffset(17, 9, 11)).toBe(0)
})
