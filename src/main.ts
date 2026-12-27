import { createApp } from 'vue'
import App from './App.vue'
import './style.css'
import { restoreUi, snapshotUi } from './lib/ui'

// 放在 claude.ai 頁面上時，改版重新載入後把畫面狀態接回來；其他地方沒有這個物件，直接啟動
interface Hot { data?: unknown; snapshot(fn: () => unknown): void; ready?(fn: (d: unknown) => void): void }
const hot = (window as unknown as { claude?: { hot?: Hot } }).claude?.hot

const start = (d: unknown) => {
  restoreUi(d)
  createApp(App).mount('#app')
}
hot?.snapshot(snapshotUi)
if (hot?.ready) hot.ready(start)
else start(hot?.data ?? {})
