<script setup lang="ts">
import { computed, nextTick, ref } from 'vue'
import { createBooking, data, findBooking, moveBooking, now, setStatus } from '../lib/store'
import { customerCanChange } from '../lib/slots'
import { clearDraft, draft, ui } from '../lib/ui'
import { dateLabel, hm } from '../lib/time'
import type { Booking } from '../lib/types'
import SlotPicker from './SlotPicker.vue'
import Sheet from './Sheet.vue'

const services = computed(() => data.services.filter(s => s.active))
const service = computed(() => services.value.find(s => s.id === draft.serviceId))
const done = computed(() => data.bookings.find(b => b.id === ui.doneId))
const errors = ref<{ name?: string; phone?: string; form?: string }>({})
const price = (n: number) => `NT$${n.toLocaleString('en-US')}`

async function submit() {
  errors.value = {}
  if (!draft.name.trim()) errors.value.name = '請填姓名，髮型師才知道是誰。'
  if (!/^09\d{8}$/.test(draft.phone.replace(/\D/g, ''))) errors.value.phone = '請填 09 開頭的 10 碼手機號碼。'
  if (errors.value.name || errors.value.phone) {
    await nextTick()
    document.getElementById(errors.value.name ? 'c-name' : 'c-phone')?.focus()
    return
  }
  if (!service.value || draft.start === null) return
  try {
    const b = createBooking({ ...draft, service: service.value, start: draft.start, source: 'web' })
    ui.doneId = b.id
    clearDraft()
    scrollTo({ top: 0 })
  } catch (e) { errors.value.form = (e as Error).message }
}

// 查詢、改期、取消
const lookup = ref(false)
const q = ref({ phone: '', code: '' })
const found = ref<Booking>()
const missed = ref(false)
const mode = ref<'view' | 'move' | 'cancel'>('view')
const mv = ref({ date: '', start: null as number | null })
const msg = ref('')

function open(b?: Booking) {
  Object.assign(q.value, { phone: '', code: '' })
  found.value = b; missed.value = false; mode.value = 'view'; msg.value = ''; lookup.value = true
}
function find() { found.value = findBooking(q.value.phone, q.value.code); missed.value = !found.value }
function startMove() { mv.value = { date: found.value!.date, start: null }; msg.value = ''; mode.value = 'move' }
function doMove() {
  try {
    moveBooking(found.value!, mv.value.date, mv.value.start!, false)
    mode.value = 'view'; msg.value = '改好了，新的時間在上面。'
  } catch (e) { msg.value = (e as Error).message }
}
function doCancel() {
  // 畫面可能開著很久，按下去時再確認一次還在可取消的時間內
  if (customerCanChange(data, found.value!, new Date())) { setStatus(found.value!, 'cancelled'); msg.value = '已取消這筆預約。' }
  else msg.value = '已經太接近預約時間，請直接聯絡髮型師。'
  mode.value = 'view'
}
const STATUS = { booked: '已預約', done: '已完成', noshow: '未到', cancelled: '已取消' }
</script>

