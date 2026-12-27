<script setup lang="ts">
import { computed, ref } from 'vue'
import { addBlock, createBooking, data, leaveWaiting, moveBack, moveBooking, now, removeBlock, restoreWaiting, setStatus } from '../lib/store'
import { customers, visitLabel } from '../lib/customers'
import { markIcon, markName } from '../lib/marks'
import { freeSlots, isClosed, occupies, offOn, overlaps } from '../lib/slots'
import { addDays, dateLabel, hm, parseDate, stamp, toDateStr, WEEK, weekday } from '../lib/time'
import type { Block, Booking, BookingStatus, Waiting } from '../lib/types'
import { ui } from '../lib/ui'
import Sheet from './Sheet.vue'
import SlotPicker from './SlotPicker.vue'
import Icon from './Icon.vue'
import CustomerCard from './CustomerCard.vue'

const PX = 1.2 // 每分鐘的高度
const today = computed(() => toDateStr(now.value))
if (!ui.adminDate) ui.adminDate = today.value

const active = (d: string) => data.bookings.filter(b => b.date === d && occupies(b)).sort((a, b) => a.start - b.start)
const week = computed(() => {
  const first = addDays(ui.adminDate, -weekday(ui.adminDate))
  return Array.from({ length: 7 }, (_, i) => {
    const d = addDays(first, i)
    return { d, dt: parseDate(d), n: active(d).length, closed: isClosed(data, d), mark: offOn(data, d)?.mark ?? '' }
  })
})
const list = computed(() => active(ui.adminDate))
const blocks = computed(() => data.blocks.filter(b => b.date === ui.adminDate))
const closed = computed(() => isClosed(data, ui.adminDate))
const off = computed(() => offOn(data, ui.adminDate))

// 時間軸要包住營業時間，也要包住改過營業時間後落在外面的預約
const range = computed(() => {
  const h = data.settings.hours[weekday(ui.adminDate)]
  const s = [...list.value.map(b => b.start), ...blocks.value.map(b => b.start), ...(closed.value ? [] : [h.start])]
  const e = [...list.value.map(b => b.start + b.minutes), ...blocks.value.map(b => b.end), ...(closed.value ? [] : [h.end])]
  if (!s.length) return null
  return { from: Math.floor(Math.min(...s) / 60) * 60, to: Math.ceil(Math.max(...e) / 60) * 60 }
})
const hours = computed(() => range.value ? Array.from({ length: (range.value.to - range.value.from) / 60 + 1 }, (_, i) => range.value!.from + i * 60) : [])
const pos = (start: number, end: number) => ({ top: `${(start - range.value!.from) * PX}px`, height: `${(end - start) * PX - 3}px` })
const nowMin = computed(() => now.value.getHours() * 60 + now.value.getMinutes())
const showNow = computed(() => ui.adminDate === today.value && range.value && nowMin.value > range.value.from && nowMin.value < range.value.to)

// 當天摘要，和點空白處直接加預約
const total = computed(() => {
  const min = list.value.reduce((n, b) => n + b.minutes, 0)
  return { hours: `${+(min / 60).toFixed(1)} 小時`, money: `NT$${list.value.filter(b => b.status !== 'noshow').reduce((n, b) => n + b.price, 0).toLocaleString('en-US')}` }
})
const gaps = computed(() => freeSlots(data, ui.adminDate, 30, { now: now.value, staff: true }))
const next = computed(() => ui.adminDate === today.value ? list.value.find(b => b.status === 'booked' && b.start + b.minutes > nowMin.value) : undefined)

// 單筆預約
const cur = ref<Booking>()
const mode = ref<'view' | 'move' | 'cancel' | 'customer'>('view')
const byPhone = computed(() => new Map(customers(data).map(c => [c.phone, c])))
const visits = (b: Booking) => (b.phone ? visitLabel(byPhone.value.get(b.phone)) : '沒留手機')
const from = (b: Booking) => `${b.source === 'web' ? '客人自己約' : '手動新增'}${b.createdAt ? `，${stamp(b.createdAt)}` : ''}`
const mv = ref({ date: '', start: null as number | null })
const err = ref('')
const openBooking = (b: Booking) => { cur.value = b; mode.value = 'view'; err.value = '' }
const startMove = () => { mv.value = { date: cur.value!.date, start: null }; err.value = ''; mode.value = 'move' }
const busy = ref(false)
async function doMove() {
  if (busy.value) return
  busy.value = true
  try {
    const b = cur.value!
    const from = { date: b.date, start: b.start }
    await moveBooking(b, mv.value.date, mv.value.start!, true)
    ui.adminDate = b.date
    cur.value = undefined
    say(`${b.name}改到 ${dateLabel(b.date)} ${hm(b.start)}`, () => { void moveBack(b, from.date, from.start); ui.adminDate = from.date })
  } catch (e) { err.value = (e as Error).message } finally { busy.value = false }
}
function change(s: BookingStatus, text: string) {
  const b = cur.value!
  const old = b.status
  setStatus(b, s)
  cur.value = undefined
  say(`${b.name}：${text}`, () => setStatus(b, old))
}

