import { reactive, ref, watch } from 'vue'
import type { Booking, BookingStatus, Profile, SalonData, Service, Settings } from './types'
import { sampleOff, seed } from './seed'
import { defaultCover } from './cover'
import { toDateStr } from './time'
import { canPlace, type SlotOptions } from './slots'

/**
 * 雛形的資料層：資料只放在這台裝置的瀏覽器。
 * 之後接 Supabase 時換掉這個檔案，畫面和空檔計算不用動；
 * 重複預約要由資料庫再擋一次，前端檢查擋不住兩個人同時送出。
 */
const KEY = 'salon-booking-prototype-v1'
const uid = () => Math.random().toString(36).slice(2, 10)

/** 舊版的休假是一天一筆，也沒有封面 */
function upgradeSettings(s: Settings & { daysOff?: string[] }, bookings: Booking[]): Settings {
  const { daysOff = [], ...rest } = s
  const clash = (from: string, to: string) => bookings.some(b => b.status === 'booked' && b.date >= from && b.date <= to)
  return {
    ...rest,
    cover: s.cover ?? defaultCover(),
    off: s.off ?? [...daysOff.map(d => ({ id: uid(), from: d, to: d, mark: '' })), ...sampleOff(toDateStr(new Date())).filter(o => !clash(o.from, o.to))],
  }
}

/** 補上舊版資料沒有的欄位，試過舊雛形的人資料不會不見 */
const upgrade = (d: SalonData): SalonData => ({
  ...d,
  waiting: d.waiting ?? [],
  profiles: d.profiles ?? {},
  settings: upgradeSettings(d.settings, d.bookings),
  bookings: d.bookings.map(b => ({ ...b, createdAt: b.createdAt ?? '' })),
})

function load(): SalonData {
  try {
    const raw = localStorage.getItem(KEY)
    if (raw) return upgrade(JSON.parse(raw) as SalonData)
  } catch { /* 沒有 localStorage 時用示範資料 */ }
  return seed(new Date())
}

export const data = reactive<SalonData>(load())
export const now = ref(new Date())
setInterval(() => (now.value = new Date()), 30_000)

watch(data, v => {
  try { localStorage.setItem(KEY, JSON.stringify(v)) } catch { /* 存不了就只留在記憶體 */ }
}, { deep: true })

export function resetDemo() { Object.assign(data, seed(new Date())) }
export function restore(v: SalonData) { Object.assign(data, upgrade(v)) }

const digits = (s: string) => s.replace(/\D/g, '')
export const BLOCKED = '這個號碼目前不能線上預約，請直接聯絡髮型師。'
export const TAKEN = '這個時段剛剛被訂走了，請再選一個時間。'

export interface NewBooking {
  service: Service; date: string; start: number
  name: string; phone: string; ig: string; note: string; source: Booking['source']
}

const opts = (staff: boolean, ignoreId?: string): SlotOptions => ({ now: new Date(), staff, ignoreId })

export function createBooking(n: NewBooking): Booking {
  if (n.source === 'web' && data.profiles[digits(n.phone)]?.blocked) throw new Error(BLOCKED)
  if (!canPlace(data, n.date, n.start, n.service.minutes, opts(n.source === 'manual'))) throw new Error(TAKEN)
  let code: string
  do code = String(1000 + Math.floor(Math.random() * 9000))
  while (data.bookings.some(b => b.code === code))
  const b: Booking = {
    id: uid(), code, serviceId: n.service.id, serviceName: n.service.name, minutes: n.service.minutes, price: n.service.price,
    date: n.date, start: n.start, name: n.name.trim(), phone: n.phone.replace(/\D/g, ''), ig: n.ig.trim().replace(/^@/, ''),
    note: n.note.trim(), status: 'booked', source: n.source, createdAt: new Date().toISOString(),
  }
  data.bookings.push(b)
  return data.bookings[data.bookings.length - 1]
}

export function moveBooking(b: Booking, date: string, start: number, staff: boolean) {
  if (!canPlace(data, date, start, b.minutes, opts(staff, b.id))) throw new Error(TAKEN)
  b.date = date
  b.start = start
}

export const setStatus = (b: Booking, s: BookingStatus) => { b.status = s }

export function addBlock(date: string, start: number, end: number, reason: string) {
  data.blocks.push({ id: uid(), date, start, end, reason: reason.trim() || '保留' })
}
export const removeBlock = (id: string) => { data.blocks = data.blocks.filter(b => b.id !== id) }

export function joinWaiting(w: { date: string; service: Service; name: string; phone: string }) {
  const phone = digits(w.phone)
  if (data.profiles[phone]?.blocked) throw new Error(BLOCKED)
  if (data.waiting.some(x => x.date === w.date && x.phone === phone)) return
  data.waiting.push({ id: uid(), date: w.date, serviceId: w.service.id, serviceName: w.service.name, name: w.name.trim(), phone, createdAt: new Date().toISOString() })
}
export const leaveWaiting = (id: string) => { data.waiting = data.waiting.filter(w => w.id !== id) }

export const profileOf = (phone: string): Profile => data.profiles[phone] ?? { note: '', tags: [], blocked: false }
export const saveProfile = (phone: string, p: Partial<Profile>) => { data.profiles[phone] = { ...profileOf(phone), ...p } }

export function addOff(from: string, to: string, mark: string) {
  data.settings.off.push({ id: uid(), from, to: to < from ? from : to, mark })
}
export const removeOff = (id: string) => { data.settings.off = data.settings.off.filter(o => o.id !== id) }

export const addService = () =>
  data.services.push({ id: uid(), name: '新服務', minutes: 60, price: 0, active: true })

export const findBooking = (phone: string, code: string) =>
  data.bookings.find(b => b.phone === phone.replace(/\D/g, '') && b.code === code.trim())
