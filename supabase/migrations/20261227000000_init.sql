-- 剪髮預約系統的資料庫。整份貼到 Supabase 的 SQL Editor 執行一次就好。
--
-- 權限的做法：表格全部鎖起來，網頁只能呼叫下面的函式。
--   客人（沒登入）：public_state、book、find_booking、move_booking、cancel_booking、join_waiting
--   髮型師（登入，而且在 owners 裡）：owner_state 和 staff_ 開頭的函式
-- 時間一律是台北時間當天 0 點起算的分鐘數。

create schema if not exists extensions;
create extension if not exists btree_gist with schema extensions;
create schema if not exists private;
revoke all on schema private from public;

-- 表格 ------------------------------------------------------------------

create table public.salon (
  id int primary key default 1 check (id = 1),
  services jsonb not null,
  settings jsonb not null,
  cover jsonb
);

create table public.owners (
  user_id uuid primary key references auth.users (id) on delete cascade
);

create table public.bookings (
  id uuid primary key default gen_random_uuid(),
  code text not null,
  service_id text not null,
  service_name text not null,
  minutes int not null check (minutes between 1 and 1440),
  price int not null check (price >= 0),
  date date not null,
  start_min int not null check (start_min between 0 and 1439),
  name text not null check (char_length(name) between 1 and 40),
  phone text not null default '' check (char_length(phone) <= 20),
  ig text not null default '' check (char_length(ig) <= 40),
  note text not null default '' check (char_length(note) <= 200),
  status text not null default 'booked' check (status in ('booked', 'done', 'noshow', 'cancelled')),
  source text not null check (source in ('web', 'manual')),
  created_at timestamptz not null default now(),
  -- 兩個人同時送出也不會重複預約，由資料庫擋
  constraint no_overlap exclude using gist (date with =, int4range(start_min, start_min + minutes) with &&) where (status <> 'cancelled')
);
create index on public.bookings (phone);

create table public.blocks (
  id uuid primary key default gen_random_uuid(),
  date date not null,
  start_min int not null,
  end_min int not null,
  reason text not null default '保留',
  check (start_min >= 0 and end_min > start_min and end_min <= 1440)
);
create index on public.blocks (date);

create table public.waiting (
  id uuid primary key default gen_random_uuid(),
  date date not null,
  service_id text not null,
  service_name text not null,
  name text not null check (char_length(name) between 1 and 40),
  phone text not null,
  created_at timestamptz not null default now(),
  unique (date, phone)
);

create table public.profiles (
  phone text primary key,
  note text not null default '',
  tags text[] not null default '{}',
  blocked boolean not null default false
);

-- 查詢預約時輸錯代碼的紀錄，用來擋一直猜代碼的人
create table public.lookup_fails (phone text not null, at timestamptz not null default now());
create index on public.lookup_fails (phone, at);

alter table public.salon enable row level security;
alter table public.owners enable row level security;
alter table public.bookings enable row level security;
alter table public.blocks enable row level security;
alter table public.waiting enable row level security;
alter table public.profiles enable row level security;
alter table public.lookup_fails enable row level security;
revoke all on public.salon, public.owners, public.bookings, public.blocks, public.waiting, public.profiles, public.lookup_fails from anon, authenticated;

-- 服務先全部關閉，髮型師登入確認過名稱、時間、價格再打開
insert into public.salon (services, settings) values (
  '[{"id":"cut","name":"剪髮","minutes":60,"price":800,"active":false},
    {"id":"washcut","name":"洗髮＋剪髮","minutes":90,"price":1100,"active":false},
    {"id":"color","name":"染髮","minutes":150,"price":2800,"active":false},
    {"id":"perm","name":"燙髮","minutes":180,"price":3500,"active":false}]',
  '{"hours":[{"open":true,"start":660,"end":1080},{"open":false,"start":660,"end":1200},{"open":true,"start":660,"end":1200},
             {"open":true,"start":660,"end":1200},{"open":true,"start":660,"end":1200},{"open":true,"start":660,"end":1200},
             {"open":true,"start":660,"end":1200}],
    "off":[],"step":30,"leadHours":3,"horizonDays":42,"changeHours":24}'
);

