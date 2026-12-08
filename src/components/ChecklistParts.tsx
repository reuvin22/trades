import { useMemo } from 'react'
import {
  BAR_FILL,
  BAR_LINE,
  BAR_LIST,
  BAR_NAME,
  BAR_TRACK,
  BAR_VALUE,
  CARD,
  NEG,
  PANEL,
  PANEL_EMPTY,
  PANEL_HEAD,
  PANEL_NOTE,
  PANEL_TITLE,
  POS,
  ROW,
  SUMMARY_CARD,
  SUMMARY_FOOT,
  SUMMARY_LABEL,
  SUMMARY_ROW,
  SUMMARY_VALUE,
  TABLE,
  TABLE_WRAP,
  TD,
  TH,
} from './ui'
import { SCOPE_LABEL, checklistUsage, summariseChecklist, summariseReads, type ChecklistItem, type DayTicks } from '../lib/checklist'
import type { StoredTrade } from '../lib/trades'

type Money = (value: number) => string

/** One tickable row. The tick rides on aria-pressed, like the app's other toggles. */
export const TICK =
  'flex w-full items-center gap-12 rounded-sm border border-line bg-tint-1 px-14 py-11 text-left text-[13.5px] text-fg-dim ' +
  'transition-[color,background-color,border-color] duration-150 hover:border-line-strong hover:text-fg-strong ' +
  'disabled:cursor-not-allowed disabled:opacity-60 ' +
  'aria-pressed:border-[color-mix(in_srgb,var(--color-green)_45%,transparent)] aria-pressed:bg-[color-mix(in_srgb,var(--color-green)_9%,transparent)] aria-pressed:text-fg-strong ' +
  '[&>i]:grid [&>i]:size-18 [&>i]:flex-none [&>i]:place-items-center [&>i]:rounded-[5px] [&>i]:border [&>i]:border-line-strong [&>i]:text-[11px] [&>i]:not-italic [&>i]:text-transparent ' +
  'aria-pressed:[&>i]:border-green aria-pressed:[&>i]:bg-green aria-pressed:[&>i]:text-white'

/** A list of items to tick, as rows. Used for the day's preparation and for a trade. */
export function TickList({
  items,
  checked,
  onToggle,
  disabled,
}: {
  items: ChecklistItem[]
  checked: string[]
  onToggle: (id: string) => void
  disabled?: boolean
}) {
  return (
    <div className="flex flex-col gap-7">
      {items.map((item) => (
        <button
          key={item.id}
          type="button"
          className={TICK}
          aria-pressed={checked.includes(item.id)}
          disabled={disabled}
          onClick={() => onToggle(item.id)}
        >
          <i aria-hidden>✓</i>
          <span className="min-w-0 flex-1 break-words">{item.label}</span>
        </button>
      ))}
    </div>
  )
}

function percent(value: number | null): string {
  return value === null ? '—' : `${Math.round(value)}%`
}

function signedMoney(value: number, money: Money): string {
  return `${value > 0 ? '+' : ''}${money(value)}`
}

function tone(value: number): string {
  return value > 0 ? POS : value < 0 ? NEG : 'text-fg-muted'
}

/**
 * What the checklist is worth: results with every item done against the rest,
 * then each item on its own. Shared by the Checklist page and Analytics.
 */
