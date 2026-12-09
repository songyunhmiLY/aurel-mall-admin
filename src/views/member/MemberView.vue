<script setup lang="ts">
import { onMounted, reactive, ref } from 'vue'
import { useRoute } from 'vue-router'

import { ElMessage, ElMessageBox } from 'element-plus'

import { apiErrorMessage } from '@/api/http'
import { deleteBlankUser } from '@/api/member-create'
import {
  fetchMembers,
  formatFen,
  identityLabel,
  identityTagType,
  memberStatusLabel,
  type MemberSummary,
} from '@/api/members'
import { routeQueryText } from '@/router/query'
import CreateUserDialog from './CreateUserDialog.vue'
import MemberDetailDrawer from './MemberDetailDrawer.vue'

const pageSize = 20
const loading = ref(false)
const loadError = ref('')
const members = ref<MemberSummary[]>([])
const total = ref(0)
const page = ref(1)
const createOpen = ref(false)
const filters = reactive({
  id: '',
  nickname: '',
  phone: '',
  pointsOnly: false,
})
/** 积分 ≥ 1000 时对应的分值（1000 积分 = 100000 分）。 */
const POINTS_FILTER_FEN = 100000
const detailOpen = ref(false)
const detailId = ref<string | null>(null)
const route = useRoute()

onMounted(() => {
  const id = routeQueryText(route.query.id)
  if (/^\d+$/.test(id)) filters.id = id
  void load()
})

async function load(): Promise<void> {
  loading.value = true
  loadError.value = ''
  try {
    const result = await fetchMembers({
      id: filters.id.trim() || undefined,
      nickname: filters.nickname.trim() || undefined,
      phone: filters.phone.trim() || undefined,
      minPointsFen: filters.pointsOnly ? POINTS_FILTER_FEN : undefined,
      page: page.value,
      pageSize,
    })
    members.value = result.items
    total.value = result.total
    page.value = result.page
  } catch (error) {
    loadError.value = apiErrorMessage(error, '读取会员失败')
  } finally {
    loading.value = false
  }
}

function search(): void {
  page.value = 1
  void load()
}

function resetFilters(): void {
  filters.id = ''
  filters.nickname = ''
  filters.phone = ''
  filters.pointsOnly = false
  page.value = 1
  void load()
}

function onPage(next: number): void {
  page.value = next
  void load()
}

function openDetail(row: MemberSummary): void {
  detailId.value = row.id
  detailOpen.value = true
}

/** 删除空白用户：仅限后台创建、无订单/下级/余额等业务数据的用户，服务端逐项校验。 */
async function removeBlank(row: MemberSummary): Promise<void> {
  try {
    await ElMessageBox.confirm(
      `确定删除用户「${row.nickname || row.id}」（ID ${row.id}）？删除后不可恢复。` +
        '仅能删除后台创建的空白用户，且该用户必须没有任何订单、下级、钱包余额、奖励记录等业务数据。' +
        '市场树前两层（根账户的直接与二级市场用户）受保护，不可删除。',
      '删除空白用户',
      { confirmButtonText: '删除', cancelButtonText: '取消', type: 'warning' },
    )
  } catch {
    return
  }
  try {
    await deleteBlankUser(row.id)
    ElMessage.success('已删除')
    await load()
  } catch (error) {
    loadError.value = apiErrorMessage(error, '删除失败')
  }
}

function statusTag(status: string): 'success' | 'danger' | 'info' {
  if (status === 'active') return 'success'
  if (status === 'disabled') return 'danger'
  return 'info'
}
</script>

