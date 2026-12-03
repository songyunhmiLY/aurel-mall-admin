<script setup lang="ts">
import { computed, onMounted, reactive, ref } from 'vue'
import { ElMessage, ElMessageBox } from 'element-plus'

import { apiErrorMessage } from '@/api/http'
import {
  clearStorageSettings,
  fetchStorageSettings,
  saveStorageSettings,
  testStorageSettings,
  type StorageSettings,
  type StorageUpdate,
} from '@/api/storage'

const loading = ref(true)
const saving = ref(false)
const testing = ref(false)
const loadError = ref('')
const actionError = ref('')
const loaded = ref<StorageSettings | null>(null)
const testResult = ref<{ ok: boolean; message: string } | null>(null)

const draft = reactive({
  secretId: '',
  secretKey: '',
  bucket: '',
  region: '',
  customDomain: '',
  pathPrefix: '',
})

const status = computed(() => {
  if (!loaded.value) return { label: '读取中', type: 'info' as const }
  return loaded.value.configured
    ? { label: '已配置', type: 'success' as const }
    : { label: '未配置（图片存数据库）', type: 'warning' as const }
})

onMounted(() => {
  void load()
})

function applyLoaded(settings: StorageSettings): void {
  loaded.value = settings
  draft.secretId = ''
  draft.secretKey = ''
  draft.bucket = settings.bucket ?? ''
  draft.region = settings.region ?? ''
  draft.customDomain = settings.customDomain ?? ''
  draft.pathPrefix = settings.pathPrefix ?? ''
}

async function load(): Promise<void> {
  loading.value = true
  loadError.value = ''
  try {
    applyLoaded(await fetchStorageSettings())
  } catch (error) {
    loadError.value = apiErrorMessage(error, '读取对象存储配置失败')
    if (!loaded.value) {
      applyLoaded({
        configured: false,
        secretIdMasked: null,
        secretKeyMasked: null,
        bucket: null,
        region: null,
        customDomain: null,
        pathPrefix: null,
        publicBaseUrl: null,
        updatedAt: null,
      })
    }
  } finally {
    loading.value = false
  }
}

/** 只提交非空字段：密钥留空表示沿用已保存值。 */
function buildUpdate(): StorageUpdate {
  const update: StorageUpdate = {}
  if (draft.secretId.trim()) update.secretId = draft.secretId.trim()
  if (draft.secretKey.trim()) update.secretKey = draft.secretKey.trim()
  if (draft.bucket.trim()) update.bucket = draft.bucket.trim()
  if (draft.region.trim()) update.region = draft.region.trim()
  update.customDomain = draft.customDomain.trim()
  update.pathPrefix = draft.pathPrefix.trim()
  return update
}

async function save(): Promise<void> {
  if (saving.value) return
  saving.value = true
  actionError.value = ''
  try {
    const saved = await saveStorageSettings(buildUpdate())
    applyLoaded(saved)
    ElMessage.success('已保存')
  } catch (error) {
    actionError.value = apiErrorMessage(error, '保存失败')
  } finally {
    saving.value = false
  }
}

async function test(): Promise<void> {
  if (testing.value) return
  testResult.value = null
  actionError.value = ''
  // 已配置状态下密钥留空表示沿用已保存值（页面只显示掩码），由后端回退取保存的凭据；
  // 未配置时才要求表单填写完整。
  if (
    !loaded.value?.configured &&
    (!draft.secretId.trim() || !draft.secretKey.trim() || !draft.bucket.trim() || !draft.region.trim())
  ) {
    testResult.value = { ok: false, message: '请填写完整的 SecretId、SecretKey、Bucket 和 Region 后再测试' }
    return
  }
  testing.value = true
  try {
    testResult.value = await testStorageSettings(buildUpdate())
  } catch (error) {
    actionError.value = apiErrorMessage(error, '连接测试失败')
  } finally {
    testing.value = false
  }
}

