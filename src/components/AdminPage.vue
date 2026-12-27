<script setup lang="ts">
import { live } from '../lib/api'
import { session } from '../lib/store'
import { ui } from '../lib/ui'
import Login from './Login.vue'
import AdminDay from './AdminDay.vue'
import AdminCustomers from './AdminCustomers.vue'
import AdminSettings from './AdminSettings.vue'
</script>

<template>
  <Login v-if="live && !session.owner" />
  <main v-else class="mx-auto max-w-5xl px-4 pt-6 pb-16 sm:px-6 sm:pt-8">
    <div class="mb-6 flex gap-6 border-b border-line">
      <button
        v-for="t in ([['day', '行程'], ['customers', '顧客'], ['settings', '營業設定']] as const)" :key="t[0]" type="button" :aria-pressed="ui.adminTab === t[0]"
        class="-mb-px min-h-12 border-b-2 font-medium transition-colors"
        :class="ui.adminTab === t[0] ? 'border-accent-ink text-ink' : 'border-transparent text-muted hover:text-ink'"
        @click="ui.adminTab = t[0]"
      >{{ t[1] }}</button>
    </div>
    <AdminDay v-if="ui.adminTab === 'day'" />
    <AdminCustomers v-else-if="ui.adminTab === 'customers'" />
    <AdminSettings v-else />
  </main>
</template>
