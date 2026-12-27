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
}

/** 髮型師自己保留、不開放預約的時段 */
export interface Block { id: string; date: string; start: number; end: number; reason: string }

export interface DayHours { open: boolean; start: number; end: number }

export interface Settings {
  /** 索引 0 是週日 */
  hours: DayHours[]
  daysOff: string[]
  step: number
  leadHours: number
  horizonDays: number
  changeHours: number
}

export interface SalonData { services: Service[]; bookings: Booking[]; blocks: Block[]; settings: Settings }
