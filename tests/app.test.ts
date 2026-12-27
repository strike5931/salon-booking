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
  Object.assign(ui, { adminDate: '2026-12-29', adminTab: 'day', doneId: '' })
})
afterEach(() => { w?.unmount(); vi.useRealTimers() })

describe('客人預約', () => {
  it('從選服務到拿到代碼，再用代碼查詢、改期、取消', async () => {
    const before = data.bookings.length
    show(BookingPage)
    await w.findAll('button').find(x => x.text().startsWith('剪髮'))!.trigger('click')
    await time().at(-1)!.trigger('click')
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

    await click('再約一筆')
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
    await t.trigger('click'); await click('改到這個時間')
    expect(w.find('dialog').text()).toContain(label)
    expect(canPlace(data, b.date, b.start, b.minutes, { now: new Date(), ignoreId: b.id })).toBe(true)

    await click('取消預約'); await click('確定取消')
    expect(b.status).toBe('cancelled')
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
  it('加休假後提醒受影響的預約', async () => {
    ui.adminTab = 'settings'
    show(AdminPage)
    await w.find('#off-date').setValue('2026-12-29')
    await w.find('#off-date').element.closest('form')!.dispatchEvent(new Event('submit')); await flushPromises()
    expect(data.settings.daysOff).toContain('2026-12-29')
    expect(w.text()).toContain('落在營業時間外')
  })
})

it('重新載入後接回填到一半的內容', () => {
  draft.name = '填到一半'
  const s = snapshotUi()
  draft.name = ''
  restoreUi(s)
  expect(draft.name).toBe('填到一半')
})
it('整個 App 可以啟動', () => {
  show(App)
  expect(w.text()).toContain('預約剪髮')
})
