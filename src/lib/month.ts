import type { SalonData } from './types'
import { isClosed, offOn } from './slots'
import { markIcon } from './marks'
import { addDays, parseDate, toDateStr, weekday } from './time'

/** 月份用「年 × 12 ＋ 月」表示，前後翻頁直接加減 */
export const EN = ['JANUARY', 'FEBRUARY', 'MARCH', 'APRIL', 'MAY', 'JUNE', 'JULY', 'AUGUST', 'SEPTEMBER', 'OCTOBER', 'NOVEMBER', 'DECEMBER']
export const monthOf = (d: string) => { const x = parseDate(d); return x.getFullYear() * 12 + x.getMonth() }
export const firstOf = (m: number) => toDateStr(new Date(Math.floor(m / 12), m % 12, 1))
export const leadOf = (m: number) => weekday(firstOf(m))
export const short = (d: string) => { const x = parseDate(d); return `${x.getMonth() + 1}/${x.getDate()}` }

export function monthDays(data: SalonData, m: number) {
  const from = firstOf(m)
  const n = parseDate(addDays(firstOf(m + 1), -1)).getDate()
  return Array.from({ length: n }, (_, i) => {
    const d = addDays(from, i)
    const off = offOn(data, d)
    return { d, n: i + 1, off, closed: isClosed(data, d), flag: off ? markIcon(off.mark) : '' }
  })
}

/** 這個月有哪幾趟出國 */
export function tripsIn(data: SalonData, m: number) {
  const a = firstOf(m), b = addDays(firstOf(m + 1), -1)
  return data.settings.off.filter(o => o.mark && o.from <= b && o.to >= a).sort((x, y) => (x.from < y.from ? -1 : 1))
}
