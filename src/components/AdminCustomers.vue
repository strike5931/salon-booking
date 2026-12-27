<script setup lang="ts">
import { computed, ref } from 'vue'
import { data, profileOf } from '../lib/store'
import { customers, visitLabel } from '../lib/customers'
import { dateLabel } from '../lib/time'
import CustomerCard from './CustomerCard.vue'
import Icon from './Icon.vue'
import Sheet from './Sheet.vue'

const q = ref('')
const list = computed(() => {
  const s = q.value.trim().toLowerCase()
  return customers(data)
    .filter(c => !s || c.name.toLowerCase().includes(s) || c.phone.includes(s) || profileOf(c.phone).tags.some(t => t.toLowerCase().includes(s)))
    .sort((a, b) => b.visits - a.visits || a.name.localeCompare(b.name, 'zh-Hant'))
})
const open = ref('')
const opened = computed(() => customers(data).find(c => c.phone === open.value))
</script>

<template>
  <div class="mx-auto max-w-3xl">
    <label class="label" for="cust-q">找客人</label>
    <input id="cust-q" v-model="q" class="field" type="search" placeholder="姓名、手機或標籤" autocomplete="off" />
    <ul class="panel mt-4 !p-0">
      <li v-for="c in list" :key="c.phone" class="border-t border-line first:border-t-0">
        <button class="flex min-h-18 w-full items-center justify-between gap-3 px-5 py-3 text-left transition-colors hover:bg-soft" type="button" @click="open = c.phone">
          <span>
            <b class="font-medium">{{ c.name }}</b>
            <span class="block text-sm text-muted tabular-nums">{{ c.phone }}{{ c.last ? `，上次 ${dateLabel(c.last)}` : '' }}</span>
            <span v-if="profileOf(c.phone).tags.length" class="block text-sm text-accent-ink">{{ profileOf(c.phone).tags.join('、') }}</span>
          </span>
          <span class="flex shrink-0 items-center gap-2 text-sm" :class="c.visits ? 'text-ink' : 'text-muted'">
            <span v-if="c.noshow" class="text-danger">未到 {{ c.noshow }} 次</span>{{ visitLabel(c) }}<Icon name="right" class="!size-4 text-muted" />
          </span>
        </button>
      </li>
      <li v-if="!list.length" class="p-5 text-muted">找不到符合的客人。</li>
    </ul>
    <Sheet v-if="opened" :title="opened.name" @close="open = ''"><CustomerCard :phone="opened.phone" /></Sheet>
  </div>
</template>
