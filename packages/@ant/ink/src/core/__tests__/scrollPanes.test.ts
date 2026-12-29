import { expect, test } from 'bun:test'
import { appendChildNode, createNode, createTextNode, markDirty, type DOMElement } from '../dom.js'
import { emptyFrame } from '../frame.js'
import { hitTest } from '../hit-test.js'
import createRenderer from '../renderer.js'
import { cellAt, CharPool, HyperlinkPool, StylePool } from '../screen.js'
import applyStyles, { type Styles } from '../styles.js'

function box(parent: DOMElement, style: Styles) {
  const node = createNode('ink-box')
  node.style = style
  applyStyles(node.yogaNode!, style)
  appendChildNode(parent, node)
  return node
}

test.each([1, 2])('scrolling with %i pane(s) keeps text and hit targets aligned', paneCount => {
  const root = createNode('ink-root')
  const row = box(root, { width: 12, height: 3, flexDirection: 'row' })
  const width = 12 / paneCount
  const panes = ['A', 'B'].slice(0, paneCount).map(label => {
    const pane = box(row, { width, height: 3, flexDirection: 'column', overflow: 'scroll' })
    const content = box(pane, { flexShrink: 0, flexDirection: 'column' })
    const rows = Array.from({ length: 6 }, (_, i) => {
      const text = createNode('ink-text')
      text.childNodes.push(createTextNode(label + i))
      appendChildNode(content, text)
      return text
    })
    return { pane, rows }
  })
  root.yogaNode!.calculateLayout(12)
  const styles = new StylePool()
  const render = createRenderer(root, styles)
  const chars = new CharPool()
  const links = new HyperlinkPool()
  let front = emptyFrame(3, 12, styles, chars, links)
  for (const [left, right] of [
    [0, 0],
    [0, 1],
    [1, 1],
    [0, 2],
  ]) {
    const offsets = [left, right]
    for (const [i, { pane }] of panes.entries()) {
      if (pane.scrollTop !== offsets[i]) {
        pane.scrollTop = offsets[i]
        markDirty(pane)
      }
    }
    front = render({
      frontFrame: front,
      backFrame: emptyFrame(3, 12, styles, chars, links),
      terminalWidth: 12,
      terminalRows: 3,
      altScreen: true,
      isTTY: true,
      prevFrameContaminated: false,
    })
    for (const [i, { rows }] of panes.entries()) {
      for (let y = 0; y < 3; y++) {
        expect(cellAt(front.screen, width * i + 1, y)?.char).toBe(String(offsets[i]! + y))
        expect(hitTest(root, width * i, y) === rows[offsets[i]! + y]).toBe(true)
      }
    }
    if (paneCount > 1) expect(front.scrollHint).toBeNull()
    else if (left === 1) expect(front.scrollHint).toEqual({ top: 0, bottom: 2, delta: 1 })
  }
  root.yogaNode!.freeRecursive()
})
