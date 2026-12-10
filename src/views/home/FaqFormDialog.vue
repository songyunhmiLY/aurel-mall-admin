<script setup lang="ts">
import { computed, reactive, ref, watch } from 'vue'

import { createFaq, faqAnswerMax, faqQuestionMax, fetchFaq, sortMax, sortMin, updateFaq } from '@/api/home'
import type { AdminFaq } from '@/api/home'
import { apiErrorMessage } from '@/api/http'
import { faqDraftProblem, faqCreateBody, faqUpdateBody, emptyFaqDraft, type FaqDraft } from './faq-form'

const props = defineProps<{
  modelValue: boolean
  faqId: string | null
}>()

const emit = defineEmits<{
  'update:modelValue': [open: boolean]
  saved: [faq: AdminFaq, created: boolean]
}>()

const loading = ref(false)
const saving = ref(false)
const loadError = ref('')
const actionError = ref('')
const visible = ref(false)
const draft = reactive<FaqDraft>(emptyFaqDraft())

const editing = computed(() => props.faqId != null)
const title = computed(() => (editing.value ? '编辑常见问题' : '新建常见问题'))
const problem = computed(() => (loadError.value ? '' : faqDraftProblem(draft)))
const showProblem = computed(() => {
  if (!problem.value || editing.value) return Boolean(problem.value)
  const untouched = !draft.question.trim() && !draft.answer.trim() && draft.sortOrder === 0
  return !untouched
})

watch(
  () => [props.modelValue, props.faqId] as const,
  ([open]) => {
    if (open) void load()
  },
)

function close(): void {
  if (saving.value) return
  emit('update:modelValue', false)
}

function applyDraft(next: FaqDraft, isVisible: boolean): void {
  draft.question = next.question
  draft.answer = next.answer
  draft.sortOrder = next.sortOrder
  draft.publishNow = next.publishNow
  visible.value = isVisible
}

async function load(): Promise<void> {
  actionError.value = ''
  loadError.value = ''
  if (!props.faqId) {
    applyDraft(emptyFaqDraft(), false)
    return
  }
  loading.value = true
  try {
    const faq = await fetchFaq(props.faqId)
    applyDraft(
      {
        question: faq.question,
        answer: faq.answer,
        sortOrder: faq.sortOrder,
        publishNow: faq.visible,
      },
      faq.visible,
    )
  } catch (error) {
    loadError.value = apiErrorMessage(error, '读取常见问题失败')
  } finally {
    loading.value = false
  }
}

async function save(): Promise<void> {
  if (saving.value || loading.value || loadError.value) return
  const message = faqDraftProblem(draft)
  if (message) {
    actionError.value = message
    return
  }
  saving.value = true
  actionError.value = ''
  try {
    const body = editing.value ? faqUpdateBody(draft) : faqCreateBody(draft)
    const saved = props.faqId ? await updateFaq(props.faqId, body) : await createFaq(body)
    emit('saved', saved, !props.faqId)
    emit('update:modelValue', false)
  } catch (error) {
    actionError.value = apiErrorMessage(error, '保存失败')
  } finally {
    saving.value = false
  }
}
</script>

<template>
  <el-dialog
    :model-value="modelValue"
    :title="title"
    width="640px"
    :close-on-click-modal="false"
    @update:model-value="emit('update:modelValue', $event)"
  >
    <div v-loading="loading">
      <el-alert v-if="loadError" type="error" :title="loadError" show-icon :closable="false" />
      <el-form v-else label-position="top" @submit.prevent="save">
        <el-form-item label="问题">
          <el-input
            v-model="draft.question"
            :maxlength="faqQuestionMax"
            show-word-limit
            placeholder="联系客服页展示的问题标题"
          />
        </el-form-item>
        <el-form-item label="答案">
          <el-input
            v-model="draft.answer"
            type="textarea"
            :rows="6"
            :maxlength="faqAnswerMax"
            show-word-limit
            placeholder="点开问题后展示的答案"
          />
        </el-form-item>
        <el-form-item label="排序">
          <el-input-number
            v-model="draft.sortOrder"
            :min="sortMin"
            :max="sortMax"
            :step="1"
            :precision="0"
          />
          <p class="field-hint">整数。联系客服页按数字从小到大排列，相同再按编号。</p>
        </el-form-item>
        <el-form-item v-if="!editing" label="保存后的状态">
          <el-radio-group v-model="draft.publishNow">
            <el-radio :value="false">隐藏</el-radio>
            <el-radio :value="true">立即显示</el-radio>
          </el-radio-group>
        </el-form-item>
        <el-form-item v-else label="显示状态">
          <p class="field-hint">
            当前是{{ visible ? '显示中' : '已隐藏' }}。这里只改内容，显示状态请在列表里用开关切换。
          </p>
        </el-form-item>
        <p v-if="showProblem" class="field-error">{{ problem }}</p>
        <el-alert v-if="actionError" type="error" :title="actionError" show-icon :closable="false" />
      </el-form>
    </div>
    <template #footer>
      <el-button :disabled="saving" @click="close">取消</el-button>
      <el-button
        type="primary"
        :loading="saving"
        :disabled="loading || Boolean(loadError) || Boolean(problem)"
        @click="save"
      >
        保存
      </el-button>
    </template>
  </el-dialog>
</template>

<style scoped>
.field-hint {
  margin-top: 6px;
  color: var(--aurel-muted);
  font-size: 12px;
}

.field-error {
  color: var(--el-color-danger);
  font-size: 13px;
}
</style>
