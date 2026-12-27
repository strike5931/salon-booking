import type { SalonData, Booking } from './types'
import { addDays, at, toDateStr, weekday } from './time'

export interface SlotOptions {
  now: Date
  /** 改期時忽略自己原本佔的時段 */
  ignoreId?: string
  /** 髮型師手動安排時，不受「最晚提前幾小時」和開放天數限制 */
  staff?: boolean
}

export const overlaps = (aStart: number, aEnd: number, bStart: number, bEnd: number) => aStart < bEnd && bStart < aEnd

/** 已取消的預約會把時段放出來，其他狀態都算佔用 */
export const occupies = (b: Booking) => b.status !== 'cancelled'

export const offOn = (data: SalonData, date: string) => data.settings.off.find(o => o.from <= date && date <= o.to)

export const isClosed = (data: SalonData, date: string) =>
  !data.settings.hours[weekday(date)].open || !!offOn(data, date)

/** 這個時段能不能放進去。送出、改期都要再檢查一次，不能只信畫面上的空檔。 */
export function canPlace(data: SalonData, date: string, start: number, minutes: number, opt: SlotOptions): boolean {
  const { settings } = data
  if (isClosed(data, date)) return false
  const h = settings.hours[weekday(date)]
  const end = start + minutes
  if (start < h.start || end > h.end) return false

  const startsAt = at(date, start).getTime()
  const lead = opt.staff ? 0 : settings.leadHours * 3600_000
  if (startsAt < opt.now.getTime() + lead) return false
  if (!opt.staff && date > addDays(toDateStr(opt.now), settings.horizonDays)) return false

  if (data.blocks.some(b => b.date === date && overlaps(start, end, b.start, b.end))) return false
  return !data.bookings.some(
    b => b.id !== opt.ignoreId && b.date === date && occupies(b) && overlaps(start, end, b.start, b.start + b.minutes),
  )
}

export function freeSlots(data: SalonData, date: string, minutes: number, opt: SlotOptions): number[] {
  if (isClosed(data, date)) return []
  const h = data.settings.hours[weekday(date)]
  const out: number[] = []
  for (let t = h.start; t + minutes <= h.end; t += data.settings.step) {
    if (canPlace(data, date, t, minutes, opt)) out.push(t)
  }
  return out
}

/** 客人能不能自己改期或取消 */
export const customerCanChange = (data: SalonData, b: Booking, now: Date) =>
  b.status === 'booked' && at(b.date, b.start).getTime() - now.getTime() >= data.settings.changeHours * 3600_000
