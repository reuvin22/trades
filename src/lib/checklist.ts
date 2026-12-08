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

/* ------------------------------------------------------- timeframe reads */

/** The charts read top-down, highest first. Mirrors the API's list. */
export const TIMEFRAMES = ['1D', '4H', '1H', '30m', '15m', '5m', '1m'] as const
export type Timeframe = (typeof TIMEFRAMES)[number]

/**
 * What each timeframe is read for, until the trader edits its list: the
 * higher timeframes give the bias, the middle ones the trend, the lower ones
 * the entry.
 */
export const DEFAULT_TIMEFRAME_OPTIONS: Record<Timeframe, string[]> = {
  '1D': ['Bullish bias', 'Bearish bias', 'Neutral'],
  '4H': ['Bullish bias', 'Bearish bias', 'Accumulation', 'Manipulation', 'Distribution'],
  '1H': ['Uptrend', 'Downtrend', 'Range'],
  '30m': ['Uptrend', 'Downtrend', 'Range'],
  '15m': ['FVG', 'IFVG', 'Liquidity sweep', 'Market structure shift'],
  '5m': ['FVG', 'Order block', 'Market structure shift', 'Confirmation'],
  '1m': ['Long entry', 'Short entry', 'Confirmation'],
}

/** Each timeframe's own list; one never edited is absent and gets the defaults. */
export type TimeframeStrategy = { timeframes: Timeframe[]; options: Partial<Record<Timeframe, string[]>> }
export type TimeframeRead = { timeframe: Timeframe; picks: string[] }

export const EMPTY_STRATEGY: TimeframeStrategy = { timeframes: [], options: {} }

function isTimeframe(value: unknown): value is Timeframe {
  return TIMEFRAMES.includes(value as Timeframe)
}

/** The reads offered on one timeframe: the trader's list, or its defaults until they edit it. */
export function optionsFor(strategy: TimeframeStrategy, timeframe: Timeframe): string[] {
  return strategy.options[timeframe] ?? DEFAULT_TIMEFRAME_OPTIONS[timeframe]
}

export function toStrategy(value: unknown): TimeframeStrategy {
  const row = (value ?? {}) as Record<string, unknown>
  const timeframes = Array.isArray(row.timeframes) ? row.timeframes.filter(isTimeframe) : []
  const options: TimeframeStrategy['options'] = {}
  if (row.options && typeof row.options === 'object' && !Array.isArray(row.options)) {
    for (const [timeframe, list] of Object.entries(row.options)) {
      if (isTimeframe(timeframe) && Array.isArray(list)) options[timeframe] = list.map(String)
    }
  }
  return { timeframes, options }
}

export function toReads(value: unknown): TimeframeRead[] {
  if (!Array.isArray(value)) return []
  return value.flatMap((row: Record<string, unknown>) =>
    isTimeframe(row?.timeframe) && Array.isArray(row.picks)
      ? [{ timeframe: row.timeframe, picks: row.picks.map(String) }]
      : [],
  )
}

/** Flip one pick on one timeframe, keeping the list highest timeframe first. */
export function togglePick(reads: TimeframeRead[], timeframe: Timeframe, pick: string): TimeframeRead[] {
  const current = reads.find((read) => read.timeframe === timeframe)?.picks ?? []
  const picks = current.includes(pick) ? current.filter((entry) => entry !== pick) : [...current, pick]
  const others = reads.filter((read) => read.timeframe !== timeframe)
  const next = picks.length ? [...others, { timeframe, picks }] : others
  return TIMEFRAMES.flatMap((tf) => next.filter((read) => read.timeframe === tf))
}

export type ReadStats = { timeframe: Timeframe; pick: string; count: number; winRate: number | null; pl: number }

/** Results for every timeframe and read logged, highest timeframe first, then most used. */
export function summariseReads(trades: StoredTrade[]): ReadStats[] {
  const groups = new Map<string, StoredTrade[]>()
  for (const trade of trades) {
    if (trade.netPl === null) continue
    for (const read of trade.timeframeReads) {
      for (const pick of read.picks) {
        const key = `${read.timeframe}\u0000${pick}`
        groups.set(key, [...(groups.get(key) ?? []), trade])
      }
    }
  }
  return [...groups.entries()]
    .map(([key, group]) => {
      const [timeframe, pick] = key.split('\u0000') as [Timeframe, string]
      return { timeframe, pick, count: group.length, winRate: winRate(group), pl: total(group) }
    })
    .sort((a, b) => TIMEFRAMES.indexOf(a.timeframe) - TIMEFRAMES.indexOf(b.timeframe) || b.count - a.count)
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

/* ------------------------------------------------------------------ usage */

export type ChecklistUsage = {
  /** Every trade in view, open ones included: using the checklist is about the entry, not the result. */
  trades: number
  /** Trades with at least one item done. */
  used: number
  /** Trades with a timeframe read logged. */
  withReads: number
  /** Distinct days with a trade, and how many of them had every daily item ticked. */
  tradingDays: number
  preparedDays: number
  /** Each item, most used first. */
  items: { item: ChecklistItem; count: number; rate: number }[]
}

/** How often the checklist, each item on it and the timeframe analysis are actually used. */
export function checklistUsage(items: ChecklistItem[], trades: StoredTrade[], days: DayTicks): ChecklistUsage {
  const daily = items.filter((item) => item.scope === 'day')
  const tradingDays = new Set(
    trades.map((trade) => tradeDate(trade)).filter((when): when is Date => when !== null).map(dayKey),
  )
  const preparedDays = daily.length
    ? [...tradingDays].filter((day) => daily.every((item) => (days[day] ?? []).includes(item.id))).length
    : 0
  const rate = (count: number) => (trades.length ? (count / trades.length) * 100 : 0)

  return {
    trades: trades.length,
    used: trades.filter((trade) => items.some((item) => isDone(item, trade, days))).length,
    withReads: trades.filter((trade) => trade.timeframeReads.length > 0).length,
    tradingDays: tradingDays.size,
    preparedDays,
    items: items
      .map((item) => {
        const count = trades.filter((trade) => isDone(item, trade, days)).length
        return { item, count, rate: rate(count) }
      })
      .sort((a, b) => b.rate - a.rate),
  }
}
