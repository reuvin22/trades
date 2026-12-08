import { useCallback, useEffect, useState } from 'react'
import { apiFetch } from './api'
import { dayKey, tradeDate } from './stats'
import type { StoredTrade } from './trades'

/**
 * The trader's own pre-trade checklist.
 *
 * Two kinds of item. A setup condition — FVG, IFVG, a liquidity sweep — is
 * ticked for each trade, on the trade. Preparation — pre-market analysis,
 * daily bias, power of three — is done once a day, so it is ticked against
 * the date and counts for every trade taken that day.
 */

export type ChecklistScope = 'trade' | 'day'

export type ChecklistItem = { id: string; label: string; scope: ChecklistScope }

export const MAX_CHECKLIST_ITEMS = 40

export const SCOPE_LABEL: Record<ChecklistScope, string> = {
  trade: 'Per trade',
  day: 'Daily',
}

/** Offered on an empty checklist, so a new trader starts from something. */
export const SUGGESTIONS: { label: string; scope: ChecklistScope }[] = [
  { label: 'Pre-Market Analysis', scope: 'day' },
  { label: 'Daily Bias', scope: 'day' },
  { label: 'Power of 3 (Accumulation, Manipulation, Distribution)', scope: 'day' },
  { label: 'Economic news checked', scope: 'day' },
  { label: 'FVG', scope: 'trade' },
  { label: 'IFVG', scope: 'trade' },
  { label: 'Liquidity sweep', scope: 'trade' },
  { label: 'Market structure shift', scope: 'trade' },
  { label: 'Order block', scope: 'trade' },
  { label: 'SMT divergence', scope: 'trade' },
]

export function newItemId(): string {
  return `c${Date.now().toString(36)}${Math.random().toString(36).slice(2, 7)}`
}

export function toChecklist(value: unknown): ChecklistItem[] {
  if (!Array.isArray(value)) return []
  return value.flatMap((row: Record<string, unknown>) =>
    typeof row?.id === 'string' && typeof row.label === 'string'
      ? [{ id: row.id, label: row.label, scope: row.scope === 'day' ? 'day' : 'trade' } as ChecklistItem]
      : [],
  )
}

/* ------------------------------------------------------------ daily ticks */

/** Ticked day-scope item ids, keyed by YYYY-MM-DD. */
export type DayTicks = Record<string, string[]>

type DaysWire = { items: { day: string; checked: string[] }[] }

/**
 * The daily ticks for the last year, and a way to change one date.
 *
 * A tick is shown at once and saved behind it; a failed save puts the day
 * back the way it was and reports why.
 */
export function useChecklistDays(enabled = true) {
  const [days, setDays] = useState<DayTicks>({})
  const [loading, setLoading] = useState(enabled)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (!enabled) return
    let live = true
    apiFetch<DaysWire>('/api/v1/checklist/days')
      .then((wire) => {
        if (!live) return
        setDays(Object.fromEntries(wire.items.map((row) => [row.day, row.checked])))
        setLoading(false)
      })
      .catch(() => {
        if (!live) return
        setError('Could not load your daily checklist.')
        setLoading(false)
      })
    return () => {
      live = false
    }
  }, [enabled])

  const setDay = useCallback(async (day: string, checked: string[]) => {
    let before: string[] = []
    setDays((current) => {
      before = current[day] ?? []
      return { ...current, [day]: checked }
    })
    try {
      await apiFetch(`/api/v1/checklist/days/${day}`, { method: 'PUT', body: { checked } })
    } catch (cause) {
      setDays((current) => ({ ...current, [day]: before }))
      throw cause
    }
  }, [])

  return { days, loading, error, setDay }
}

/* ------------------------------------------------------------------ stats */

export type ItemStats = {
  item: ChecklistItem
  /** Closed trades this item was done for. */
  done: number
  /** Closed trades it was not done for. */
  skipped: number
  winRateDone: number | null
  winRateSkipped: number | null
  plDone: number
  plSkipped: number
}

export type ChecklistSummary = {
  rows: ItemStats[]
  /** Closed trades with every item done — per-trade ticks and that day's preparation. */
  full: number
  closed: number
  winRateFull: number | null
  winRatePartial: number | null
  plFull: number
  plPartial: number
}

function isDone(item: ChecklistItem, trade: StoredTrade, days: DayTicks): boolean {
  if (item.scope === 'trade') return trade.checklist.includes(item.id)
  const when = tradeDate(trade)
  return when !== null && (days[dayKey(when)] ?? []).includes(item.id)
}

function winRate(trades: StoredTrade[]): number | null {
  if (trades.length === 0) return null
  return (trades.filter((trade) => (trade.netPl ?? 0) > 0).length / trades.length) * 100
}

function total(trades: StoredTrade[]): number {
  return trades.reduce((sum, trade) => sum + (trade.netPl ?? 0), 0)
}

/** How each item, and the checklist as a whole, lines up with results. Open trades are left out. */
export function summariseChecklist(
  items: ChecklistItem[],
  trades: StoredTrade[],
  days: DayTicks,
): ChecklistSummary {
  const closed = trades.filter((trade) => trade.netPl !== null)

  const rows = items.map((item) => {
    const done = closed.filter((trade) => isDone(item, trade, days))
    const skipped = closed.filter((trade) => !isDone(item, trade, days))
    return {
      item,
      done: done.length,
      skipped: skipped.length,
      winRateDone: winRate(done),
      winRateSkipped: winRate(skipped),
      plDone: total(done),
      plSkipped: total(skipped),
    }
  })

  const full = items.length === 0 ? [] : closed.filter((trade) => items.every((item) => isDone(item, trade, days)))
  const partial = closed.filter((trade) => !full.includes(trade))

  return {
    rows,
    full: full.length,
    closed: closed.length,
    winRateFull: winRate(full),
    winRatePartial: winRate(partial),
    plFull: total(full),
    plPartial: total(partial),
  }
}
