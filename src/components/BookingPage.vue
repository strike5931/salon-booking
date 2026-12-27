<script setup lang="ts">
import { computed, nextTick, ref, watch } from 'vue'
import { cancelMine, createBooking, data, findBooking, joinWaiting, mine, moveBooking, now, TAKEN } from '../lib/store'
import { canPlace, customerCanChange } from '../lib/slots'
import { clearDraft, draft, ui } from '../lib/ui'
import { dateLabel, hm } from '../lib/time'
import type { Booking, Service } from '../lib/types'
import SlotPicker from './SlotPicker.vue'
import MonthCover from './MonthCover.vue'
import Sheet from './Sheet.vue'
import Icon from './Icon.vue'

const services = computed(() => data.services.filter(s => s.active))
const service = computed(() => services.value.find(s => s.id === draft.serviceId))
const done = computed(() => (mine.value?.id === ui.doneId ? mine.value : data.bookings.find(b => b.id === ui.doneId && b.code)))
/** 等資料庫回應時鎖住按鈕，避免連按兩次送出兩筆 */
const busy = ref(false)
async function once(fn: () => Promise<void>) {
  if (busy.value) return
  busy.value = true
  try { await fn() } finally { busy.value = false }
}
const errors = ref<{ name?: string; phone?: string; form?: string }>({})
const price = (n: number) => `NT$${n.toLocaleString('en-US')}`

// 一次只展開一步，做完的收成一行，按「更改」可以回去
const editing = ref<0 | 1 | 2>(0)
const step = computed(() => editing.value || (!service.value ? 1 : draft.start === null ? 2 : 3))
const when = computed(() => (service.value && draft.start !== null ? `${dateLabel(draft.date)}${hm(draft.start)}` : ''))

