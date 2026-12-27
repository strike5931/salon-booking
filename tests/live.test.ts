// @vitest-environment happy-dom
import { flushPromises, mount, type VueWrapper } from '@vue/test-utils'
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest'
import type { OWNER as Id } from './pg'

// 畫面接到真的 Postgres，只有登入和網路是假的
const net = vi.hoisted(() => ({ uid: '', down: false, rpc: null as null | ((uid: string, name: string, args?: Record<string, unknown>) => Promise<unknown>) }))
const ids = vi.hoisted(() => ({ owner: '00000000-0000-4000-8000-000000000001' as typeof Id, stranger: '00000000-0000-4000-8000-000000000002' }))
vi.mock('../src/lib/api', async orig => {
  const real = await orig<typeof import('../src/lib/api')>()
  return {
    ...real, live: true,
    call: async (name: string, args = {}) => {
      if (net.down) throw new Error(real.explain({ message: 'Failed to fetch' }))
      try { return JSON.parse(JSON.stringify(await net.rpc!(net.uid, name, args))) } catch (e) { throw new Error(real.explain(e as { code: string; message: string })) }
    },
    auth: {
      signedIn: async () => !!net.uid,
      signIn: async (email: string) => { net.uid = email === 'owner@example.com' ? ids.owner : ids.stranger },
      signOut: async () => { net.uid = '' },
      changePassword: async () => {},
    },
  }
})
import App from '../src/App.vue'
import { data, flush, refresh, session, signOut } from '../src/lib/store'
import { draft, ui } from '../src/lib/ui'
import { startDb } from './pg'

let w: VueWrapper
let t: Awaited<ReturnType<typeof startDb>>
const settle = async () => { for (let i = 0; i < 12; i++) { await flushPromises(); await new Promise(r => setTimeout(r, 5)) } }
const click = async (text: string | RegExp) => {
  const b = w.findAll('button').find(x => (typeof text === 'string' ? x.text() === text : text.test(x.text())))
  if (!b) throw new Error(`找不到按鈕 ${text}：${w.findAll('button').map(x => x.text()).join(' | ')}`)
  await b.trigger('click'); await settle()
}
const go = async (hash: string) => { location.hash = hash; window.dispatchEvent(new Event('hashchange')); await settle() }
const login = async (email: string) => {
  await go('#admin')
  await w.find('#l-email').setValue(email); await w.find('#l-pw').setValue('whatever-long')
  await w.find('form').trigger('submit'); await settle()
}
const rows = async (sql: string) => (await t.db.query<Record<string, any>>(sql)).rows

beforeAll(async () => {
  window.scrollTo = () => {}
  HTMLDialogElement.prototype.showModal = function () { this.open = true }
  t = await startDb()
  net.rpc = t.rpc
})
afterEach(async () => { w?.unmount(); net.down = false })