-- 內部用的函式 ----------------------------------------------------------

create function private.today() returns date language sql stable set search_path = '' as
$$ select (now() at time zone 'Asia/Taipei')::date $$;

create function private.starts_at(d date, m int) returns timestamptz language sql stable set search_path = '' as
$$ select (d::timestamp + make_interval(mins => m)) at time zone 'Asia/Taipei' $$;

create function private.digits(s text) returns text language sql immutable set search_path = '' as
$$ select regexp_replace(coalesce(s, ''), '\D', '', 'g') $$;

create function private.require_owner() returns void language plpgsql stable set search_path = '' as $$
begin
  if auth.uid() is null or not exists (select 1 from public.owners where user_id = auth.uid()) then
    raise exception '這個帳號不是髮型師的帳號。';
  end if;
end $$;

create function private.booking_json(b public.bookings) returns jsonb language sql stable set search_path = '' as $$
  select jsonb_build_object('id', b.id, 'code', b.code, 'serviceId', b.service_id, 'serviceName', b.service_name, 'minutes', b.minutes,
    'price', b.price, 'date', b.date, 'start', b.start_min, 'name', b.name, 'phone', b.phone, 'ig', b.ig, 'note', b.note,
    'status', b.status, 'source', b.source, 'createdAt', b.created_at)
$$;

-- 客人能不能約這個時段。規則和前端的 src/lib/slots.ts 一樣，兩邊要一起改。
create function private.open_for_web(d date, s int, mins int, ignore_id uuid default null) returns boolean language plpgsql stable set search_path = '' as $$
declare
  cfg jsonb; h jsonb;
begin
  select settings into cfg from public.salon;
  h := cfg -> 'hours' -> extract(dow from d)::int;
  return coalesce(
    d is not null and s is not null and mins > 0
    and (h ->> 'open')::boolean
    and s >= (h ->> 'start')::int
    and s + mins <= (h ->> 'end')::int
    and (s - (h ->> 'start')::int) % (cfg ->> 'step')::int = 0
    and private.starts_at(d, s) >= now() + make_interval(hours => (cfg ->> 'leadHours')::int)
    and d <= private.today() + (cfg ->> 'horizonDays')::int
    and not exists (select 1 from jsonb_array_elements(cfg -> 'off') o where d between (o ->> 'from')::date and (o ->> 'to')::date)
    and not exists (select 1 from public.blocks k where k.date = d and s < k.end_min and k.start_min < s + mins)
    and not exists (select 1 from public.bookings b where b.date = d and b.status <> 'cancelled' and b.id is distinct from ignore_id
                    and s < b.start_min + b.minutes and b.start_min < s + mins),
    false);
end $$;

create function private.new_code() returns text language sql volatile set search_path = '' as $$
  select (100000 + ('x' || substr(replace(gen_random_uuid()::text, '-', ''), 1, 8))::bit(32)::bigint % 900000)::text
$$;

create function private.active_service(sid text) returns jsonb language sql stable set search_path = '' as $$
  select s from public.salon, jsonb_array_elements(services) s where s ->> 'id' = sid and (s ->> 'active')::boolean limit 1
$$;

create function private.check_contact(p_name text, p_phone text) returns void language plpgsql stable set search_path = '' as $$
begin
  if char_length(trim(coalesce(p_name, ''))) not between 1 and 40 then raise exception '請填姓名，髮型師才知道是誰。'; end if;
  if private.digits(p_phone) !~ '^09\d{8}$' then raise exception '請填 09 開頭的 10 碼手機號碼。'; end if;
  if exists (select 1 from public.profiles where phone = private.digits(p_phone) and blocked) then
    raise exception '這個號碼目前不能線上預約，請直接聯絡髮型師。';
  end if;
end $$;

