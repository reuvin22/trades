import { useState, type SubmitEvent } from 'react'
import { CARD, FIELD, PANEL, PANEL_HEAD, PANEL_NOTE, PANEL_TITLE, PILL, PILL_ACCENT, TAG_CLOUD, TAG_TOGGLE } from './ui'
import {
  DEFAULT_TIMEFRAME_OPTIONS,
  EMPTY_STRATEGY,
  TIMEFRAMES,
  optionsFor,
  type ChecklistItem,
  type Timeframe,
  type TimeframeStrategy,
} from '../lib/checklist'
import { readableApiError } from '../lib/api'
import { saveTimeframeStrategy, type Profile } from '../lib/profile'
import { useToast } from '../lib/toast'

const MAX_OPTIONS = 30

const CHIP =
  'inline-flex items-center gap-6 rounded-full border border-line bg-panel-solid py-5 pr-6 pl-12 text-[12px] text-fg-strong'
const CHIP_REMOVE =
  'grid size-18 place-items-center rounded-full text-fg-muted hover:bg-tint-2 hover:text-fg-strong'

/**
 * The timeframes a trader reads top-down, and what each one is read for.
 *
 * Every timeframe keeps its own list — 4H the bias, 1H the trend, 15m the
 * entry — and Log Trade offers each row only its own.
 */
export function TimeframeStrategyCard({
  profile,
  checklist,
  onSaved,
}: {
  profile: Profile | null
  checklist: ChecklistItem[]
  onSaved: () => void
}) {
  const toast = useToast()
  const [strategy, setStrategy] = useState<TimeframeStrategy>(profile?.timeframeStrategy ?? EMPTY_STRATEGY)
  const [seeded, setSeeded] = useState(profile !== null)
  if (!seeded && profile) {
    setSeeded(true)
    setStrategy(profile.timeframeStrategy ?? EMPTY_STRATEGY)
  }
  const [drafts, setDrafts] = useState<Partial<Record<Timeframe, string>>>({})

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
    // Highest first, whatever order they were clicked in. Lists are kept for
    // a timeframe switched off, so switching it back brings them back.
    void commit({ ...strategy, timeframes: TIMEFRAMES.filter((entry) => picked.includes(entry)) })
  }

  /** Editing a timeframe makes its list the trader's own, defaults included. */
  function setOptions(timeframe: Timeframe, next: string[]) {
    void commit({ ...strategy, options: { ...strategy.options, [timeframe]: next } })
  }

  function resetOptions(timeframe: Timeframe) {
    const options = { ...strategy.options }
    delete options[timeframe]
    void commit({ ...strategy, options })
  }

  function addOption(timeframe: Timeframe, text: string) {
    const name = text.trim()
    const current = optionsFor(strategy, timeframe)
    if (!name) return
    if (current.some((option) => option.toLowerCase() === name.toLowerCase())) {
      toast.info(`Already on ${timeframe}`, name)
      return
    }
    if (current.length >= MAX_OPTIONS) {
      toast.info('Too many options', `Up to ${MAX_OPTIONS} per timeframe.`)
      return
    }
    setOptions(timeframe, [...current, name.slice(0, 80)])
  }

  function submit(event: SubmitEvent<HTMLFormElement>, timeframe: Timeframe) {
    event.preventDefault()
    addOption(timeframe, drafts[timeframe] ?? '')
    setDrafts((current) => ({ ...current, [timeframe]: '' }))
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

      {strategy.timeframes.length > 0 && (
        <div className="flex flex-col gap-10">
          {strategy.timeframes.map((timeframe) => {
            const options = optionsFor(strategy, timeframe)
            const edited = strategy.options[timeframe] !== undefined
            const fromChecklist = checklist
              .map((item) => item.label)
              .filter((label) => !options.some((option) => option.toLowerCase() === label.toLowerCase()))

            return (
              <div
                key={timeframe}
                className="grid grid-cols-[48px_minmax(0,1fr)] gap-12 rounded-sm border border-line bg-tint-1 p-12 max-[560px]:grid-cols-1"
              >
                <div className="flex flex-col gap-4 pt-4">
                  <span className="text-[15px] font-semibold tabular-nums text-fg-strong">{timeframe}</span>
                  {edited && (
                    <button
                      type="button"
                      className="text-left text-[11px] text-fg-muted hover:text-accent-strong"
                      title={DEFAULT_TIMEFRAME_OPTIONS[timeframe].join(', ')}
                      onClick={() => resetOptions(timeframe)}
                    >
                      Reset
                    </button>
                  )}
                </div>

                <div className="flex min-w-0 flex-col gap-10">
                  <div className={TAG_CLOUD}>
                    {options.length === 0 && <span className="py-5 text-[12px] text-fg-muted">No options — add some below.</span>}
                    {options.map((option) => (
                      <span key={option} className={CHIP}>
                        {option}
                        <button
                          type="button"
                          className={CHIP_REMOVE}
                          aria-label={`Remove ${option} from ${timeframe}`}
                          onClick={() => setOptions(timeframe, options.filter((entry) => entry !== option))}
                        >
                          ×
                        </button>
                      </span>
                    ))}
                  </div>

                  <form className="flex flex-wrap items-center gap-8" onSubmit={(event) => submit(event, timeframe)}>
                    <label className={`${FIELD} min-w-[160px] flex-1`}>
                      <input
                        value={drafts[timeframe] ?? ''}
                        maxLength={80}
                        onChange={(event) => setDrafts((current) => ({ ...current, [timeframe]: event.target.value }))}
                        placeholder={`Add a ${timeframe} option`}
                        aria-label={`New ${timeframe} option`}
                      />
                    </label>
                    <button type="submit" className={`${PILL} ${PILL_ACCENT}`} disabled={!(drafts[timeframe] ?? '').trim()}>
                      Add
                    </button>
                  </form>

                  {fromChecklist.length > 0 && (
                    <div className={TAG_CLOUD}>
                      <span className="py-5 text-[11.5px] text-fg-muted">From your checklist:</span>
                      {fromChecklist.map((label) => (
                        <button key={label} type="button" className={TAG_TOGGLE} onClick={() => addOption(timeframe, label)}>
                          + {label}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            )
          })}
        </div>
      )}
    </section>
  )
}
