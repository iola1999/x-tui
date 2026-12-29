import { parseOscColor } from '../core/termio/osc.js'

export type SystemTheme = 'dark' | 'light'

let cachedSystemTheme: SystemTheme | undefined

function themeFromRgb(r: number, g: number, b: number): SystemTheme {
  return 0.299 * r + 0.587 * g + 0.114 * b >= 128 ? 'light' : 'dark'
}

export function themeFromOscColor(spec: string): SystemTheme | undefined {
  const color = parseOscColor(spec)
  if (color?.type === 'rgb') return themeFromRgb(color.r, color.g, color.b)
}

export function themeFromColorFgBg(value: string | undefined): SystemTheme | undefined {
  if (!value?.includes(';')) return
  const background = value.split(';').at(-1)?.trim()
  if (!background || !/^\d+$/.test(background)) return
  const index = Number(background)
  if (index > 255) return
  // The base palette ends with white (7), then bright black (8).
  if (index < 16) return index === 7 || index > 8 ? 'light' : 'dark'
  // The xterm grayscale ramp runs from 8 to 238 in steps of 10.
  if (index >= 232) return index >= 244 ? 'light' : 'dark'
  const cube = index - 16
  const levels = [0, 95, 135, 175, 215, 255]
  return themeFromRgb(levels[Math.floor(cube / 36)]!, levels[Math.floor(cube / 6) % 6]!, levels[cube % 6]!)
}

export function getSystemThemeName(): SystemTheme {
  if (cachedSystemTheme === undefined) {
    cachedSystemTheme = themeFromColorFgBg(process.env.COLORFGBG) ?? 'dark'
  }
  return cachedSystemTheme
}

export function setCachedSystemTheme(theme: SystemTheme): void {
  cachedSystemTheme = theme
}