-- 用手機和代碼找預約。輸錯會記下來，所以找不到時要回傳空的，不能丟錯（丟錯會把紀錄一起復原）。
create function private.by_code(p_phone text, p_code text) returns public.bookings language plpgsql volatile set search_path = '' as $$
declare
  ph text := private.digits(p_phone); b public.bookings;
begin
  perform pg_advisory_xact_lock(hashtext('lookup' || ph));
  if (select count(*) from public.lookup_fails where phone = ph and at > now() - interval '1 hour') >= 10 then
    raise exception '輸錯太多次了，請一小時後再試，或直接聯絡髮型師。';
  end if;
  select * into b from public.bookings where phone = ph and code = trim(p_code) and ph <> '';
  if b.id is null then
    delete from public.lookup_fails where at < now() - interval '1 day';
    insert into public.lookup_fails (phone) values (left(ph, 20));
  end if;
  return b;
end $$;

create function private.can_change(b public.bookings) returns boolean language sql stable set search_path = '' as $$
  select b.status = 'booked' and private.starts_at(b.date, b.start_min) >= now() + make_interval(hours => (select (settings ->> 'changeHours')::int from public.salon))
$$;

-- 客人用的函式 ----------------------------------------------------------

-- 只給哪些時段有人，不給是誰
create function public.public_state(p_cover boolean default true) returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'services', (select coalesce(jsonb_agg(s), '[]') from jsonb_array_elements(services) s where (s ->> 'active')::boolean),
    'settings', settings,
    'cover', case when p_cover then cover end,
    'busy', (select coalesce(jsonb_agg(jsonb_build_object('id', x.id, 'date', x.date, 'start', x.s, 'minutes', x.m)), '[]') from (
      select id, date, start_min s, minutes m from public.bookings where status <> 'cancelled' and date >= private.today()
      union all select id, date, start_min, end_min - start_min from public.blocks where date >= private.today()) x)
  ) from public.salon
$$;

create function public.book(p_service_id text, p_date date, p_start int, p_name text, p_phone text, p_ig text default '', p_note text default '')
returns jsonb language plpgsql volatile security definer set search_path = '' as $$
declare
  s jsonb := private.active_service(p_service_id); ph text := private.digits(p_phone); b public.bookings;
begin
  perform private.check_contact(p_name, p_phone);
  if s is null then raise exception '這個服務目前沒有開放預約。'; end if;
  perform pg_advisory_xact_lock(hashtext('book'));
  if (select count(*) from public.bookings where phone = ph and status = 'booked' and date >= private.today()) >= 3 then
    raise exception '這個號碼已經有 3 筆還沒到的預約，要再約請直接聯絡髮型師。';
  end if;
  if (select count(*) from public.bookings where source = 'web' and created_at > now() - interval '1 hour') >= 30 then
    raise exception '現在預約的人太多，請晚一點再試。';
  end if;
  if not private.open_for_web(p_date, p_start, (s ->> 'minutes')::int) then raise exception '這個時段剛剛被訂走了，請再選一個時間。'; end if;
  insert into public.bookings (code, service_id, service_name, minutes, price, date, start_min, name, phone, ig, note, source)
  values (private.new_code(), s ->> 'id', s ->> 'name', (s ->> 'minutes')::int, (s ->> 'price')::int, p_date, p_start,
    trim(p_name), ph, left(ltrim(trim(coalesce(p_ig, '')), '@'), 40), left(trim(coalesce(p_note, '')), 200), 'web')
  returning * into b;
  return private.booking_json(b);
end $$;

create function public.find_booking(p_phone text, p_code text) returns jsonb language plpgsql volatile security definer set search_path = '' as $$
declare b public.bookings := private.by_code(p_phone, p_code);
begin
  if b.id is null then return null; end if;
  return private.booking_json(b);
end $$;

