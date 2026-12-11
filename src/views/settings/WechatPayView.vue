<script setup lang="ts">
import { computed, onMounted, reactive, ref } from 'vue'
import { ElMessage } from 'element-plus'

import { apiErrorMessage } from '@/api/http'
import {
  fetchWechatPaySettings,
  saveWechatPaySettings,
  type WechatPaySettings,
} from '@/api/wechat-pay'
import {
  buildWechatPayUpdate,
  wechatPayStatusCopy,
  type WechatPayDraft,
} from './wechat-pay-form'

const loading = ref(true)
const saving = ref(false)
const loadError = ref('')
const actionError = ref('')
const loaded = ref<WechatPaySettings | null>(null)
const certificateInput = ref<HTMLInputElement | null>(null)
const publicKeyInput = ref<HTMLInputElement | null>(null)
const draft = reactive<WechatPayDraft>({
  merchantId: '',
  apiCertificate: '',
  apiV3Key: '',
  publicKeyId: '',
  publicKey: '',
})

const status = computed(() => (loaded.value ? wechatPayStatusCopy(loaded.value) : null))

onMounted(() => {
  void load()
})

function applyLoaded(settings: WechatPaySettings): void {
  loaded.value = settings
  draft.merchantId = settings.merchantId
  draft.apiCertificate = ''
  draft.apiV3Key = ''
  draft.publicKeyId = settings.publicKeyId
  draft.publicKey = ''
}

async function load(): Promise<void> {
  loading.value = true
  loadError.value = ''
  try {
    applyLoaded(await fetchWechatPaySettings())
  } catch (error) {
    loadError.value = apiErrorMessage(error, '读取微信支付配置失败')
    if (!loaded.value) {
      applyLoaded({
        merchantId: '',
        apiV3KeyMasked: '',
        certificateConfigured: false,
        publicKeyConfigured: false,
        publicKeyId: '',
        configured: false,
        updatedAt: null,
      })
    }
  } finally {
    loading.value = false
  }
}

async function save(): Promise<void> {
  if (!loaded.value || saving.value) return
  actionError.value = ''
  const update = buildWechatPayUpdate(draft, loaded.value)
  if (!update) {
    actionError.value = '没有需要保存的修改：商户号、证书、公钥、密钥都为空时不会覆盖服务器配置'
    return
  }
  saving.value = true
  try {
    const saved = await saveWechatPaySettings(update)
    applyLoaded(saved)
    loadError.value = ''
    ElMessage.success('已保存')
  } catch (error) {
    actionError.value = apiErrorMessage(error, '保存失败')
  } finally {
    saving.value = false
  }
}

function chooseCertificate(): void {
  certificateInput.value?.click()
}

function choosePublicKey(): void {
  publicKeyInput.value?.click()
}

function readPemFile(
  file: File,
  onText: (text: string) => void,
  emptyMessage: string,
  binaryMessage: string,
): void {
  if (file.size > 1024 * 1024) {
    actionError.value = '文件过大'
    return
  }
  const reader = new FileReader()
  reader.onload = () => {
    const text = typeof reader.result === 'string' ? reader.result : ''
    if (!text.trim()) {
      actionError.value = emptyMessage
      return
    }
    if (text.includes('\u0000')) {
      actionError.value = binaryMessage
      return
    }
    onText(text.trim())
    actionError.value = ''
  }
  reader.onerror = () => {
    actionError.value = '读取文件失败'
  }
  reader.readAsText(file)
}

function onCertificateFile(event: Event): void {
  const input = event.target
  if (!(input instanceof HTMLInputElement)) return
  const file = input.files?.[0]
  input.value = ''
  if (!file) return
  readPemFile(
    file,
    (text) => {
      draft.apiCertificate = text
    },
    '证书文件是空的',
    '请选择 PEM 文本证书，不要选择二进制文件',
  )
}

function onPublicKeyFile(event: Event): void {
  const input = event.target
  if (!(input instanceof HTMLInputElement)) return
  const file = input.files?.[0]
  input.value = ''
  if (!file) return
  readPemFile(
    file,
    (text) => {
      draft.publicKey = text
    },
    '公钥文件是空的',
    '请选择 PEM 文本公钥，不要选择二进制文件',
  )
}
</script>

