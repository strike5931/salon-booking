import { beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { OWNER, startDb, STRANGER } from './pg'
import { freeSlots } from '../src/lib/slots'
import type { Booking, SalonData } from '../src/lib/types'

let t: Awaited<ReturnType<typeof startDb>>
const call = <T = any>(uid: string, name: string, args?: Record<string, unknown>) => t.rpc(uid, name, args) as Promise<T>

/** 找一個離現在 days 天以後、有營業的日子 */
const day = (days: number) => {
  const d = new Date(Date.now() + 8 * 3600_000 + days * 86400_000)
  if (d.getUTCDay() === 1) d.setUTCDate(d.getUTCDate() + 1)
  return d.toISOString().slice(0, 10)
}
const me = (p: object = {}) => ({ p_service_id: 'cut', p_date: day(5), p_start: 720, p_name: '測試', p_phone: '0912-555-001', ...p })

beforeAll(async () => { t = await startDb() })
beforeEach(async () => {
  await t.db.exec(`truncate public.bookings, public.blocks, public.waiting, public.profiles, public.lookup_fails;
    update public.salon set services = (select jsonb_agg(s || '{"active":true}') from jsonb_array_elements(services) s), settings = settings || '{"off":[]}';`)
})

describe('權限', () => {
  it('客人不能直接讀寫表格，也不能呼叫髮型師的函式', async () => {
    for (const role of ['anon', 'authenticated']) for (const table of ['salon', 'owners', 'bookings', 'blocks', 'waiting', 'profiles', 'lookup_fails'])
      await expect(t.db.transaction(async tx => { await tx.exec(`set local role ${role}`); await tx.query(`select * from public.${table}`) })).rejects.toThrow(/permission denied/)
    const { rows } = await t.db.query<{ name: string; anon: boolean; auth: boolean; definer: boolean }>(
      `select proname as name, has_function_privilege('anon', oid, 'execute') as anon, has_function_privilege('authenticated', oid, 'execute') as auth, prosecdef as definer
       from pg_proc where pronamespace = 'public'::regnamespace and prolang <> (select oid from pg_language where lanname = 'c')`)
    expect(rows.filter(r => r.anon).map(r => r.name).sort()).toEqual(['book', 'cancel_booking', 'find_booking', 'join_waiting', 'move_booking', 'public_state'])
    expect(rows.every(r => r.auth && r.definer)).toBe(true)
  })
  it('登入了但不是髮型師，每個後台函式都會被擋', async () => {
    const id = OWNER
    const calls: [string, object][] = [
      ['owner_state', {}], ['staff_book', me()], ['staff_move', { p_id: id, p_date: day(5), p_start: 720 }], ['staff_status', { p_id: id, p_status: 'done' }],
      ['staff_block', { p_date: day(5), p_start: 1, p_end: 2, p_reason: '' }], ['staff_unblock', { p_id: id }], ['staff_drop_waiting', { p_id: id }],
      ['staff_restore_waiting', { p_date: day(5), p_service_id: 'cut', p_service_name: '剪髮', p_name: 'x', p_phone: '1' }],
      ['staff_profile', { p_phone: '1', p_note: '', p_tags: [], p_blocked: false }], ['staff_salon', { p_services: [{}], p_settings: {} }], ['staff_cover', { p_cover: {} }],
    ]
    const { rows } = await t.db.query<{ n: number }>(`select count(*)::int n from pg_proc where pronamespace = 'public'::regnamespace and (proname like 'staff\\_%' or proname = 'owner_state')`)
    expect(calls.length).toBe(rows[0].n)
    for (const [name, args] of calls) await expect(call(STRANGER, name, args as Record<string, unknown>), name).rejects.toThrow('不是髮型師')
  })
  it('客人看得到哪些時段有人，看不到是誰', async () => {
    await call('', 'book', me({ p_note: '秘密' }))
    await call(OWNER, 'staff_block', { p_date: day(6), p_start: 720, p_end: 780, p_reason: '看醫生' })
    const s = await call('', 'public_state')
    expect(s.busy).toHaveLength(2)
    expect(Object.keys(s.busy[0]).sort()).toEqual(['date', 'id', 'minutes', 'start'])
    expect(JSON.stringify(s)).not.toMatch(/測試|0912|秘密|看醫生/)
  })
})

describe('客人預約', () => {
  it('預約、查詢、改期、取消', async () => {
    const b = await call<Booking>('', 'book', me())
    expect(b).toMatchObject({ date: day(5), start: 720, phone: '0912555001', status: 'booked', source: 'web', minutes: 60 })
    expect(b.code).toMatch(/^\d{6}$/)
    expect(await call('', 'find_booking', { p_phone: '0912555001', p_code: '000000' })).toBe(null)
    const key = { p_phone: '0912555001', p_code: b.code }
    expect(await call('', 'find_booking', key)).toMatchObject({ id: b.id })
    expect(await call('', 'move_booking', { ...key, p_date: day(5), p_start: 750 })).toMatchObject({ start: 750 }) // 和自己原本的時間重疊也可以
    expect(await call('', 'cancel_booking', key)).toMatchObject({ status: 'cancelled' })
    await expect(call('', 'move_booking', { ...key, p_date: day(5), p_start: 720 })).rejects.toThrow('太接近')
    await call('', 'book', me({ p_start: 750 })) // 取消後時段放出來
  })
  it('同一個時段只能約一次，資料庫本身也擋得住', async () => {
    await call('', 'book', me())
    await expect(call('', 'book', me({ p_start: 750, p_phone: '0912555002' }))).rejects.toThrow('剛剛被訂走')
    await expect(call(OWNER, 'staff_book', me({ p_start: 690 }))).rejects.toThrow(/no_overlap/)
    await call(OWNER, 'staff_book', me({ p_start: 660 }))
  })
  it('不收的情況：太近、太遠、公休、休假、沒對齊、資料不對、被暫停、一次約太多', async () => {
    await expect(call('', 'book', me({ p_date: day(60) }))).rejects.toThrow('訂走')
    await expect(call('', 'book', me({ p_date: '2020-01-01' }))).rejects.toThrow('訂走')
    await expect(call('', 'book', me({ p_start: 0 }))).rejects.toThrow('訂走')
    await expect(call('', 'book', me({ p_start: 725 }))).rejects.toThrow('訂走')
    await expect(call('', 'book', me({ p_start: null }))).rejects.toThrow('訂走')
    await expect(call('', 'book', me({ p_name: ' ' }))).rejects.toThrow('姓名')
    await expect(call('', 'book', me({ p_phone: '12345' }))).rejects.toThrow('手機')
    await expect(call('', 'book', me({ p_service_id: 'nope' }))).rejects.toThrow('沒有開放')
    await t.db.query(`update public.salon set settings = settings || jsonb_build_object('off', jsonb_build_array(jsonb_build_object('id', 'x', 'from', $1::text, 'to', $1::text, 'mark', 'JP')))`, [day(5)])
    await expect(call('', 'book', me())).rejects.toThrow('訂走')
    await t.db.exec(`update public.salon set settings = settings || '{"off":[]}'`)
    await call(OWNER, 'staff_profile', { p_phone: '0912555001', p_note: '', p_tags: ['a', 'b'], p_blocked: true })
    await expect(call('', 'book', me())).rejects.toThrow('不能線上預約')
    for (const s of [660, 720, 780]) await call('', 'book', me({ p_phone: '0912555009', p_start: s }))
    await expect(call('', 'book', me({ p_phone: '0912555009', p_start: 900 }))).rejects.toThrow('3 筆')
  })
  it('一直猜代碼會被擋下來', async () => {
    const b = await call<Booking>('', 'book', me())
    for (let i = 0; i < 10; i++) expect(await call('', i % 2 ? 'cancel_booking' : 'find_booking', { p_phone: '0912555001', p_code: '1' })).toBe(null)
    await expect(call('', 'find_booking', { p_phone: '0912555001', p_code: b.code })).rejects.toThrow('太多次')
  })
  it('候補同一天只算一次', async () => {
    const w = { p_service_id: 'cut', p_date: day(5), p_name: '候補', p_phone: '0912555003' }
    await call('', 'join_waiting', w); await call('', 'join_waiting', w)
    const s = await call(OWNER, 'owner_state')
    expect(s.waiting).toHaveLength(1)
  })
  it('資料庫和前端算出來的空檔一樣', async () => {
    await call('', 'book', me())
    await call(OWNER, 'staff_block', { p_date: day(5), p_start: 900, p_end: 960, p_reason: '' })
    const s = await call('', 'public_state')
    const data = { ...s, bookings: s.busy.map((b: object) => ({ ...b, status: 'booked' })), blocks: [] } as SalonData
    // 前端用裝置時區算「現在」，這裡避開今天和最後一天，只比規則
    for (const d of [day(4), day(5), day(12)]) for (const mins of [60, 150]) {
      const { rows } = await t.db.query<{ m: number }>(`select m from generate_series(0, 1435, 5) m where private.open_for_web($1::date, m, $2)`, [d, mins])
      expect(freeSlots(data, d, mins, { now: new Date() })).toEqual(rows.map(r => r.m))
    }
  })
})

describe('髮型師後台', () => {
  it('改狀態、改期、保留、設定都存得進去', async () => {
    const b = await call<Booking>(OWNER, 'staff_book', me({ p_phone: '' }))
    await call(OWNER, 'staff_move', { p_id: b.id, p_date: day(6), p_start: 600 })
    await call(OWNER, 'staff_status', { p_id: b.id, p_status: 'done' })
    await expect(call(OWNER, 'staff_status', { p_id: b.id, p_status: 'hack' })).rejects.toThrow()
    await call(OWNER, 'staff_block', { p_date: day(5), p_start: 720, p_end: 780, p_reason: ' ' })
    await call(OWNER, 'staff_profile', { p_phone: '0912555001', p_note: '短', p_tags: ['a'], p_blocked: false })
    await call(OWNER, 'staff_cover', { p_cover: { preset: 'wine', image: '', scrim: 0 } })
    const s = await call(OWNER, 'owner_state')
    await call(OWNER, 'staff_salon', { p_services: s.services.slice(0, 1), p_settings: { ...s.settings, changeHours: 48 } })
    const s2 = await call(OWNER, 'owner_state', { p_cover: false })
    expect(s2.bookings[0]).toMatchObject({ status: 'done', date: day(6), start: 600 })
    expect(s2.blocks[0]).toMatchObject({ start: 720, end: 780, reason: '保留' })
    expect(s2.profiles['0912555001']).toEqual({ note: '短', tags: ['a'], blocked: false })
    expect(s2.services).toHaveLength(1)
    expect(s2.settings.changeHours).toBe(48)
    expect(s2.cover).toBe(null)
    expect((await call('', 'public_state')).cover.preset).toBe('wine')
    await expect(call(OWNER, 'staff_salon', { p_services: [{}], p_settings: { hours: [], off: [], step: 30 } })).rejects.toThrow('格式不對')
    await t.db.query(`update public.salon set services = $1::jsonb, settings = $2::jsonb`, [JSON.stringify(s.services), JSON.stringify(s.settings)])
  })
})