create function public.move_booking(p_phone text, p_code text, p_date date, p_start int) returns jsonb language plpgsql volatile security definer set search_path = '' as $$
declare b public.bookings := private.by_code(p_phone, p_code);
begin
  if b.id is null then return null; end if;
  if not private.can_change(b) then raise exception '已經太接近預約時間，請直接聯絡髮型師。'; end if;
  if not private.open_for_web(p_date, p_start, b.minutes, b.id) then raise exception '這個時段剛剛被訂走了，請再選一個時間。'; end if;
  update public.bookings set date = p_date, start_min = p_start where id = b.id returning * into b;
  return private.booking_json(b);
end $$;

create function public.cancel_booking(p_phone text, p_code text) returns jsonb language plpgsql volatile security definer set search_path = '' as $$
declare b public.bookings := private.by_code(p_phone, p_code);
begin
  if b.id is null then return null; end if;
  if not private.can_change(b) then raise exception '已經太接近預約時間，請直接聯絡髮型師。'; end if;
  update public.bookings set status = 'cancelled' where id = b.id returning * into b;
  return private.booking_json(b);
end $$;

create function public.join_waiting(p_service_id text, p_date date, p_name text, p_phone text) returns void language plpgsql volatile security definer set search_path = '' as $$
declare s jsonb := private.active_service(p_service_id); ph text := private.digits(p_phone);
begin
  perform private.check_contact(p_name, p_phone);
  if s is null then raise exception '這個服務目前沒有開放預約。'; end if;
  if p_date is null or p_date < private.today() or p_date > private.today() + (select (settings ->> 'horizonDays')::int from public.salon) then
    raise exception '這天目前不能候補。';
  end if;
  if (select count(*) from public.waiting where phone = ph and date >= private.today()) >= 5
    or (select count(*) from public.waiting where created_at > now() - interval '1 hour') >= 30 then
    raise exception '候補太多筆了，請直接聯絡髮型師。';
  end if;
  insert into public.waiting (date, service_id, service_name, name, phone) values (p_date, s ->> 'id', s ->> 'name', trim(p_name), ph)
  on conflict (date, phone) do nothing;
end $$;

-- 髮型師用的函式 --------------------------------------------------------

create function public.owner_state(p_cover boolean default true) returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  perform private.require_owner();
  return (select jsonb_build_object(
    'services', services, 'settings', settings, 'cover', case when p_cover then cover end,
    'bookings', (select coalesce(jsonb_agg(private.booking_json(b) order by b.date, b.start_min), '[]') from public.bookings b),
    'blocks', (select coalesce(jsonb_agg(jsonb_build_object('id', id, 'date', date, 'start', start_min, 'end', end_min, 'reason', reason)), '[]') from public.blocks),
    'waiting', (select coalesce(jsonb_agg(jsonb_build_object('id', id, 'date', date, 'serviceId', service_id, 'serviceName', service_name, 'name', name, 'phone', phone, 'createdAt', created_at) order by created_at), '[]')
                from public.waiting where date >= private.today()),
    'profiles', (select coalesce(jsonb_object_agg(phone, jsonb_build_object('note', note, 'tags', tags, 'blocked', blocked)), '{}') from public.profiles)
  ) from public.salon);
end $$;

-- 髮型師排的時間不受營業時間限制，但一樣不能重疊
create function public.staff_book(p_service_id text, p_date date, p_start int, p_name text, p_phone text default '', p_ig text default '', p_note text default '')
returns jsonb language plpgsql volatile security definer set search_path = '' as $$
declare s jsonb := private.active_service(p_service_id); b public.bookings;
begin
  perform private.require_owner();
  if s is null then raise exception '這個服務目前沒有開放。'; end if;
  insert into public.bookings (code, service_id, service_name, minutes, price, date, start_min, name, phone, ig, note, source)
  values (private.new_code(), s ->> 'id', s ->> 'name', (s ->> 'minutes')::int, (s ->> 'price')::int, p_date, p_start,
    left(trim(p_name), 40), left(private.digits(p_phone), 20), left(ltrim(trim(coalesce(p_ig, '')), '@'), 40), left(trim(coalesce(p_note, '')), 200), 'manual')
  returning * into b;
  return private.booking_json(b);