describe('正式版', () => {
  it('連不上時說明原因，可以再試；剛裝好沒有開放任何服務', async () => {
    net.down = true
    w = mount(App, { attachTo: document.body }); await settle()
    expect(w.text()).toContain('連不上預約系統')
    net.down = false
    net.uid = ids.owner // 打開時斷線，但其實登入著
    await click('再試一次')
    expect(session.owner).toBe(true)
    await signOut(); await settle()
    expect(w.text()).toContain('目前沒有開放預約的服務')
    expect(w.text()).not.toContain('雛形')
    expect(w.find('nav').exists()).toBe(false)
  })
  it('不是髮型師的帳號進不去；髮型師登入後打開服務，設定會存進資料庫', async () => {
    w = mount(App, { attachTo: document.body }); await settle()
    await login('stranger@example.com')
    expect(w.text()).toContain('不是髮型師的帳號')
    expect(net.uid).toBe('')
    await login('owner@example.com')
    expect(session.owner).toBe(true)
    expect(w.text()).toContain('新增預約')
    await click('營業設定')
    await w.find('#s-on-cut').setValue(true)
    await w.find('[aria-label="酒紅"]').trigger('click')
    await refresh() // 還沒存之前重新讀取，不能把改到一半的蓋掉
    expect(data.services[0].active).toBe(true)
    await flush()
    const [s] = await rows('select services, settings, cover from public.salon')
    expect(s.services[0].active).toBe(true)
    expect(s.cover.preset).toBe('wine')
    expect(s.settings.cover).toBeUndefined()
    await signOut(); await settle()
    expect(session.owner).toBe(false)
  })
  it('客人預約、查詢、改期，資料庫只存一筆；髮型師看得到，取消後可以復原', async () => {
    await go('#book')
    w = mount(App, { attachTo: document.body }); await settle()
    await click(/^剪髮約/)
    await w.findAll('[aria-label="選日期"] button').filter(x => x.attributes('disabled') === undefined).at(-1)!.trigger('click'); await settle() // 太近的日子不能自己改期
    await w.findAll('button').filter(x => /^\d\d:\d\d$/.test(x.text())).at(-1)!.trigger('click'); await settle()
    await w.find('#c-name').setValue('阿明'); await w.find('#c-phone').setValue('0912555777')
    void w.find('form').trigger('submit'); void w.find('form').trigger('submit'); await settle() // 連按兩次
    expect(w.text()).toContain('預約好了')
    const [b, ...more] = await rows('select * from public.bookings')
    expect(more).toHaveLength(0)
    expect(w.text()).toContain(b.code)
    expect(data.bookings[0].name).toBe('') // 客人端拿不到名字

    await click('完成'); await click('查詢預約')
    await w.find('#q-phone').setValue('0912555777'); await w.find('#q-code').setValue('111111')
    await w.find('dialog form').trigger('submit'); await settle()
    expect(w.text()).toContain('找不到這筆預約')
    await w.find('#q-code').setValue(b.code); await w.find('dialog form').trigger('submit'); await settle()
    expect(w.find('dialog').text()).toContain('剪髮')
    await click('改期')
    await w.findAll('dialog button').filter(x => /^\d+$/.test(x.text()) && x.attributes('disabled') === undefined).at(-1)!.trigger('click'); await settle()
    await w.findAll('dialog button').find(x => x.text() === '13:00')!.trigger('click'); await settle()
    await click(/^改到/)
    expect(w.text()).toContain('改好了')
    const [moved] = await rows(`select to_char(date, 'YYYY-MM-DD') as date, start_min from public.bookings`)
    expect(moved.start_min).toBe(780)

    await login('owner@example.com')
    ui.adminTab = 'day'; ui.adminDate = moved.date; await settle()
    await click(/阿明/)
    await click('取消預約'); await click('確定取消')
    expect((await rows('select status from public.bookings'))[0].status).toBe('cancelled')
    await click('復原')
    expect((await rows('select status from public.bookings'))[0].status).toBe('booked')
  })
  it('時段被別人搶走時會說明，填好的聯絡資料還在；候補排得進去也移得掉', async () => {
    await signOut(); await go('#book')
    Object.assign(draft, { serviceId: '', date: '', start: null, name: '', phone: '' })
    w = mount(App, { attachTo: document.body }); await settle()
    await click(/^剪髮約/)
    await w.findAll('button').filter(x => /^\d\d:\d\d$/.test(x.text())).at(-1)!.trigger('click'); await settle()
    await w.find('#c-name').setValue('小華'); await w.find('#c-phone').setValue('0912555888')
    await t.rpc(ids.owner, 'staff_book', { p_service_id: 'cut', p_date: draft.date, p_start: draft.start, p_name: '別人' })
    await w.find('form').trigger('submit'); await settle()
    expect(w.text()).toContain('剛剛被訂走')
    expect(draft).toMatchObject({ start: null, name: '小華' })

    const { joinWaiting, leaveWaiting } = await import('../src/lib/store')
    await joinWaiting({ date: draft.date, service: data.services[0], name: '小華', phone: '0912555888' })
    await login('owner@example.com')
    expect(data.waiting).toHaveLength(1)
    await leaveWaiting(data.waiting[0].id)
    expect(await rows('select * from public.waiting')).toHaveLength(0)
  })
  it('網路斷掉時，後台的動作會說沒存到，畫面回到資料庫的狀態', async () => {
    w = mount(App, { attachTo: document.body }); await settle()
    const b = data.bookings.find(x => x.status === 'booked')!
    const { setStatus } = await import('../src/lib/store')
    net.down = true
    await setStatus(b, 'done'); await settle()
    expect(w.text()).toContain('連不上預約系統')
    net.down = false
    await click('重新整理')
    expect(data.bookings.find(x => x.id === b.id)!.status).toBe('booked')
    expect(w.text()).not.toContain('連不上預約系統')
  })
})
