<script setup lang="ts">
import { computed, ref } from 'vue'
import { data, now } from '../lib/store'
import { freeSlots } from '../lib/slots'
import { coverSrc } from '../lib/cover'
import { markIcon, markName } from '../lib/marks'
import { EN, leadOf, monthDays, monthOf, short, tripsIn } from '../lib/month'
import { addDays, dateLabel, toDateStr, WEEK } from '../lib/time'
import Icon from './Icon.vue'

/** preview：後台看樣子用，可以翻月份，不能選日期 */
const props = defineProps<{ picked?: string; preview?: boolean }>()
const emit = defineEmits<{ pick: [date: string] }>()

const today = computed(() => toDateStr(now.value))
const last = computed(() => addDays(today.value, data.settings.horizonDays))
const min = computed(() => monthOf(today.value))
const max = computed(() => monthOf(last.value))
// 月底只剩幾天時，直接翻到下個月
const month = defineModel<number>('month')
const own = ref(Math.min(monthOf(props.picked || addDays(today.value, 6)), max.value))
const m = computed({ get: () => month.value ?? own.value, set: v => { own.value = v; month.value = v } })

// 還沒選服務，用最短的那一項看那天放不放得下
const shortest = computed(() => Math.min(...data.services.filter(s => s.active).map(s => s.minutes)))
const cells = computed(() => monthDays(data, m.value).map(c => {
  const outside = c.d < today.value || c.d > last.value
  const free = !outside && !c.closed && freeSlots(data, c.d, shortest.value, { now: now.value }).length > 0
  const why = c.closed ? (c.off ? markName(c.off.mark) : '公休') : outside ? '不開放' : free ? '可以預約' : '約滿'
  return { ...c, outside, free, label: `${dateLabel(c.d)}${why}` }
}))
const lead = computed(() => leadOf(m.value))
const trips = computed(() => tripsIn(data, m.value).filter(o => o.to >= today.value))
const bg = computed(() => {
  const s = data.settings.cover.image ? data.settings.cover.scrim : 0
  return { backgroundImage: `linear-gradient(rgb(0 0 0 / ${s}), rgb(0 0 0 / ${s})), url("${coverSrc(data.settings.cover)}")` }
})
</script>

<template>
  <section class="overflow-hidden rounded-3xl bg-[#222] bg-cover bg-center px-4 pt-7 pb-6 text-white sm:px-8 sm:pt-9" :style="bg" aria-label="月曆">
    <div class="flex items-center justify-between">
      <button class="icon-btn !text-white hover:!bg-white/20" type="button" aria-label="上個月" :disabled="m <= min" @click="m--"><Icon name="left" /></button>
      <h2 class="text-center font-medium" aria-live="polite">
        <span class="block text-2xl tracking-[.18em] sm:text-3xl" aria-hidden="true">{{ EN[m % 12] }}</span>
        <span class="mt-1 block text-base tracking-[.18em]" aria-hidden="true">{{ Math.floor(m / 12) }}</span>
        <span class="sr-only">{{ Math.floor(m / 12) }} 年 {{ m % 12 + 1 }} 月</span>
      </h2>
      <button class="icon-btn !text-white hover:!bg-white/20" type="button" aria-label="下個月" :disabled="m >= max" @click="m++"><Icon name="right" /></button>
    </div>
    <div class="mx-auto mt-5 grid max-w-md grid-cols-7 justify-items-center gap-y-1 text-center" role="group" aria-label="從月曆選日期">
      <span v-for="w in WEEK" :key="w" class="pb-1 text-sm" aria-hidden="true">{{ w }}</span>
      <button
        v-for="(c, i) in cells" :key="c.d" type="button" :disabled="preview || !c.free" :aria-label="c.label" :aria-pressed="c.d === picked"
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
    <p v-if="!preview" class="mt-4 text-center">點日期開始預約</p>
    <p class="mt-2 flex flex-wrap items-center justify-center gap-x-5 gap-y-1 text-sm">
      <span v-for="t in trips" :key="t.id" class="tabular-nums">{{ markIcon(t.mark) }} {{ short(t.from) }}<template v-if="t.to !== t.from"> 到 {{ short(t.to) }}</template> {{ markName(t.mark) }}</span>
      <span class="flex items-center gap-1.5"><i class="size-3 rounded-full bg-black/70" />休息</span>
    </p>
  </section>
</template>
