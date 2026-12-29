import { expect, test } from 'bun:test'
import { applyFrameOverlays, registerFrameOverlay, type DOMElement } from '../dom.js'
import type { Diff } from '../frame.js'

test('clears moved and removed images before writing text and drawing replacements', () => {
  const root = { nodeName: 'ink-root' } as DOMElement
  function draw() {
    const patches: Diff = [{ type: 'stdout', content: 'text' }]
    applyFrameOverlays(root, patches, 80, 24)
    return patches.map(p => p.type === 'stdout' ? p.content : '').join('')
  }
  let image = { clear: '-A', draw: '+A' }
  const remove = registerFrameOverlay(root, () => image)
  expect(draw()).toBe('text+A')
  expect(draw()).toBe('text')
  image = { clear: '-B', draw: '+B' }
  expect(draw()).toBe('-Atext+B')
  remove()
  expect(draw()).toBe('-Btext')
  expect(draw()).toBe('text')
})
