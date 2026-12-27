/** 休假在月曆上的標記：空字串是休息，兩個字母是去哪個國家 */
export const PLACES: [string, string][] = [
  ['JP', '日本'], ['KR', '韓國'], ['TH', '泰國'], ['HK', '香港'], ['SG', '新加坡'], ['VN', '越南'],
  ['US', '美國'], ['GB', '英國'], ['FR', '法國'], ['IT', '義大利'], ['AU', '澳洲'], ['AWAY', '其他地方'],
]
export const markIcon = (m: string) =>
  m === 'AWAY' ? '✈️' : m ? String.fromCodePoint(...[...m].map(c => 0x1f1a5 + c.charCodeAt(0))) : ''
export const markName = (m: string) => (m === 'AWAY' ? '出國' : m ? `去${PLACES.find(p => p[0] === m)?.[1] ?? '國外'}` : '休息')
