import type { AttendanceRecord, ShiftDay } from '../api/types'
import { apiDateKey, formatTime, isInRange, type DateRange } from './dates'

export const HOURLY_RATE = 31.4

export type PeriodSummary = {
  actualHours: number
  predictedHours: number
  earnings: number
}

export function summarizePeriod(range: DateRange, shifts: ShiftDay[], attendance: AttendanceRecord[]): PeriodSummary {
  const actualSeconds = attendance
    .filter((record) => isInRange(apiDateKey(record.BusinessDate), range))
    .reduce((total, record) => total + (record.NetComputableTime ?? 0), 0)

  const predictedMs = shifts
    .filter((day) => isInRange(apiDateKey(day.BusinessDate), range))
    .flatMap((day) => day.Shifts ?? [])
    .reduce((total, shift) => total + shiftLength(shift.StartDate, shift.EndDate), 0)

  const actualHours = actualSeconds / 3600
  return {
    actualHours,
    predictedHours: predictedMs / 3_600_000,
    earnings: actualHours * HOURLY_RATE,
  }
}

/** Net seconds worked per local day key; a day can have several attendance records. */
export function workedSecondsByDay(attendance: AttendanceRecord[]): Map<string, number> {
  const byDay = new Map<string, number>()
  for (const record of attendance) {
    const key = apiDateKey(record.BusinessDate)
    byDay.set(key, (byDay.get(key) ?? 0) + (record.NetComputableTime ?? 0))
  }
  return byDay
}

export type DayStats = {
  /** Planned shift times, e.g. "14:00–22:00"; several shifts are joined with a comma. */
  planned: string | null
  /** Clock-in to clock-out, e.g. "10:32–21:47"; null when nothing was recorded for the day. */
  clocked: string | null
  /** Net hours from attendance; null when nothing was recorded for the day. */
  workedHours: number | null
  breakHours: number | null
  /** Each break's times, e.g. "17:19–17:49". */
  breaks: string[]
}

export function dayStats(key: string, shifts: ShiftDay[], attendance: AttendanceRecord[]): DayStats {
  const dayShifts = shifts.find((day) => apiDateKey(day.BusinessDate) === key)?.Shifts ?? []
  const records = attendance.filter((record) => apiDateKey(record.BusinessDate) === key)
  const breaks = records.flatMap((record) => record.Breaks ?? [])
  const recorded = records.length > 0

  return {
    planned: joinSpans(dayShifts.map((shift) => span(shift.StartDate, shift.EndDate))),
    clocked: joinSpans(records.map((record) => span(record.EntryDate, record.ExitDate))),
    workedHours: recorded ? sum(records.map((record) => record.NetComputableTime)) / 3600 : null,
    breakHours: recorded ? sum(breaks.map((item) => item.TotalTime)) / 3600 : null,
    breaks: breaks.map((item) => span(item.BreakInDate, item.BreakOutDate)).filter(Boolean),
  }
}

function span(start?: string | null, end?: string | null): string {
  if (!start) return ''
  return end ? `${formatTime(start)}–${formatTime(end)}` : `od ${formatTime(start)}`
}

function joinSpans(spans: string[]): string | null {
  return spans.filter(Boolean).join(', ') || null
}

function sum(values: (number | null | undefined)[]): number {
  return values.reduce<number>((total, value) => total + (value ?? 0), 0)
}

function shiftLength(start: string, end: string): number {
  const length = new Date(end).getTime() - new Date(start).getTime()
  return Number.isFinite(length) ? length : 0
}

/** "7 h 30 min": easier to read than decimals for a single day. */
export function formatDuration(hours: number): string {
  const minutes = Math.round(hours * 60)
  const h = Math.floor(minutes / 60)
  const m = minutes % 60
  if (h === 0) return `${m} min`
  return m === 0 ? `${h} h` : `${h} h ${m} min`
}

export function formatHours(value: number): string {
  return `${value.toFixed(2)} h`
}

const currency = new Intl.NumberFormat('pl-PL', { style: 'currency', currency: 'PLN' })

export function formatCurrency(value: number): string {
  return currency.format(value)
}

export function progress(actual: number, predicted: number): number {
  return predicted > 0 ? Math.min(Math.max(actual / predicted, 0), 1) : 0
}
