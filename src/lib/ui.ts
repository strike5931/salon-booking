import { reactive } from 'vue'
import { data, restore } from './store'
import type { SalonData } from './types'

/** 填到一半的內容，換頁或改版重新載入都要留著 */
export const draft = reactive({
  serviceId: '', date: '', start: null as number | null,
  name: '', phone: '', ig: '', note: '',
})
export const ui = reactive({ adminDate: '', adminTab: 'day' as 'day' | 'customers' | 'settings', dayView: 'time' as 'time' | 'list', doneId: '' })

export const clearDraft = () => Object.assign(draft, { serviceId: '', date: '', start: null, note: '' })

export const snapshotUi = () => JSON.parse(JSON.stringify({ v: 1, data, draft, ui }))
export function restoreUi(d: unknown) {
  const s = d as { v?: number; data?: SalonData; draft?: object; ui?: object } | null
  if (s?.v !== 1) return
  if (s.data) restore(s.data)
  Object.assign(draft, s.draft)
  Object.assign(ui, s.ui)
}
