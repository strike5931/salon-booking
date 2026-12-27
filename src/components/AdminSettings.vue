<script setup lang="ts">
import { computed, ref } from 'vue'
import { addService, data, now, resetDemo } from '../lib/store'
import { isClosed } from '../lib/slots'
import { dateLabel, hm, toDateStr, WEEK, weekday } from '../lib/time'

const halfHours = Array.from({ length: 49 }, (_, i) => i * 30)
const ORDER = [1, 2, 3, 4, 5, 6, 0]
const today = computed(() => toDateStr(now.value))
const off = ref('')
const upcomingOff = computed(() => data.settings.daysOff.filter(d => d >= today.value).sort())
function addOff() {
  if (off.value && off.value >= today.value && !data.settings.daysOff.includes(off.value)) data.settings.daysOff.push(off.value)
  off.value = ''
}
// 改了營業時間或休假之後，落在外面的預約要提醒髮型師處理
const orphan = computed(() => data.bookings.filter(b => {
  if (b.status !== 'booked' || b.date < today.value) return false
  const h = data.settings.hours[weekday(b.date)]
  return isClosed(data, b.date) || b.start < h.start || b.start + b.minutes > h.end
}))
const asking = ref(false)
</script>

<template>
  <div class="mx-auto grid max-w-3xl gap-4">
    <p v-if="orphan.length" class="rounded-2xl border border-danger bg-card p-5" role="status">
      <b class="text-danger">有 {{ orphan.length }} 筆預約落在營業時間外，要改期：</b>
      <span v-for="b in orphan" :key="b.id" class="block tabular-nums">{{ dateLabel(b.date) }} {{ hm(b.start) }} {{ b.name }}</span>
    </p>

    <section class="panel">
      <h2 class="mb-4 text-lg">每週營業時間</h2>
      <div v-for="i in ORDER" :key="i" class="flex min-h-16 flex-wrap items-center justify-between gap-x-4 gap-y-2 border-t border-line py-2 first-of-type:border-t-0">
        <label class="flex min-h-11 cursor-pointer items-center gap-3 font-medium"><input :id="`h-open-${i}`" v-model="data.settings.hours[i].open" type="checkbox" class="switch" role="switch" />週{{ WEEK[i] }}</label>
        <div v-if="data.settings.hours[i].open" class="flex items-center gap-2">
          <select :id="`h-start-${i}`" v-model.number="data.settings.hours[i].start" class="field !w-24" :aria-label="`週${WEEK[i]}開始`"><option v-for="t in halfHours.filter(x => x < data.settings.hours[i].end)" :key="t" :value="t">{{ hm(t) }}</option></select>
          到
          <select :id="`h-end-${i}`" v-model.number="data.settings.hours[i].end" class="field !w-24" :aria-label="`週${WEEK[i]}結束`"><option v-for="t in halfHours.filter(x => x > data.settings.hours[i].start)" :key="t" :value="t">{{ hm(t) }}</option></select>
        </div>
        <span v-else class="text-muted">公休</span>
      </div>
    </section>

    <section class="panel">
      <h2 class="mb-4 text-lg">特別休假</h2>
      <form class="flex items-end gap-3" @submit.prevent="addOff">
        <div class="grow sm:max-w-60"><label class="label" for="off-date">哪一天休</label><input id="off-date" v-model="off" type="date" :min="today" class="field" /></div>
        <button class="btn-main shrink-0" type="submit" :disabled="!off">加入</button>
      </form>
      <ul class="mt-3 flex flex-wrap gap-2">
        <li v-for="d in upcomingOff" :key="d" class="flex items-center rounded-full bg-soft pl-4 tabular-nums">{{ dateLabel(d) }}<button type="button" class="min-h-11 px-4 font-medium text-accent-ink" @click="data.settings.daysOff = data.settings.daysOff.filter(x => x !== d)">移除</button></li>
      </ul>
      <p v-if="!upcomingOff.length" class="mt-3 text-muted">還沒有排休假。</p>
    </section>

    <section class="panel">
      <h2 class="mb-4 text-lg">服務項目</h2>
      <div v-for="s in data.services" :key="s.id" class="grid grid-cols-2 items-end gap-3 border-t border-line py-4 sm:grid-cols-[minmax(0,2fr)_1fr_1fr_auto]">
        <div class="col-span-2 sm:col-span-1"><label class="label" :for="`s-name-${s.id}`">名稱</label><input :id="`s-name-${s.id}`" v-model="s.name" class="field" /></div>
        <div><label class="label" :for="`s-min-${s.id}`">時間</label><select :id="`s-min-${s.id}`" v-model.number="s.minutes" class="field"><option v-for="m in 10" :key="m" :value="m * 30">{{ m * 30 }} 分鐘</option></select></div>
        <div><label class="label" :for="`s-price-${s.id}`">價格（NT$）</label><input :id="`s-price-${s.id}`" :value="s.price" class="field" type="number" min="0" step="50" inputmode="numeric" @change="s.price = Math.max(0, Math.round(Number(($event.target as HTMLInputElement).value) || 0))" /></div>
        <label class="flex min-h-12 cursor-pointer items-center gap-3"><input :id="`s-on-${s.id}`" v-model="s.active" type="checkbox" class="switch" role="switch" />開放預約</label>
      </div>
      <button class="btn-line" type="button" @click="addService">新增服務</button>
    </section>

    <section class="panel">
      <h2 class="mb-4 text-lg">預約規則</h2>
      <div class="grid gap-4 sm:grid-cols-3">
        <div><label class="label" for="r-lead">最晚多久前預約</label><select id="r-lead" v-model.number="data.settings.leadHours" class="field"><option v-for="n in [0, 1, 3, 6, 12, 24, 48]" :key="n" :value="n">{{ n ? `${n} 小時前` : '不限制' }}</option></select></div>
        <div><label class="label" for="r-change">最晚多久前改期或取消</label><select id="r-change" v-model.number="data.settings.changeHours" class="field"><option v-for="n in [0, 3, 12, 24, 48, 72]" :key="n" :value="n">{{ n ? `${n} 小時前` : '不限制' }}</option></select></div>
        <div><label class="label" for="r-horizon">開放多久以後的預約</label><select id="r-horizon" v-model.number="data.settings.horizonDays" class="field"><option v-for="n in [14, 28, 42, 60, 90]" :key="n" :value="n">{{ n }} 天</option></select></div>
      </div>
    </section>

    <section>
      <button v-if="!asking" class="btn-line" type="button" @click="asking = true">重設示範資料</button>
      <div v-else>
        <p class="mb-3 font-medium">會清掉你在這台裝置上試過的預約和設定。</p>
        <div class="flex gap-3"><button class="btn-warn" type="button" @click="resetDemo(); asking = false">確定重設</button><button class="btn-line" type="button" @click="asking = false">先不要</button></div>
      </div>
    </section>
  </div>
</template>
