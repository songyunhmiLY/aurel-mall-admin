<script setup lang="ts">
import { computed, onMounted, reactive, ref } from 'vue'
import { ElMessage, ElMessageBox } from 'element-plus'
import { apiErrorMessage } from '@/api/http'
import {
  deleteFeedback,
  fetchFeedback,
  fetchFeedbackDetail,
  handleFeedback,
  type Feedback,
  type FeedbackStatus,
} from '@/api/feedback'

const items = ref<Feedback[]>([])
const total = ref(0)
const page = ref(1)
const pageSize = ref(20)
const status = ref<FeedbackStatus | ''>('')
const searchInput = ref('')
const search = ref('')
const unreadCount = ref(0)
const loading = ref(false)
const loadError = ref('')
const detailVisible = ref(false)
const detailLoading = ref(false)
const handling = ref(false)
const deletingId = ref('')
const current = ref<Feedback | null>(null)
const handlingForm = reactive({ handledBy: '', handlingNote: '' })

const statusText: Record<FeedbackStatus, string> = {
  unread: '未查看',
  processing: '处理中',
  done: '处理完毕',
}
const statusTag: Record<FeedbackStatus, 'danger' | 'warning' | 'success'> = {
  unread: 'danger',
  processing: 'warning',
  done: 'success',
}
const canHandle = computed(() => current.value?.status !== 'done')

onMounted(() => void load())

async function load(): Promise<void> {
  loading.value = true
  loadError.value = ''
  try {
    const result = await fetchFeedback({
      status: status.value || undefined,
      search: search.value || undefined,
      page: page.value,
      pageSize: pageSize.value,
    })
    items.value = result.items
    total.value = result.total
    unreadCount.value = result.unreadCount
  } catch (error) {
    loadError.value = apiErrorMessage(error, '读取反馈失败')
  } finally {
    loading.value = false
  }
}

function changeFilter(): void {
  page.value = 1
  void load()
}

function changePageSize(): void {
  page.value = 1
  void load()
}

function doSearch(): void {
  search.value = searchInput.value.trim()
  changeFilter()
}

function resetSearch(): void {
  searchInput.value = ''
  doSearch()
}

async function openDetail(row: Feedback): Promise<void> {
  current.value = row
  detailVisible.value = true
  detailLoading.value = true
  handlingForm.handledBy = row.handledBy
  handlingForm.handlingNote = row.handlingNote
  try {
    const detail = await fetchFeedbackDetail(row.id)
    current.value = detail
    if (detail.status === 'unread') {
      unreadCount.value = Math.max(0, unreadCount.value - 1)
      const index = items.value.findIndex((item) => item.id === detail.id)
      if (index >= 0) items.value[index] = detail
      if (status.value === 'unread') void load()
    }
  } catch (error) {
    ElMessage.error(apiErrorMessage(error, '读取反馈详情失败'))
  } finally {
    detailLoading.value = false
  }
}

async function remove(row: Feedback): Promise<void> {
  if (deletingId.value) return
  try {
    await ElMessageBox.confirm(
      `确定删除编号为 ${row.id} 的反馈吗？删除后无法恢复，反馈内容和处理记录都将一并移除。`,
      '删除反馈',
      {
        type: 'warning',
        confirmButtonText: '确认删除',
        cancelButtonText: '取消',
        distinguishCancelAndClose: true,
      },
    )
  } catch {
    return
  }
  deletingId.value = row.id
  try {
    await deleteFeedback(row.id)
    ElMessage.success('反馈已删除')
    if (items.value.length === 1 && page.value > 1) page.value -= 1
    await load()
  } catch (error) {
    ElMessage.error(apiErrorMessage(error, '删除失败'))
  } finally {
    deletingId.value = ''
  }
}

async function complete(): Promise<void> {
  const row = current.value
  if (!row || handling.value || !canHandle.value) return
  const handledBy = handlingForm.handledBy.trim()
  const handlingNote = handlingForm.handlingNote.trim()
  if (!handledBy) {
    ElMessage.warning('请填写处理工作人员姓名')
    return
  }
  if (!handlingNote) {
    ElMessage.warning('请填写处理备注')
    return
  }
  try {
    await ElMessageBox.confirm('标记后反馈状态将变为“处理完毕”，确认提交处理记录吗？', '完成处理', {
      type: 'warning',
      confirmButtonText: '确认标记为已处理',
      cancelButtonText: '取消',
    })
  } catch {
    return
  }
  handling.value = true
  try {
    const updated = await handleFeedback(row.id, handledBy, handlingNote)
    current.value = updated
    const index = items.value.findIndex((item) => item.id === updated.id)
    if (index >= 0) items.value[index] = updated
    ElMessage.success('已标记为处理完毕')
    if (status.value && status.value !== 'done') void load()
  } catch (error) {
    ElMessage.error(apiErrorMessage(error, '处理失败'))
  } finally {
    handling.value = false
  }
}

function formatTime(value: string): string {
  if (!value) return '—'
  const date = new Date(value)
  return Number.isNaN(date.getTime()) ? value : date.toLocaleString('zh-CN', { hour12: false })
}
</script>

