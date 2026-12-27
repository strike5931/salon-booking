<script setup lang="ts">
import { onMounted, onUnmounted, ref, shallowRef } from 'vue'
import { data } from '../lib/store'
import { drawStory } from '../lib/story'
import { firstOf } from '../lib/month'
import Sheet from './Sheet.vue'

const props = defineProps<{ month: number }>()
defineEmits<{ close: [] }>()
const name = `calendar-${firstOf(props.month).slice(0, 7)}.jpg`
const file = shallowRef<File>()
const url = ref('')
const failed = ref(false)
const canShare = ref(false)

onMounted(async () => {
  try {
    file.value = new File([await drawStory(data, props.month)], name, { type: 'image/jpeg' })
    url.value = URL.createObjectURL(file.value)
    canShare.value = !!navigator.canShare?.({ files: [file.value] })
  } catch { failed.value = true }
})
onUnmounted(() => { if (url.value) URL.revokeObjectURL(url.value) })

// 使用者關掉分享選單也會丟錯，不用處理
const share = () => navigator.share({ files: [file.value!] }).catch(() => {})
</script>

<template>
  <Sheet :title="`${month % 12 + 1}月的限動圖片`" @close="$emit('close')">
    <p v-if="failed" class="error" role="alert">圖片做不出來，請換一張背景再試一次。</p>
    <p v-else-if="!url" class="text-muted" role="status">正在做圖…</p>
    <template v-else>
      <img :src="url" :alt="`${month % 12 + 1}月的月曆圖`" class="mx-auto max-h-[52dvh] rounded-2xl" />
      <p class="mt-4 text-muted">月曆下面有留空，可以在 Instagram 貼上預約連結。</p>
      <div class="actions">
        <button v-if="canShare" class="btn-main" type="button" @click="share">分享或存到相簿</button>
        <a :class="canShare ? 'btn-line' : 'btn-main'" :href="url" :download="name">下載圖片</a>
      </div>
    </template>
  </Sheet>
</template>
