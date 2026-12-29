import { expect, test } from 'bun:test'
import { themeFromColorFgBg, themeFromOscColor } from '../systemTheme.js'

test('recognizes light and dark OSC 11 colors and ignores invalid replies', () => {
  expect(themeFromOscColor('rgb:eeee/f1f1/f6f6')).toBe('light')
  expect(themeFromOscColor('#162d41')).toBe('dark')
  expect(themeFromOscColor('?')).toBeUndefined()
})

test('uses the final COLORFGBG field for ANSI backgrounds, the color cube and grayscale', () => {
  for (const index of [7, 15, 231, 244, 255]) {
    expect(themeFromColorFgBg(`0;default;${index}`)).toBe('light')
  }
  for (const index of [0, 8, 16, 232, 243]) {
    expect(themeFromColorFgBg(`15;${index}`)).toBe('dark')
  }
  expect(themeFromColorFgBg(undefined)).toBeUndefined()
  expect(themeFromColorFgBg('0;default')).toBeUndefined()
})