<template>
  <main class="mx-auto max-w-2xl px-4 pt-6 pb-36">
    <section v-if="done" aria-live="polite">
      <h1 class="text-3xl">{{ done.status === 'cancelled' ? '這筆預約已取消' : '預約好了' }}</h1>
      <div class="mt-5 overflow-hidden rounded-2xl bg-brand text-white">
        <div class="pole h-3" />
        <div class="p-5">
          <p class="text-4xl font-black tabular-nums">{{ dateLabel(done.date) }}</p>
          <p class="mt-1 text-4xl font-black tabular-nums">{{ hm(done.start) }}</p>
          <p class="mt-4">{{ done.serviceName }}，約 {{ done.minutes }} 分鐘，{{ price(done.price) }}</p>
          <p>{{ done.name }}</p>
          <p class="mt-4 border-t border-white/35 pt-4">預約代碼 <b class="text-2xl tabular-nums">{{ done.code }}</b></p>
        </div>
      </div>
      <p class="mt-4 text-muted">之後用手機號碼和這組代碼，就能查詢、改期或取消。</p>
      <div class="mt-5 flex flex-wrap gap-3">
        <button class="btn-main" type="button" @click="ui.doneId = ''">再約一筆</button>
        <button class="btn-line" type="button" @click="open(done)">改期或取消</button>
      </div>
    </section>

    <form v-else novalidate @submit.prevent="submit">
      <div class="flex items-start justify-between gap-3">
        <h1 class="text-3xl">預約剪髮</h1>
        <button class="btn-line shrink-0" type="button" @click="open()">查詢預約</button>
      </div>

      <h2 class="mt-7 mb-3 text-xl">想做什麼</h2>
      <div class="grid gap-2 sm:grid-cols-2">
        <button
          v-for="s in services" :key="s.id" type="button" :aria-pressed="s.id === draft.serviceId"
          class="flex min-h-16 items-center justify-between gap-3 rounded-xl border px-4 py-3 text-left"
          :class="s.id === draft.serviceId ? 'border-brand bg-brand text-white' : 'border-line bg-card'"
          @click="draft.serviceId = s.id"
        >
          <span><b class="block font-bold">{{ s.name }}</b><span class="text-sm">約 {{ s.minutes }} 分鐘</span></span>
          <span class="font-bold tabular-nums">{{ price(s.price) }}</span>
        </button>
      </div>

      <h2 class="mt-8 mb-3 text-xl">什麼時候來</h2>
      <SlotPicker v-if="service" v-model:date="draft.date" v-model:start="draft.start" :minutes="service.minutes" />
      <p v-else class="rounded-xl bg-soft p-4 text-muted">先選服務，才知道哪些時段夠長。</p>

      <template v-if="service && draft.start !== null">
        <h2 class="mt-8 mb-3 text-xl">怎麼聯絡你</h2>
        <div class="grid gap-4 sm:grid-cols-2">
          <div>
            <label class="label" for="c-name">姓名</label>
            <input id="c-name" v-model="draft.name" class="field" autocomplete="name" :aria-invalid="!!errors.name" aria-describedby="e-name" />
            <p id="e-name" class="error">{{ errors.name }}</p>
          </div>
          <div>
            <label class="label" for="c-phone">手機</label>
            <input id="c-phone" v-model="draft.phone" class="field" type="tel" inputmode="tel" autocomplete="tel" placeholder="0912555000" :aria-invalid="!!errors.phone" aria-describedby="e-phone" />
            <p id="e-phone" class="error">{{ errors.phone }}</p>
          </div>
          <div>
            <label class="label" for="c-ig">Instagram 帳號（選填）</label>
            <input id="c-ig" v-model="draft.ig" class="field" autocapitalize="none" autocomplete="off" />
          </div>
          <div>
            <label class="label" for="c-note">想跟髮型師說的話（選填）</label>
            <input id="c-note" v-model="draft.note" class="field" maxlength="200" autocomplete="off" />
          </div>
        </div>
      </template>

      <div v-if="service" class="fixed inset-x-0 bottom-0 z-10 border-t border-line bg-bg">
        <div class="mx-auto flex max-w-2xl items-center justify-between gap-3 px-4 py-3">
          <p class="leading-snug">
            <b>{{ service.name }}</b><br />
            <span class="text-sm text-muted">{{ draft.start === null ? '還沒選時間' : `${dateLabel(draft.date)} ${hm(draft.start)}` }}</span>
            <span v-if="errors.form" class="error block" role="alert">{{ errors.form }}</span>
          </p>
          <button class="btn-main shrink-0" type="submit" :disabled="draft.start === null">送出預約</button>
        </div>
      </div>
    </form>

    <Sheet v-if="lookup" title="我的預約" @close="lookup = false">
      <form v-if="!found" class="grid gap-4" @submit.prevent="find">
        <div><label class="label" for="q-phone">手機</label><input id="q-phone" v-model="q.phone" class="field" type="tel" /></div>
        <div><label class="label" for="q-code">預約代碼</label><input id="q-code" v-model="q.code" class="field" inputmode="numeric" maxlength="4" autocomplete="off" /></div>
        <p v-if="missed" class="error" role="alert">找不到這筆預約，請確認手機和代碼。</p>
        <button class="btn-main" type="submit">查詢</button>
      </form>
      <div v-else>
        <p class="text-2xl font-bold tabular-nums">{{ dateLabel(found.date) }} {{ hm(found.start) }}</p>
        <p class="mt-1">{{ found.serviceName }}，約 {{ found.minutes }} 分鐘</p>
        <p class="text-muted">{{ STATUS[found.status] }}</p>
        <p v-if="msg" class="mt-3 font-medium text-link" role="status">{{ msg }}</p>

        <template v-if="mode === 'view'">
          <div v-if="customerCanChange(data, found, now)" class="mt-5 flex gap-3">
            <button class="btn-main" type="button" @click="startMove">改期</button>
            <button class="btn-warn" type="button" @click="mode = 'cancel'">取消預約</button>
          </div>
          <p v-else-if="found.status === 'booked'" class="mt-4 rounded-xl bg-soft p-4">
            預約前 {{ data.settings.changeHours }} 小時內不能自己改，請直接聯絡髮型師。
          </p>
        </template>
        <div v-else-if="mode === 'cancel'" class="mt-5">
          <p class="mb-3 font-medium">確定要取消嗎？時段會馬上開放給別人。</p>
          <div class="flex gap-3">
            <button class="btn-warn" type="button" @click="doCancel">確定取消</button>
            <button class="btn-line" type="button" @click="mode = 'view'">先不要</button>
          </div>
        </div>
        <div v-else class="mt-5">
          <SlotPicker v-model:date="mv.date" v-model:start="mv.start" :minutes="found.minutes" :ignore-id="found.id" />
          <div class="mt-5 flex gap-3">
            <button class="btn-main" type="button" :disabled="mv.start === null" @click="doMove">改到這個時間</button>
            <button class="btn-line" type="button" @click="mode = 'view'">不改了</button>
          </div>
        </div>
      </div>
    </Sheet>
  </main>
</template>
