<script setup lang="ts">
import { onUnmounted, ref } from 'vue'
import BookingPage from './components/BookingPage.vue'
import AdminPage from './components/AdminPage.vue'
import Icon from './components/Icon.vue'
import { mode, toggleMode } from './lib/theme'
import { live } from './lib/api'
import { refresh, session, start } from './lib/store'

void start()

const read = () => (location.hash === '#admin' ? 'admin' : 'book')
const view = ref<'book' | 'admin'>(read())
const sync = () => { view.value = read(); scrollTo({ top: 0 }) }
addEventListener('hashchange', sync)
onUnmounted(() => removeEventListener('hashchange', sync))
const VIEWS = [['book', '客人預約'], ['admin', '髮型師後台']] as const
</script>

<template>
  <header class="sticky top-0 z-20 border-b border-line bg-bg">
    <div class="mx-auto flex h-16 max-w-5xl items-center justify-between gap-3 px-4 sm:px-6">
      <!-- 正式版的客人不需要看到後台，髮型師從頁尾登入 -->
      <a v-if="live && !session.owner" href="#book" class="text-lg font-bold">剪髮預約</a>
      <nav v-else class="seg" aria-label="切換畫面">
        <a v-for="v in VIEWS" :key="v[0]" :href="`#${v[0]}`" :aria-current="view === v[0] ? 'page' : undefined" :class="{ on: view === v[0] }">{{ v[1] }}</a>
      </nav>
      <button class="icon-btn" type="button" :aria-label="mode === 'day' ? '換成黑夜配色' : '換成白天配色'" :title="mode === 'day' ? '換成黑夜配色' : '換成白天配色'" @click="toggleMode">
        <Icon :name="mode === 'day' ? 'moon' : 'sun'" />
      </button>
    </div>
  </header>
  <p v-if="session.ready && session.error" class="mx-auto mt-4 flex max-w-5xl items-center justify-between gap-3 px-4 font-medium text-danger sm:px-6" role="alert">
    {{ session.error }}<button class="btn-text shrink-0" type="button" @click="refresh">重新整理</button>
  </p>
  <main v-if="!session.ready" class="mx-auto max-w-5xl px-4 py-24 text-center" aria-live="polite">
    <template v-if="session.error"><p class="mb-4">{{ session.error }}</p><button class="btn-main" type="button" @click="refresh">再試一次</button></template>
    <p v-else class="text-muted">載入中…</p>
  </main>
  <BookingPage v-else-if="view === 'book'" />
  <AdminPage v-else />
  <footer class="mx-auto max-w-5xl px-4 pb-10 text-sm text-muted sm:px-6">
    <a v-if="live" v-show="!session.owner" href="#admin" class="inline-flex min-h-11 items-center">髮型師登入</a>
    <template v-else>這是雛形，人名、電話和價格都是示範資料。</template>
  </footer>
</template>
