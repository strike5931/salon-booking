import { describe, expect, it } from 'vitest'
import { scrimFor } from '../src/lib/cover'
import { markIcon } from '../src/lib/marks'

describe('月曆封面', () => {
  it('不管圖片多亮，蓋上黑色後白字對比都有 4.5', () => {
    for (let v = 0; v <= 255; v += 5) {
      const s = (v * (1 - scrimFor(v))) / 255
      const l = s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4
      expect(1.05 / (l + 0.05)).toBeGreaterThanOrEqual(4.5)
    }
  })
  it('國碼轉成國旗', () => { expect(markIcon('JP')).toBe('🇯🇵'); expect(markIcon('')).toBe('') })
})
