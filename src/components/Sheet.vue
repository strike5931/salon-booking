<script setup lang="ts">
import { onMounted, ref } from 'vue'
import Icon from './Icon.vue'
defineProps<{ title: string }>()
const emit = defineEmits<{ close: [] }>()
const el = ref<HTMLDialogElement>()
onMounted(() => el.value?.showModal())
</script>

<template>
  <!-- 手機從底部滑上來，寬螢幕置中 -->
  <dialog
    ref="el" :aria-label="title"
    class="m-auto max-h-[90dvh] w-full max-w-lg overflow-y-auto rounded-3xl bg-card backdrop:bg-black/50 max-sm:mb-0 max-sm:max-w-none max-sm:rounded-b-none"
    @close="emit('close')" @click.self="el?.close()"
  >
    <div class="p-5 pb-8 sm:p-7">
      <div class="mb-4 flex items-center justify-between gap-3">
        <h2 class="text-xl break-words">{{ title }}</h2>
        <button class="icon-btn -mr-2" type="button" aria-label="關閉" @click="el?.close()"><Icon name="close" /></button>
      </div>
      <slot />
    </div>
  </dialog>
</template>
