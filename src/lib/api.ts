import { createClient } from '@supabase/supabase-js'

/**
 * 有設定 Supabase 的網址和公開金鑰就連資料庫，沒有就是示範版。
 * 這把是可以公開的 publishable（anon）key，權限由資料庫的函式把關；secret key 不能放進來。
 */
const url = import.meta.env.VITE_SUPABASE_URL as string | undefined
const key = import.meta.env.VITE_SUPABASE_KEY as string | undefined
const client = url && key ? createClient(url, key) : null

export const live = !!client
export const EXPIRED = '登入過期了，請重新登入。'
const OFFLINE = '連不上預約系統，請檢查網路後再試一次。'

/** 呼叫資料庫的函式。資料庫自己寫的錯誤訊息直接給人看，其他的換成看得懂的話。 */
export async function call<T>(name: string, args: Record<string, unknown> = {}): Promise<T> {
  const { data, error } = await client!.rpc(name, args)
  if (error) throw new Error(explain(error))
  return data as T
}
export function explain(e: { code?: string; message: string }) {
  if (e.code === 'P0001') return e.message
  if (e.code === '23P01') return '這個時段已經有別的預約了，請再選一個時間。'
  if (e.code === '42501') return EXPIRED
  return OFFLINE
}

export const auth = {
  async signedIn() { return !!(await client!.auth.getSession()).data.session },
  async signIn(email: string, password: string) {
    const { error } = await client!.auth.signInWithPassword({ email, password })
    if (error) throw new Error(error.code === 'invalid_credentials' ? 'Email 或密碼不對。' : error.status === 429 ? '試太多次了，請等幾分鐘再登入。' : OFFLINE)
  },
  async signOut() { await client!.auth.signOut({ scope: 'local' }) },
  async changePassword(password: string) {
    const { error } = await client!.auth.updateUser({ password })
    if (error) throw new Error(error.code === 'weak_password' ? '密碼太短或太常見，請換一個。' : error.code === 'same_password' ? '新密碼和原本的一樣。' : '密碼沒改成功，請重新登入後再試。')
  },
}
