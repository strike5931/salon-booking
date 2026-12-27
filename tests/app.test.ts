// @vitest-environment happy-dom
import { flushPromises, mount, type VueWrapper } from '@vue/test-utils'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { defineComponent, nextTick } from 'vue'
import BookingPage from '../src/components/BookingPage.vue'
import AdminPage from '../src/components/AdminPage.vue'
import App from '../src/App.vue'
import { data, resetDemo } from '../src/lib/store'
import { restoreUi, snapshotUi, ui, draft } from '../src/lib/ui'
import { canPlace } from '../src/lib/slots'

let w: VueWrapper
const show = (c: unknown) => (w = mount(c as ReturnType<typeof defineComponent>, { attachTo: document.body }))
const btn = (t: string) => {
  const b = w.findAll('button').find(x => x.text() === t)
  if (!b) throw new Error(`找不到按鈕「${t}」：${w.findAll('button').map(x => x.text()).join(' | ')}`)
  return b
}
const click = async (t: string) => { await btn(t).trigger('click'); await flushPromises() }
const time = () => w.findAll('button').filter(x => /^\d\d:\d\d$/.test(x.text()))

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'], now: new Date(2026, 11, 27, 10, 0) })
  window.scrollTo = () => {}
  HTMLDialogElement.prototype.showModal = function () { this.open = true }
  resetDemo()
  Object.assign(draft, { serviceId: '', date: '', start: null, name: '', phone: '', ig: '', note: '' })
  Object.assign(ui, { adminDate: '2026-12-29', adminTab: 'day', dayView: 'time', doneId: '' })
})
afterEach(() => { w?.unmount(); vi.useRealTimers() })

describe('客人預約', () => {
  it('先從月曆選日期，選完服務直接看到那天的時間；放不下會說明換到哪天', async () => {
    data.settings.off = []
    show(BookingPage)
    await w.find('[aria-label="1/5（二）可以預約"]').trigger('click')
    expect(w.text()).toContain('1/5（二）想做什麼')
    await w.findAll('button').find(x => x.text().startsWith('剪髮'))!.trigger('click'); await flushPromises()
    expect(draft.date).toBe('2027-01-05')
    expect(w.text()).not.toContain('放不下')
    data.blocks.push({ id: 'x', date: '2027-01-05', start: 660, end: 1200, reason: '進修' }); await flushPromises()
    expect(draft.date).not.toBe('2027-01-05')
    expect(w.text()).toContain('1/5（二）放不下 60 分鐘')
  })
  it('從選服務到拿到代碼，再用代碼查詢、改期、取消', async () => {
    const before = data.bookings.length
    show(BookingPage)
    await w.findAll('button').find(x => x.text().startsWith('剪髮'))!.trigger('click')
    expect(w.find('#c-name').exists()).toBe(false)
    await time().at(-1)!.trigger('click'); await flushPromises()
    expect(time().length).toBe(0) // 選好時間，這一步就收起來
    await w.find('form').trigger('submit'); await flushPromises()
    expect(w.text()).toContain('請填姓名')
    expect(data.bookings.length).toBe(before)

    await w.find('#c-name').setValue('測試客人')
    await w.find('#c-phone').setValue('0912-555-099')
    await w.find('form').trigger('submit'); await flushPromises()
    expect(w.text()).toContain('預約好了')
    const b = data.bookings.at(-1)!
    expect(b).toMatchObject({ name: '測試客人', phone: '0912555099', status: 'booked', source: 'web' })
    expect(w.text()).toContain(b.code)

    await click('完成')
    await click('查詢預約')
    await w.find('#q-phone').setValue('0912555099')
    await w.find('#q-code').setValue('0000')
    await w.find('dialog form').trigger('submit')
    expect(w.text()).toContain('找不到這筆預約')
    await w.find('#q-code').setValue(b.code)
    await w.find('dialog form').trigger('submit')

    b.date = '2027-01-07' // 移到一定可以改的日期
    await nextTick()
    await click('改期')
    const t = time()[0]; const label = t.text()
    await t.trigger('click'); await w.findAll('button').find(x => x.text().startsWith('改到'))!.trigger('click'); await flushPromises()
    expect(w.find('dialog').text()).toContain(label)
    expect(canPlace(data, b.date, b.start, b.minutes, { now: new Date(), ignoreId: b.id })).toBe(true)

    await click('取消預約'); await click('確定取消')
    expect(b.status).toBe('cancelled')
  })
  it('回頭換成比較長的服務，放不下的時間要重選', async () => {
    show(BookingPage)
    const pick = (t: string) => w.findAll('button').find(x => x.text().startsWith(t))!.trigger('click')
    await pick('剪髮')
    await time().at(-1)!.trigger('click'); await flushPromises()
    expect(w.find('#c-name').exists()).toBe(true)
    await w.find('[aria-label="更改服務"]').trigger('click')
    await pick('燙髮'); await flushPromises()
    expect(draft.start).toBe(null)
    expect(time().length).toBeGreaterThan(0)
  })
  it('按最近的空檔直接帶到填資料', async () => {
    show(BookingPage)
    await w.findAll('button').find(x => x.text().startsWith('剪髮'))!.trigger('click')
    await w.findAll('button').find(x => /^\d+\/\d+（.）\d\d:\d\d$/.test(x.text()))!.trigger('click'); await flushPromises()
    expect(draft.start).not.toBe(null)
    expect(w.find('#c-name').exists()).toBe(true)
  })
  it('送出時時段已被訂走，回到選時間並說明', async () => {
    show(BookingPage)
    await w.findAll('button').find(x => x.text().startsWith('剪髮'))!.trigger('click')
    await time().at(-1)!.trigger('click'); await flushPromises()
    await w.find('#c-name').setValue('慢一步'); await w.find('#c-phone').setValue('0912555098')
    data.bookings.push({ ...data.bookings[0], id: 'race', date: draft.date, start: draft.start!, minutes: 60, status: 'booked' })
    await w.find('form').trigger('submit'); await flushPromises()
    expect(w.text()).toContain('剛剛被訂走了')
    expect(draft.name).toBe('慢一步')
  })
})

