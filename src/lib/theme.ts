import { computed, ref } from 'vue'
import { palette } from './palette'

/**
 * 預設跟著裝置的深淺色。按右上角的按鈕切到另一套；
 * 切回和裝置一樣時就把選擇忘掉，之後繼續跟著裝置換。
 */
export type Mode = 'day' | 'night'
const KEY = 'salon-booking-mode'
const root = document.documentElement
const media = matchMedia('(prefers-color-scheme: dark)')

const read = (): Mode | '' => {
  const m = root.dataset.mode
  return m === 'day' || m === 'night' ? m : ''
}
const device = (): Mode => {
  const host = root.dataset.theme
  return host ? (host === 'dark' ? 'night' : 'day') : media.matches ? 'night' : 'day'
}

const chosen = ref<Mode | ''>(read())
const base = ref<Mode>(device())
export const mode = computed<Mode>(() => chosen.value || base.value)

const paintBar = () => document.querySelector('meta[name="theme-color"]')?.setAttribute('content', palette[mode.value].bg)
const sync = () => { base.value = device(); paintBar() }
media.addEventListener('change', sync)
new MutationObserver(sync).observe(root, { attributes: true, attributeFilter: ['data-theme'] })
paintBar()

export function toggleMode() {
  const next: Mode = mode.value === 'day' ? 'night' : 'day'
  chosen.value = next === base.value ? '' : next
  if (chosen.value) root.dataset.mode = chosen.value
  else delete root.dataset.mode
  try {
    if (chosen.value) localStorage.setItem(KEY, chosen.value)
    else localStorage.removeItem(KEY)
  } catch { /* 存不了就只在這次有效 */ }
  paintBar()
}
