import { reactive, ref, watch } from 'vue'
import type { Booking, BookingStatus, SalonData, Service } from './types'
import { seed } from './seed'
import { canPlace, type SlotOptions } from './slots'

/**
 * 雛形的資料層：資料只放在這台裝置的瀏覽器。
 * 之後接 Supabase 時換掉這個檔案，畫面和空檔計算不用動；
 * 重複預約要由資料庫再擋一次，前端檢查擋不住兩個人同時送出。
 */
const KEY = 'salon-booking-prototype-v1'
const uid = () => Math.random().toString(36).slice(2, 10)

function load(): SalonData {
  try {
    const raw = localStorage.getItem(KEY)
    if (raw) return JSON.parse(raw) as SalonData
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
export function restore(v: SalonData) { Object.assign(data, v) }

export const TAKEN = '這個時段剛剛被訂走了，請再選一個時間。'

export interface NewBooking {
  service: Service; date: string; start: number
  name: string; phone: string; ig: string; note: string; source: Booking['source']
}

const opts = (staff: boolean, ignoreId?: string): SlotOptions => ({ now: new Date(), staff, ignoreId })

export function createBooking(n: NewBooking): Booking {
  if (!canPlace(data, n.date, n.start, n.service.minutes, opts(n.source === 'manual'))) throw new Error(TAKEN)
  let code: string
  do code = String(1000 + Math.floor(Math.random() * 9000))
  while (data.bookings.some(b => b.code === code))
  const b: Booking = {
    id: uid(), code, serviceId: n.service.id, serviceName: n.service.name, minutes: n.service.minutes, price: n.service.price,
    date: n.date, start: n.start, name: n.name.trim(), phone: n.phone.replace(/\D/g, ''), ig: n.ig.trim().replace(/^@/, ''),
    note: n.note.trim(), status: 'booked', source: n.source,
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

export const addService = () =>
  data.services.push({ id: uid(), name: '新服務', minutes: 60, price: 0, active: true })

export const findBooking = (phone: string, code: string) =>
  data.bookings.find(b => b.phone === phone.replace(/\D/g, '') && b.code === code.trim())
