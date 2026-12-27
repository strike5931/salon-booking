import { describe, expect, it } from 'vitest'
import { canPlace, customerCanChange, freeSlots } from '../src/lib/slots'
import { seed } from '../src/lib/seed'
import type { Booking, SalonData } from '../src/lib/types'

// 2027-01-05 是週二，營業 11:00–20:00
const now = new Date(2027, 0, 4, 9, 0)
const TUE = '2027-01-05'
const make = (): SalonData => { const d = seed(now); return { ...d, bookings: [], blocks: [], settings: { ...d.settings, off: [] } } }
const booking = (p: Partial<Booking> = {}): Booking => ({
  id: 'a', code: '1234', serviceId: 'cut', serviceName: '剪髮', minutes: 60, price: 800, date: TUE, start: 720,
  name: '測試', phone: '0912555000', ig: '', note: '', status: 'booked', source: 'web', createdAt: '', ...p,
})

describe('空檔計算', () => {
  it('從開店排到剛好在打烊前做完', () => {
    const s = freeSlots(make(), TUE, 60, { now })
    expect(s[0]).toBe(660)
    expect(s.at(-1)).toBe(1140)
  })
  it('長的服務不會排到打烊後', () => {
    expect(freeSlots(make(), TUE, 180, { now }).at(-1)).toBe(1020)
  })
  it('擋掉重疊，但前後相接可以', () => {
    const d = make(); d.bookings.push(booking())
    const s = freeSlots(d, TUE, 60, { now })
    expect(s).toContain(660)
    expect(s).not.toContain(690)
    expect(s).not.toContain(720)
    expect(s).not.toContain(750)
    expect(s).toContain(780)
  })
  it('取消後時段放出來，沒來的不放', () => {
    const d = make(); d.bookings.push(booking({ status: 'cancelled' }))
    expect(freeSlots(d, TUE, 60, { now })).toContain(720)
    d.bookings[0].status = 'noshow'
    expect(freeSlots(d, TUE, 60, { now })).not.toContain(720)
  })
  it('改期時不會被自己擋住', () => {
    const d = make(); d.bookings.push(booking())
    expect(canPlace(d, TUE, 750, 60, { now })).toBe(false)
    expect(canPlace(d, TUE, 750, 60, { now, ignoreId: 'a' })).toBe(true)
  })
  it('公休日、休假和保留時段都不開放', () => {
    const d = make()
    expect(freeSlots(d, '2027-01-11', 60, { now })).toEqual([])
    d.blocks.push({ id: 'x', date: TUE, start: 780, end: 840, reason: '午餐' })
    expect(freeSlots(d, TUE, 60, { now })).not.toContain(810)
    d.settings.off.push({ id: 'o', from: TUE, to: '2027-01-07', mark: 'JP' })
    for (const day of [TUE, '2027-01-06', '2027-01-07']) expect(freeSlots(d, day, 60, { now })).toEqual([])
    expect(freeSlots(d, '2027-01-08', 60, { now }).length).toBeGreaterThan(0)
  })
  it('客人要提前預約，髮型師手動排不用', () => {
    const t = new Date(2027, 0, 5, 12, 10)
    expect(freeSlots(make(), TUE, 60, { now: t })[0]).toBe(930)
    expect(freeSlots(make(), TUE, 60, { now: t, staff: true })[0]).toBe(750)
  })
  it('超過開放天數不能約', () => {
    expect(freeSlots(make(), '2027-03-02', 60, { now })).toEqual([])
    expect(freeSlots(make(), '2027-03-02', 60, { now, staff: true }).length).toBeGreaterThan(0)
  })
  it('太接近預約時間客人不能自己改', () => {
    const d = make()
    expect(customerCanChange(d, booking(), now)).toBe(true)
    expect(customerCanChange(d, booking(), new Date(2027, 0, 4, 13, 0))).toBe(false)
  })
})

describe('示範資料', () => {
  it('不管哪天打開，預約都不會互相重疊', () => {
    for (let i = 0; i < 14; i++) {
      const d = seed(new Date(2026, 11, 27 + i, 10))
      expect(d.bookings.length).toBeGreaterThan(5)
      for (const b of d.bookings) expect(canPlace(d, b.date, b.start, b.minutes, { now: new Date(0), staff: true, ignoreId: b.id })).toBe(true)
    }
  })
})
