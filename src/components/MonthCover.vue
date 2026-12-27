<script setup lang="ts">
import { computed, ref } from 'vue'
import { data, now } from '../lib/store'
import { freeSlots, isClosed, offOn } from '../lib/slots'
import { coverSrc } from '../lib/cover'
import { markIcon, markName } from '../lib/marks'
import { addDays, dateLabel, parseDate, toDateStr, WEEK, weekday } from '../lib/time'
import Icon from './Icon.vue'

const props = defineProps<{ picked?: string }>()
const emit = defineEmits<{ pick: [date: string] }>()

const EN = ['JANUARY', 'FEBRUARY', 'MARCH', 'APRIL', 'MAY', 'JUNE', 'JULY', 'AUGUST', 'SEPTEMBER', 'OCTOBER', 'NOVEMBER', 'DECEMBER']
const today = computed(() => toDateStr(now.value))
const last = computed(() => addDays(today.value, data.settings.horizonDays))
const monthOf = (d: string) => { const x = parseDate(d); return x.getFullYear() * 12 + x.getMonth() }
const first = (m: number) => toDateStr(new Date(Math.floor(m / 12), m % 12, 1))
const min = computed(() => monthOf(today.value))
const max = computed(() => monthOf(last.value))
// 月底只剩幾天時，直接翻到下個月
const start = props.picked || addDays(today.value, 6)
const month = ref(Math.min(monthOf(start), max.value))

// 還沒選服務，用最短的那一項看那天放不放得下
const shortest = computed(() => Math.min(...data.services.filter(s => s.active).map(s => s.minutes)))
const cells = computed(() => {
  const from = first(month.value)
  const n = new Date(Math.floor(month.value / 12), (month.value % 12) + 1, 0).getDate()
  return Array.from({ length: n }, (_, i) => {
    const d = addDays(from, i)
    const off = offOn(data, d)
    const outside = d < today.value || d > last.value
    const closed = isClosed(data, d)
    const free = !outside && !closed && freeSlots(data, d, shortest.value, { now: now.value }).length > 0
    const why = closed ? (off ? markName(off.mark) : '公休') : outside ? '不開放' : free ? '可以預約' : '約滿'
    return { d, n: i + 1, closed, outside, free, flag: closed && off ? markIcon(off.mark) : '', label: `${dateLabel(d)}${why}` }
  })
})
const lead = computed(() => weekday(first(month.value)))
const short = (d: string) => { const x = parseDate(d); return `${x.getMonth() + 1}/${x.getDate()}` }
const trips = computed(() => {
  const a = first(month.value), b = addDays(first(month.value + 1), -1)
  return data.settings.off.filter(o => o.mark && o.from <= b && o.to >= a && o.to >= today.value).sort((x, y) => (x.from < y.from ? -1 : 1))
})
const bg = computed(() => {
  const s = data.settings.cover.image ? data.settings.cover.scrim : 0
  return { backgroundImage: `linear-gradient(rgb(0 0 0 / ${s}), rgb(0 0 0 / ${s})), url("${coverSrc(data.settings.cover)}")` }
})
</script>

<template>
  <section class="overflow-hidden rounded-3xl bg-[#222] bg-cover bg-center px-4 pt-7 pb-6 text-white sm:px-8 sm:pt-9" :style="bg" aria-label="月曆">
    <div class="flex items-center justify-between">
      <button class="icon-btn !text-white hover:!bg-white/20" type="button" aria-label="上個月" :disabled="month <= min" @click="month--"><Icon name="left" /></button>
      <h2 class="text-center font-medium" aria-live="polite">
        <span class="block text-2xl tracking-[.18em] sm:text-3xl" aria-hidden="true">{{ EN[month % 12] }}</span>
        <span class="mt-1 block text-base tracking-[.18em]" aria-hidden="true">{{ Math.floor(month / 12) }}</span>
        <span class="sr-only">{{ Math.floor(month / 12) }} 年 {{ month % 12 + 1 }} 月</span>
      </h2>
      <button class="icon-btn !text-white hover:!bg-white/20" type="button" aria-label="下個月" :disabled="month >= max" @click="month++"><Icon name="right" /></button>
    </div>
    <div class="mx-auto mt-5 grid max-w-md grid-cols-7 justify-items-center gap-y-1 text-center" role="group" aria-label="從月曆選日期">
      <span v-for="w in WEEK" :key="w" class="pb-1 text-sm" aria-hidden="true">{{ w }}</span>
      <button
        v-for="(c, i) in cells" :key="c.d" type="button" :disabled="!c.free" :aria-label="c.label" :aria-pressed="c.d === picked"
        class="flex aspect-square w-full max-w-11 items-center justify-center rounded-full text-lg leading-none tabular-nums transition-colors"
        :class="c.d === picked ? 'bg-accent font-bold text-on-accent' : c.free ? 'font-medium hover:bg-white/20' : c.outside ? 'opacity-45' : c.closed ? '' : 'line-through opacity-60'"
        :style="i ? undefined : { gridColumnStart: lead + 1 }"
        @click="emit('pick', c.d)"
      >
        <span v-if="c.flag" class="text-[28px]">{{ c.flag }}</span>
        <span v-else-if="c.closed" class="size-7 rounded-full bg-black/70" />
        <template v-else>{{ c.n }}</template>
      </button>
    </div>
    <p class="mt-4 text-center">點日期開始預約</p>
    <p class="mt-2 flex flex-wrap items-center justify-center gap-x-5 gap-y-1 text-sm">
      <span v-for="t in trips" :key="t.id" class="tabular-nums">{{ markIcon(t.mark) }} {{ short(t.from) }}<template v-if="t.to !== t.from"> 到 {{ short(t.to) }}</template> {{ markName(t.mark) }}</span>
      <span class="flex items-center gap-1.5"><i class="size-3 rounded-full bg-black/70" />休息</span>
    </p>
  </section>
</template>