// 復原
const toast = ref<{ text: string; undo: () => unknown }>()
let timer = 0
function say(text: string, undo: () => unknown) {
  clearTimeout(timer)
  toast.value = { text, undo }
  timer = window.setTimeout(() => (toast.value = undefined), 8000)
}

// 手動新增預約
const adding = ref(false)
const nb = ref({ serviceId: '', date: '', start: null as number | null, name: '', phone: '', ig: '', note: '' })
const nbService = computed(() => data.services.find(s => s.id === nb.value.serviceId))
const fromWaiting = ref('')
const waiting = computed(() => data.waiting.filter(w => w.date === ui.adminDate))
function arrange(w: Waiting) {
  openAdd()
  Object.assign(nb.value, { name: w.name, phone: w.phone, serviceId: data.services.some(s => s.active && s.id === w.serviceId) ? w.serviceId : nb.value.serviceId })
  fromWaiting.value = w.id
}
function dropWaiting(w: Waiting) { leaveWaiting(w.id); say(`移除了${w.name}的候補`, () => restoreWaiting(w)) }
function openAdd(start: number | null = null) {
  fromWaiting.value = ''
  nb.value = { serviceId: data.services.find(s => s.active)?.id ?? '', date: ui.adminDate, start, name: '', phone: '', ig: '', note: '' }
  err.value = ''; adding.value = true
}
async function add() {
  if (busy.value) return
  if (!nb.value.name.trim()) { err.value = '請填客人姓名。'; return }
  if (nb.value.start === null || !nbService.value) { err.value = '請選一個時間。'; return }
  busy.value = true
  try {
    const b = await createBooking({ ...nb.value, service: nbService.value, start: nb.value.start, source: 'manual' })
    const w = data.waiting.find(x => x.id === fromWaiting.value)
    if (w) await leaveWaiting(w.id)
    ui.adminDate = b.date
    adding.value = false
    say(`新增了${b.name} ${dateLabel(b.date)}${hm(b.start)}`, () => { setStatus(b, 'cancelled'); if (w) void restoreWaiting(w) })
  } catch (e) { err.value = (e as Error).message } finally { busy.value = false }
}

// 保留時段
const blocking = ref(false)
const bk = ref({ start: 720, end: 780, reason: '' })
const halfHours = Array.from({ length: 49 }, (_, i) => i * 30)
const openBlock = () => { bk.value = { start: 720, end: 780, reason: '' }; err.value = ''; blocking.value = true }
function saveBlock() {
  const { start, end, reason } = bk.value
  if (end <= start) { err.value = '結束時間要比開始晚。'; return }
  const hit = list.value.find(b => overlaps(start, end, b.start, b.start + b.minutes))
  if (hit) { err.value = `${hm(hit.start)} 已經有${hit.name}的預約，請先改期。`; return }
  addBlock(ui.adminDate, start, end, reason)
  blocking.value = false
}
function dropBlock(b: Block) { void removeBlock(b); say(`開放了 ${hm(b.start)}–${hm(b.end)}`, () => addBlock(b.date, b.start, b.end, b.reason)) }
const STATUS = { booked: '已預約', done: '已完成', noshow: '未到', cancelled: '已取消' }
</script>

