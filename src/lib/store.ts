import { reactive, ref, shallowRef, watch } from 'vue'
import type { Block, Booking, BookingStatus, Profile, SalonData, Service, Settings, Waiting } from './types'
import { auth, call, EXPIRED, live } from './api'
import { sampleOff, seed } from './seed'
import { defaultCover, type Cover } from './cover'
import { toDateStr } from './time'
import { canPlace, customerCanChange, type SlotOptions } from './slots'

/**
 * 資料層。畫面只用這個檔案，不用管資料放在哪裡：
 *   示範版（live 是 false）：資料只放在這台裝置的瀏覽器。
 *   正式版：讀寫 Supabase，規則由 supabase/migrations 裡的函式把關。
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

/** 正式版還沒讀到資料之前先放空的，畫面會等 session.ready */
const empty = (): SalonData => ({ ...seed(new Date()), services: [], bookings: [], blocks: [], waiting: [], profiles: {} })

export const data = reactive<SalonData>(live ? empty() : load())
export const now = ref(new Date())
setInterval(() => (now.value = new Date()), 30_000)

if (!live) {
  watch(data, v => {
    try { localStorage.setItem(KEY, JSON.stringify(v)) } catch { /* 存不了就只留在記憶體 */ }
  }, { deep: true })
}

export function resetDemo() { Object.assign(data, seed(new Date())) }
export function restore(v: SalonData) { if (!live) Object.assign(data, upgrade(v)) }

const digits = (s: string) => s.replace(/\D/g, '')
export const BLOCKED = '這個號碼目前不能線上預約，請直接聯絡髮型師。'
export const TAKEN = '這個時段剛剛被訂走了，請再選一個時間。'
const GONE = '找不到這筆預約，請確認手機和代碼。'

// 正式版：讀取 ------------------------------------------------------------

/** ready：讀過一次資料；owner：用髮型師帳號登入中；error：讀取或儲存失敗的說明 */
export const session = reactive({ ready: !live, owner: false, error: '' })

type State = { services: Service[]; settings: Settings; cover: Cover | null }
type Public = State & { busy: Pick<Booking, 'id' | 'date' | 'start' | 'minutes'>[] }
type Owner = State & Pick<SalonData, 'bookings' | 'blocks' | 'waiting' | 'profiles'>

/** 客人端只知道哪些時段有人，不知道是誰 */
const busyToBooking = (b: Public['busy'][number]): Booking => ({
  ...b, code: '', serviceId: '', serviceName: '', price: 0, name: '', phone: '', ig: '', note: '', status: 'booked', source: 'web', createdAt: '',
})

let hasCover = false
let turn = 0
export async function refresh() {
  if (!live) return
  // 還沒讀成功過，可能是打開時剛好斷線，要重新看一次有沒有登入
  if (!session.ready && (await auth.signedIn())) await enter()
  else await read(session.owner)
}
async function read(owner: boolean) {
  const mine = ++turn
  try {
    const args = { p_cover: !hasCover }
    let next: Partial<Owner> & State
    if (owner) next = await call<Owner>('owner_state', args)
    else {
      const { busy, ...rest } = await call<Public>('public_state', args)
      next = { ...rest, bookings: busy.map(busyToBooking), blocks: [], waiting: [], profiles: {} }
    }
    if (mine !== turn) return // 有更新的一次讀取在路上，這次的結果作廢
    apply(next)
    session.owner = owner
    session.ready = true
    if (!saving) session.error = ''
  } catch (e) {
    if (mine !== turn) return
    session.error = (e as Error).message
    if (session.owner && session.error === EXPIRED) {
      session.owner = false
      await refresh()
      session.error = EXPIRED
    }
  }
}

function apply({ services, settings, cover, bookings = [], ...rest }: Partial<Owner> & State) {
  // 同一筆預約沿用原本的物件，打開中的視窗才不會斷線
  const old = new Map(data.bookings.map(b => [b.id, b]))
  data.bookings = bookings.map(b => { const o = old.get(b.id); return o ? Object.assign(o, b) : b })
  Object.assign(data, rest)
  // 髮型師改到一半還沒存的設定不能被蓋掉
  if (!saving) {
    const c = hasCover ? data.settings.cover : cover ?? defaultCover()
    hasCover = true
    data.services = services
    data.settings = { ...settings, cover: c }
    savedSalon = salonJson()
    savedCover = JSON.stringify(c)
  }
}