<template>
  <section v-loading="loading" class="page">
    <header class="page__header">
      <h1>会员</h1>
    </header>
    <el-alert v-if="loadError" type="error" :title="loadError" show-icon :closable="false" />

    <div class="toolbar">
      <el-input
        v-model="filters.id"
        placeholder="用户 ID"
        clearable
        class="filter"
        @keyup.enter="search"
      />
      <el-input
        v-model="filters.nickname"
        placeholder="昵称"
        clearable
        class="filter"
        @keyup.enter="search"
      />
      <el-input
        v-model="filters.phone"
        placeholder="手机号"
        clearable
        class="filter"
        @keyup.enter="search"
      />
      <el-checkbox v-model="filters.pointsOnly" @change="search">仅看积分 ≥ 1000</el-checkbox>
      <el-button type="primary" @click="search">查询</el-button>
      <el-button @click="resetFilters">重置</el-button>
      <el-button type="success" plain @click="createOpen = true">创建用户</el-button>
    </div>

    <el-table :data="members" empty-text="没有会员">
      <el-table-column prop="id" label="用户 ID" min-width="100" />
      <el-table-column label="昵称" min-width="140">
        <template #default="{ row }">
          <div class="person">
            <el-image v-if="row.avatarUrl" class="avatar" :src="row.avatarUrl" fit="cover" />
            <span>{{ row.nickname || '—' }}</span>
          </div>
        </template>
      </el-table-column>
      <el-table-column label="手机号" min-width="130">
        <template #default="{ row }">{{ row.phone || '—' }}</template>
      </el-table-column>
      <el-table-column label="邀请码" width="110">
        <template #default="{ row }">
          <span v-if="row.inviteCode" class="invite-code">{{ row.inviteCode }}</span>
          <span v-else>—</span>
        </template>
      </el-table-column>
      <el-table-column label="累计实付" min-width="120" align="right">
        <template #default="{ row }">
          {{ formatFen(row.startupPaidFen + row.mallPaidFen) }}
        </template>
      </el-table-column>
      <el-table-column label="创业 实付/总额" min-width="150" align="right">
        <template #default="{ row }">
          {{ formatFen(row.startupPaidFen) }} / {{ formatFen(row.startupPayableFen) }}
        </template>
      </el-table-column>
      <el-table-column label="商城 实付/总额" min-width="150" align="right">
        <template #default="{ row }">
          {{ formatFen(row.mallPaidFen) }} / {{ formatFen(row.mallPayableFen) }}
        </template>
      </el-table-column>
      <el-table-column label="账户 提现/积分/消费" min-width="190" align="right">
        <template #default="{ row }">
          <span class="wallet-cell">
            {{ formatFen(row.withdrawableBalanceFen) }} /
            {{ formatFen(row.pointsBalanceFen) }} /
            {{ formatFen(row.consumptionBalanceFen) }}
          </span>
        </template>
      </el-table-column>
      <el-table-column label="累计提现" min-width="110" align="right">
        <template #default="{ row }">{{ formatFen(row.totalWithdrawnFen) }}</template>
      </el-table-column>
      <el-table-column label="邀请人数" width="90" align="right">
        <template #default="{ row }">{{ row.inviteeCount }}</template>
      </el-table-column>
      <el-table-column label="身份" min-width="150">
        <template #default="{ row }">
          <el-tag
            v-for="identity in row.identities"
            :key="identity"
            size="small"
            effect="plain"
            :type="identityTagType(identity)"
            class="identity-tag"
          >
            {{ identityLabel(identity) }}
          </el-tag>
        </template>
      </el-table-column>
      <el-table-column label="实名" width="90">
        <template #default="{ row }">{{ row.kycVerified ? '已核验' : '未提交' }}</template>
      </el-table-column>
      <el-table-column label="状态" width="100">
        <template #default="{ row }">
          <el-tag size="small" effect="plain" :type="statusTag(row.status)">
            {{ memberStatusLabel(row.status) }}
          </el-tag>
        </template>
      </el-table-column>
      <el-table-column label="操作" width="130" fixed="right">
        <template #default="{ row }">
          <el-button link type="primary" @click="openDetail(row)">详情</el-button>
          <el-button v-if="row.blankUser" link type="danger" @click="removeBlank(row)">删除</el-button>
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

    <MemberDetailDrawer v-model="detailOpen" :member-id="detailId" @changed="load" />
    <CreateUserDialog v-model="createOpen" @created="load" />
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

.page__header h1 {
  font-size: 20px;
  font-weight: 600;
}

.hint {
  color: var(--aurel-muted);
}

.toolbar {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  align-items: center;
}

.filter {
  width: 180px;
}

.person {
  display: flex;
  gap: 8px;
  align-items: center;
}

.identity-tag {
  margin-right: 4px;
}

.wallet-cell {
  white-space: nowrap;
}

.invite-code {
  font-family: 'SFMono-Regular', Consolas, Menlo, monospace;
  letter-spacing: 0.04em;
}

.avatar {
  flex: 0 0 28px;
  width: 28px;
  height: 28px;
  border-radius: 50%;
}
</style>
