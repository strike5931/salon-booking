import type { Booking, SalonData } from './types'

export interface Customer {
  phone: string
  name: string
  visits: number
  noshow: number
  cancelled: number
  /** 最近一次來的日期，沒來過是空字串 */
  last: string
  history: Booking[]
}

/** 用手機號碼把預約歸到同一位客人，沒留手機的不算 */
export function customers(data: SalonData): Customer[] {
  const map = new Map<string, Booking[]>()
  for (const b of data.bookings) if (b.phone) map.set(b.phone, [...(map.get(b.phone) ?? []), b])
  return [...map].map(([phone, list]) => {
    const history = [...list].sort((a, b) => b.date.localeCompare(a.date) || b.start - a.start)
    const count = (s: Booking['status']) => history.filter(b => b.status === s).length
    return { phone, name: history[0].name, visits: count('done'), noshow: count('noshow'), cancelled: count('cancelled'), last: history.find(b => b.status === 'done')?.date ?? '', history }
  })
}
export const visitLabel = (c?: Customer) => (!c || !c.visits ? '新客' : `來過 ${c.visits} 次`)
