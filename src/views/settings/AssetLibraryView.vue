<script setup lang="ts">
import { onMounted, ref } from 'vue'
import { ElMessage, ElMessageBox } from 'element-plus'
import { UploadFilled } from '@element-plus/icons-vue'
import type { UploadRequestOptions } from 'element-plus'

import { apiErrorMessage } from '@/api/http'
import {
  deleteAsset,
  fetchAssets,
  uploadAsset,
  type MediaAsset,
} from '@/api/assets'

const items = ref<MediaAsset[]>([])
const total = ref(0)
const page = ref(1)
const pageSize = ref(20)
const kind = ref<'image' | 'video' | ''>('')
const searchInput = ref('')
const search = ref('')
const loading = ref(false)
const loadError = ref('')

function providerText(asset: MediaAsset): string {
  return asset.provider === 'cos' ? '对象存储' : '本站存储'
}

onMounted(() => {
  void load()
})

async function load(): Promise<void> {
  loading.value = true
  loadError.value = ''
  try {
    const result = await fetchAssets({
      kind: kind.value || undefined,
      search: search.value || undefined,
      page: page.value,
      pageSize: pageSize.value,
    })
    items.value = result.items
    total.value = result.total
  } catch (error) {
    loadError.value = apiErrorMessage(error, '读取素材失败')
  } finally {
    loading.value = false
  }
}

function changeKind(): void {
  page.value = 1
  void load()
}

function changePageSize(): void {
  page.value = 1
  void load()
}

function doSearch(): void {
  search.value = searchInput.value.trim()
  page.value = 1
  void load()
}

function resetSearch(): void {
  searchInput.value = ''
  doSearch()
}

function displayUrl(raw: string): string {
  if (!raw) return ''
  // 同源反代的相对地址（/api/v1/uploads/:id）拼当前站点 origin；COS 绝对地址原样使用。
  const configured = import.meta.env?.VITE_API_BASE_URL?.trim() || ''
  const base = /^https?:\/\//i.test(configured) ? configured : window.location.origin
  try {
    return new URL(raw, base).toString()
  } catch {
    return raw
  }
}

function formatSize(bytes: string): string {
  const value = Number(bytes)
  if (!Number.isFinite(value) || value <= 0) return '—'
  if (value < 1024 * 1024) return `${Math.max(1, Math.round(value / 1024))} KB`
  return `${(value / (1024 * 1024)).toFixed(1)} MB`
}

function formatTime(value: string): string {
  if (!value) return '—'
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return value
  return date.toLocaleString('zh-CN', { hour12: false })
}

function beforeUpload(file: File): boolean {
  const isVideo = file.type.startsWith('video/')
  const isImage = file.type.startsWith('image/')
  if (!isVideo && !isImage) {
    ElMessage.error('只支持图片或视频文件')
    return false
  }
  const maxBytes = (isVideo ? 50 : 5) * 1024 * 1024
  if (file.size > maxBytes) {
    ElMessage.error(isVideo ? '视频不能超过 50MB' : '图片不能超过 5MB')
    return false
  }
  return true
}

async function customUpload(options: UploadRequestOptions): Promise<MediaAsset> {
  try {
    const asset = await uploadAsset(options.file)
    ElMessage.success('上传成功，可复制网络地址')
    if (page.value === 1 && !search.value && !kind.value) {
      items.value.unshift(asset)
      total.value += 1
    } else {
      page.value = 1
      void load()
    }
    return asset
  } catch (error) {
    ElMessage.error(apiErrorMessage(error, '上传失败'))
    throw error
  }
}

async function copyUrl(asset: MediaAsset): Promise<void> {
  const url = displayUrl(asset.url)
  try {
    await navigator.clipboard.writeText(url)
    ElMessage.success('网络地址已复制')
  } catch {
    const textarea = document.createElement('textarea')
    textarea.value = url
    textarea.style.position = 'fixed'
    textarea.style.opacity = '0'
    document.body.appendChild(textarea)
    textarea.select()
    const copied = document.execCommand('copy')
    document.body.removeChild(textarea)
    if (copied) ElMessage.success('网络地址已复制')
    else ElMessage.error('复制失败，请手动选择地址复制')
  }
}

function openUrl(asset: MediaAsset): void {
  window.open(displayUrl(asset.url), '_blank', 'noopener,noreferrer')
}

async function remove(asset: MediaAsset): Promise<void> {
  try {
    await ElMessageBox.confirm(
      `确定删除「${asset.originalName}」吗？删除后无法恢复；若已被轮播图、商品或资讯引用，对应内容将无法显示。`,
      '删除素材',
      { type: 'warning', confirmButtonText: '确定删除', cancelButtonText: '取消' },
    )
  } catch {
    return
  }
  try {
    await deleteAsset(asset.id)
    ElMessage.success('已删除')
    if (items.value.length === 1 && page.value > 1) page.value -= 1
    await load()
  } catch (error) {
    ElMessage.error(apiErrorMessage(error, '删除失败'))
  }
}
</script>

