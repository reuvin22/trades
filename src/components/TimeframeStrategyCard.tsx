import { useState, type SubmitEvent } from 'react'
import { CARD, FIELD, PANEL, PANEL_HEAD, PANEL_NOTE, PANEL_TITLE, PILL, PILL_ACCENT, PILL_IDLE, TAG_CLOUD, TAG_TOGGLE } from './ui'
import {
  DEFAULT_TIMEFRAME_OPTIONS,
  EMPTY_STRATEGY,
  TIMEFRAMES,
  optionsOf,
  type Timeframe,
  type TimeframeStrategy,
} from '../lib/checklist'
import { readableApiError } from '../lib/api'
import { saveTimeframeStrategy, type Profile } from '../lib/profile'
import { useToast } from '../lib/toast'

const MAX_OPTIONS = 30

/**
 * The timeframes a trader reads top-down, and what each can be read as.
 *
 * Log Trade then asks, for each timeframe chosen here, which reads applied —
 * these options or any checklist item.
 */
export function TimeframeStrategyCard({ profile, onSaved }: { profile: Profile | null; onSaved: () => void }) {
  const toast = useToast()
  const [strategy, setStrategy] = useState<TimeframeStrategy>(profile?.timeframeStrategy ?? EMPTY_STRATEGY)
  const [seeded, setSeeded] = useState(profile !== null)
  if (!seeded && profile) {
    setSeeded(true)
    setStrategy(profile.timeframeStrategy ?? EMPTY_STRATEGY)
  }
  const [draft, setDraft] = useState('')
  const options = optionsOf(strategy)

  async function commit(next: TimeframeStrategy) {
    const before = strategy
    setStrategy(next)
    try {
      await saveTimeframeStrategy(next)
      onSaved()
    } catch (cause) {
      setStrategy(before)
      toast.error('Timeframe strategy not saved', readableApiError(cause))
    }
  }

  function toggleTimeframe(timeframe: Timeframe) {
    const picked = strategy.timeframes.includes(timeframe)
      ? strategy.timeframes.filter((entry) => entry !== timeframe)
      : [...strategy.timeframes, timeframe]
    // Highest first, whatever order they were clicked in.
    void commit({ ...strategy, timeframes: TIMEFRAMES.filter((entry) => picked.includes(entry)) })
  }

  // The defaults become the trader's own list the moment they change it.
  function setOptions(next: string[]) {
    void commit({ ...strategy, options: next })
  }

  function add(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault()
    const name = draft.trim()
    if (!name) return
    if (options.some((option) => option.toLowerCase() === name.toLowerCase())) {
      toast.info('Already an option', name)
      return
    }
    if (options.length >= MAX_OPTIONS) {
      toast.info('Too many options', `Up to ${MAX_OPTIONS}.`)
      return
    }
    setOptions([...options, name.slice(0, 80)])
    setDraft('')
  }

  return (
    <section className={`${CARD} ${PANEL}`}>
      <div className={PANEL_HEAD}>
        <h3 className={PANEL_TITLE}>Timeframe strategy</h3>
        <span className={PANEL_NOTE}>
          {strategy.timeframes.length ? strategy.timeframes.join(' → ') : 'No timeframes chosen'}
        </span>
      </div>

      <p className="mb-8 text-[12px] text-fg-muted">Timeframes you read before a trade</p>
      <div className={`${TAG_CLOUD} mb-18`}>
        {TIMEFRAMES.map((timeframe) => (
          <button
            key={timeframe}
            type="button"
            className={`${TAG_TOGGLE} min-w-48 text-center font-medium tabular-nums`}
            aria-pressed={strategy.timeframes.includes(timeframe)}
            onClick={() => toggleTimeframe(timeframe)}
          >
            {timeframe}
          </button>
        ))}
      </div>

      <p className="mb-8 text-[12px] text-fg-muted">
        Reads to choose from on each timeframe{strategy.options.length === 0 && ' (defaults — edit to make them yours)'}.
        Your checklist items are offered too.
      </p>
      <div className={`${TAG_CLOUD} mb-12`}>
        {options.map((option) => (
          <span key={option} className="inline-flex items-center gap-6 rounded-full border border-line bg-tint-1 py-5 pr-6 pl-12 text-[12px] text-fg-strong">
            {option}
            <button
              type="button"
              className="grid size-18 place-items-center rounded-full text-fg-muted hover:bg-tint-2 hover:text-fg-strong"
              aria-label={`Remove ${option}`}
              onClick={() => setOptions(options.filter((entry) => entry !== option))}
            >
              ×
            </button>
          </span>
        ))}
      </div>

      <form className="flex flex-wrap items-center gap-8" onSubmit={add}>
        <label className={`${FIELD} min-w-[180px] flex-1`}>
          <input value={draft} maxLength={80} onChange={(event) => setDraft(event.target.value)} placeholder="e.g. Consolidation, Retracement" aria-label="New timeframe read" />
        </label>
        <button type="submit" className={`${PILL} ${PILL_ACCENT}`} disabled={!draft.trim()}>
          Add read
        </button>
        {strategy.options.length > 0 && (
          <button type="button" className={`${PILL} ${PILL_IDLE}`} onClick={() => setOptions([])} title={DEFAULT_TIMEFRAME_OPTIONS.join(', ')}>
            Reset to defaults
          </button>
        )}
      </form>
    </section>
  )
}
