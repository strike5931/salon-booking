/**
 * 兩套色票：白天是淡粉紫，黑夜是藍黑底配月光黃。
 * style.css 裡的變數要和這裡一致，tests/palette.test.ts 會比對並檢查對比。
 * accent 只當底色；要當文字或外框時用 accent-ink，白天的淡粉紫直接當文字會看不清楚。
 */
export const palette = {
  day: {
    bg: '#fdfcfd', card: '#ffffff', soft: '#f7f2f7', line: '#ebe0e8',
    ink: '#281523', muted: '#7a587a', mark: '#5a6996', danger: '#b3261e',
    accent: '#e6a4d5', 'on-accent': '#281523', 'accent-ink': '#72275f', 'accent-soft': '#f4e7f0',
  },
  night: {
    bg: '#14141a', card: '#1b1b27', soft: '#252937', line: '#3a435f',
    ink: '#f4f4f6', muted: '#a3aabd', mark: '#909cc0', danger: '#ff9088',
    accent: '#ecd48c', 'on-accent': '#14141a', 'accent-ink': '#ecd48c', 'accent-soft': '#29314a',
  },
} as const