<template>
  <div class="asset-library">
    <el-card shadow="never" class="upload-card">
      <template #header>
        <div class="page-title">
          <span>素材库</span>
          <span class="page-sub">上传图片或视频，获取可直接引用的网络地址</span>
        </div>
      </template>

      <el-upload
        class="upload-dragger"
        drag
        multiple
        :show-file-list="false"
        :before-upload="beforeUpload"
        :http-request="customUpload"
        accept="image/png,image/jpeg,image/gif,image/webp,video/mp4,video/webm,video/quicktime,video/x-m4v"
      >
        <el-icon class="upload-icon"><UploadFilled /></el-icon>
        <div class="upload-text">拖拽文件到这里，或<em>点击选择</em></div>
        <div class="upload-hint">
          图片：PNG / JPG / GIF / WebP（≤5MB）；视频：MP4 / WebM / MOV / M4V（≤50MB）
        </div>
        <div class="upload-hint">
          已配置对象存储时返回 COS 网络地址；未配置时图片存本站，视频需先配置对象存储
        </div>
      </el-upload>
    </el-card>

    <el-card shadow="never" class="list-card">
      <div class="toolbar">
        <el-radio-group v-model="kind" @change="changeKind">
          <el-radio-button value="">全部</el-radio-button>
          <el-radio-button value="image">图片</el-radio-button>
          <el-radio-button value="video">视频</el-radio-button>
        </el-radio-group>

        <div class="search-box">
          <el-input
            v-model="searchInput"
            placeholder="搜索文件名或网络地址"
            clearable
            @keyup.enter="doSearch"
            @clear="resetSearch"
          >
            <template #append><el-button @click="doSearch">搜索</el-button></template>
          </el-input>
        </div>

        <el-button :loading="loading" @click="load">刷新</el-button>
      </div>

      <el-alert v-if="loadError" type="error" :closable="false" show-icon class="load-error">
        {{ loadError }}
        <el-button link type="primary" @click="load">重试</el-button>
      </el-alert>

      <div v-loading="loading" class="asset-grid">
        <article v-for="asset in items" :key="asset.id" class="asset-card">
          <div class="asset-preview">
            <el-image
              v-if="asset.kind === 'image'"
              :src="displayUrl(asset.url)"
              :preview-src-list="[displayUrl(asset.url)]"
              preview-teleported
              fit="contain"
            >
              <template #error><span class="preview-fallback">无法预览</span></template>
            </el-image>
            <video
              v-else
              :src="displayUrl(asset.url)"
              controls
              preload="none"
              class="asset-video"
            ></video>
            <el-tag class="kind-tag" size="small" :type="asset.kind === 'image' ? 'success' : 'warning'">
              {{ asset.kind === 'image' ? '图片' : '视频' }}
            </el-tag>
          </div>

          <div class="asset-meta">
            <div class="asset-name" :title="asset.originalName">{{ asset.originalName }}</div>
            <div class="asset-sub">
              {{ formatSize(asset.sizeBytes) }} · {{ formatTime(asset.createdAt) }} ·
              {{ providerText(asset) }}
            </div>
          </div>

          <div class="asset-url">
            <el-input :model-value="asset.url" readonly @focus="($event.target as HTMLInputElement)?.select()" />
            <el-button type="primary" plain @click="copyUrl(asset)">复制</el-button>
          </div>

          <div class="asset-actions">
            <el-button link type="primary" @click="openUrl(asset)">打开地址</el-button>
            <el-button link type="danger" @click="remove(asset)">删除</el-button>
          </div>
        </article>
      </div>

      <el-empty v-if="!loading && !items.length" description="暂无素材，上传后即可获取网络地址" />

      <div v-if="total" class="pagination">
        <el-pagination
          v-model:current-page="page"
          v-model:page-size="pageSize"
          :total="total"
          :page-sizes="[20, 40, 60]"
          layout="total, sizes, prev, pager, next"
          @current-change="load"
          @size-change="changePageSize"
        />
      </div>
    </el-card>
  </div>
</template>

<style scoped>
.asset-library { display: flex; flex-direction: column; gap: 16px; }
.page-title { display: flex; align-items: baseline; gap: 12px; font-size: 18px; font-weight: 600; }
.page-sub { font-size: 13px; font-weight: 400; color: var(--el-text-color-secondary); }
.upload-dragger { width: 100%; }
.upload-icon { color: var(--el-color-primary); margin-bottom: 8px; }
.upload-text { font-size: 15px; color: var(--el-text-color-regular); }
.upload-text em { color: var(--el-color-primary); font-style: normal; padding: 0 4px; }
.upload-hint { margin-top: 6px; font-size: 12px; color: var(--el-text-color-secondary); }
.toolbar { display: flex; align-items: center; gap: 12px; margin-bottom: 16px; flex-wrap: wrap; }
.search-box { flex: 1; min-width: 260px; max-width: 460px; }
.load-error { margin-bottom: 16px; }
.asset-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(280px, 1fr));
  gap: 16px;
  min-height: 120px;
}
.asset-card { border: 1px solid var(--el-border-color); border-radius: 8px; overflow: hidden; background: var(--el-bg-color); }
.asset-preview { position: relative; height: 180px; background: var(--el-fill-color-light); }
.asset-preview :deep(.el-image) { width: 100%; height: 100%; }
.asset-video { width: 100%; height: 100%; object-fit: contain; background: #000; }
.kind-tag { position: absolute; top: 8px; left: 8px; }
.preview-fallback { font-size: 12px; color: var(--el-text-color-secondary); }
.asset-meta { padding: 10px 12px 4px; }
.asset-name { font-size: 13px; font-weight: 600; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.asset-sub { margin-top: 4px; font-size: 12px; color: var(--el-text-color-secondary); }
.asset-url { display: flex; gap: 6px; padding: 8px 12px; align-items: center; }
.asset-url :deep(.el-input__wrapper) { font-size: 12px; }
.asset-url :deep(.el-input__inner) { font-family: ui-monospace, SFMono-Regular, Menlo, monospace; }
.asset-actions { display: flex; justify-content: flex-end; padding: 0 12px 8px; }
.pagination { display: flex; justify-content: flex-end; margin-top: 18px; }
</style>