function pickService(s: Service) {
  draft.serviceId = s.id
  // 換成比較長的服務，原本的時間可能放不下
  if (draft.start !== null && !canPlace(data, draft.date, draft.start, s.minutes, { now: new Date() })) draft.start = null
  editing.value = 0
}
function pickTime(t: number | null) {
  draft.start = t
  if (t !== null) editing.value = 0
}
function pickDate(d: string) {
  if (draft.date !== d) draft.start = null
  draft.date = d
  goTo(1)
}
async function goTo(n: number) {
  await nextTick()
  const h = document.getElementById(`step-${n}`)
  h?.focus({ preventScroll: true })
  h?.scrollIntoView?.({ block: 'start', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' })
}
watch(step, goTo)

/** 檢查姓名手機，沒填好就停在第一個要改的欄位 */
async function contactOk(prefix: string) {
  errors.value = {}
  if (!draft.name.trim()) errors.value.name = '請填姓名，髮型師才知道是誰。'
  if (!/^09\d{8}$/.test(draft.phone.replace(/\D/g, ''))) errors.value.phone = '請填 09 開頭的 10 碼手機號碼。'
  if (!errors.value.name && !errors.value.phone) return true
  await nextTick()
  document.getElementById(`${prefix}-${errors.value.name ? 'name' : 'phone'}`)?.focus()
  return false
}

// 約滿的日期可以候補
const waitDate = ref('')
const waited = ref(false)
function openWait(d: string) { waitDate.value = d; waited.value = false; errors.value = {} }
const wait = () => once(async () => {
  if (!(await contactOk('w')) || !service.value) return
  try { await joinWaiting({ date: waitDate.value, service: service.value, name: draft.name, phone: draft.phone }); waited.value = true }
  catch (e) { errors.value.form = (e as Error).message }
})

const submit = () => once(async () => {
  if (!(await contactOk('c'))) return
  if (!service.value || draft.start === null) return
  try {
    const b = await createBooking({ ...draft, service: service.value, start: draft.start, source: 'web' })
    ui.doneId = b.id
    clearDraft()
    scrollTo({ top: 0 })
  } catch (e) {
    errors.value.form = (e as Error).message
    // 時段被訂走才回去重選；其他問題留在原地，填好的東西不要清掉
    if (errors.value.form === TAKEN) draft.start = null
  }
})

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
const find = () => once(async () => {
  msg.value = ''; missed.value = false
  try { found.value = await findBooking(q.value.phone, q.value.code); missed.value = !found.value } catch (e) { msg.value = (e as Error).message }
})
function startMove() { mv.value = { date: found.value!.date, start: null }; msg.value = ''; mode.value = 'move' }
const doMove = () => once(async () => {
  try {
    await moveBooking(found.value!, mv.value.date, mv.value.start!, false)
    mode.value = 'view'; msg.value = '改好了，新的時間在上面。'
  } catch (e) { msg.value = (e as Error).message }
})
const doCancel = () => once(async () => {
  try { await cancelMine(found.value!); msg.value = '已取消這筆預約。' } catch (e) { msg.value = (e as Error).message }
  mode.value = 'view'
})
const STATUS = { booked: '已預約', done: '已完成', noshow: '未到', cancelled: '已取消' }
</script>

<template>
  <main class="mx-auto max-w-5xl px-4 pt-8 pb-16 sm:px-6 sm:pt-12">
    <section v-if="done" class="mx-auto max-w-md" aria-live="polite">
      <div class="panel !p-7 text-center">
        <span v-if="done.status !== 'cancelled'" class="mx-auto mb-4 flex size-14 items-center justify-center rounded-full bg-accent-soft text-accent-ink"><Icon name="check" class="!size-7" /></span>
        <h1 class="text-2xl">{{ done.status === 'cancelled' ? '這筆預約已取消' : '預約好了' }}</h1>
        <p class="mt-4 text-3xl font-bold tabular-nums">{{ dateLabel(done.date) }}{{ hm(done.start) }}</p>
        <p class="mt-2 text-muted">{{ done.name }}，{{ done.serviceName }}，約 {{ done.minutes }} 分鐘，{{ price(done.price) }}</p>
        <div class="mt-6 rounded-2xl bg-soft p-4">
          <p class="text-sm text-muted">預約代碼</p>
          <p class="text-3xl font-bold tracking-widest tabular-nums">{{ done.code }}</p>
          <p class="mt-1 text-sm text-muted">用手機號碼和這組代碼可以查詢、改期或取消。</p>
        </div>
        <div class="actions sm:justify-center">
          <button class="btn-main" type="button" @click="ui.doneId = ''">完成</button>
          <button class="btn-line" type="button" @click="open(done)">改期或取消</button>
        </div>
      </div>
    </section>

    <template v-else>
      <div class="mb-6 flex items-center justify-between gap-3 sm:mb-8">
        <h1 class="text-3xl sm:text-4xl">預約剪髮</h1>
        <button class="btn-line shrink-0" type="button" @click="open()">查詢預約</button>
      </div>

      <div class="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_300px]">
        <form class="grid gap-3" novalidate @submit.prevent="submit">
          <MonthCover v-if="step === 1" :picked="draft.date" @pick="pickDate" />
          <section class="panel">
            <div class="flex items-center justify-between gap-3">
              <h2 id="step-1" tabindex="-1" class="scroll-mt-20 text-lg">{{ step === 1 ? `${draft.date ? dateLabel(draft.date) : ''}想做什麼` : service?.name }}</h2>
              <button v-if="step !== 1" class="btn-text -mr-3" type="button" aria-label="更改服務" @click="editing = 1">更改</button>
            </div>
            <p v-if="step !== 1 && service" class="text-muted">約 {{ service.minutes }} 分鐘，{{ price(service.price) }}</p>
            <div v-if="step === 1" class="mt-4 grid gap-2">
              <button
                v-for="s in services" :key="s.id" type="button" :aria-pressed="s.id === draft.serviceId"
                class="flex min-h-16 items-center justify-between gap-3 rounded-xl border px-4 py-3 text-left transition-colors"
                :class="s.id === draft.serviceId ? 'border-accent-ink bg-accent-soft' : 'border-line hover:border-accent-ink'"
                @click="pickService(s)"
              >
                <span><b class="block font-medium">{{ s.name }}</b><span class="text-sm text-muted">約 {{ s.minutes }} 分鐘</span></span>
                <span class="font-medium tabular-nums">{{ price(s.price) }}</span>
              </button>
              <p v-if="!services.length" class="text-muted">目前沒有開放預約的服務。</p>
            </div>
          </section>

          <section class="panel" :class="{ 'text-muted': step < 2 }">
            <div class="flex items-center justify-between gap-3">
              <h2 id="step-2" tabindex="-1" class="scroll-mt-20 text-lg tabular-nums">{{ step === 2 || !when ? '什麼時候來' : when }}</h2>
              <button v-if="step !== 2 && when" class="btn-text -mr-3" type="button" aria-label="更改時間" @click="editing = 2">更改</button>
            </div>
            <p v-if="errors.form && step === 2" class="error mt-2" role="alert">{{ errors.form }}</p>
            <SlotPicker v-if="step === 2 && service" v-model:date="draft.date" class="mt-4" :start="draft.start" :minutes="service.minutes" waitable @update:start="pickTime" @wait="openWait" />
          </section>

          <section class="panel" :class="{ 'text-muted': step < 3 }">
            <h2 id="step-3" tabindex="-1" class="scroll-mt-20 text-lg">怎麼聯絡你</h2>
            <div v-if="step === 3" class="mt-4 grid gap-4 sm:grid-cols-2">
              <div>
                <label class="label" for="c-name">姓名</label>
                <input id="c-name" v-model="draft.name" class="field" autocomplete="name" :aria-invalid="!!errors.name" aria-describedby="e-name" />
                <p id="e-name" class="error mt-1">{{ errors.name }}</p>
              </div>
              <div>
                <label class="label" for="c-phone">手機</label>
                <input id="c-phone" v-model="draft.phone" class="field" type="tel" inputmode="tel" autocomplete="tel" placeholder="0912555000" :aria-invalid="!!errors.phone" aria-describedby="e-phone" />
                <p id="e-phone" class="error mt-1">{{ errors.phone }}</p>
              </div>
              <div>
                <label class="label" for="c-ig">Instagram 帳號（選填）</label>
                <input id="c-ig" v-model="draft.ig" class="field" autocapitalize="none" autocomplete="off" />
              </div>
              <div>
                <label class="label" for="c-note">想跟髮型師說的話（選填）</label>
                <input id="c-note" v-model="draft.note" class="field" maxlength="200" autocomplete="off" />
              </div>
              <div class="sm:col-span-2">
                <p class="mb-1 text-sm text-muted">姓名和手機只會用來聯絡這次的預約。</p>
                <p v-if="data.settings.changeHours" class="mb-3 text-sm text-muted">預約前 {{ data.settings.changeHours }} 小時都可以自己改期或取消。</p>
                <p v-if="errors.form" class="error mb-3" role="alert">{{ errors.form }}</p>
                <button class="btn-main min-h-14 w-full text-lg" type="submit" :disabled="busy">{{ busy ? '預約中…' : `預約 ${when}` }}</button>
              </div>
            </div>
          </section>
        </form>

        <aside class="panel sticky top-24 hidden lg:block" aria-label="預約摘要">
          <h2 class="text-lg">你的預約</h2>
          <dl class="mt-4 grid gap-3">
            <div><dt class="text-sm text-muted">服務</dt><dd class="font-medium">{{ service?.name ?? '還沒選' }}</dd></div>
            <div><dt class="text-sm text-muted">時間</dt><dd class="font-medium tabular-nums">{{ when || '還沒選' }}</dd></div>
            <div v-if="service" class="border-t border-line pt-3"><dt class="text-sm text-muted">費用</dt><dd class="text-2xl font-bold tabular-nums">{{ price(service.price) }}</dd></div>
          </dl>
        </aside>
      </div>
    </template>

    <Sheet v-if="waitDate" :title="`候補 ${dateLabel(waitDate)}`" @close="waitDate = ''">
      <div v-if="waited" role="status">
        <p class="font-medium">排進候補了。</p>
        <p class="mt-1 text-muted">有空檔時，髮型師會用 {{ draft.phone }} 聯絡你。候補不算預約成功。</p>
        <div class="actions"><button class="btn-main" type="button" @click="waitDate = ''">選其他日期</button></div>
      </div>
      <form v-else class="grid gap-4" novalidate @submit.prevent="wait">
        <p class="text-muted">這天沒有放得下{{ service?.name }}的空檔。留下聯絡方式，有人取消時髮型師會找你。</p>
        <div>
          <label class="label" for="w-name">姓名</label>
          <input id="w-name" v-model="draft.name" class="field" autocomplete="name" :aria-invalid="!!errors.name" />
          <p class="error mt-1">{{ errors.name }}</p>
        </div>
        <div>
          <label class="label" for="w-phone">手機</label>
          <input id="w-phone" v-model="draft.phone" class="field" type="tel" inputmode="tel" autocomplete="tel" placeholder="0912555000" :aria-invalid="!!errors.phone" />
          <p class="error mt-1">{{ errors.phone }}</p>
        </div>
        <p v-if="errors.form" class="error" role="alert">{{ errors.form }}</p>
        <button class="btn-main" type="submit" :disabled="busy">加入候補</button>
      </form>
    </Sheet>

    <Sheet v-if="lookup" title="我的預約" @close="lookup = false">
      <form v-if="!found" class="grid gap-4" @submit.prevent="find">
        <div><label class="label" for="q-phone">手機</label><input id="q-phone" v-model="q.phone" class="field" type="tel" /></div>
        <div><label class="label" for="q-code">預約代碼</label><input id="q-code" v-model="q.code" class="field" inputmode="numeric" maxlength="6" autocomplete="off" /></div>
        <p v-if="msg" class="error" role="alert">{{ msg }}</p>
        <p v-if="missed" class="error" role="alert">找不到這筆預約，請確認手機和代碼。</p>
        <button class="btn-main" type="submit" :disabled="busy">查詢</button>
      </form>
      <div v-else>
        <p class="text-2xl font-bold tabular-nums">{{ dateLabel(found.date) }}{{ hm(found.start) }}</p>
        <p class="mt-1 text-muted">{{ found.serviceName }}，約 {{ found.minutes }} 分鐘，{{ STATUS[found.status] }}</p>
        <p v-if="msg" class="mt-3 rounded-xl bg-accent-soft p-3 font-medium" role="status">{{ msg }}</p>

        <template v-if="mode === 'view'">
          <div v-if="customerCanChange(data, found, now)" class="actions">
            <button class="btn-main" type="button" @click="startMove">改期</button>
            <button class="btn-warn" type="button" @click="mode = 'cancel'">取消預約</button>
          </div>
          <p v-else-if="found.status === 'booked'" class="mt-4 rounded-xl bg-soft p-4">
            預約前 {{ data.settings.changeHours }} 小時內不能自己改，請直接聯絡髮型師。
          </p>
        </template>
        <div v-else-if="mode === 'cancel'" class="mt-6">
          <p class="mb-3 font-medium">確定要取消嗎？時段會馬上開放給別人。</p>
          <div class="actions !mt-0">
            <button class="btn-warn" type="button" @click="doCancel" :disabled="busy">確定取消</button>
            <button class="btn-line" type="button" @click="mode = 'view'">先不要</button>
          </div>
        </div>
        <div v-else class="mt-6">
          <SlotPicker v-model:date="mv.date" v-model:start="mv.start" :minutes="found.minutes" :ignore-id="found.id" />
          <div class="actions">
            <button class="btn-main" type="button" :disabled="mv.start === null || busy" @click="doMove">{{ mv.start === null ? '先選新的時間' : `改到 ${dateLabel(mv.date)}${hm(mv.start)}` }}</button>
            <button class="btn-line" type="button" @click="mode = 'view'">不改了</button>
          </div>
        </div>
      </div>
    </Sheet>
  </main>
</template>
