import { defineConfig } from 'vite'
import vue from '@vitejs/plugin-vue'
import tailwindcss from '@tailwindcss/vite'
import { viteSingleFile } from 'vite-plugin-singlefile'

// 打包成單一 HTML，雛形可以直接放成一個頁面給人點
export default defineConfig({
  plugins: [vue(), tailwindcss(), viteSingleFile()],
})
