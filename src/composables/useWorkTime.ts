import { ref } from 'vue'
import * as api from '../api/client'
import type { AttendanceRecord, ShiftDay } from '../api/types'
import { addDays, endOfMonth, startOfMonth, startOfWeek } from '../domain/dates'
import { summarizePeriod, type PeriodSummary } from '../domain/hours'
import { errorMessage, useSession } from './useSession'

const EMPTY: PeriodSummary = { actualHours: 0, predictedHours: 0, earnings: 0 }

/** Worked and planned hours plus the schedule shown in the calendar (attendance from the previous month on). */
export function useWorkTime() {
  const { withToken } = useSession()

  const shifts = ref<ShiftDay[]>([])
  const attendance = ref<AttendanceRecord[]>([])
  const month = ref(EMPTY)
  const week = ref(EMPTY)
  const previousMonth = ref(EMPTY)
  const lastUpdated = ref('')
  const isLoading = ref(false)
  const error = ref('')

  async function load(): Promise<void> {
    isLoading.value = true
    error.value = ''

    const today = new Date()
    const monthStart = startOfMonth(today)
    const previousMonthStart = startOfMonth(addDays(monthStart, -1))
    const weekStart = startOfWeek(today)

    try {
      const [schedule, records] = await withToken((token) =>
        Promise.all([api.fetchShifts(token), api.fetchAttendance(token, previousMonthStart)]),
      )

      shifts.value = schedule
      attendance.value = records
      month.value = summarizePeriod({ start: monthStart, end: endOfMonth(today) }, schedule, records)
      week.value = summarizePeriod({ start: weekStart, end: addDays(weekStart, 6) }, schedule, records)
      previousMonth.value = summarizePeriod(
        { start: previousMonthStart, end: endOfMonth(previousMonthStart) },
        schedule,
        records,
      )
      lastUpdated.value = new Date().toLocaleString('pl-PL')
    } catch (e) {
      error.value = errorMessage(e, 'Nie udało się pobrać danych.')
    } finally {
      isLoading.value = false
    }
  }

  return { shifts, attendance, month, week, previousMonth, lastUpdated, isLoading, error, load }
}
