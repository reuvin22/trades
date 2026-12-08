import { useMemo } from 'react'
import { ChecklistUsageView, TickList } from './ChecklistParts'
import { CARD, LINK, NEG, PANEL, PANEL_EMPTY, PANEL_HEAD, PANEL_NOTE, PANEL_TITLE, POS } from './ui'
import { summariseChecklist, useChecklistDays, type ChecklistItem } from '../lib/checklist'
import { readableApiError } from '../lib/api'
import { dayKey } from '../lib/stats'
import { useToast } from '../lib/toast'
import { navigate } from '../lib/useHashRoute'
import type { StoredTrade } from '../lib/trades'

function percent(value: number | null): string {
  return value === null ? '—' : `${Math.round(value)}%`
}

/** Today's preparation to tick, and how often the checklist was followed in the range shown. */
export function ChecklistCard({ items, trades }: { items: ChecklistItem[]; trades: StoredTrade[] }) {
  const toast = useToast()
  const { days, setDay } = useChecklistDays()
  const today = dayKey(new Date())
  const daily = items.filter((item) => item.scope === 'day')
  const ticked = days[today] ?? []
  const summary = useMemo(() => summariseChecklist(items, trades, days), [items, trades, days])
  const followed = summary.closed ? (summary.full / summary.closed) * 100 : null

  function toggle(id: string) {
    const next = ticked.includes(id) ? ticked.filter((entry) => entry !== id) : [...ticked, id]
    setDay(today, next).catch((cause: unknown) => toast.error('Not saved', readableApiError(cause)))
  }

  return (
    <article className={`${CARD} ${PANEL} grid grid-cols-[minmax(0,1fr)_minmax(0,1.2fr)] gap-24 max-[800px]:grid-cols-1`}>
      <div>
        <div className={PANEL_HEAD}>
          <h3 className={PANEL_TITLE}>Today&rsquo;s preparation</h3>
          {daily.length > 0 && (
            <span className={PANEL_NOTE}>
              {daily.filter((item) => ticked.includes(item.id)).length} of {daily.length} done
            </span>
          )}
        </div>
        {daily.length === 0 ? (
          <p className={PANEL_EMPTY}>No daily items yet. Add Pre-Market Analysis or Daily Bias on the Checklist page.</p>
        ) : (
          <TickList items={daily} checked={ticked} onToggle={toggle} />
        )}
      </div>

      <div>
        <div className={PANEL_HEAD}>
          <h3 className={PANEL_TITLE}>Checklist discipline</h3>
          <button type="button" className={`${LINK} text-[12px]`} onClick={() => navigate('checklist')}>
            Open checklist
          </button>
        </div>
        {summary.closed === 0 ? (
          <p className={PANEL_EMPTY}>Results appear here once closed trades are logged.</p>
        ) : (
          <dl className="grid grid-cols-3 gap-12 max-[560px]:grid-cols-1 [&_dd]:mt-4 [&_dd]:text-[24px] [&_dd]:font-semibold [&_dd]:tabular-nums [&_dt]:text-[11px] [&_dt]:text-fg-muted">
            <div>
              <dt>Followed fully</dt>
              <dd className={followed !== null && followed >= 70 ? POS : followed !== null && followed >= 40 ? 'text-amber' : NEG}>
                {percent(followed)}
              </dd>
              <p className="text-[11px] text-fg-muted">
                {summary.full} of {summary.closed} trades
              </p>
            </div>
            <div>
              <dt>Win rate, full checklist</dt>
              <dd>{percent(summary.winRateFull)}</dd>
            </div>
            <div>
              <dt>Win rate, items skipped</dt>
              <dd className="text-fg-dim">{percent(summary.winRatePartial)}</dd>
            </div>
          </dl>
        )}
      </div>

      <div className="col-span-full border-t border-line pt-16">
        <div className={PANEL_HEAD}>
          <h3 className={PANEL_TITLE}>Checklist usage</h3>
          <span className={PANEL_NOTE}>{trades.length} trades</span>
        </div>
        <ChecklistUsageView items={items} trades={trades} days={days} bare />
      </div>
    </article>
  )
}
