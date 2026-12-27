import type { Booking, SalonData, TimeOff } from './types'
import { defaultCover } from './cover'
import { addDays, parseDate, toDateStr } from './time'
import { canPlace, isClosed } from './slots'

/** 示範的休假：一天休息，一趟出國 */
export const sampleOff = (today: string): TimeOff[] => [
  { id: 'off-rest', from: addDays(today, 13), to: addDays(today, 13), mark: '' },
  { id: 'off-trip', from: addDays(today, 23), to: addDays(today, 27), mark: 'JP' },
]

/** 示範資料：日期跟著今天走，人名、電話、價格都是編的。 */
export function seed(now: Date): SalonData {
  const today = toDateStr(now)
  const day = (open: boolean, start = 11 * 60, end = 20 * 60) => ({ open, start, end })
  const data: SalonData = {
    services: [
      { id: 'cut', name: '剪髮', minutes: 60, price: 800, active: true },
      { id: 'washcut', name: '洗髮＋剪髮', minutes: 90, price: 1100, active: true },
      { id: 'color', name: '染髮', minutes: 150, price: 2800, active: true },
      { id: 'perm', name: '燙髮', minutes: 180, price: 3500, active: true },
    ],
    bookings: [],
    blocks: [],
    waiting: [],
    profiles: {},
    settings: {
      hours: [day(true, 11 * 60, 18 * 60), day(false), day(true), day(true), day(true), day(true), day(true)],
      off: sampleOff(today),
      cover: defaultCover(),
      step: 30,
      leadHours: 3,
      horizonDays: 42,
      changeHours: 24,
    },
  }

  const people = [
    ['林小姐', 'cut', 690], ['陳先生', 'washcut', 780], ['黃小姐', 'color', 900],
    ['吳先生', 'cut', 660], ['張小姐', 'perm', 840], ['王先生', 'cut', 1050],
    ['李小姐', 'washcut', 720], ['蔡先生', 'cut', 870], ['許小姐', 'color', 660],
    ['鄭先生', 'cut', 960], ['謝小姐', 'cut', 660], ['周先生', 'washcut', 1020],
  ] as const
  const stampAt = (date: string, hour: number) => { const d = parseDate(date); d.setHours(hour, 5 + (hour * 7) % 50); return d.toISOString() }
  const phoneOf = (n: number) => `09125550${10 + n}`
  let i = 0
  for (let n = 0; n < 12 && i < people.length; n++) {
    const date = addDays(today, n)
    if (isClosed(data, date)) continue
    for (let k = 0; k < (n % 3 === 0 ? 3 : 2) && i < people.length; k++, i++) {
      const [name, sid, start] = people[i]
      const s = data.services.find(x => x.id === sid)!
      // 示範資料允許落在今天稍早，所以用當天 0 點當作現在
      if (!canPlace(data, date, start, s.minutes, { now: new Date(0), staff: true })) continue
      const b: Booking = {
        id: `seed-${i}`, code: String(4100 + i * 37), serviceId: s.id, serviceName: s.name, minutes: s.minutes,
        price: s.price, date, start, name, phone: phoneOf(i), ig: '', note: i === 2 ? '想染深一點' : '',
        status: 'booked', source: i % 3 === 1 ? 'manual' : 'web', createdAt: stampAt(addDays(today, -1 - (i % 5)), 10 + i),
      }
      data.bookings.push(b)
    }
  }

  // 之前來過的紀錄，讓後台看得出新客和熟客
  people.forEach(([name, sid, start], n) => {
    const s = data.services.find(x => x.id === sid)!
    for (let k = 1; k <= n % 4; k++) {
      const date = addDays(today, -28 * k - n)
      if (!canPlace(data, date, start, s.minutes, { now: new Date(0), staff: true })) continue
      data.bookings.push({
        id: `past-${n}-${k}`, code: String(6000 + n * 10 + k), serviceId: s.id, serviceName: s.name, minutes: s.minutes, price: s.price,
        date, start, name, phone: phoneOf(n), ig: '', note: '', status: n === 5 && k === 1 ? 'noshow' : 'done', source: 'web', createdAt: stampAt(addDays(date, -7), 12),
      })
    }
  })
  data.profiles[phoneOf(2)] = { note: '上次染 6 號棕，想再深一點。', tags: ['染髮', '喜歡安靜'], blocked: false }
  data.profiles[phoneOf(3)] = { note: '兩側推短，上面留 5 公分。', tags: ['推剪'], blocked: false }

  const busy = data.bookings.find(b => b.date > today)
  if (busy) data.waiting.push({ id: 'wait-0', date: busy.date, serviceId: 'cut', serviceName: '剪髮', name: '何小姐', phone: '0912555040', createdAt: stampAt(addDays(today, -1), 20) })
  return data
}