export async function start() {
  if (!live) return
  await refresh()
  const again = () => { if (!document.hidden) void refresh() }
  setInterval(again, 60_000)
  document.addEventListener('visibilitychange', again)
}
/** 讀得到完整資料才算登入成功；不是髮型師的帳號就退回客人的身分 */
async function enter() {
  await read(true)
  if (session.owner) return ''
  const why = session.error
  await read(false)
  return why
}
export async function signIn(email: string, password: string) {
  await auth.signIn(email, password)
  const why = await enter()
  if (!why) return
  await auth.signOut()
  throw new Error(why)
}
export async function signOut() {
  await flush()
  await auth.signOut()
  session.owner = false
  Object.assign(data, { bookings: [], blocks: [], waiting: [], profiles: {} })
  await refresh()
}

// 正式版：營業設定直接在畫面上改，停手半秒後存起來 ------------------------

let savedSalon = '', savedCover = ''
let saving = false
let timer: ReturnType<typeof setTimeout> | undefined
const plain = () => { const { cover: _, ...settings } = data.settings; return { p_services: data.services, p_settings: settings } }
const salonJson = () => JSON.stringify(plain())

export async function flush() {
  clearTimeout(timer)
  if (!saving) return
  const salon = salonJson(), cover = JSON.stringify(data.settings.cover)
  try {
    if (salon !== savedSalon) await call('staff_salon', JSON.parse(salon))
    savedSalon = salon
    if (cover !== savedCover) await call('staff_cover', { p_cover: JSON.parse(cover) })
    savedCover = cover
    session.error = ''
    saving = salonJson() !== savedSalon || JSON.stringify(data.settings.cover) !== savedCover
    if (saving) later()
  } catch (e) {
    session.error = `剛剛改的設定還沒存到。${(e as Error).message}`
    timer = setTimeout(flush, 10_000)
  }
}
const later = () => { clearTimeout(timer); timer = setTimeout(flush, 500) }
if (live) {
  watch(() => [data.services, data.settings], () => {
    if (!session.owner || (salonJson() === savedSalon && JSON.stringify(data.settings.cover) === savedCover)) return
    saving = true
    later()
  }, { deep: true })
}

/** 後台的小動作：做完重新讀一次，失敗就把原因放到畫面上方 */
async function act(name: string, args: Record<string, unknown>) {
  try { await call(name, args) } catch (e) { await refresh(); session.error = (e as Error).message; return }
  await refresh()
}

// 預約 --------------------------------------------------------------------

export interface NewBooking {
  service: Service; date: string; start: number
  name: string; phone: string; ig: string; note: string; source: Booking['source']
}

/** 這位客人剛約好的那一筆 */
export const mine = shallowRef<Booking>()
const opts = (staff: boolean, ignoreId?: string): SlotOptions => ({ now: new Date(), staff, ignoreId })

export async function createBooking(n: NewBooking): Promise<Booking> {
  if (live) {
    try {
      const b = reactive(await call<Booking>(n.source === 'web' ? 'book' : 'staff_book', {
        p_service_id: n.service.id, p_date: n.date, p_start: n.start, p_name: n.name, p_phone: n.phone, p_ig: n.ig, p_note: n.note,
      }))
      if (n.source === 'web') mine.value = b
      return b
    } finally { await refresh() }
  }
  if (n.source === 'web' && data.profiles[digits(n.phone)]?.blocked) throw new Error(BLOCKED)
  if (!canPlace(data, n.date, n.start, n.service.minutes, opts(n.source === 'manual'))) throw new Error(TAKEN)
  let code: string
  do code = String(100000 + Math.floor(Math.random() * 900000))
  while (data.bookings.some(b => b.code === code))
  data.bookings.push({
    id: uid(), code, serviceId: n.service.id, serviceName: n.service.name, minutes: n.service.minutes, price: n.service.price,
    date: n.date, start: n.start, name: n.name.trim(), phone: digits(n.phone), ig: n.ig.trim().replace(/^@/, ''),
    note: n.note.trim(), status: 'booked', source: n.source, createdAt: new Date().toISOString(),
  })
  const b = data.bookings[data.bookings.length - 1]
  if (n.source === 'web') mine.value = b
  return b
}

