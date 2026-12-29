import { useTheme } from '@anthropic/ink'

const light = {
  selectedBackground: 'rgb(222,235,247)',
  selectedText: 'rgb(38,54,73)',
  blue: 'rgb(0,104,172)',
  dim: 'rgb(81,100,123)',
  divider: 'rgb(201,212,224)',
} as const

const dark = {
  selectedBackground: 'rgb(22,45,65)',
  selectedText: 'rgb(227,237,248)',
  blue: 'rgb(62,160,226)',
  dim: 'rgb(144,157,173)',
  divider: 'rgb(51,65,79)',
} as const

export function useTwitterTheme() {
  const [theme] = useTheme()
  return theme.startsWith('light') ? light : dark
}
