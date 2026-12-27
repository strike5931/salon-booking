/** 月曆封面的背景。內建的幾張是用程式畫的布紋，髮型師也可以換成自己的圖片。 */
export interface Cover { preset: string; image: string; /** 圖片上蓋的黑色有多深，0 到 1 */ scrim: number }

function cloth(base: string, light: string, dark: string) {
  const folds = Array.from({ length: 11 }, (_, i) => {
    const y = i * 105 - 60
    const bend = 90 + (i * 53) % 130
    return `<path d="M-60 ${y + bend}C180 ${y - bend} 420 ${y + bend * 1.9} 860 ${y - bend * 1.2}" stroke="${i % 2 ? dark : light}" stroke-width="${46 + (i * 37) % 44}"/>`
  }).join('')
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="800" height="1000" viewBox="0 0 800 1000" preserveAspectRatio="xMidYMid slice"><filter id="b" x="-20%" y="-20%" width="140%" height="140%"><feGaussianBlur stdDeviation="24"/></filter><path fill="${base}" d="M0 0h800v1000H0z"/><g fill="none" opacity=".8" filter="url(#b)">${folds}</g></svg>`
  return `data:image/svg+xml,${encodeURIComponent(svg)}`
}

export const PRESETS = [
  { id: 'plum', name: '梅紫', src: cloth('#4a1f3f', '#74355f', '#2a0f24') },
  { id: 'night', name: '夜藍', src: cloth('#1f2539', '#3d4869', '#10121c') },
  { id: 'wine', name: '酒紅', src: cloth('#5c1614', '#872823', '#2e0a09') },
  { id: 'pine', name: '松綠', src: cloth('#1f3b36', '#356059', '#10211e') },
]
export const defaultCover = (): Cover => ({ preset: 'plum', image: '', scrim: 0 })
export const coverSrc = (c: Cover) => c.image || (PRESETS.find(p => p.id === c.preset) ?? PRESETS[0]).src

/** 白字在灰階 118 以下的底色上，對比至少有 4.5。圖越亮，蓋的黑色就越深。 */
export const scrimFor = (brightness: number) => Math.max(0.12, Math.ceil((1 - 118 / Math.max(brightness, 1)) * 100) / 100)

/** 縮小使用者選的圖片，並量出亮的地方有多亮 */
export async function readCover(file: Blob): Promise<Pick<Cover, 'image' | 'scrim'>> {
  const url = URL.createObjectURL(file)
  try {
    const img = new Image()
    img.src = url
    await img.decode()
    const k = Math.min(1, 1080 / Math.min(img.naturalWidth, img.naturalHeight), 1600 / Math.max(img.naturalWidth, img.naturalHeight))
    const c = document.createElement('canvas')
    c.width = Math.max(1, Math.round(img.naturalWidth * k))
    c.height = Math.max(1, Math.round(img.naturalHeight * k))
    const g = c.getContext('2d')!
    // 去背的圖先鋪白底，不然轉成 JPG 會變黑
    g.fillStyle = '#fff'
    g.fillRect(0, 0, c.width, c.height)
    g.drawImage(img, 0, 0, c.width, c.height)
    const image = c.toDataURL('image/jpeg', 0.8)

    const s = document.createElement('canvas')
    s.width = s.height = 32
    const sg = s.getContext('2d')!
    sg.drawImage(c, 0, 0, 32, 32)
    const px = sg.getImageData(0, 0, 32, 32).data
    const lum: number[] = []
    for (let i = 0; i < px.length; i += 4) lum.push(px[i] * 0.2126 + px[i + 1] * 0.7152 + px[i + 2] * 0.0722)
    lum.sort((a, b) => a - b)
    return { image, scrim: scrimFor(lum[Math.floor(lum.length * 0.95)]) }
  } finally {
    URL.revokeObjectURL(url)
  }
}