async function clear(): Promise<void> {
  try {
    await ElMessageBox.confirm(
      '清空后图片将改为存数据库，已上传到 COS 的图片不受影响。确定清空配置吗？',
      '清空对象存储配置',
      { type: 'warning' },
    )
  } catch {
    return
  }
  try {
    applyLoaded(await clearStorageSettings())
    testResult.value = null
    ElMessage.success('已清空')
  } catch (error) {
    actionError.value = apiErrorMessage(error, '清空失败')
  }
}
</script>

<template>
  <div class="storage-view" v-loading="loading">
    <el-alert v-if="loadError" type="error" :closable="false" show-icon class="mb16">
      {{ loadError }} <el-button link type="primary" @click="load">重试</el-button>
    </el-alert>

    <el-card shadow="never" class="mb16">
      <template #header>
        <div class="card-head">
          <span>腾讯云 COS 对象存储</span>
          <el-tag :type="status.type" size="small">{{ status.label }}</el-tag>
        </div>
      </template>
      <p class="tip">
        配置后，管理后台上传的图片（富文本插图、商品图、Banner 等）将存入 COS；
        未配置时图片存数据库。密钥仅保存在服务器，页面只显示掩码。
      </p>
      <p v-if="loaded?.publicBaseUrl" class="tip">
        当前图片基址：<code>{{ loaded?.publicBaseUrl }}</code>
      </p>
      <p v-if="loaded?.updatedAt" class="tip">更新时间：{{ loaded?.updatedAt }}</p>

      <el-form label-width="150px" class="form">
        <el-form-item label="SecretId">
          <el-input
            v-model="draft.secretId"
            :placeholder="loaded?.secretIdMasked ? `已配置 ${loaded?.secretIdMasked}，留空不改` : '腾讯云 API 密钥 SecretId'"
            autocomplete="off"
          />
        </el-form-item>
        <el-form-item label="SecretKey">
          <el-input
            v-model="draft.secretKey"
            type="password"
            show-password
            :placeholder="loaded?.secretKeyMasked ? `已配置 ${loaded?.secretKeyMasked}，留空不改` : '腾讯云 API 密钥 SecretKey'"
            autocomplete="off"
          />
        </el-form-item>
        <el-form-item label="Bucket">
          <el-input v-model="draft.bucket" placeholder="如 shop-1250000000" />
        </el-form-item>
        <el-form-item label="Region">
          <el-input v-model="draft.region" placeholder="如 ap-guangzhou" />
        </el-form-item>
        <el-form-item label="自定义域名">
          <el-input
            v-model="draft.customDomain"
            placeholder="留空用 COS 默认域名"
            autocomplete="off"
          />
        </el-form-item>
        <el-form-item label="路径前缀">
          <el-input
            v-model="draft.pathPrefix"
            placeholder="同一 Bucket 区分环境"
            autocomplete="off"
          />
        </el-form-item>
      </el-form>

      <el-alert v-if="actionError" type="error" :closable="false" show-icon class="mb16">
        {{ actionError }}
      </el-alert>
      <el-alert
        v-if="testResult"
        :type="testResult.ok ? 'success' : 'error'"
        :closable="false"
        show-icon
        class="mb16"
      >
        {{ testResult.message }}
      </el-alert>

      <div class="actions">
        <el-button type="primary" :loading="saving" @click="save">保存</el-button>
        <el-button :loading="testing" @click="test">测试连接</el-button>
        <el-button type="danger" plain @click="clear">清空配置</el-button>
      </div>
    </el-card>
  </div>
</template>

<style scoped>
.storage-view { max-width: 860px; }
.card-head { display: flex; align-items: center; justify-content: space-between; gap: 12px; }
.tip { color: var(--el-text-color-secondary); font-size: 13px; line-height: 1.7; margin: 0 0 8px; }
.tip code { color: var(--el-color-primary); }
.form { margin-top: 12px; }
.actions { display: flex; gap: 10px; margin-top: 8px; }
.mb16 { margin-bottom: 16px; }
</style>