<template>
  <div class="grid items-start gap-6 lg:grid-cols-[320px_minmax(0,1fr)] lg:gap-10">
    <div class="lg:sticky lg:top-24">
      <div class="flex items-center justify-between gap-2">
        <h1 class="text-3xl tabular-nums">{{ dateLabel(ui.adminDate) }}</h1>
        <div class="-mr-2 flex items-center">
          <button class="icon-btn" type="button" aria-label="上一週" @click="ui.adminDate = addDays(ui.adminDate, -7)"><Icon name="left" /></button>
          <button class="btn-text" type="button" @click="ui.adminDate = today">今天</button>
          <button class="icon-btn" type="button" aria-label="下一週" @click="ui.adminDate = addDays(ui.adminDate, 7)"><Icon name="right" /></button>
        </div>
      </div>

      <div class="mt-4 grid grid-cols-7 gap-1" role="group" aria-label="選日期">
        <button
          v-for="x in week" :key="x.d" type="button" :aria-pressed="x.d === ui.adminDate" :aria-label="`${dateLabel(x.d)}${x.n ? `${x.n} 位客人` : x.closed ? (x.mark ? markName(x.mark) : '公休') : '沒有預約'}`"
          class="flex flex-col items-center gap-0.5 rounded-2xl py-2 transition-colors"
          :class="x.d === ui.adminDate ? 'bg-accent text-on-accent' : 'hover:bg-soft'"
          @click="ui.adminDate = x.d"
        >
          <span class="text-[13px]" :class="{ 'text-muted': x.d !== ui.adminDate }">{{ WEEK[x.dt.getDay()] }}</span>
          <b class="text-lg tabular-nums" :class="{ 'text-accent-ink': x.d === today && x.d !== ui.adminDate }">{{ x.dt.getDate() }}</b>
          <span class="text-[13px] tabular-nums" :class="{ 'text-muted': x.d !== ui.adminDate }">{{ x.n ? `${x.n} 位` : x.closed ? markIcon(x.mark) || '休' : '空' }}</span>
        </button>
      </div>

      <dl v-if="list.length" class="mt-4 grid grid-cols-3 gap-2 rounded-2xl bg-soft p-4">
        <div><dt class="text-[13px] text-muted">客人</dt><dd class="font-bold tabular-nums">{{ list.length }} 位</dd></div>
        <div><dt class="text-[13px] text-muted">工時</dt><dd class="font-bold tabular-nums">{{ total.hours }}</dd></div>
        <div><dt class="text-[13px] text-muted">預估收入</dt><dd class="font-bold tabular-nums">{{ total.money }}</dd></div>
      </dl>

      <div class="mt-4 grid grid-cols-2 gap-2">
        <button class="btn-main" type="button" @click="openAdd()">新增預約</button>
        <button class="btn-line" type="button" :disabled="closed" @click="openBlock">保留時段</button>
      </div>

      <section v-if="waiting.length" class="panel mt-4 !p-4">
        <h2 class="text-base">候補 {{ waiting.length }} 位</h2>
        <div v-for="w in waiting" :key="w.id" class="mt-3 flex items-center justify-between gap-2">
          <span><b class="font-medium">{{ w.name }}</b><span class="block text-sm text-muted tabular-nums">{{ w.serviceName }}，{{ w.phone }}</span></span>
          <span class="flex shrink-0">
            <button class="btn-text" type="button" :aria-label="`安排${w.name}的時間`" @click="arrange(w)">安排</button>
            <button class="icon-btn text-muted" type="button" :aria-label="`移除${w.name}的候補`" @click="dropWaiting(w)"><Icon name="close" /></button>
          </span>
        </div>
      </section>
    </div>

    <div>
      <p v-if="closed" class="mb-5 rounded-2xl bg-soft p-5">{{ off ? `${markIcon(off.mark)} 這天${markName(off.mark)}` : '這天公休' }}，客人不能預約。<b v-if="list.length" class="text-danger">還有 {{ list.length }} 筆預約要處理。</b></p>

      <div class="mb-5 flex justify-end">
        <div class="seg" role="group" aria-label="行程的看法">
          <button v-for="v in ([['time', '時間軸'], ['list', '清單']] as const)" :key="v[0]" type="button" :class="{ on: ui.dayView === v[0] }" :aria-pressed="ui.dayView === v[0]" @click="ui.dayView = v[0]">{{ v[1] }}</button>
        </div>
      </div>

      <ul v-if="ui.dayView === 'list'" class="panel !p-0">
        <li v-for="b in list" :key="b.id" class="border-t border-line first:border-t-0">
          <button class="flex w-full items-start gap-4 px-5 py-4 text-left transition-colors hover:bg-soft" type="button" @click="openBooking(b)">
            <b class="w-13 shrink-0 text-lg tabular-nums">{{ hm(b.start) }}</b>
            <span class="grow">
              <b class="font-medium">{{ b.name }}</b>
              <span class="block text-sm text-muted">{{ b.serviceName }}，{{ visits(b) }}</span>
              <span class="block text-sm text-muted tabular-nums">{{ from(b) }}</span>
            </span>
            <span class="shrink-0 text-sm" :class="b.status === 'noshow' ? 'text-danger' : 'text-muted'">{{ STATUS[b.status] }}</span>
          </button>
        </li>
        <li v-if="!list.length" class="p-5 text-muted">這天還沒有預約。</li>
      </ul>
      <div v-else-if="range" class="relative mt-3 mb-4 ml-14" :style="{ height: `${(range.to - range.from) * PX}px` }">
        <div v-for="h in hours" :key="h" class="absolute inset-x-0 border-t border-line" :style="{ top: `${(h - range.from) * PX}px` }">
          <span class="absolute -top-3 -left-14 text-sm text-muted tabular-nums">{{ hm(h) }}</span>
        </div>
        <!-- 空白處點一下就能加預約；鍵盤和報讀器用上面的「新增預約」 -->
        <button
          v-for="t in gaps" :key="`g${t}`" type="button" tabindex="-1" aria-hidden="true"
          class="absolute inset-x-1 flex items-center justify-center rounded-xl text-mark transition-colors hover:bg-soft hover:text-muted"
          :style="pos(t, t + 30)" @click="openAdd(t)"
        ><Icon name="plus" /></button>
        <div v-for="b in blocks" :key="b.id" class="absolute inset-x-1 flex items-center justify-between gap-2 rounded-xl border border-dashed border-muted bg-bg px-4 text-muted" :style="pos(b.start, b.end)">
          <span class="truncate">{{ b.reason }}</span>
          <button type="button" class="shrink-0 self-stretch px-2 font-medium text-accent-ink" @click="dropBlock(b)">開放</button>
        </div>
        <button
          v-for="b in list" :key="b.id" type="button" class="absolute inset-x-1 flex flex-col justify-start overflow-hidden rounded-xl px-4 py-2 text-left leading-snug transition-colors"
          :class="b === next ? 'bg-accent text-on-accent' : b.status === 'booked' ? 'bg-accent-soft' : b.status === 'noshow' ? 'border border-danger bg-card text-danger' : 'border border-line bg-card text-muted'"
          :style="pos(b.start, b.start + b.minutes)" @click="openBooking(b)"
        >
          <b class="flex items-center gap-1.5 font-medium tabular-nums">{{ hm(b.start) }} {{ b.name }}<Icon v-if="b.status === 'done'" name="check" class="!size-4" /></b>
          <span class="block w-full truncate text-sm">{{ b.serviceName }}{{ b.status === 'booked' ? '' : `，${STATUS[b.status]}` }}{{ b.note ? `，${b.note}` : '' }}</span>
        </button>
        <div v-if="showNow" class="pointer-events-none absolute inset-x-0 border-t-2 border-mark" :style="{ top: `${(nowMin - range.from) * PX}px` }"><span class="absolute -top-[5px] -left-1 size-2 rounded-full bg-mark" /></div>
      </div>
    </div>

    <Sheet v-if="cur" :title="cur.name" @close="cur = undefined">
      <p v-if="mode !== 'customer'" class="text-2xl font-bold tabular-nums">{{ dateLabel(cur.date) }}{{ hm(cur.start) }}–{{ hm(cur.start + cur.minutes) }}</p>
      <dl v-if="mode !== 'customer'" class="mt-3 grid grid-cols-[auto_minmax(0,1fr)] gap-x-4 gap-y-1">
        <dt class="text-muted">服務</dt><dd>{{ cur.serviceName }}，NT${{ cur.price.toLocaleString('en-US') }}</dd>
        <dt class="text-muted">手機</dt><dd class="tabular-nums">{{ cur.phone || '沒留' }}</dd>
        <template v-if="cur.ig"><dt class="text-muted">Instagram</dt><dd class="break-all">@{{ cur.ig }}</dd></template>
        <template v-if="cur.note"><dt class="text-muted">備註</dt><dd class="break-words">{{ cur.note }}</dd></template>
        <dt class="text-muted">來源</dt><dd class="tabular-nums">{{ from(cur) }}</dd>
        <dt class="text-muted">狀態</dt><dd>{{ STATUS[cur.status] }}</dd>
        <dt class="text-muted">代碼</dt><dd class="tabular-nums">{{ cur.code }}</dd>
      </dl>
      <div v-if="mode === 'customer'">
        <button class="btn-text mb-2 -ml-3" type="button" @click="mode = 'view'"><Icon name="left" class="!size-4" />回到這筆預約</button>
        <CustomerCard :phone="cur.phone" />
      </div>
      <template v-else-if="mode === 'view'">
        <button v-if="cur.phone" class="mt-5 flex min-h-14 w-full items-center justify-between gap-3 rounded-xl bg-soft px-4 py-2 text-left" type="button" @click="mode = 'customer'">
          <span><b class="font-medium">{{ visits(cur) }}</b><span class="block truncate text-sm text-muted">{{ data.profiles[cur.phone]?.note || '看紀錄、加備註和標籤' }}</span></span><Icon name="right" class="text-muted" />
        </button>
        <div v-if="cur.status === 'booked'" class="mt-5 grid grid-cols-2 gap-2">
          <button class="btn-main col-span-2" type="button" @click="change('done', '已完成')">完成</button>
          <button class="btn-line" type="button" @click="startMove">改期</button>
          <button class="btn-line" type="button" @click="change('noshow', '記為未到')">客人沒來</button>
          <button class="btn-text col-span-2 !text-danger hover:!bg-soft" type="button" @click="mode = 'cancel'">取消預約</button>
        </div>
        <div v-else class="actions"><button class="btn-line" type="button" @click="change('booked', '改回已預約')">改回已預約</button></div>
      </template>
      <div v-else-if="mode === 'cancel'" class="mt-5">
        <p class="mb-3 font-medium">確定取消{{ cur.name }}的預約？系統還不會通知客人，要自己說一聲。</p>
        <div class="actions !mt-0">
          <button class="btn-warn" type="button" @click="change('cancelled', '已取消')">確定取消</button>
          <button class="btn-line" type="button" @click="mode = 'view'">先不要</button>
        </div>
      </div>
      <div v-else class="mt-5">
        <SlotPicker v-model:date="mv.date" v-model:start="mv.start" :minutes="cur.minutes" :ignore-id="cur.id" staff />
        <p v-if="err" class="error mt-3" role="alert">{{ err }}</p>
        <div class="actions">
          <button class="btn-main" type="button" :disabled="mv.start === null || busy" @click="doMove">{{ mv.start === null ? '先選新的時間' : `改到 ${dateLabel(mv.date)}${hm(mv.start)}` }}</button>
          <button class="btn-line" type="button" @click="mode = 'view'">不改了</button>
        </div>
      </div>
    </Sheet>

    <Sheet v-if="adding" title="新增預約" @close="adding = false">
      <form class="grid gap-4" novalidate @submit.prevent="add">
        <div class="grid gap-4 sm:grid-cols-2">
          <div><label class="label" for="n-name">客人姓名</label><input id="n-name" v-model="nb.name" class="field" autocomplete="off" /></div>
          <div><label class="label" for="n-phone">手機（選填）</label><input id="n-phone" v-model="nb.phone" class="field" type="tel" autocomplete="off" /></div>
          <div><label class="label" for="n-ig">Instagram（選填）</label><input id="n-ig" v-model="nb.ig" class="field" autocapitalize="none" autocomplete="off" /></div>
          <div>
            <label class="label" for="n-service">服務</label>
            <select id="n-service" v-model="nb.serviceId" class="field"><option v-for="s in data.services.filter(x => x.active)" :key="s.id" :value="s.id">{{ s.name }}（{{ s.minutes }} 分鐘）</option></select>
          </div>
        </div>
        <SlotPicker v-if="nbService" v-model:date="nb.date" v-model:start="nb.start" :minutes="nbService.minutes" staff />
        <p v-if="err" class="error" role="alert">{{ err }}</p>
        <button class="btn-main" type="submit" :disabled="nb.start === null || busy">{{ nb.start === null ? '先選時間' : `加入 ${dateLabel(nb.date)}${hm(nb.start)}` }}</button>
      </form>
    </Sheet>

    <Sheet v-if="blocking" :title="`保留 ${dateLabel(ui.adminDate)} 的時段`" @close="blocking = false">
      <form class="grid grid-cols-2 gap-4" novalidate @submit.prevent="saveBlock">
        <div><label class="label" for="b-start">開始</label><select id="b-start" v-model.number="bk.start" class="field"><option v-for="t in halfHours" :key="t" :value="t">{{ hm(t) }}</option></select></div>
        <div><label class="label" for="b-end">結束</label><select id="b-end" v-model.number="bk.end" class="field"><option v-for="t in halfHours" :key="t" :value="t">{{ hm(t) }}</option></select></div>
        <div class="col-span-2"><label class="label" for="b-reason">原因（客人看不到）</label><input id="b-reason" v-model="bk.reason" class="field" placeholder="吃飯、進修" autocomplete="off" /></div>
        <p v-if="err" class="error col-span-2" role="alert">{{ err }}</p>
        <button class="btn-main col-span-2" type="submit">保留</button>
      </form>
    </Sheet>

    <div v-if="toast" class="fixed inset-x-4 bottom-4 z-10 mx-auto flex max-w-md items-center justify-between gap-3 rounded-full bg-ink py-1 pr-3 pl-5 text-bg" role="status">
      <span>{{ toast.text }}</span>
      <button type="button" class="min-h-11 shrink-0 px-2 font-bold underline" @click="toast.undo(); toast = undefined">復原</button>
    </div>
  </div>
</template>