end $$;

create function public.staff_move(p_id uuid, p_date date, p_start int) returns jsonb language plpgsql volatile security definer set search_path = '' as $$
declare b public.bookings;
begin
  perform private.require_owner();
  update public.bookings set date = p_date, start_min = p_start where id = p_id returning * into b;
  if b.id is null then raise exception '找不到這筆預約，請重新整理。'; end if;
  return private.booking_json(b);
end $$;

create function public.staff_status(p_id uuid, p_status text) returns void language plpgsql volatile security definer set search_path = '' as $$
begin
  perform private.require_owner();
  update public.bookings set status = p_status where id = p_id;
end $$;

create function public.staff_block(p_date date, p_start int, p_end int, p_reason text) returns void language plpgsql volatile security definer set search_path = '' as $$
begin
  perform private.require_owner();
  insert into public.blocks (date, start_min, end_min, reason) values (p_date, p_start, p_end, coalesce(nullif(left(trim(p_reason), 40), ''), '保留'));
end $$;

create function public.staff_unblock(p_id uuid) returns void language plpgsql volatile security definer set search_path = '' as $$
begin
  perform private.require_owner();
  delete from public.blocks where id = p_id;
end $$;

create function public.staff_drop_waiting(p_id uuid) returns void language plpgsql volatile security definer set search_path = '' as $$
begin
  perform private.require_owner();
  delete from public.waiting where id = p_id;
end $$;

-- 移除候補之後按復原
create function public.staff_restore_waiting(p_date date, p_service_id text, p_service_name text, p_name text, p_phone text) returns void language plpgsql volatile security definer set search_path = '' as $$
begin
  perform private.require_owner();
  insert into public.waiting (date, service_id, service_name, name, phone) values (p_date, p_service_id, p_service_name, p_name, private.digits(p_phone)) on conflict do nothing;
end $$;

create function public.staff_profile(p_phone text, p_note text, p_tags text[], p_blocked boolean) returns void language plpgsql volatile security definer set search_path = '' as $$
begin
  perform private.require_owner();
  insert into public.profiles (phone, note, tags, blocked) values (private.digits(p_phone), p_note, p_tags, p_blocked)
  on conflict (phone) do update set note = excluded.note, tags = excluded.tags, blocked = excluded.blocked;
end $$;

create function public.staff_salon(p_services jsonb, p_settings jsonb) returns void language plpgsql volatile security definer set search_path = '' as $$
begin
  perform private.require_owner();
  if jsonb_typeof(p_services) <> 'array' or jsonb_array_length(p_settings -> 'hours') <> 7 or jsonb_typeof(p_settings -> 'off') <> 'array'
    or (p_settings ->> 'step')::int < 5 then raise exception '設定的格式不對，沒有儲存。'; end if;
  update public.salon set services = p_services, settings = p_settings - 'cover' where id = 1;
end $$;

create function public.staff_cover(p_cover jsonb) returns void language plpgsql volatile security definer set search_path = '' as $$
begin
  perform private.require_owner();
  if length(p_cover::text) > 3000000 then raise exception '圖片太大了，請換一張。'; end if;
  update public.salon set cover = p_cover where id = 1;
end $$;

-- 誰能呼叫哪些函式。Supabase 預設會開放 public 的函式，所以先全部收回再一個一個開。
revoke execute on all functions in schema private from public, anon, authenticated;
revoke execute on all functions in schema public from public, anon, authenticated;
grant execute on function public.public_state, public.book, public.find_booking, public.move_booking, public.cancel_booking, public.join_waiting to anon, authenticated;
grant execute on function public.owner_state, public.staff_book, public.staff_move, public.staff_status, public.staff_block, public.staff_unblock,
  public.staff_drop_waiting, public.staff_restore_waiting, public.staff_profile, public.staff_salon, public.staff_cover to authenticated;
