import { expect, test } from 'bun:test'
import { INITIAL_STATE, parseMultipleKeypresses } from '../parse-keypress.js'

test('keeps the column on each wheel event in a batched terminal read', () => {
  const esc = String.fromCharCode(27)
  const [events] = parseMultipleKeypresses(INITIAL_STATE, esc + '[<65;12;7M' + esc + '[<64;97;8M')
  expect(events.map(e => e.kind === 'key' && [e.name, e.wheelColumn])).toEqual([
    ['wheeldown', 12], ['wheelup', 97],
  ])
})
