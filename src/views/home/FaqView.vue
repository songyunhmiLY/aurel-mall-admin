<script setup lang="ts">
import { onMounted, reactive, ref } from 'vue'
import { ElMessage, ElMessageBox } from 'element-plus'

import {
  deleteFaq,
  fetchFaqs,
  setFaqVisible,
  type AdminFaq,
} from '@/api/home'
import { apiErrorMessage } from '@/api/http'
import { formatShanghaiTime } from '@/utils/datetime'
import FaqFormDialog from './FaqFormDialog.vue'

const pageSize = 20
const loading = ref(false)
const loadError = ref('')
const actionError = ref('')
const rows = ref<AdminFaq[]>([])
const total = ref(0)
const page = ref(1)
const filters = reactive({ visible: '' as '' | 'true' | 'false' })
const editorOpen = ref(false)
const editingId = ref<string | null>(null)
const savingVisibleId = ref<string | null>(null)

onMounted(() => {
  void load()
})

async function load(): Promise<void> {
  loading.value = true
  loadError.value = ''
  try {
    const result = await fetchFaqs({
      visible: filters.visible === '' ? undefined : filters.visible === 'true',
      page: page.value,
      pageSize,
    })
    rows.value = result.items
    total.value = result.total
    page.value = result.page
  } catch (error) {
    rows.value = []
    total.value = 0
    loadError.value = apiErrorMessage(error, '读取常见问题失败')
  } finally {
    loading.value = false
  }
}

function search(): void {
  page.value = 1
  void load()
}

function resetFilters(): void {
  filters.visible = ''
  page.value = 1
  void load()
}

function onPage(next: number): void {
  page.value = next
  void load()
}

function openCreate(): void {
  editingId.value = null
  editorOpen.value = true
}

function openEdit(row: AdminFaq): void {
  editingId.value = row.id
  editorOpen.value = true
}

async function onToggleVisible(row: AdminFaq, next: boolean): Promise<void> {
  if (savingVisibleId.value || row.visible === next) return
  savingVisibleId.value = row.id
  actionError.value = ''
  try {
    const saved = await setFaqVisible(row.id, next)
    row.visible = saved.visible
    row.updatedAt = saved.updatedAt
    ElMessage.success(next ? '已上架，小程序联系客服页将显示' : '已下架，记录仍保留')
    if (filters.visible !== '' && filters.visible !== String(next)) void load()
  } catch (error) {
    actionError.value = apiErrorMessage(error, '修改显示状态失败')
  } finally {
    savingVisibleId.value = null
  }
}

async function onDelete(row: AdminFaq): Promise<void> {
  if (savingVisibleId.value) return
  try {
    await ElMessageBox.confirm(`确认删除「${row.question}」？删除后不可恢复。`, '删除常见问题', {
      type: 'warning',
      confirmButtonText: '删除',
      cancelButtonText: '取消',
    })
  } catch {
    return
  }
  savingVisibleId.value = row.id
  actionError.value = ''
  try {
    await deleteFaq(row.id)
    ElMessage.success('已删除')
    void load()
  } catch (error) {
    actionError.value = apiErrorMessage(error, '删除失败')
  } finally {
    savingVisibleId.value = null
  }
}

function onSaved(_faq: AdminFaq, created: boolean): void {
  actionError.value = ''
  ElMessage.success(created ? '已新建常见问题' : '已保存内容')
  if (created) page.value = 1
  void load()
}
</script>

<template>
  <section v-loading="loading" class="ops-page">
    <header>
      <h1>常见问题</h1>
    </header>
    <p class="ops-hint">
      配置小程序「联系客服」页的常见问题。用开关控制是否展示，关掉后该条从页面整条消失，记录仍保留。列表按排序从小到大，相同再按编号。
    </p>
    <el-alert v-if="loadError" type="error" :title="loadError" show-icon :closable="false" />
    <el-alert v-if="actionError" type="error" :title="actionError" show-icon :closable="false" />

    <div class="ops-toolbar">
      <el-select v-model="filters.visible" placeholder="全部状态" clearable class="ops-filter">
        <el-option label="显示中" value="true" />
        <el-option label="已隐藏" value="false" />
      </el-select>
      <el-button type="primary" @click="search">查询</el-button>
      <el-button @click="resetFilters">重置</el-button>
      <el-button class="create" @click="openCreate">新建常见问题</el-button>
    </div>

    <el-table :data="rows" empty-text="没有常见问题">
      <el-table-column prop="id" label="编号" min-width="110" />
      <el-table-column prop="question" label="问题" min-width="240" show-overflow-tooltip />
      <el-table-column prop="answer" label="答案" min-width="300" show-overflow-tooltip />
      <el-table-column prop="sortOrder" label="排序" width="90" />
      <el-table-column label="显示" width="100">
        <template #default="{ row }: { row: AdminFaq }">
          <el-switch
            :model-value="row.visible"
            :loading="savingVisibleId === row.id"
            @update:model-value="onToggleVisible(row, $event)"
          />
        </template>
      </el-table-column>
      <el-table-column label="更新时间" min-width="170">
        <template #default="{ row }: { row: AdminFaq }">
          {{ formatShanghaiTime(row.updatedAt) }}
        </template>
      </el-table-column>
      <el-table-column label="操作" width="140" fixed="right">
        <template #default="{ row }: { row: AdminFaq }">
          <el-button link type="primary" @click="openEdit(row)">编辑</el-button>
          <el-button link type="danger" @click="onDelete(row)">删除</el-button>
        </template>
      </el-table-column>
    </el-table>

    <el-pagination
      v-if="total > 0"
      layout="total, prev, pager, next"
      :total="total"
      :page-size="pageSize"
      :current-page="page"
      @current-change="onPage"
    />

    <FaqFormDialog v-model="editorOpen" :faq-id="editingId" @saved="onSaved" />
  </section>
</template>

<style scoped>
.create {
  margin-left: auto;
}

@media (max-width: 720px) {
  .create {
    margin-left: 0;
  }
}
</style>
