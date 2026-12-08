import { useMemo, useState, type SubmitEvent } from 'react'
import { ChecklistResults, TickList, TimeframeResults } from '../components/ChecklistParts'
import { TimeframeStrategyCard } from '../components/TimeframeStrategyCard'
import {
  CARD,
  FIELD,
  PAGE_HEAD,
  PAGE_SUB,
  PAGE_TITLE,
  PANEL,
  PANEL_EMPTY,
  PANEL_HEAD,
  PANEL_NOTE,
  PANEL_TITLE,
  PILL,
  PILL_ACCENT,
  PILL_IDLE,
  SEGMENT,
  SEGMENT_ACTIVE,
  SEGMENT_IDLE,
  SEGMENTED,
  TAG_CLOUD,
  TAG_TOGGLE,
} from '../components/ui'
import {
  MAX_CHECKLIST_ITEMS,
  SCOPE_LABEL,
  SUGGESTIONS,
  newItemId,
  useChecklistDays,
  type ChecklistItem,
  type ChecklistScope,
} from '../lib/checklist'
import { readableApiError } from '../lib/api'
import { moneyIn } from '../lib/journalStats'
import { saveChecklist, type Profile } from '../lib/profile'
import { dayKey } from '../lib/stats'
import { useToast } from '../lib/toast'
import type { StoredTrade } from '../lib/trades'

type ChecklistProps = { profile: Profile | null; trades: StoredTrade[]; onSaved: () => void }

const DAY_TITLE = new Intl.DateTimeFormat('en-US', { weekday: 'long', month: 'short', day: 'numeric' })

function shiftDay(key: string, step: number): string {
  const [year, month, day] = key.split('-').map(Number)
  return dayKey(new Date(year, month - 1, day + step))
}

function titleFor(key: string): string {
  const [year, month, day] = key.split('-').map(Number)
  return DAY_TITLE.format(new Date(year, month - 1, day))
}