describe('候補和暫停線上預約', () => {
  it('約滿的日期可以候補，同一天不會重複排', async () => {
    data.blocks.push({ id: 'all', date: '2026-12-30', start: 660, end: 1200, reason: '進修' })
    data.waiting = []
    show(BookingPage)
    await w.findAll('button').find(x => x.text().startsWith('剪髮'))!.trigger('click')
    for (let i = 0; i < 2; i++) {
      await w.find('[aria-label^="12/30"]').trigger('click')
      await w.find('#w-name').setValue('等等看'); await w.find('#w-phone').setValue('0912555066')
      await w.find('dialog form').trigger('submit'); await flushPromises()
      expect(w.text()).toContain('排進候補了')
      await click('選其他日期')
    }
    expect(data.waiting).toMatchObject([{ name: '等等看', date: '2026-12-30' }])
  })
  it('暫停的號碼不能線上約，填好的時間留著', async () => {
    data.profiles['0912555055'] = { note: '', tags: [], blocked: true }
    show(BookingPage)
    await w.findAll('button').find(x => x.text().startsWith('剪髮'))!.trigger('click')
    await time().at(-1)!.trigger('click'); await flushPromises()
    await w.find('#c-name').setValue('某人'); await w.find('#c-phone').setValue('0912555055')
    const n = data.bookings.length
    await w.find('form').trigger('submit'); await flushPromises()
    expect(w.text()).toContain('請直接聯絡髮型師')
    expect(data.bookings.length).toBe(n)
  })
  it('舊版存的資料缺新欄位也能用', () => {
    const { waiting: _w, profiles: _p, ...old } = JSON.parse(JSON.stringify(data))
    restoreUi({ v: 1, data: old })
    expect(data.waiting).toEqual([]); expect(data.profiles).toEqual({})
  })
})

