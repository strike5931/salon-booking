<script setup lang="ts">
import { onUnmounted, ref } from 'vue'
import BookingPage from './components/BookingPage.vue'
import AdminPage from './components/AdminPage.vue'

const read = () => (location.hash === '#admin' ? 'admin' : 'book')
const view = ref<'book' | 'admin'>(read())
const sync = () => { view.value = read(); scrollTo({ top: 0 }) }
addEventListener('hashchange', sync)
onUnmounted(() => removeEventListener('hashchange', sync))
const VIEWS = [['book', '客人預約'], ['admin', '髮型師後台']] as const
</script>

<template>
  <header class="flex bg-brand text-white">
    <div class="pole w-5 shrink-0" aria-hidden="true" />
    <div class="mx-auto flex w-full max-w-4xl flex-wrap items-center justify-between gap-x-4 px-4 py-2">
      <nav class="flex gap-1" aria-label="切換畫面">
        <a
          v-for="v in VIEWS" :key="v[0]" :href="`#${v[0]}`" :aria-current="view === v[0] ? 'page' : undefined"
          class="flex min-h-11 items-center rounded-lg px-3 font-bold" :class="view === v[0] ? 'bg-white text-[#2340c8]' : ''"
        >{{ v[1] }}</a>
      </nav>
      <p class="text-[13px]">雛形，人名和價格都是示範資料</p>
    </div>
  </header>
  <BookingPage v-if="view === 'book'" />
  <AdminPage v-else />
</template>
