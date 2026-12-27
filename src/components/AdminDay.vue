<script setup lang="ts">
import { computed, ref } from 'vue'
import { addBlock, createBooking, data, moveBooking, now, removeBlock, setStatus } from '../lib/store'
import { isClosed, occupies, overlaps } from '../lib/slots'
import { addDays, dateLabel, hm, parseDate, toDateStr, WEEK, weekday } from '../lib/time'
import type { Block, Booking, BookingStatus } from '../lib/types'
import { ui } from '../lib/ui'
import Sheet from './Sheet.vue'
import SlotPicker from './SlotPicker.vue'

const PX = 1.25 // 每分鐘的高度
const today = computed(() => toDateStr(now.value))
if (!ui.adminDate) ui.adminDate = today.value

const active = (d: string) => data.bookings.filter(b => b.date === d && occupies(b)).sort((a, b) => a.start - b.start)
const week = computed(() => {
  const first = addDays(ui.adminDate, -weekday(ui.adminDate))
  return Array.from({ length: 7 }, (_, i) => {
    const d = addDays(first, i)
    return { d, dt: parseDate(d), n: active(d).length, closed: isClosed(data, d) }
  })
})
const list = computed(() => active(ui.adminDate))
const blocks = computed(() => data.blocks.filter(b => b.date === ui.adminDate))
const closed = computed(() => isClosed(data, ui.adminDate))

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

// 單筆預約
const cur = ref<Booking>()
const mode = ref<'view' | 'move' | 'cancel'>('view')
const mv = ref({ date: '', start: null as number | null })
const err = ref('')
const openBooking = (b: Booking) => { cur.value = b; mode.value = 'view'; err.value = '' }
const startMove = () => { mv.value = { date: cur.value!.date, start: null }; err.value = ''; mode.value = 'move' }
function doMove() {
  try {
    const b = cur.value!
    const from = { date: b.date, start: b.start }
    moveBooking(b, mv.value.date, mv.value.start!, true)
    ui.adminDate = b.date
    cur.value = undefined
    say(`${b.name}改到 ${dateLabel(b.date)} ${hm(b.start)}`, () => { Object.assign(b, from); ui.adminDate = from.date })
  } catch (e) { err.value = (e as Error).message }
}
function change(s: BookingStatus, text: string) {
  const b = cur.value!
  const old = b.status
  setStatus(b, s)
  cur.value = undefined
  say(`${b.name}：${text}`, () => setStatus(b, old))
}

// 復原
const toast = ref<{ text: string; undo: () => void }>()
let timer = 0
function say(text: string, undo: () => void) {
  clearTimeout(timer)
  toast.value = { text, undo }
  timer = window.setTimeout(() => (toast.value = undefined), 8000)
}

