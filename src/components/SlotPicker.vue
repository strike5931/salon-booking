<script setup lang="ts">
import { computed, watch } from 'vue'
import { data, now } from '../lib/store'
import { freeSlots, isClosed } from '../lib/slots'
import { addDays, dateLabel, hm, parseDate, toDateStr, WEEK } from '../lib/time'

const props = defineProps<{ minutes: number; ignoreId?: string; staff?: boolean }>()
const date = defineModel<string>('date', { required: true })
const start = defineModel<number | null>('start', { required: true })

const days = computed(() => {
  const today = toDateStr(now.value)
  return Array.from({ length: data.settings.horizonDays + 1 }, (_, i) => {
    const d = addDays(today, i)
    const free = freeSlots(data, d, props.minutes, { now: now.value, ignoreId: props.ignoreId, staff: props.staff }).length
    return { d, free, closed: isClosed(data, d), dt: parseDate(d) }
  })
})
const slots = computed(() =>
  date.value ? freeSlots(data, date.value, props.minutes, { now: now.value, ignoreId: props.ignoreId, staff: props.staff }) : [])
const groups = computed(() => [
  { name: '上午', list: slots.value.filter(t => t < 720) },
  { name: '下午', list: slots.value.filter(t => t >= 720 && t < 1080) },
  { name: '晚上', list: slots.value.filter(t => t >= 1080) },
].filter(g => g.list.length))

// 還沒選日期時先停在最近有空的一天；選好的時間如果被占走就清掉
watch(days, list => { if (!list.some(x => x.d === date.value && x.free)) date.value = list.find(x => x.free)?.d ?? '' }, { immediate: true })
watch(slots, list => { if (start.value !== null && !list.includes(start.value)) start.value = null }, { immediate: true })
</script>

<template>
  <div>
    <div class="-mx-1 flex snap-x gap-2 overflow-x-auto px-1 pt-1 pb-3" role="group" aria-label="選日期">
      <button
        v-for="x in days" :key="x.d" type="button" :disabled="!x.free" :aria-pressed="x.d === date"
        class="flex w-16 shrink-0 snap-start flex-col items-center rounded-xl border py-2"
        :class="x.d === date ? 'border-brand bg-brand text-white' : 'border-line bg-card'"
        @click="date = x.d"
      >
        <span class="text-sm">週{{ WEEK[x.dt.getDay()] }}</span>
        <span class="text-lg font-bold tabular-nums">{{ x.dt.getMonth() + 1 }}/{{ x.dt.getDate() }}</span>
        <span class="text-[13px]">{{ x.closed ? '公休' : x.free ? '可約' : '已滿' }}</span>
      </button>
    </div>
    <p v-if="!date" class="text-muted">目前開放的日期都約滿了。</p>
    <div v-for="g in groups" :key="g.name" class="mt-3">
      <h3 class="mb-2 text-sm text-muted">{{ dateLabel(date) }}{{ g.name }}</h3>
      <div class="grid grid-cols-4 gap-2 sm:grid-cols-6">
        <button
          v-for="t in g.list" :key="t" type="button" :aria-pressed="t === start"
          class="min-h-11 rounded-lg border font-medium tabular-nums"
          :class="t === start ? 'border-brand bg-brand text-white' : 'border-line bg-card'"
          @click="start = t"
        >{{ hm(t) }}</button>
      </div>
    </div>
  </div>
</template>
