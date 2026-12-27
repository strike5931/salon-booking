const pad = (n: number) => String(n).padStart(2, '0')

export const toDateStr = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`

export const parseDate = (s: string) => {
  const [y, m, d] = s.split('-').map(Number)
  return new Date(y, m - 1, d)
}

export const addDays = (s: string, n: number) => {
  const d = parseDate(s)
  d.setDate(d.getDate() + n)
  return toDateStr(d)
}

export const weekday = (s: string) => parseDate(s).getDay()
export const WEEK = ['日', '一', '二', '三', '四', '五', '六']

export const hm = (min: number) => `${pad(Math.floor(min / 60))}:${pad(min % 60)}`

export const dateLabel = (s: string) => {
  const d = parseDate(s)
  return `${d.getMonth() + 1}/${d.getDate()}（${WEEK[d.getDay()]}）`
}

/** ISO 時間轉成「12/20 14:05」 */
export const stamp = (iso: string) => {
  const d = new Date(iso)
  return `${d.getMonth() + 1}/${d.getDate()} ${pad(d.getHours())}:${pad(d.getMinutes())}`
}

/** 某日某分鐘的實際時間點 */
export const at = (date: string, min: number) => {
  const d = parseDate(date)
  d.setMinutes(min)
  return d
}
