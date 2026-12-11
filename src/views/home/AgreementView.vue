<script setup lang="ts">
import { computed, onMounted, reactive, ref } from 'vue'
import { ElMessage } from 'element-plus'

import {
  agreementBodyMax,
  agreementKinds,
  agreementPlatforms,
  agreementTitleMax,
  fetchAgreements,
  saveAgreement,
  type AgreementKind,
  type AgreementPlatform,
  type AdminAgreement,
} from '@/api/home'
import { apiErrorMessage } from '@/api/http'
import RichTextWithSource from '@/components/RichTextWithSource.vue'
import { formatShanghaiTime } from '@/utils/datetime'

interface AgreementDraft {
  title: string
  body: string
  updatedAt: string
}

const kindLabels: Record<AgreementKind, string> = {
  terms: '用户协议',
  privacy: '隐私政策',
}
const platformLabels: Record<AgreementPlatform, string> = {
  default: '通用（默认）',
  h5: 'H5',
  'mp-weixin': '微信小程序',
  app: 'APP',
}

const kind = ref<AgreementKind>('terms')
const platform = ref<AgreementPlatform>('h5')
const drafts = reactive<Record<string, AgreementDraft>>({})
const loading = ref(false)
const saving = ref(false)
const loadError = ref('')
const actionError = ref('')

const selectedKey = computed(() => `${kind.value}:${platform.value}`)
const draft = computed<AgreementDraft>(
  () => drafts[selectedKey.value] ?? { title: '', body: '', updatedAt: '' },
)
const updatedText = computed(() =>
  draft.value.updatedAt ? formatShanghaiTime(draft.value.updatedAt) : '从未保存',
)
const problem = computed(() => {
  const title = draft.value.title.trim()
  if (!title || title.length > agreementTitleMax) return '标题不正确'
  const body = draft.value.body.trim()
  if (!body || body.length > agreementBodyMax) return '正文不正确'
  return ''
})

onMounted(() => {
  for (const item of agreementKinds) {
    for (const next of agreementPlatforms) {
      drafts[`${item}:${next}`] = { title: '', body: '', updatedAt: '' }
    }
  }
  void load()
})

async function load(): Promise<void> {
  loading.value = true
  loadError.value = ''
  try {
    const items = await fetchAgreements()
    for (const item of items) apply(item)
  } catch (error) {
    loadError.value = apiErrorMessage(error, '读取协议配置失败')
  } finally {
    loading.value = false
  }
}

function apply(item: AdminAgreement): void {
  const key = `${item.kind}:${item.platform}`
  drafts[key] = {
    title: item.title,
    body: item.body,
    updatedAt: item.updatedAt,
  }
}

async function save(): Promise<void> {
  if (saving.value || loading.value || problem.value) return
  saving.value = true
  actionError.value = ''
  try {
    const saved = await saveAgreement({
      kind: kind.value,
      platform: platform.value,
      title: draft.value.title.trim(),
      body: draft.value.body.trim(),
    })
    apply(saved)
    ElMessage.success(`已保存${platformLabels[platform.value]}的${kindLabels[kind.value]}`)
  } catch (error) {
    actionError.value = apiErrorMessage(error, '保存失败')
  } finally {
    saving.value = false
  }
}
</script>

<template>
  <section v-loading="loading" class="ops-page">
    <header>
      <h1>协议配置</h1>
    </header>
    <p class="ops-hint">
      按前端分别配置用户协议和隐私政策富文本。各端只读取自己平台的文本；未单独配置的前端回退到「通用（默认）」。微信小程序隐私授权弹窗仍以小程序后台配置的《用户隐私保护指引》为准，这里的文本只用于应用内协议页展示。
    </p>
    <el-alert v-if="loadError" type="error" :title="loadError" show-icon :closable="false" />
    <el-alert v-if="actionError" type="error" :title="actionError" show-icon :closable="false" />

    <el-tabs v-model="kind" class="agreement-tabs">
      <el-tab-pane
        v-for="item in agreementKinds"
        :key="item"
        :label="kindLabels[item]"
        :name="item"
      />
    </el-tabs>

    <div class="ops-toolbar">
      <el-radio-group v-model="platform">
        <el-radio-button v-for="item in agreementPlatforms" :key="item" :value="item">
          {{ platformLabels[item] }}
        </el-radio-button>
      </el-radio-group>
      <span class="updated">上次保存：{{ updatedText }}</span>
    </div>

    <div class="agreement-form">
      <el-form label-position="top" @submit.prevent="save">
        <el-form-item label="标题">
          <el-input
            v-model="draft.title"
            :maxlength="agreementTitleMax"
            show-word-limit
            placeholder="协议页标题"
          />
        </el-form-item>
        <el-form-item label="正文">
          <RichTextWithSource
            :key="selectedKey"
            v-model="draft.body"
            placeholder="协议正文，支持图文混排"
            :height="460"
            :disabled="loading"
          />
          <p class="field-hint">保存时后端会过滤脚本和不安全的 HTML；图片请先通过工具栏上传。</p>
        </el-form-item>
        <p v-if="problem" class="field-error">{{ problem }}</p>
      </el-form>
    </div>

    <div class="agreement-actions">
      <el-button :loading="loading" @click="load">重新读取</el-button>
      <el-button type="primary" :loading="saving" :disabled="loading || Boolean(problem)" @click="save">
        保存当前配置
      </el-button>
    </div>
  </section>
</template>

<style scoped>
.agreement-tabs {
  margin-bottom: 4px;
}

.ops-toolbar {
  align-items: center;
  flex-wrap: wrap;
}

.updated {
  margin-left: auto;
  color: var(--aurel-muted, #909399);
  font-size: 12px;
}

.agreement-form {
  margin-top: 12px;
  padding: 18px;
  border: 1px solid var(--aurel-line, #dcdfe6);
  border-radius: 8px;
  background: var(--aurel-card, #fff);
}

.field-hint {
  margin-top: 6px;
  color: var(--aurel-muted, #909399);
  font-size: 12px;
}

.field-error {
  color: var(--el-color-danger, #f56c6c);
  font-size: 13px;
}

.agreement-actions {
  display: flex;
  justify-content: flex-end;
  gap: 10px;
  margin-top: 14px;
}

@media (max-width: 720px) {
  .updated {
    margin-left: 0;
  }
}
</style>
