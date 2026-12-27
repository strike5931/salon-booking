import type { SalonData } from './types'
import { coverSrc } from './cover'
import { markIcon, markName } from './marks'
import { EN, leadOf, monthDays, short, tripsIn } from './month'
import { WEEK } from './time'

const W = 1080, H = 1920
const COL = 124, ROW = 112, LEFT = (W - COL * 7) / 2, TOP = 750
const FONT = '"Noto Sans TC", "PingFang TC", "Microsoft JhengHei", system-ui, sans-serif'

/**
 * 限動尺寸的月曆圖。上下各留一段空白給 Instagram 的介面和連結貼紙。
 * 圖存出去就不會更新，所以只畫休假，不畫哪天約滿。
 */
export async function drawStory(data: SalonData, month: number): Promise<Blob> {
  const img = new Image()
  img.src = coverSrc(data.settings.cover)
  await img.decode()

  const c = document.createElement('canvas')
  c.width = W
  c.height = H
  const g = c.getContext('2d')!
  const k = Math.max(W / img.naturalWidth, H / img.naturalHeight)
  const iw = img.naturalWidth * k, ih = img.naturalHeight * k
  g.drawImage(img, (W - iw) / 2, (H - ih) / 2, iw, ih)
  if (data.settings.cover.image) {
    g.fillStyle = `rgb(0 0 0 / ${data.settings.cover.scrim})`
    g.fillRect(0, 0, W, H)
  }

  g.fillStyle = '#fff'
  g.textAlign = 'center'
  g.textBaseline = 'middle'
  spaced(g, EN[month % 12], 460, `500 88px ${FONT}`, 16)
  spaced(g, String(Math.floor(month / 12)), 570, `500 48px ${FONT}`, 9)

  const x = (col: number) => LEFT + COL * (col + 0.5)
  g.font = `400 34px ${FONT}`
  WEEK.forEach((w, i) => g.fillText(w, x(i), TOP - 85))

  const lead = leadOf(month)
  const days = monthDays(data, month)
  for (const day of days) {
    const i = lead + day.n - 1
    const cx = x(i % 7), cy = TOP + Math.floor(i / 7) * ROW
    if (day.flag) {
      g.font = `72px "Apple Color Emoji", "Noto Color Emoji", ${FONT}`
      g.fillText(day.flag, cx, cy + 4)
    } else if (day.closed) dot(g, cx, cy, 36)
    else {
      g.font = `500 46px ${FONT}`
      g.fillText(String(day.n), cx, cy)
    }
  }

  // 圖例，一行一項
  const lines = tripsIn(data, month).map(t => `${markIcon(t.mark)} ${short(t.from)}${t.to === t.from ? '' : ` 到 ${short(t.to)}`} ${markName(t.mark)}`)
  let y = TOP + Math.ceil((lead + days.length) / 7) * ROW + 10
  g.font = `400 34px ${FONT}`
  for (const l of lines.slice(0, 2)) { g.fillText(l, W / 2, y); y += 54 }
  if (days.some(d => d.closed && !d.flag)) { dot(g, W / 2 - 48, y - 1, 13); g.fillText('休息', W / 2 + 14, y) }

  return new Promise((ok, no) => c.toBlob(b => (b ? ok(b) : no(new Error('存不成圖片'))), 'image/jpeg', 0.92))
}

function dot(g: CanvasRenderingContext2D, x: number, y: number, r: number) {
  g.save()
  g.fillStyle = 'rgb(0 0 0 / .7)'
  g.beginPath()
  g.arc(x, y, r, 0, Math.PI * 2)
  g.fill()
  g.restore()
}

/** 舊版 Safari 的 canvas 沒有 letterSpacing，自己一個字一個字排 */
function spaced(g: CanvasRenderingContext2D, text: string, y: number, font: string, gap: number) {
  g.font = font
  const w = [...text].map(ch => g.measureText(ch).width)
  let x = (W - w.reduce((a, b) => a + b, 0) - gap * (w.length - 1)) / 2
  ;[...text].forEach((ch, i) => { g.fillText(ch, x + w[i] / 2, y); x += w[i] + gap })
}