export function ChecklistResults({
  items,
  trades,
  days,
  money,
}: {
  items: ChecklistItem[]
  trades: StoredTrade[]
  days: DayTicks
  money: Money
}) {
  const summary = useMemo(() => summariseChecklist(items, trades, days), [items, trades, days])

  if (items.length === 0) {
    return <p className={PANEL_EMPTY}>Add items to your checklist to see how following it changes your results.</p>
  }
  if (summary.closed === 0) {
    return <p className={PANEL_EMPTY}>No closed trades yet. Results appear here once trades have a P&amp;L.</p>
  }

  const followed = (summary.full / summary.closed) * 100

  return (
    <div className="flex flex-col gap-16">
      <div className={SUMMARY_ROW}>
        <article className={`${CARD} ${SUMMARY_CARD}`}>
          <p className={SUMMARY_LABEL}>Checklist followed</p>
          <p className={`${SUMMARY_VALUE} ${followed >= 70 ? POS : followed >= 40 ? 'text-amber' : NEG}`}>{percent(followed)}</p>
          <p className={SUMMARY_FOOT}>
            {summary.full} of {summary.closed} closed trades had every item done
          </p>
        </article>
        <article className={`${CARD} ${SUMMARY_CARD}`}>
          <p className={SUMMARY_LABEL}>Win rate</p>
          <p className={SUMMARY_VALUE}>
            {percent(summary.winRateFull)}
            <span className="ml-8 text-[15px] font-normal text-fg-muted">vs {percent(summary.winRatePartial)}</span>
          </p>
          <p className={SUMMARY_FOOT}>Full checklist vs skipped items</p>
        </article>
        <article className={`${CARD} ${SUMMARY_CARD}`}>
          <p className={SUMMARY_LABEL}>Net P&amp;L</p>
          <p className={`${SUMMARY_VALUE} ${tone(summary.plFull)}`}>{signedMoney(summary.plFull, money)}</p>
          <p className={SUMMARY_FOOT}>
            Full checklist · <span className={tone(summary.plPartial)}>{signedMoney(summary.plPartial, money)}</span> when items were skipped
          </p>
        </article>
      </div>

      <section className={`${CARD} ${PANEL}`}>
        <div className={PANEL_HEAD}>
          <h3 className={PANEL_TITLE}>By item</h3>
          <span className={PANEL_NOTE}>{summary.closed} closed trades</span>
        </div>
        <div className={`${TABLE_WRAP} mt-0!`}>
          <table className={TABLE}>
            <thead>
              <tr>
                <th className={TH}>Item</th>
                <th className={TH}>Type</th>
                <th className={TH}>Done</th>
                <th className={TH}>Win rate done</th>
                <th className={TH}>Win rate skipped</th>
                <th className={TH}>P&amp;L done</th>
                <th className={TH}>P&amp;L skipped</th>
              </tr>
            </thead>
            <tbody>
              {summary.rows.map((row) => (
                <tr key={row.item.id} className={ROW}>
                  <td className={`${TD} font-medium text-fg-strong`}>{row.item.label}</td>
                  <td className={`${TD} text-[12px] text-fg-muted`}>{SCOPE_LABEL[row.item.scope]}</td>
                  <td className={`${TD} tabular-nums`}>
                    {percent((row.done / summary.closed) * 100)}
                    <span className="ml-6 text-[11.5px] text-fg-muted">
                      {row.done}/{summary.closed}
                    </span>
                  </td>
                  <td className={`${TD} tabular-nums`}>{percent(row.winRateDone)}</td>
                  <td className={`${TD} tabular-nums text-fg-muted`}>{percent(row.winRateSkipped)}</td>
                  <td className={`${TD} tabular-nums ${tone(row.plDone)}`}>{signedMoney(row.plDone, money)}</td>
                  <td className={`${TD} tabular-nums ${tone(row.plSkipped)}`}>{signedMoney(row.plSkipped, money)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  )
}

/** Results for each timeframe read logged, e.g. "4H · Bullish bias". */
export function TimeframeResults({ trades, money }: { trades: StoredTrade[]; money: Money }) {
  const rows = useMemo(() => summariseReads(trades), [trades])

  return (
    <section className={`${CARD} ${PANEL}`}>
      <div className={PANEL_HEAD}>
        <h3 className={PANEL_TITLE}>By timeframe read</h3>
        {rows.length > 0 && <span className={PANEL_NOTE}>closed trades</span>}
      </div>
      {rows.length === 0 ? (
        <p className={PANEL_EMPTY}>Pick what each timeframe showed when you log a trade, and its results appear here.</p>
      ) : (
        <div className={`${TABLE_WRAP} mt-0!`}>
          <table className={`${TABLE} min-w-560!`}>
            <thead>
              <tr>
                <th className={TH}>Timeframe</th>
                <th className={TH}>Read</th>
                <th className={TH}>Trades</th>
                <th className={TH}>Win rate</th>
                <th className={TH}>P&amp;L</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => (
                <tr key={`${row.timeframe}-${row.pick}`} className={ROW}>
                  <td className={`${TD} font-semibold tabular-nums text-fg-strong`}>{row.timeframe}</td>
                  <td className={TD}>{row.pick}</td>
                  <td className={`${TD} tabular-nums`}>{row.count}</td>
                  <td className={`${TD} tabular-nums`}>{percent(row.winRate)}</td>
                  <td className={`${TD} tabular-nums ${tone(row.pl)}`}>{signedMoney(row.pl, money)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  )
}

/**
 * How often the checklist is used: on how many trades, on how many trading
 * days the preparation was done, and each item's share of trades.
 * `bare` drops the card, for use inside one that already exists.
 */
export function ChecklistUsageView({
  items,
  trades,
  days,
  bare = false,
}: {
  items: ChecklistItem[]
  trades: StoredTrade[]
  days: DayTicks
  bare?: boolean
}) {
  const usage = useMemo(() => checklistUsage(items, trades, days), [items, trades, days])
  const share = (count: number, of: number) => (of ? `${Math.round((count / of) * 100)}%` : '—')
  const hasDaily = items.some((item) => item.scope === 'day')

  const body =
    items.length === 0 || usage.trades === 0 ? (
      <p className={PANEL_EMPTY}>
        {items.length === 0 ? 'Add items to your checklist to track how often you use it.' : 'No trades in this range yet.'}
      </p>
    ) : (
      <div className="flex flex-col gap-16">
        <dl className="grid grid-cols-3 gap-12 max-[560px]:grid-cols-1 [&_dd]:mt-4 [&_dd]:text-[22px] [&_dd]:font-semibold [&_dd]:tabular-nums [&_dt]:text-[11px] [&_dt]:text-fg-muted [&_p]:text-[11px] [&_p]:text-fg-muted">
          <div>
            <dt>Checklist used</dt>
            <dd>{share(usage.used, usage.trades)}</dd>
            <p>{usage.used} of {usage.trades} trades</p>
          </div>
          <div>
            <dt>Days fully prepared</dt>
            <dd>{hasDaily ? share(usage.preparedDays, usage.tradingDays) : '—'}</dd>
            <p>{hasDaily ? `${usage.preparedDays} of ${usage.tradingDays} trading days` : 'No daily items'}</p>
          </div>
          <div>
            <dt>Timeframe analysis</dt>
            <dd>{share(usage.withReads, usage.trades)}</dd>
            <p>{usage.withReads} of {usage.trades} trades</p>
          </div>
        </dl>

        <div className={BAR_LIST}>
          {usage.items.map(({ item, count, rate }) => (
            <div key={item.id} className={BAR_LINE} title={`${item.label} — ${SCOPE_LABEL[item.scope]}`}>
              <span className={`${BAR_NAME} w-160! max-[560px]:w-110!`}>{item.label}</span>
              <span className={BAR_TRACK}>
                <span className={`${BAR_FILL} left-0 ${item.scope === 'day' ? 'bg-amber' : 'bg-accent'}`} style={{ width: `${rate}%` }} />
              </span>
              <span className={`${BAR_VALUE} w-96!`}>
                {Math.round(rate)}% <span className="text-fg-muted">· {count}</span>
              </span>
            </div>
          ))}
        </div>
        <p className="text-[11px] text-fg-muted">
          <span className="mr-4 inline-block size-8 rounded-full bg-accent" /> Per trade
          <span className="mr-4 ml-12 inline-block size-8 rounded-full bg-amber" /> Daily, counted on every trade that day
        </p>
      </div>
    )

  if (bare) return body
  return (
    <section className={`${CARD} ${PANEL}`}>
      <div className={PANEL_HEAD}>
        <h3 className={PANEL_TITLE}>Checklist usage</h3>
        <span className={PANEL_NOTE}>{usage.trades} trades</span>
      </div>
      {body}
    </section>
  )
}
