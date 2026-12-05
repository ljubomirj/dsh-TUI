/**
 * Terminal-tab title contract: the pane label (`DSH_TUI_TITLE_PREFIX`, else the
 * inherited `XUSER`) leads the title the TUI sends, sanitized so a stray
 * newline or an oversized value cannot break the tab.
 *
 * Run: node --import tsx/esm scripts/verify-terminal-title.ts
 */
import assert from 'node:assert/strict'
import { terminalTitlePrefix } from '../src/ink/hooks/use-terminal-title.js'
import { OSC, osc } from '../src/ink/termio/osc.js'

// No tag configured: the title stays exactly as the renderer composed it.
assert.equal(terminalTitlePrefix({}), '')

// XUSER is the zero-config path: LJ sets it per pane to identify a terminal.
assert.equal(terminalTitlePrefix({ XUSER: '5_d' }), '5_d')

// An explicit prefix wins, so a box can label panes differently from XUSER.
assert.equal(terminalTitlePrefix({ XUSER: '5_d', DSH_TUI_TITLE_PREFIX: 'gigul2' }), 'gigul2')

// Whitespace collapses and the ends trim: a newline must not split the title.
assert.equal(terminalTitlePrefix({ XUSER: '  5_d\n\tpane  ' }), '5_d pane')

// ANSI escapes are stripped before the value reaches the title.
assert.equal(terminalTitlePrefix({ XUSER: '\u001b[31m5_d\u001b[0m' }), '5_d')

// Oversized values are capped so the session title keeps the tab.
assert.equal(terminalTitlePrefix({ XUSER: 'x'.repeat(40) }).length, 32)

// The emitted sequence is OSC 0 (title + icon) and carries the label first.
const title = `${terminalTitlePrefix({ XUSER: '5_d' })} ✦ 🐋 Set effort level to xhigh`
const sequence = osc(OSC.SET_TITLE_AND_ICON, title)
assert.ok(sequence.startsWith('\u001b]0;'), 'titles use OSC 0')
assert.ok(sequence.includes(']0;5_d ✦ 🐋 Set effort level to xhigh'), `label leads the title: ${JSON.stringify(sequence)}`)

// Control characters inside the tag cannot escape the OSC payload.
const smuggled = osc(OSC.SET_TITLE_AND_ICON, `${terminalTitlePrefix({ XUSER: '5_d\u0007\u001b]2;evil' })} title`)
assert.ok(!smuggled.includes('\u0007\u001b'), 'terminator smuggling is stripped')
assert.ok(smuggled.startsWith('\u001b]0;5_d'))

console.log('verify-terminal-title: ok')
