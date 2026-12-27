<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { data, now } from '../lib/store'
import { freeSlots, isClosed, offOn } from '../lib/slots'
import { markIcon, markName } from '../lib/marks'
import { addDays, dateLabel, hm, parseDate, toDateStr, WEEK, weekday } from '../lib/time'
import Icon from './Icon.vue'

const props = defineProps<{ minutes: number; ignoreId?: string; staff?: boolean; waitable?: boolean }>()
const emit = defineEmits<{ wait: [date: string] }>()
const date = defineModel<string>('date', { required: true })
const start = defineModel<number | null>('start', { required: true })

const today = computed(() => toDateStr(now.value))
const last = computed(() => addDays(today.value, data.settings.horizonDays))
const slotsOn = (d: string) => freeSlots(data, d, props.minutes, { now: now.value, ignoreId: props.ignoreId, staff: props.staff })

/** 開放範圍內每天的空檔 */
const open = computed(() => {
  const m = new Map<string, number[]>()
  for (let d = today.value; d <= last.value; d = addDays(d, 1)) m.set(d, slotsOn(d))
  return m
})
const slots = computed(() => open.value.get(date.value) ?? [])
const soonest = computed(() => [...open.value].filter(([, s]) => s.length).slice(0, 3).map(([d, s]) => ({ d, t: s[0] })))
const groups = computed(() => [
  { name: '上午', list: slots.value.filter(t => t < 720) },
  { name: '下午', list: slots.value.filter(t => t >= 720 && t < 1080) },
  { name: '晚上', list: slots.value.filter(t => t >= 1080) },
].filter(g => g.list.length))

// 沒選日期或那天已經沒空，就停在最近有空的一天；選好的時間被占走就清掉
const skipped = ref('')
watch(open, () => {
  if (slots.value.length) return
  skipped.value = date.value
  date.value = soonest.value[0]?.d ?? ''
}, { immediate: true })
function choose(d: string, t?: number) {
  skipped.value = ''
  date.value = d
  if (t !== undefined) start.value = t
}
watch(slots, list => { if (start.value !== null && !list.includes(start.value)) start.value = null }, { immediate: true })

// 月曆一次看四週，從這週開始。照月份分頁的話，月底會只剩幾天可以選
const SPAN = 28
const firstDay = computed(() => addDays(today.value, -weekday(today.value)))
const days = (from: string, to: string) => Math.round((parseDate(to).getTime() - parseDate(from).getTime()) / 86400_000)
const page = ref(0)
const pages = computed(() => Math.floor(days(firstDay.value, last.value) / SPAN) + 1)
watch(date, d => { if (d) page.value = Math.floor(days(firstDay.value, d) / SPAN) }, { immediate: true })
const cells = computed(() => {
  const from = addDays(firstDay.value, page.value * SPAN)
  const short = (d: string) => { const x = parseDate(d); return `${x.getMonth() + 1}/${x.getDate()}` }
  return {
    title: `${short(from)} 到 ${short(addDays(from, SPAN - 1))}`,
    days: Array.from({ length: SPAN }, (_, i) => {
      const d = addDays(from, i)
      const free = open.value.get(d)?.length ?? 0
      const off = offOn(data, d)
      const why = d < today.value || d > last.value ? '不開放' : isClosed(data, d) ? (off ? markName(off.mark) : '公休') : free ? `可約 ${free} 個時段` : '已滿'
      const n = parseDate(d).getDate()
      return { d, n, month: n === 1 || !i ? `${parseDate(d).getMonth() + 1}月` : '', free, flag: off ? markIcon(off.mark) : '', full: why === '已滿', label: `${dateLabel(d)}${why}${props.waitable && why === '已滿' ? '，可以候補' : ''}` }
    }),
  }
})
</script>

<template>
  <div>
    <div v-if="soonest.length" class="mb-5">
      <h3 class="mb-2 text-sm font-medium text-muted">最近的空檔</h3>
      <div class="flex flex-wrap gap-2">
        <button
          v-for="s in soonest" :key="s.d" type="button"
          class="min-h-11 rounded-full bg-accent-soft px-4 text-[15px] font-medium text-accent-ink tabular-nums"
          @click="choose(s.d, s.t)"
        >{{ dateLabel(s.d) }}{{ hm(s.t) }}</button>
      </div>
    </div>
    <p v-else class="mb-5 rounded-xl bg-soft p-4">目前開放的日期都約滿了。</p>

    <div class="flex items-center justify-between">
      <button class="icon-btn -ml-3" type="button" aria-label="前四週" :disabled="page <= 0" @click="page--"><Icon name="left" /></button>
      <h3 class="tabular-nums" aria-live="polite">{{ cells.title }}</h3>
      <button class="icon-btn -mr-3" type="button" aria-label="後四週" :disabled="page >= pages - 1" @click="page++"><Icon name="right" /></button>
    </div>
    <div class="mt-1 grid grid-cols-7 justify-items-center text-center" role="group" aria-label="選日期">
      <span v-for="w in WEEK" :key="w" class="py-1 text-[13px] text-muted" aria-hidden="true">{{ w }}</span>
      <button
        v-for="c in cells.days" :key="c.d" type="button" :disabled="!c.free && !(waitable && c.full)" :aria-pressed="c.d === date" :aria-label="c.label"
        class="my-0.5 flex aspect-square w-full max-w-11 flex-col items-center justify-center rounded-full leading-none tabular-nums transition-colors"
        :class="[
          c.d === date ? 'bg-accent font-bold text-on-accent' : c.free ? 'font-medium hover:bg-accent-soft' : waitable && c.full ? 'border border-dashed border-muted text-muted hover:bg-soft' : c.flag ? '' : 'text-muted opacity-50',
          c.d === today && c.d !== date ? 'ring-1 ring-muted ring-inset' : '',
        ]"
        @click="c.free ? choose(c.d) : emit('wait', c.d)"
      ><span v-if="c.month" class="mb-0.5 text-[11px] font-medium">{{ c.month }}</span><span v-if="c.flag" class="text-2xl">{{ c.flag }}</span><template v-else>{{ c.n }}</template></button>
    </div>

    <p v-if="waitable && cells.days.some(c => c.full)" class="mt-2 text-sm text-muted">虛線圈起來的日期約滿了，點一下可以候補。</p>

    <p v-if="skipped && date" class="mt-3 rounded-xl bg-soft p-3" role="status">{{ dateLabel(skipped) }}放不下 {{ minutes }} 分鐘，先換到最近的 {{ dateLabel(date) }}。</p>

    <div v-for="g in groups" :key="g.name" class="mt-5">
      <h3 class="mb-2 text-sm font-medium text-muted">{{ dateLabel(date) }}{{ g.name }}</h3>
      <div class="grid grid-cols-4 gap-2 sm:grid-cols-5">
        <button
          v-for="t in g.list" :key="t" type="button" :aria-pressed="t === start"
          class="min-h-11 rounded-xl border font-medium tabular-nums transition-colors"
          :class="t === start ? 'border-accent-ink bg-accent text-on-accent' : 'border-line hover:border-accent-ink'"
          @click="start = t"
        >{{ hm(t) }}</button>
      </div>
    </div>
  </div>
</template>
