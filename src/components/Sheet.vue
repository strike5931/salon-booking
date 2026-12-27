<script setup lang="ts">
import { onMounted, ref } from 'vue'
defineProps<{ title: string }>()
const emit = defineEmits<{ close: [] }>()
const el = ref<HTMLDialogElement>()
onMounted(() => el.value?.showModal())
</script>

<template>
  <dialog
    ref="el" :aria-label="title"
    class="m-auto max-h-[88dvh] w-[calc(100%-24px)] max-w-lg overflow-y-auto rounded-2xl bg-bg p-5 backdrop:bg-black/55 max-sm:mb-3"
    @close="emit('close')" @click.self="el?.close()"
  >
    <div class="mb-4 flex items-center justify-between gap-3">
      <h2 class="text-xl">{{ title }}</h2>
      <button class="btn-line shrink-0" type="button" @click="el?.close()">關閉</button>
    </div>
    <slot />
  </dialog>
</template>
