<script setup lang="ts">
import { computed, ref } from 'vue'
import { data, profileOf, saveProfile } from '../lib/store'
import { customers } from '../lib/customers'
import { dateLabel, hm } from '../lib/time'
import Icon from './Icon.vue'

const props = defineProps<{ phone: string }>()
const c = computed(() => customers(data).find(x => x.phone === props.phone))
const p = computed(() => profileOf(props.phone))
const tag = ref('')
function addTag() {
  const t = tag.value.trim()
  if (t && !p.value.tags.includes(t)) saveProfile(props.phone, { tags: [...p.value.tags, t] })
  tag.value = ''
}
const STATUS = { booked: '已預約', done: '已完成', noshow: '未到', cancelled: '已取消' }
</script>

<template>
  <div v-if="c" class="grid gap-5">
    <p class="text-muted tabular-nums">{{ c.phone }}</p>
    <dl class="grid grid-cols-3 gap-2 rounded-2xl bg-soft p-4">
      <div><dt class="text-[13px] text-muted">來過</dt><dd class="text-lg font-bold tabular-nums">{{ c.visits }} 次</dd></div>
      <div><dt class="text-[13px] text-muted">未到</dt><dd class="text-lg font-bold tabular-nums" :class="{ 'text-danger': c.noshow }">{{ c.noshow }} 次</dd></div>
      <div><dt class="text-[13px] text-muted">取消</dt><dd class="text-lg font-bold tabular-nums">{{ c.cancelled }} 次</dd></div>
    </dl>

    <div>
      <label class="label" for="p-note">備註（客人看不到）</label>
      <textarea id="p-note" class="field py-2.5" rows="2" :value="p.note" placeholder="長度、髮色、習慣" @change="saveProfile(phone, { note: ($event.target as HTMLTextAreaElement).value })" />
    </div>

    <div>
      <label class="label" for="p-tag">標籤</label>
      <ul v-if="p.tags.length" class="mb-2 flex flex-wrap gap-2">
        <li v-for="t in p.tags" :key="t" class="flex items-center rounded-full bg-accent-soft pl-4 text-[15px] font-medium text-accent-ink">
          {{ t }}<button class="inline-flex size-11 items-center justify-center rounded-full" type="button" :aria-label="`移除標籤${t}`" @click="saveProfile(phone, { tags: p.tags.filter(x => x !== t) })"><Icon name="close" class="!size-4" /></button>
        </li>
      </ul>
      <form class="flex gap-2" @submit.prevent="addTag">
        <input id="p-tag" v-model="tag" class="field" maxlength="12" autocomplete="off" />
        <button class="btn-line shrink-0" type="submit" :disabled="!tag.trim()">加上</button>
      </form>
    </div>

    <label class="flex min-h-12 cursor-pointer items-center justify-between gap-4">
      <span><b class="block font-medium">暫停線上預約</b><span class="text-sm text-muted">這個號碼要約，只能由你手動新增。</span></span>
      <input id="p-block" class="switch" type="checkbox" role="switch" :checked="p.blocked" @change="saveProfile(phone, { blocked: ($event.target as HTMLInputElement).checked })" />
    </label>

    <div>
      <h3 class="mb-1 text-sm font-medium">預約紀錄</h3>
      <ul>
        <li v-for="b in c.history" :key="b.id" class="flex items-center justify-between gap-3 border-t border-line py-2.5 first:border-t-0">
          <span class="tabular-nums">{{ dateLabel(b.date) }}{{ hm(b.start) }}<span class="block text-sm text-muted">{{ b.serviceName }}</span></span>
          <span class="shrink-0 text-sm" :class="b.status === 'noshow' ? 'text-danger' : 'text-muted'">{{ STATUS[b.status] }}</span>
        </li>
      </ul>
    </div>
  </div>
</template>