export async function findBooking(phone: string, code: string): Promise<Booking | undefined> {
  if (live) { const b = await call<Booking | null>('find_booking', { p_phone: phone, p_code: code }); return b ? reactive(b) : undefined }
  return data.bookings.find(b => b.phone === digits(phone) && b.code === code.trim())
}

/** 客人自己改期、取消，用手機和代碼證明是本人 */
async function byCustomer(b: Booking, name: string, args: Record<string, unknown> = {}) {
  try {
    const r = await call<Booking | null>(name, { p_phone: b.phone, p_code: b.code, ...args })
    if (!r) throw new Error(GONE)
    Object.assign(b, r)
  } finally { await refresh() }
}

export async function moveBooking(b: Booking, date: string, start: number, staff: boolean) {
  if (live) {
    if (!staff) return byCustomer(b, 'move_booking', { p_date: date, p_start: start })
    try { Object.assign(b, await call<Booking>('staff_move', { p_id: b.id, p_date: date, p_start: start })) } finally { await refresh() }
    return
  }
  if (!canPlace(data, date, start, b.minutes, opts(staff, b.id))) throw new Error(TAKEN)
  Object.assign(b, { date, start })
}
/** 復原改期：原本的時間可能已經過了，所以不檢查營業時間 */
export async function moveBack(b: Booking, date: string, start: number) {
  if (live) await act('staff_move', { p_id: b.id, p_date: date, p_start: start })
  else Object.assign(b, { date, start })
}
export async function cancelMine(b: Booking) {
  if (live) return byCustomer(b, 'cancel_booking')
  // 畫面可能開著很久，按下去時再確認一次還在可取消的時間內
  if (!customerCanChange(data, b, new Date())) throw new Error('已經太接近預約時間，請直接聯絡髮型師。')
  b.status = 'cancelled'
}

// 後台 --------------------------------------------------------------------

export async function setStatus(b: Booking, s: BookingStatus) {
  b.status = s
  if (live) await act('staff_status', { p_id: b.id, p_status: s })
}

export async function addBlock(date: string, start: number, end: number, reason: string) {
  if (live) await act('staff_block', { p_date: date, p_start: start, p_end: end, p_reason: reason })
  else data.blocks.push({ id: uid(), date, start, end, reason: reason.trim() || '保留' })
}
export async function removeBlock(b: Block) {
  data.blocks = data.blocks.filter(x => x.id !== b.id)
  if (live) await act('staff_unblock', { p_id: b.id })
}

export async function joinWaiting(w: { date: string; service: Service; name: string; phone: string }) {
  if (live) {
    await call('join_waiting', { p_service_id: w.service.id, p_date: w.date, p_name: w.name, p_phone: w.phone })
    return
  }
  const phone = digits(w.phone)
  if (data.profiles[phone]?.blocked) throw new Error(BLOCKED)
  if (data.waiting.some(x => x.date === w.date && x.phone === phone)) return
  data.waiting.push({ id: uid(), date: w.date, serviceId: w.service.id, serviceName: w.service.name, name: w.name.trim(), phone, createdAt: new Date().toISOString() })
}
export async function leaveWaiting(id: string) {
  data.waiting = data.waiting.filter(w => w.id !== id)
  if (live) await act('staff_drop_waiting', { p_id: id })
}
export async function restoreWaiting(w: Waiting) {
  if (live) await act('staff_restore_waiting', { p_date: w.date, p_service_id: w.serviceId, p_service_name: w.serviceName, p_name: w.name, p_phone: w.phone })
  else data.waiting.push(w)
}

export const profileOf = (phone: string): Profile => data.profiles[phone] ?? { note: '', tags: [], blocked: false }
export async function saveProfile(phone: string, p: Partial<Profile>) {
  const v = { ...profileOf(phone), ...p }
  data.profiles[phone] = v
  if (live) await act('staff_profile', { p_phone: phone, p_note: v.note, p_tags: v.tags, p_blocked: v.blocked })
}

export function addOff(from: string, to: string, mark: string) {
  data.settings.off.push({ id: uid(), from, to: to < from ? from : to, mark })
}
export const removeOff = (id: string) => { data.settings.off = data.settings.off.filter(o => o.id !== id) }

export const addService = () =>
  data.services.push({ id: uid(), name: '新服務', minutes: 60, price: 0, active: !live })