describe('髮型師後台', () => {
  it('標記完成可以復原', async () => {
    show(AdminPage)
    const b = data.bookings.find(x => x.date === '2026-12-29')!
    await w.findAll('button').find(x => x.text().includes(b.name))!.trigger('click')
    await click('完成')
    expect(b.status).toBe('done')
    await click('復原')
    expect(b.status).toBe('booked')
  })
  it('手動新增預約', async () => {
    show(AdminPage)
    const before = data.bookings.length
    await click('新增預約')
    await w.find('#n-name').setValue('IG 客人')
    await w.find('#n-ig').setValue('@demo')
    await time().at(-1)!.trigger('click')
    await w.find('dialog form').trigger('submit'); await flushPromises()
    expect(data.bookings.length).toBe(before + 1)
    expect(data.bookings.at(-1)).toMatchObject({ ig: 'demo', source: 'manual' })
  })
  it('保留時段不能蓋到已有的預約', async () => {
    show(AdminPage)
    const b = data.bookings.find(x => x.date === '2026-12-29')!
    await click('保留時段')
    await w.find('#b-start').setValue(String(b.start)); await w.find('#b-end').setValue(String(b.start + 30))
    await w.find('dialog form').trigger('submit')
    expect(w.text()).toContain('請先改期')
    expect(data.blocks.length).toBe(0)
  })
  it('從候補安排成預約，候補就會移除，復原時回來', async () => {
    data.waiting.push({ id: 'w1', date: '2026-12-29', serviceId: 'cut', serviceName: '剪髮', name: '候補客', phone: '0912555077', createdAt: '' })
    show(AdminPage)
    await w.find('[aria-label="安排候補客的時間"]').trigger('click'); await flushPromises()
    await time().at(-1)!.trigger('click')
    await w.find('dialog form').trigger('submit'); await flushPromises()
    expect(data.waiting.some(x => x.id === 'w1')).toBe(false)
    expect(data.bookings.at(-1)).toMatchObject({ name: '候補客', phone: '0912555077', source: 'manual' })
    await click('復原')
    expect(data.waiting.some(x => x.id === 'w1')).toBe(true)
  })
  it('清單看得到來源和來過幾次，顧客可以搜尋和加標籤', async () => {
    show(AdminPage)
    await click('清單')
    expect(w.text()).toMatch(/客人自己約|手動新增/)
    await click('顧客')
    await w.find('#cust-q').setValue('推剪')
    expect(w.findAll('li button').length).toBe(1)
    await w.find('li button').trigger('click')
    await w.find('#p-tag').setValue('週末'); await w.find('dialog form').trigger('submit')
    expect(data.profiles['0912555013'].tags).toContain('週末')
  })
  it('加休假後提醒受影響的預約', async () => {
    ui.adminTab = 'settings'
    show(AdminPage)
    await w.find('#off-date').setValue('2026-12-29')
    await w.find('#off-date').element.closest('form')!.dispatchEvent(new Event('submit')); await flushPromises()
    expect(data.settings.off.at(-1)).toMatchObject({ from: '2026-12-29', to: '2026-12-29', mark: '' })
    expect(w.text()).toContain('落在營業時間外')
  })
  it('一次排一段出國，客人的月曆上變成國旗而且不能選', async () => {
    data.settings.off = []
    ui.adminTab = 'settings'
    show(AdminPage)
    await w.find('#off-date').setValue('2027-01-12')
    await w.find('#off-to').setValue('2027-01-14')
    await w.find('#off-mark').setValue('KR')
    w.find('#off-date').element.closest('form')!.dispatchEvent(new Event('submit')); await flushPromises()
    w.unmount()
    show(BookingPage)
    expect(w.text()).toContain('JANUARY') // 12/27 只剩幾天，直接翻到下個月
    for (const d of ['1/12（二）', '1/13（三）', '1/14（四）']) {
      const c = w.find(`[aria-label="${d}去韓國"]`)
      expect(c.text()).toBe('🇰🇷')
      expect(c.attributes('disabled')).toBeDefined()
    }
    expect(w.text()).toContain('1/12 到 1/14 去韓國')
  })
  it('後台翻到哪個月，就做那個月的限動圖片', async () => {
    ui.adminTab = 'settings'
    show(AdminPage)
    expect(w.text()).toContain('JANUARY')
    await w.find('[aria-label="下個月"]').trigger('click')
    expect(w.text()).toContain('FEBRUARY')
    await click('做成限動圖片')
    expect(w.find('dialog').text()).toContain('2月的限動圖片')
  })
  it('換背景', async () => {
    ui.adminTab = 'settings'
    show(AdminPage)
    await w.find('[aria-label="酒紅"]').trigger('click')
    expect(data.settings.cover).toMatchObject({ preset: 'wine', image: '' })
  })
})

it('重新載入後接回填到一半的內容', () => {
  draft.name = '填到一半'
  const s = snapshotUi()
  draft.name = ''
  restoreUi(s)
  expect(draft.name).toBe('填到一半')
})
it('整個 App 可以啟動，日夜配色可以切換，切回來就繼續跟著裝置', async () => {
  show(App)
  expect(w.text()).toContain('預約剪髮')
  await w.find('[aria-label="換成黑夜配色"]').trigger('click')
  expect(document.documentElement.dataset.mode).toBe('night')
  expect(localStorage.getItem('salon-booking-mode')).toBe('night')
  await w.find('[aria-label="換成白天配色"]').trigger('click')
  expect(document.documentElement.dataset.mode).toBeUndefined()
  expect(localStorage.getItem('salon-booking-mode')).toBe(null)
})
