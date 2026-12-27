import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { palette } from '../src/lib/palette'

const lum = (hex: string) => {
  const [r, g, b] = [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16) / 255).map(c => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4))
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}
const ratio = (a: string, b: string) => { const [x, y] = [lum(a), lum(b)].sort((m, n) => n - m); return (x + 0.05) / (y + 0.05) }
const css = readFileSync('src/style.css', 'utf8')

describe.each(['day', 'night'] as const)('%s 色票', mode => {
  const p = palette[mode]
  it('文字對比都在 4.5 以上', () => {
    const pairs = [
      ...(['bg', 'card', 'soft', 'accent-soft'] as const).map(b => [p.ink, p[b], `ink/${b}`] as const),
      ...(['bg', 'card', 'soft'] as const).map(b => [p.muted, p[b], `muted/${b}`] as const),
      ...(['bg', 'card', 'soft', 'accent-soft'] as const).map(b => [p['accent-ink'], p[b], `accent-ink/${b}`] as const),
      [p['on-accent'], p.accent, 'on-accent/accent'] as const,
      [p.danger, p.bg, 'danger/bg'] as const, [p.danger, p.card, 'danger/card'] as const,
    ]
    expect(ratio(p.mark, p.bg), 'mark/bg').toBeGreaterThanOrEqual(3)
    for (const [a, b, name] of pairs) expect(ratio(a, b), name).toBeGreaterThanOrEqual(4.5)
  })
  it('和 style.css 的變數一致', () => {
    for (const [k] of Object.entries(p)) {
      const key = k as keyof typeof p
      expect(css).toContain(`--${key}: light-dark(${palette.day[key]}, ${palette.night[key]});`)
    }
  })
})
