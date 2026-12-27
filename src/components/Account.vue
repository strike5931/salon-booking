<script setup lang="ts">
import { ref } from 'vue'
import { auth } from '../lib/api'
import { signOut } from '../lib/store'

const editing = ref(false)
const pw = ref('')
const err = ref('')
const ok = ref(false)
async function save() {
  err.value = ''
  if (pw.value.length < 10) { err.value = '新密碼至少要 10 個字。'; return }
  try { await auth.changePassword(pw.value); pw.value = ''; editing.value = false; ok.value = true } catch (e) { err.value = (e as Error).message }
}
</script>

<template>
  <section class="panel">
    <h2 class="mb-4 text-lg">帳號</h2>
    <p v-if="ok" class="mb-3 rounded-xl bg-accent-soft p-3 font-medium" role="status">密碼改好了。</p>
    <form v-if="editing" class="mb-3 flex flex-wrap items-end gap-3" @submit.prevent="save">
      <div class="grow sm:max-w-72"><label class="label" for="a-pw">新密碼（至少 10 個字）</label><input id="a-pw" v-model="pw" class="field" type="password" autocomplete="new-password" /></div>
      <button class="btn-main" type="submit">改密碼</button>
      <p v-if="err" class="error w-full" role="alert">{{ err }}</p>
    </form>
    <div class="flex flex-wrap gap-3">
      <button v-if="!editing" class="btn-line" type="button" @click="editing = true; ok = false">改密碼</button>
      <button class="btn-line" type="button" @click="signOut">登出</button>
    </div>
  </section>
</template>
