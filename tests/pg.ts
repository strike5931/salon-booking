import { readFileSync } from 'node:fs'
import { PGlite } from '@electric-sql/pglite'
import { btree_gist } from '@electric-sql/pglite/contrib/btree_gist'

export const OWNER = '00000000-0000-4000-8000-000000000001'
export const STRANGER = '00000000-0000-4000-8000-000000000002'

/** 測試用的 Postgres，補上 Supabase 原本就有的帳號表和角色，再跑真正的建表檔 */
export async function startDb() {
  const db = new PGlite({ extensions: { btree_gist } })
  await db.exec(`
    create role anon; create role authenticated;
    create schema auth;
    create table auth.users (id uuid primary key, email text);
    create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('test.uid', true), '')::uuid $$;
    grant usage on schema auth, public to anon, authenticated;
    alter default privileges in schema public grant all on tables to anon, authenticated;
    alter default privileges in schema public grant execute on functions to anon, authenticated;
  `)
  await db.exec(readFileSync('supabase/migrations/20261227000000_init.sql', 'utf8'))
  await db.exec(`
    insert into auth.users values ('${OWNER}', 'owner@example.com'), ('${STRANGER}', 'stranger@example.com');
    insert into public.owners select id from auth.users where email = 'owner@example.com';
  `)

  /** 用某個身分呼叫函式，和 Supabase 的 rpc 一樣一次一個交易 */
  async function rpc(uid: string, name: string, args: Record<string, unknown> = {}) {
    return db.transaction(async tx => {
      await tx.query(`select set_config('test.uid', $1, true)`, [uid])
      await tx.exec(`set local role ${uid ? 'authenticated' : 'anon'}`)
      const keys = Object.keys(args)
      const cast = (v: unknown) => (Array.isArray(v) && name === 'staff_profile' ? '::text[]' : v !== null && typeof v === 'object' ? '::jsonb' : '')
      const vals = keys.map(k => (cast(args[k]) === '::jsonb' ? JSON.stringify(args[k]) : args[k]))
      const r = await tx.query<{ r: unknown }>(`select public.${name}(${keys.map((k, i) => `${k} => $${i + 1}${cast(args[k])}`).join(', ')}) as r`, vals)
      return r.rows[0]?.r ?? null
    })
  }
  return { db, rpc }
}