<template>
  <section v-loading="loading" class="page">
    <header class="page__header">
      <h1>微信支付</h1>
      <el-tag v-if="status" effect="plain" :type="status.alertType">{{ status.tag }}</el-tag>
    </header>
    <p class="hint">
      商户号、API 证书和 APIv3 密钥通过接口保存到服务器，不写入前端环境变量或仓库。
    </p>
    <el-alert v-if="loadError" type="error" :title="loadError" show-icon :closable="false" />
    <el-alert
      v-if="status"
      :type="status.alertType"
      :title="status.title"
      show-icon
      :closable="false"
    />
    <el-alert
      v-if="status?.publicKeyHint"
      type="warning"
      :title="status.publicKeyHint"
      show-icon
      :closable="false"
    />
    <el-form label-position="top" :disabled="loading || saving" @submit.prevent="save">
      <el-form-item label="商户号">
        <el-input
          v-model="draft.merchantId"
          autocomplete="off"
          placeholder="微信支付商户号（纯数字，如 1005366368）"
        />
      </el-form-item>
      <el-form-item label="API 证书">
        <p class="current">当前：{{ loaded?.certificateConfigured ? '已配置' : '未配置' }}</p>
        <el-input
          v-model="draft.apiCertificate"
          type="textarea"
          :rows="6"
          spellcheck="false"
          autocomplete="off"
          placeholder="粘贴 apiclient_cert.pem 与 apiclient_key.pem 的完整内容（含 BEGIN/END 行）。留空表示不修改"
        />
        <div class="file-row">
          <el-button @click="chooseCertificate">选择证书文件</el-button>
          <input
            ref="certificateInput"
            class="file-input"
            type="file"
            accept=".pem,.crt,.cer,.txt,text/plain"
            @change="onCertificateFile"
          />
        </div>
      </el-form-item>
      <el-form-item label="APIv3 密钥">
        <p class="current">当前：{{ loaded?.apiV3KeyMasked || '未配置' }}</p>
        <el-input
          v-model="draft.apiV3Key"
          type="password"
          show-password
          autocomplete="off"
          maxlength="32"
          placeholder="32 位 APIv3 密钥。已配置时留空表示不修改"
        />
      </el-form-item>
      <el-form-item label="微信支付公钥 ID">
        <p class="current">当前：{{ loaded?.publicKeyId || '未配置' }}</p>
        <el-input
          v-model="draft.publicKeyId"
          autocomplete="off"
          placeholder="PUB_KEY_ID_ 开头，商户平台「API安全 > 管理公钥」可查看。留空表示不修改"
        />
      </el-form-item>
      <el-form-item label="微信支付公钥">
        <p class="current">当前：{{ loaded?.publicKeyConfigured ? '已配置' : '未配置' }}</p>
        <el-input
          v-model="draft.publicKey"
          type="textarea"
          :rows="6"
          spellcheck="false"
          autocomplete="off"
          placeholder="粘贴商户平台下载的 pub_key.pem 完整内容（含 BEGIN/END PUBLIC KEY 行）。留空表示不修改"
        />
        <div class="file-row">
          <el-button @click="choosePublicKey">选择公钥文件</el-button>
          <input
            ref="publicKeyInput"
            class="file-input"
            type="file"
            accept=".pem,.txt,text/plain"
            @change="onPublicKeyFile"
          />
        </div>
      </el-form-item>
      <p v-if="loaded?.updatedAt" class="hint">最近更新：{{ loaded.updatedAt }}</p>
      <el-alert
        v-if="actionError"
        class="action-error"
        type="error"
        :title="actionError"
        show-icon
        :closable="false"
      />
      <div class="actions">
        <el-button type="primary" native-type="submit" :loading="saving">保存</el-button>
        <el-button :disabled="loading || saving" @click="load">重新读取</el-button>
      </div>
    </el-form>
  </section>
</template>

<style scoped>
.page {
  display: flex;
  flex-direction: column;
  gap: 16px;
  min-height: 360px;
  padding: 20px 24px;
  background: var(--aurel-surface);
  border: 1px solid var(--aurel-line);
  border-radius: 12px;
}

.page__header {
  display: flex;
  align-items: center;
  gap: 12px;
}

.page__header h1 {
  font-size: 20px;
  font-weight: 600;
}

.hint,
.current {
  color: var(--aurel-muted);
}

.current {
  margin-bottom: 8px;
  max-height: 120px;
  overflow: auto;
  white-space: pre-wrap;
  word-break: break-all;
}

.file-row {
  margin-top: 8px;
}

.file-input {
  display: none;
}

.action-error {
  margin-bottom: 12px;
}

.actions {
  display: flex;
  gap: 8px;
}
</style>