<template>
  <div class="feedback-page">
    <el-card shadow="never">
      <template #header>
        <div class="page-title">
          <span>问题反馈</span>
          <span class="page-sub">查看用户提交的问题，记录处理工作人员和处理结果</span>
        </div>
      </template>

      <div class="toolbar">
        <el-radio-group v-model="status" @change="changeFilter">
          <el-radio-button value="">全部</el-radio-button>
          <el-radio-button value="unread">未查看（{{ unreadCount }}）</el-radio-button>
          <el-radio-button value="processing">处理中</el-radio-button>
          <el-radio-button value="done">处理完毕</el-radio-button>
        </el-radio-group>
        <div class="search-box">
          <el-input
            v-model="searchInput"
            placeholder="搜索反馈内容或联系方式"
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

      <el-table v-loading="loading" :data="items" stripe class="feedback-table">
        <el-table-column label="状态" width="100">
          <template #default="{ row }">
            <el-tag :type="statusTag[row.status as FeedbackStatus]">
              {{ statusText[row.status as FeedbackStatus] }}
            </el-tag>
          </template>
        </el-table-column>
        <el-table-column label="反馈内容" min-width="280">
          <template #default="{ row }">
            <div class="content-preview">{{ row.content }}</div>
            <div v-if="row.contact" class="contact">联系方式：{{ row.contact }}</div>
          </template>
        </el-table-column>
        <el-table-column label="提交时间" width="180">
          <template #default="{ row }">{{ formatTime(row.createdAt) }}</template>
        </el-table-column>
        <el-table-column label="处理人" width="120">
          <template #default="{ row }">{{ row.handledBy || '—' }}</template>
        </el-table-column>
        <el-table-column label="操作" width="190" fixed="right">
          <template #default="{ row }">
            <el-button link type="primary" @click="openDetail(row)">
              {{ row.status === 'unread' ? '查看并处理' : '查看详情' }}
            </el-button>
            <el-button
              v-if="row.status === 'processing'"
              link
              type="danger"
              :loading="deletingId === row.id"
              :disabled="Boolean(deletingId)"
              @click="remove(row)"
            >
              删除
            </el-button>
          </template>
        </el-table-column>
      </el-table>

      <el-pagination
        v-model:current-page="page"
        v-model:page-size="pageSize"
        :total="total"
        :page-sizes="[10, 20, 50, 100]"
        layout="total, sizes, prev, pager, next"
        class="pagination"
        @current-change="load"
        @size-change="changePageSize"
      />
    </el-card>

    <el-dialog v-model="detailVisible" title="反馈详情与处理" width="680px">
      <div v-loading="detailLoading" class="detail-body">
        <template v-if="current">
          <div class="detail-meta">
            <el-tag :type="statusTag[current.status]">{{ statusText[current.status] }}</el-tag>
            <span>提交时间：{{ formatTime(current.createdAt) }}</span>
            <span v-if="current.userId">用户编号：{{ current.userId }}</span>
          </div>
          <div class="detail-section">
            <div class="detail-label">反馈内容</div>
            <div class="detail-content">{{ current.content }}</div>
          </div>
          <div class="detail-section">
            <div class="detail-label">联系方式</div>
            <div class="detail-content">{{ current.contact || '未填写' }}</div>
          </div>
          <el-divider />
          <el-form label-width="110px">
            <el-form-item label="处理工作人员" required>
              <el-input v-model="handlingForm.handledBy" :disabled="!canHandle || handling" maxlength="50" placeholder="请输入工作人员姓名" />
            </el-form-item>
            <el-form-item label="处理备注" required>
              <el-input
                v-model="handlingForm.handlingNote"
                type="textarea"
                :rows="4"
                :disabled="!canHandle || handling"
                maxlength="500"
                show-word-limit
                placeholder="请输入处理过程、结果等备注信息"
              />
            </el-form-item>
          </el-form>
          <el-descriptions v-if="current.handledAt" :column="1" border class="handled-record">
            <el-descriptions-item label="处理时间">{{ formatTime(current.handledAt) }}</el-descriptions-item>
            <el-descriptions-item label="处理人">{{ current.handledBy }}</el-descriptions-item>
            <el-descriptions-item label="处理备注">{{ current.handlingNote }}</el-descriptions-item>
          </el-descriptions>
        </template>
      </div>
      <template #footer>
        <el-button @click="detailVisible = false">关闭</el-button>
        <el-button v-if="canHandle" type="primary" :loading="handling" @click="complete">标记为已处理</el-button>
      </template>
    </el-dialog>
  </div>
</template>

<style scoped>
.page-title {
  display: flex;
  align-items: baseline;
  gap: 12px;
  font-weight: 600;
}

.page-sub {
  color: var(--el-text-color-secondary);
  font-size: 13px;
  font-weight: 400;
}

.toolbar,
.search-box {
  display: flex;
  align-items: center;
  gap: 12px;
}

.toolbar {
  flex-wrap: wrap;
  margin-bottom: 16px;
}

.search-box {
  margin-left: auto;
  width: min(360px, 100%);
}

.load-error {
  margin-bottom: 16px;
}

.content-preview {
  display: -webkit-box;
  overflow: hidden;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
  white-space: pre-wrap;
}

.contact {
  margin-top: 4px;
  color: var(--el-text-color-secondary);
  font-size: 12px;
}

.pagination {
  margin-top: 18px;
  justify-content: flex-end;
}

.detail-body {
  min-height: 180px;
}

.detail-meta,
.detail-section {
  margin-bottom: 16px;
}

.detail-meta {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 14px;
  color: var(--el-text-color-secondary);
  font-size: 13px;
}

.detail-label {
  margin-bottom: 6px;
  color: var(--el-text-color-secondary);
  font-size: 13px;
}

.detail-content {
  padding: 12px;
  border-radius: 6px;
  background: var(--el-fill-color-light);
  line-height: 1.7;
  white-space: pre-wrap;
  overflow-wrap: anywhere;
}

.handled-record {
  margin-top: 18px;
}
</style>