// 手動新增預約
const adding = ref(false)
const nb = ref({ serviceId: '', date: '', start: null as number | null, name: '', phone: '', ig: '', note: '' })
const nbService = computed(() => data.services.find(s => s.id === nb.value.serviceId))
function openAdd() {
  nb.value = { serviceId: data.services.find(s => s.active)?.id ?? '', date: ui.adminDate, start: null, name: '', phone: '', ig: '', note: '' }
  err.value = ''; adding.value = true
}
function add() {
  if (!nb.value.name.trim()) { err.value = '請填客人姓名。'; return }
  if (nb.value.start === null || !nbService.value) { err.value = '請選一個時間。'; return }
  try {
    const b = createBooking({ ...nb.value, service: nbService.value, start: nb.value.start, source: 'manual' })
    ui.adminDate = b.date
    adding.value = false
    say(`新增了${b.name} ${dateLabel(b.date)} ${hm(b.start)}`, () => setStatus(b, 'cancelled'))
  } catch (e) { err.value = (e as Error).message }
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
function dropBlock(b: Block) { removeBlock(b.id); say(`開放了 ${hm(b.start)}–${hm(b.end)}`, () => data.blocks.push(b)) }
const STATUS = { booked: '已預約', done: '已完成', noshow: '未到', cancelled: '已取消' }
</script>

<template>
  <div>
    <div class="flex flex-wrap items-center justify-between gap-3">
      <h1 class="text-3xl tabular-nums">{{ dateLabel(ui.adminDate) }}</h1>
      <div class="flex gap-2">
        <button class="btn-line" type="button" aria-label="上一週" @click="ui.adminDate = addDays(ui.adminDate, -7)">‹</button>
        <button class="btn-line" type="button" @click="ui.adminDate = today">今天</button>
        <button class="btn-line" type="button" aria-label="下一週" @click="ui.adminDate = addDays(ui.adminDate, 7)">›</button>
      </div>
    </div>

    <div class="mt-4 grid grid-cols-7 gap-1 sm:gap-2" role="group" aria-label="選日期">
      <button
        v-for="x in week" :key="x.d" type="button" :aria-pressed="x.d === ui.adminDate"
        class="flex min-h-16 flex-col items-center rounded-lg py-2"
        :class="x.d === ui.adminDate ? 'bg-brand text-white' : 'bg-soft'"
        @click="ui.adminDate = x.d"
      >
        <span class="text-[13px]">{{ WEEK[x.dt.getDay()] }}</span>
        <b class="tabular-nums">{{ x.dt.getDate() }}</b>
        <span class="text-[13px] tabular-nums">{{ x.n ? `${x.n} 位` : x.closed ? '休' : '空' }}</span>
      </button>
    </div>

    <div class="mt-5 flex flex-wrap gap-3">
      <button class="btn-main" type="button" @click="openAdd">新增預約</button>
      <button class="btn-line" type="button" :disabled="closed" @click="openBlock">保留時段</button>
    </div>

    <p v-if="closed" class="mt-5 rounded-xl bg-soft p-4">這天公休，客人不能預約。<b v-if="list.length" class="text-accent">還有 {{ list.length }} 筆預約要處理。</b></p>

    <div v-if="range" class="relative mt-6 ml-14" :style="{ height: `${(range.to - range.from) * PX}px` }">
      <div v-for="h in hours" :key="h" class="absolute inset-x-0 border-t border-line" :style="{ top: `${(h - range.from) * PX}px` }">
        <span class="absolute -top-3 -left-14 text-sm text-muted tabular-nums">{{ hm(h) }}</span>
      </div>
      <div v-for="b in blocks" :key="b.id" class="absolute inset-x-1 flex items-center justify-between gap-2 rounded-lg border border-dashed border-muted bg-bg px-3 text-muted" :style="pos(b.start, b.end)">
        <span class="truncate">{{ b.reason }}</span>
        <button type="button" class="min-h-9 shrink-0 px-2 text-link underline" @click="dropBlock(b)">開放</button>
      </div>
      <button
        v-for="b in list" :key="b.id" type="button" class="absolute inset-x-1 overflow-hidden rounded-lg px-3 py-1.5 text-left leading-snug"
        :class="b.status === 'booked' ? 'bg-brand text-white' : b.status === 'noshow' ? 'border border-accent bg-card text-accent' : 'border border-line bg-soft text-ink'"
        :style="pos(b.start, b.start + b.minutes)" @click="openBooking(b)"
      >
        <b class="tabular-nums">{{ hm(b.start) }} {{ b.name }}</b>
        <span class="block truncate text-sm">{{ b.serviceName }}{{ b.status === 'booked' ? '' : `，${STATUS[b.status]}` }}{{ b.note ? `，${b.note}` : '' }}</span>
      </button>
      <div v-if="showNow" class="pointer-events-none absolute inset-x-0 h-0.5 bg-accent" :style="{ top: `${(nowMin - range.from) * PX}px` }" />
    </div>

    <Sheet v-if="cur" :title="cur.name" @close="cur = undefined">
      <p class="text-2xl font-bold tabular-nums">{{ dateLabel(cur.date) }} {{ hm(cur.start) }}–{{ hm(cur.start + cur.minutes) }}</p>
      <dl class="mt-3 grid grid-cols-[auto_minmax(0,1fr)] gap-x-4 gap-y-1">
        <dt class="text-muted">服務</dt><dd>{{ cur.serviceName }}，NT${{ cur.price.toLocaleString('en-US') }}</dd>
        <dt class="text-muted">手機</dt><dd class="tabular-nums">{{ cur.phone || '沒留' }}</dd>
        <template v-if="cur.ig"><dt class="text-muted">Instagram</dt><dd class="break-all">@{{ cur.ig }}</dd></template>
        <template v-if="cur.note"><dt class="text-muted">備註</dt><dd class="break-words">{{ cur.note }}</dd></template>
        <dt class="text-muted">來源</dt><dd>{{ cur.source === 'web' ? '客人自己預約' : '手動新增' }}</dd>
        <dt class="text-muted">狀態</dt><dd>{{ STATUS[cur.status] }}</dd>
        <dt class="text-muted">代碼</dt><dd class="tabular-nums">{{ cur.code }}</dd>
      </dl>
      <div v-if="mode === 'view'" class="mt-5 flex flex-wrap gap-3">
        <template v-if="cur.status === 'booked'">
          <button class="btn-main" type="button" @click="change('done', '已完成')">完成</button>
          <button class="btn-line" type="button" @click="startMove">改期</button>
          <button class="btn-line" type="button" @click="change('noshow', '記為未到')">客人沒來</button>
          <button class="btn-warn" type="button" @click="mode = 'cancel'">取消預約</button>
        </template>
        <button v-else class="btn-line" type="button" @click="change('booked', '改回已預約')">改回已預約</button>
      </div>
      <div v-else-if="mode === 'cancel'" class="mt-5">
        <p class="mb-3 font-medium">確定取消{{ cur.name }}的預約？雛形不會通知客人，要自己說一聲。</p>
        <div class="flex gap-3">
          <button class="btn-warn" type="button" @click="change('cancelled', '已取消')">確定取消</button>
          <button class="btn-line" type="button" @click="mode = 'view'">先不要</button>
        </div>
      </div>
      <div v-else class="mt-5">
        <SlotPicker v-model:date="mv.date" v-model:start="mv.start" :minutes="cur.minutes" :ignore-id="cur.id" staff />
        <p v-if="err" class="error mt-3" role="alert">{{ err }}</p>
        <div class="mt-5 flex gap-3">
          <button class="btn-main" type="button" :disabled="mv.start === null" @click="doMove">改到這個時間</button>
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
        <button class="btn-main" type="submit">加入行程</button>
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

    <div v-if="toast" class="fixed inset-x-4 bottom-4 z-10 mx-auto flex max-w-md items-center justify-between gap-3 rounded-xl bg-ink px-4 py-2 text-bg" role="status">
      <span>{{ toast.text }}</span>
      <button type="button" class="min-h-11 shrink-0 font-bold underline" @click="toast.undo(); toast = undefined">復原</button>
    </div>
  </div>
</template>