export function Checklist({ profile, trades, onSaved }: ChecklistProps) {
  const toast = useToast()
  const money = useMemo(() => moneyIn(profile?.currency ?? 'USD'), [profile?.currency])
  const { days, setDay } = useChecklistDays()

  /*
   * Edited here and saved behind each change, so a click shows at once. Seeded
   * from the profile the first time it arrives rather than on every reload,
   * which would undo a change still on its way to the server.
   */
  const [items, setItems] = useState<ChecklistItem[]>(profile?.checklist ?? [])
  const [seeded, setSeeded] = useState(profile !== null)
  if (!seeded && profile) {
    setSeeded(true)
    setItems(profile.checklist ?? [])
  }

  const [label, setLabel] = useState('')
  const [scope, setScope] = useState<ChecklistScope>('trade')
  const [day, setDayKey] = useState(() => dayKey(new Date()))
  const today = dayKey(new Date())

  const daily = items.filter((item) => item.scope === 'day')
  const perTrade = items.filter((item) => item.scope === 'trade')
  const ticked = days[day] ?? []
  const doneToday = daily.filter((item) => ticked.includes(item.id)).length
  const unused = SUGGESTIONS.filter(
    (suggestion) => !items.some((item) => item.label.toLowerCase() === suggestion.label.toLowerCase()),
  )

  async function commit(next: ChecklistItem[]) {
    const before = items
    setItems(next)
    try {
      await saveChecklist(next)
      onSaved()
    } catch (cause) {
      setItems(before)
      toast.error('Checklist not saved', readableApiError(cause))
    }
  }

  function add(text: string, kind: ChecklistScope) {
    const name = text.trim()
    if (!name) return
    if (items.length >= MAX_CHECKLIST_ITEMS) {
      toast.info('Checklist is full', `Up to ${MAX_CHECKLIST_ITEMS} items.`)
      return
    }
    if (items.some((item) => item.label.toLowerCase() === name.toLowerCase())) {
      toast.info('Already on your checklist', name)
      return
    }
    void commit([...items, { id: newItemId(), label: name.slice(0, 80), scope: kind }])
  }

  function submit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault()
    add(label, scope)
    setLabel('')
  }

  function move(id: string, step: number) {
    const index = items.findIndex((item) => item.id === id)
    // Moves within its own group: the two lists are shown apart.
    let target = index + step
    while (target >= 0 && target < items.length && items[target].scope !== items[index].scope) target += step
    if (target < 0 || target >= items.length) return
    const next = [...items]
    ;[next[index], next[target]] = [next[target], next[index]]
    void commit(next)
  }

  function toggleDaily(id: string) {
    const next = ticked.includes(id) ? ticked.filter((entry) => entry !== id) : [...ticked, id]
    setDay(day, next).catch((cause: unknown) => toast.error('Not saved', readableApiError(cause)))
  }

  function itemList(group: ChecklistItem[]) {
    if (group.length === 0) return <p className={PANEL_EMPTY}>Nothing here yet.</p>
    return (
      <ul className="flex flex-col gap-6">
        {group.map((item, index) => (
          <li key={item.id} className="flex items-center gap-8 rounded-sm border border-line bg-tint-1 py-7 pr-7 pl-12">
            <span className="min-w-0 flex-1 text-[13.5px] break-words text-fg-strong">{item.label}</span>
            <button type="button" className={`${PILL} ${PILL_IDLE} px-9!`} disabled={index === 0} onClick={() => move(item.id, -1)} aria-label={`Move ${item.label} up`}>↑</button>
            <button type="button" className={`${PILL} ${PILL_IDLE} px-9!`} disabled={index === group.length - 1} onClick={() => move(item.id, 1)} aria-label={`Move ${item.label} down`}>↓</button>
            <button type="button" className={`${PILL} ${PILL_IDLE}`} onClick={() => void commit(items.filter((entry) => entry.id !== item.id))}>Remove</button>
          </li>
        ))}
      </ul>
    )
  }

  return (
    <div className="terminal-page flex flex-col gap-18">
      <div className={PAGE_HEAD}>
        <div>
          <h2 className={PAGE_TITLE}>Checklist</h2>
          <p className={PAGE_SUB}>Your own rules before a trade. Daily items are ticked once a day; per-trade items on each trade you log.</p>
        </div>
      </div>

      <div className="grid grid-cols-[minmax(0,1fr)_minmax(0,1.3fr)] gap-18 max-[900px]:grid-cols-1">
        <section className={`${CARD} ${PANEL}`}>
          <div className={PANEL_HEAD}>
            <h3 className={PANEL_TITLE}>Daily preparation</h3>
            {daily.length > 0 && <span className={PANEL_NOTE}>{doneToday} of {daily.length} done</span>}
          </div>

          <div className="mb-14 flex items-center gap-8">
            <button type="button" className={`${PILL} ${PILL_IDLE} px-10!`} onClick={() => setDayKey(shiftDay(day, -1))} aria-label="Previous day">‹</button>
            <label className="min-w-0 flex-1 text-center">
              <span className="block text-[14px] font-medium text-fg-strong">{day === today ? 'Today' : titleFor(day)}</span>
              <input type="date" value={day} max={today} onChange={(event) => event.target.value && setDayKey(event.target.value)} className="mx-auto mt-2 block bg-transparent text-center text-[11.5px] text-fg-muted" aria-label="Day" />
            </label>
            <button type="button" className={`${PILL} ${PILL_IDLE} px-10!`} disabled={day >= today} onClick={() => setDayKey(shiftDay(day, 1))} aria-label="Next day">›</button>
          </div>

          {daily.length === 0
            ? <p className={PANEL_EMPTY}>Add a daily item — like Pre-Market Analysis or Daily Bias — to tick it here each morning.</p>
            : <TickList items={daily} checked={ticked} onToggle={toggleDaily} />}

          {perTrade.length > 0 && (
            <p className="mt-14 text-[12px] leading-[1.5] text-fg-muted">
              Per-trade items ({perTrade.map((item) => item.label).join(', ')}) are ticked in Log Trade.
            </p>
          )}
        </section>

        <section className={`${CARD} ${PANEL}`}>
          <div className={PANEL_HEAD}>
            <h3 className={PANEL_TITLE}>My checklist</h3>
            <span className={PANEL_NOTE}>{items.length} / {MAX_CHECKLIST_ITEMS}</span>
          </div>

          <form className="mb-16 flex flex-wrap items-center gap-8" onSubmit={submit}>
            <label className={`${FIELD} min-w-[200px] flex-1`}>
              <input value={label} maxLength={80} onChange={(event) => setLabel(event.target.value)} placeholder="e.g. FVG, Pre-Market Analysis" aria-label="New checklist item" />
            </label>
            <div className={SEGMENTED} role="group" aria-label="When it is ticked">
              {(['trade', 'day'] as ChecklistScope[]).map((option) => (
                <button key={option} type="button" className={`${SEGMENT} ${scope === option ? SEGMENT_ACTIVE : SEGMENT_IDLE}`} aria-pressed={scope === option} onClick={() => setScope(option)}>
                  {SCOPE_LABEL[option]}
                </button>
              ))}
            </div>
            <button type="submit" className={`${PILL} ${PILL_ACCENT}`} disabled={!label.trim()}>Add</button>
          </form>

          {unused.length > 0 && (
            <div className="mb-18">
              <p className="mb-8 text-[11.5px] text-fg-muted">Suggestions</p>
              <div className={TAG_CLOUD}>
                {unused.map((suggestion) => (
                  <button key={suggestion.label} type="button" className={TAG_TOGGLE} onClick={() => add(suggestion.label, suggestion.scope)}>
                    + {suggestion.label} <span className="text-fg-muted">· {SCOPE_LABEL[suggestion.scope]}</span>
                  </button>
                ))}
              </div>
            </div>
          )}

          <div className="grid grid-cols-2 gap-16 max-[700px]:grid-cols-1">
            <div>
              <h4 className="mb-8 text-[12px] font-medium text-fg-dim">Per trade</h4>
              {itemList(perTrade)}
            </div>
            <div>
              <h4 className="mb-8 text-[12px] font-medium text-fg-dim">Daily</h4>
              {itemList(daily)}
            </div>
          </div>
        </section>
      </div>

      <TimeframeStrategyCard profile={profile} checklist={items} onSaved={onSaved} />

      <section className="flex flex-col gap-12">
        <h3 className={PANEL_TITLE}>Results</h3>
        <ChecklistResults items={items} trades={trades} days={days} money={money} />
        <TimeframeResults trades={trades} money={money} />
      </section>
    </div>
  )
}
