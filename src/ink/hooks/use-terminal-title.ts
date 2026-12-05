import { useContext, useEffect, useSyncExternalStore } from 'react'
import stripAnsi from 'strip-ansi'
import { getJumpBackState, subscribeJumpBack, type JumpBackState } from '../jumpback-state.js'
import { OSC, osc } from '../termio/osc.js'
import { TerminalWriteContext } from '../useTerminalNotification.js'

/**
 * The pane-title suffix that names this pane to the jump-back helper, or ''
 * when the marker must not appear — disabled, not minted yet, or not Windows
 * (no other host can resolve it).
 * @param state - the published jump-back state.
 * @param platform - the host platform; injectable for verification.
 * @returns `' [dsh-tui:<16 hex>]'` when the marker belongs in the title.
 */
export function jumpBackTitleSuffix(
  state: JumpBackState,
  platform: NodeJS.Platform = process.platform,
): string {
  if (platform !== 'win32' || !state.enabled || state.marker === null) return ''
  return ` [dsh-tui:${state.marker}]`
}

/**
 * The operator's label for this pane: `DSH_TUI_TITLE_PREFIX` when set, else the
 * inherited `XUSER` (a per-pane tag on shared hosts and nested multiplexer
 * stacks), else ''.
 *
 * Whitespace collapses to single spaces so a newline in the variable cannot
 * break the title, and the value is capped at 32 cells so a runaway variable
 * cannot push the session title out of a narrow tab. Control characters never
 * reach the terminal: {@link osc} strips them from every OSC payload.
 * @param env - process environment; injectable for verification.
 * @returns the display prefix without a trailing space ('' when unset).
 */
export function terminalTitlePrefix(env: NodeJS.ProcessEnv = process.env): string {
  const raw = stripAnsi(env.DSH_TUI_TITLE_PREFIX ?? env.XUSER ?? '')
  return raw.replace(/\s+/gu, ' ').trim().slice(0, 32)
}

/**
 * Declaratively set the terminal tab/window title.
 *
 * Pass a string to set the title. ANSI escape sequences are stripped
 * automatically so callers don't need to know about terminal encoding.
 * Pass `null` to opt out — the hook becomes a no-op and leaves the
 * terminal title untouched.
 *
 * The pane label from {@link terminalTitlePrefix} leads the title, so a tagged
 * terminal (`XUSER=5_d` or `DSH_TUI_TITLE_PREFIX=…`) is identifiable in the tab.
 *
 * On Windows, uses `process.title` (classic conhost doesn't support OSC).
 * Elsewhere, writes OSC 0 (set title+icon) via Ink's stdout.
 *
 * When jump-back is enabled on Windows, the pane marker is appended after
 * ANSI stripping. The hook subscribes to the jump-back state so flipping the
 * setting rewrites the title immediately, and the marker it appends is the
 * same published value the activation URI carries.
 * @param title - the title to set, or null to opt out.
 */
export function useTerminalTitle(title: string | null): void {
  const writeRaw = useContext(TerminalWriteContext)
  const jumpBack = useSyncExternalStore(subscribeJumpBack, getJumpBackState)

  useEffect(() => {
    if (title === null || !writeRaw) return

    const clean = stripAnsi(title) + jumpBackTitleSuffix(jumpBack)
    const prefix = terminalTitlePrefix()
    const full = prefix === '' ? clean : `${prefix} ${clean}`

    if (process.platform === 'win32') {
      process.title = full
    } else {
      writeRaw(osc(OSC.SET_TITLE_AND_ICON, full))
    }
  }, [title, writeRaw, jumpBack])
}
