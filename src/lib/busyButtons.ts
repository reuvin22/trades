/**
 * A button that started a request stays busy until the request is done.
 *
 * One mechanism for the whole app rather than a flag in every component: the
 * button pressed last is remembered, and a write that apiFetch starts shortly
 * after is charged to it. While any write it started is in flight the button
 * carries `aria-busy`, which draws a spinner (index.css) and makes further
 * clicks and Enter presses do nothing — so a double click cannot save twice.
 *
 * Writes only. A GET is safe to repeat, and charging reads to the last button
 * would spin the sidebar link for every page load and every background poll.
 *
 * Action buttons only: save, delete, update and the like. Toggles (checklist
 * ticks, likes, switches, tabs, segmented pickers) save in the background and
 * show their new state at once, so they never spin or block. A toggle is a
 * button with `aria-pressed` / `aria-checked` or a toggle role; anything else
 * can opt out with `data-no-busy`.
 */

/** How long after a press a write still counts as caused by it. Handlers
 *  that resize an image or read a file first need a moment before they call. */
const ARM_MS = 1_500

/** How long a button stays busy after its last write lands, so a handler that
 *  saves in two steps — rename, then the profile — reads as one action. */
const SETTLE_MS = 150

let armed: { button: HTMLElement; until: number } | null = null
const inFlight = new Map<HTMLElement, { count: number; timer?: number }>()

function isBusy(element: Element | null): boolean {
  return element?.getAttribute('aria-busy') === 'true'
}

const TOGGLE_ROLES = new Set(['switch', 'checkbox', 'radio', 'tab', 'option', 'menuitemcheckbox', 'menuitemradio'])

function isAction(button: HTMLElement | null): button is HTMLElement {
  if (!button) return false
  if (button.hasAttribute('aria-pressed') || button.hasAttribute('aria-checked')) return false
  if (TOGGLE_ROLES.has(button.getAttribute('role') ?? '')) return false
  return !button.closest('[data-no-busy]')
}

/** Remembers the pressed button. A toggle clears it, so its write is not
 *  charged to an action button pressed a moment earlier. */
function arm(button: HTMLElement | null) {
  armed = isAction(button) ? { button, until: Date.now() + ARM_MS } : null
}

function block(event: Event) {
  event.preventDefault()
  event.stopImmediatePropagation()
}

/** Wire the listeners once, at startup. Capture phase, so a busy button's
 *  click is stopped before React's own handlers ever see it. */
export function installBusyButtons(): void {
  window.addEventListener(
    'click',
    (event) => {
      const button = (event.target as Element | null)?.closest?.('button') ?? null
      if (isBusy(button)) return block(event)
      arm(button)
    },
    true,
  )

  window.addEventListener(
    'submit',
    (event) => {
      const form = event.target as HTMLFormElement
      const submitter =
        (event as SubmitEvent).submitter ??
        form.querySelector<HTMLElement>('button[type="submit"], button:not([type])')
      if (isBusy(submitter)) return block(event)
      arm(submitter)
    },
    true,
  )
}

/**
 * Called by apiFetch as a write starts; the returned function is called when
 * it ends. Does nothing when no button was pressed just before.
 */
export function trackWrite(): () => void {
  const button = armed && Date.now() <= armed.until && armed.button.isConnected ? armed.button : null
  if (!button) return () => undefined

  const state = inFlight.get(button) ?? { count: 0 }
  window.clearTimeout(state.timer)
  state.count += 1
  inFlight.set(button, state)
  button.setAttribute('aria-busy', 'true')

  let released = false
  return () => {
    if (released) return
    released = true
    state.count -= 1
    if (state.count > 0) return

    // Kept armed through the settle window, so a follow-up write joins in.
    if (armed?.button === button) armed.until = Date.now() + SETTLE_MS
    state.timer = window.setTimeout(() => {
      if (state.count > 0) return
      inFlight.delete(button)
      button.removeAttribute('aria-busy')
    }, SETTLE_MS)
  }
}
