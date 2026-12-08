<script setup lang="ts">
import { computed, ref } from 'vue'
import { ElMessage } from 'element-plus'

import { apiErrorMessage } from '@/api/http'
import { uploadImage } from '@/api/storage'

/**
 * 图片地址输入 + 上传按钮 + 预览。
 * v-model 是图片地址字符串；上传成功后写入后端返回的 URL（COS 绝对地址或 /api/v1/uploads/:id）。
 * 仍保留手填 URL 能力。
 */
const props = withDefaults(
  defineProps<{
    modelValue: string
    placeholder?: string
    maxlength?: number
    hint?: string
  }>(),
  { placeholder: 'http 或 https 图片地址', maxlength: 512, hint: '' },
)

const emit = defineEmits<{ 'update:modelValue': [value: string] }>()

const uploading = ref(false)
const fileInput = ref<HTMLInputElement | null>(null)

const previewUrl = computed(() => {
  const raw = props.modelValue.trim()
  if (!raw) return ''
  try {
    // 相对路径 VITE_API_BASE_URL（同源反代的 /api/v1）不能作为 new URL 的 base。
    const configured = import.meta.env?.VITE_API_BASE_URL?.trim() || ''
    const base = /^https?:\/\//i.test(configured) ? configured : window.location.origin
    return new URL(raw, base).toString()
  } catch {
    return ''
  }
})

function choose(): void {
  fileInput.value?.click()
}

function onFile(event: Event): void {
  const input = event.target
  if (!(input instanceof HTMLInputElement)) return
  const file = input.files?.[0]
  input.value = ''
  if (!file) return
  void upload(file)
}

async function upload(file: File): Promise<void> {
  uploading.value = true
  try {
    const result = await uploadImage(file)
    emit('update:modelValue', result.url)
    ElMessage.success(result.provider === 'cos' ? '已上传到对象存储' : '已上传（存数据库）')
  } catch (error) {
    ElMessage.error(apiErrorMessage(error, '图片上传失败'))
  } finally {
    uploading.value = false
  }
}
</script>

<template>
  <div class="image-upload-field">
    <div class="row">
      <el-input
        :model-value="modelValue"
        :maxlength="maxlength"
        :placeholder="placeholder"
        @update:model-value="(v: string) => emit('update:modelValue', v)"
      />
      <el-button :loading="uploading" @click="choose">上传</el-button>
      <input
        ref="fileInput"
        type="file"
        accept="image/png,image/jpeg,image/gif,image/webp"
        class="hidden-input"
        @change="onFile"
      />
    </div>
    <p v-if="hint" class="hint">{{ hint }}</p>
    <el-image v-if="previewUrl" class="preview" :src="previewUrl" fit="cover">
      <template #error><span class="preview-fallback">图片无法预览</span></template>
    </el-image>
  </div>
</template>

<style scoped>
.image-upload-field { width: 100%; }
.row { display: flex; gap: 8px; align-items: center; }
.hidden-input { display: none; }
.hint { color: var(--el-text-color-secondary); font-size: 12px; margin: 6px 0 0; line-height: 1.5; }
.preview { width: 120px; height: 80px; margin-top: 8px; border-radius: 4px; border: 1px solid var(--el-border-color); }
.preview-fallback { color: var(--el-text-color-secondary); font-size: 12px; }
</style>
