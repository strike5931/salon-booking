import type { Cover } from './cover'

/** 時間一律用「當天 0 點起算的分鐘數」，日期用 YYYY-MM-DD（店家當地時間）。 */
export interface Service { id: string; name: string; minutes: number; price: number; active: boolean }

export type BookingStatus = 'booked' | 'done' | 'noshow' | 'cancelled'

export interface Booking {
  id: string
  code: string
  serviceId: string
  serviceName: string
  minutes: number
  price: number
  date: string
  start: number
  name: string
  phone: string
  ig: string
  note: string
  status: BookingStatus
  source: 'web' | 'manual'
  /** 建立時間，ISO 字串 */
  createdAt: string
}

/** 當天約滿時，客人留下來等空檔 */
export interface Waiting {
  id: string
  date: string
  serviceId: string
  serviceName: string
  name: string
  phone: string
  createdAt: string
}

/** 髮型師替客人記的東西，用手機號碼對應 */
export interface Profile { note: string; tags: string[]; blocked: boolean }

/** 髮型師自己保留、不開放預約的時段 */
export interface Block { id: string; date: string; start: number; end: number; reason: string }

export interface DayHours { open: boolean; start: number; end: number }

/** 一段休假，頭尾兩天都算。mark 見 marks.ts */
export interface TimeOff { id: string; from: string; to: string; mark: string }

export interface Settings {
  /** 索引 0 是週日 */
  hours: DayHours[]
  off: TimeOff[]
  cover: Cover
  step: number
  leadHours: number
  horizonDays: number
  changeHours: number
}

export interface SalonData { services: Service[]; bookings: Booking[]; blocks: Block[]; waiting: Waiting[]; profiles: Record<string, Profile>; settings: Settings }
