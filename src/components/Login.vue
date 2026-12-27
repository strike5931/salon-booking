<script setup lang="ts">
import { ref } from 'vue'
import { signIn } from '../lib/store'

const email = ref('')
const password = ref('')
const err = ref('')
const busy = ref(false)
async function submit() {
  if (busy.value) return
  if (!email.value.trim() || !password.value) { err.value = '請填 Email 和密碼。'; return }
  busy.value = true
  err.value = ''
  try { await signIn(email.value.trim(), password.value) } catch (e) { err.value = (e as Error).message } finally { busy.value = false; password.value = '' }
}
</script>

<template>
  <main class="mx-auto max-w-sm px-4 pt-12 pb-16">
    <h1 class="text-3xl">髮型師登入</h1>
    <form class="panel mt-6 grid gap-4" novalidate @submit.prevent="submit">
      <div><label class="label" for="l-email">Email</label><input id="l-email" v-model="email" class="field" type="email" name="email" autocomplete="username" /></div>
      <div><label class="label" for="l-pw">密碼</label><input id="l-pw" v-model="password" class="field" type="password" name="password" autocomplete="current-password" /></div>
      <p v-if="err" class="error" role="alert">{{ err }}</p>
      <button class="btn-main" type="submit" :disabled="busy">{{ busy ? '登入中…' : '登入' }}</button>
    </form>
    <a class="btn-text mt-4 -ml-3" href="#book">回到預約頁</a>
  </main>
</template>
