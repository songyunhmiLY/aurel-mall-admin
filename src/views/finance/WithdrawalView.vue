<script setup lang="ts">
import { onMounted, reactive, ref } from 'vue'
import { useRoute } from 'vue-router'
import { ElMessage, ElMessageBox } from 'element-plus'

import {
  createWalletAdjustment,
  fetchWalletAdjustments,
  type WalletAdjustmentRow,
} from '@/api/member-wallets'
import { apiErrorMessage } from '@/api/http'
import { decimalFenText, formatDecimalFen, parseYuanToFen } from '@/api/money'
import {
  fetchWithdrawals,
  type AdminWithdrawal,
  type WithdrawalQuery,
} from '@/api/withdrawals'
import { routeQueryText } from '@/router/query'
import { csvTimestamp, downloadCsv } from '@/utils/csv'
import { formatShanghaiTime } from '@/utils/datetime'
import WithdrawalDetailDrawer from './WithdrawalDetailDrawer.vue'
import {
  settlementOutcomeLabel,
  withdrawalStatusLabel,
  withdrawalStatusOptions,
  withdrawalStatusTag,
} from './withdrawal-labels'

const pageSize = 20
const exportPageSize = 200
const activeTab = ref<'withdrawals' | 'adjustments'>('withdrawals')
const loading = ref(false)
const exporting = ref(false)
const loadError = ref('')
const withdrawals = ref<AdminWithdrawal[]>([])
const total = ref(0)
const page = ref(1)
const filters = reactive({
  status: '' as '' | NonNullable<WithdrawalQuery['status']>,
  userId: '',
})
const range = ref<[string, string] | null>(null)
const detailOpen = ref(false)
const detailId = ref<string | null>(null)
const route = useRoute()

onMounted(() => {
  const status = routeQueryText(route.query.status)
  const userId = routeQueryText(route.query.userId)
  if (status === 'pending' || status === 'rejected' || status === 'paid') filters.status = status
  if (/^\d+$/.test(userId)) {
    filters.userId = userId
    adjustmentQuery.userId = userId
  }
  void load()
  void loadAdjustments()
})

async function load(): Promise<void> {
  loading.value = true
  loadError.value = ''
  try {
    const result = await fetchWithdrawals({
      status: filters.status || undefined,
      userId: filters.userId.trim() || undefined,
      from: range.value?.[0] || undefined,
      to: range.value?.[1] || undefined,
      page: page.value,
      pageSize,
    })
    withdrawals.value = result.items
    total.value = result.total
    page.value = result.page
  } catch (error) {
    loadError.value = apiErrorMessage(error, '读取提现申请失败')
  } finally {
    loading.value = false
  }
}

function search(): void {
  page.value = 1
  void load()
}

function resetFilters(): void {
  filters.status = ''
  filters.userId = ''
  range.value = null
  page.value = 1
  void load()
}

function onPage(next: number): void {
  page.value = next
  void load()
}

function openDetail(row: AdminWithdrawal): void {
  detailId.value = row.id
  detailOpen.value = true
}

/** 按当前筛选把提现申请分页拉尽后拼 CSV 导出。 */
async function onExport(): Promise<void> {
  if (exporting.value) return
  exporting.value = true
  try {
    const rows: AdminWithdrawal[] = []
    for (let current = 1; ; current += 1) {
      const result = await fetchWithdrawals({
        status: filters.status || undefined,
        userId: filters.userId.trim() || undefined,
        from: range.value?.[0] || undefined,
        to: range.value?.[1] || undefined,
        page: current,
        pageSize: exportPageSize,
      })
      rows.push(...result.items)
      if (rows.length >= result.total || result.items.length === 0) break
    }
    if (!rows.length) {
      ElMessage.info('当前筛选没有可导出的提现申请')
      return
    }
    downloadCsv(`提现申请_${csvTimestamp()}.csv`, WITHDRAWAL_CSV_HEADER, rows.map(csvRow))
    ElMessage.success(`已导出 ${rows.length} 条提现申请`)
  } catch (error) {
    ElMessage.error(apiErrorMessage(error, '提现导出失败'))
  } finally {
    exporting.value = false
  }
}

const WITHDRAWAL_CSV_HEADER = [
  '申请ID',
  '用户ID',
  '状态',
  '申请金额(元)',
  '开户名',
  '开户银行',
  '银行卡号',
  '开户支行',
  '申请时间',
  '打款金额(元)',
  '处理结果',
  '处理时间',
  '处理人ID',
]

function csvRow(row: AdminWithdrawal): string[] {
  return [
    row.id,
    row.userId,
    withdrawalStatusLabel(row.status),
    formatDecimalFen(row.amountFen),
    row.accountName,
    row.bankName,
    row.accountNo,
    row.branchName,
    formatShanghaiTime(row.appliedAt),
    row.settlement?.payoutFen ? formatDecimalFen(row.settlement.payoutFen) : '',
    row.settlement ? settlementOutcomeLabel(row.settlement.outcome) : '',
    row.settlement ? formatShanghaiTime(row.settlement.settledAt) : '',
    row.settlement?.adminId ?? '',
  ]
}

/* ── 调账（划转记录）────────────────────────────────────────────── */

const adjusting = ref(false)
const adjustForm = reactive({
  userId: '',
  walletType: 'points' as 'points' | 'consumption',
  direction: 'credit' as 'credit' | 'debit',
  amountYuan: '',
  remark: '',
  cashDirection: 'none' as 'none' | 'inflow' | 'outflow',
  cashAmountYuan: '',
})
const adjustRecords = ref<WalletAdjustmentRow[]>([])
const adjustTotal = ref(0)
const adjustPage = ref(1)
const adjustLoading = ref(false)
const adjustQuery = reactive({ userId: '', walletType: '' as '' | 'points' | 'consumption' })

const WALLET_LABELS: Record<string, string> = { points: '积分账户', consumption: '消费账户' }
const CASH_LABELS: Record<string, string> = {
  none: '不涉及',
  inflow: '收到用户线下现金',
  outflow: '向用户线下转出现金',
}

function walletLabel(type: string): string {
  return WALLET_LABELS[type] ?? type
}

function cashLabel(row: WalletAdjustmentRow): string {
  if (row.cashDirection === 'none') return '不涉及'
  return `${CASH_LABELS[row.cashDirection]} ${formatDecimalFen(row.cashAmountFen)}`
}

function directionTag(direction: string): 'success' | 'danger' {
  return direction === 'credit' ? 'success' : 'danger'
}

function directionLabel(direction: string): string {
  return direction === 'credit' ? '加款' : '扣款'
}

async function loadAdjustments(): Promise<void> {
  adjustLoading.value = true
  try {
    const result = await fetchWalletAdjustments({
      userId: adjustQuery.userId.trim() || undefined,
      walletType: adjustQuery.walletType || undefined,
      page: adjustPage.value,
      pageSize,
    })
    adjustRecords.value = result.items
    adjustTotal.value = result.total
    adjustPage.value = result.page
  } catch (error) {
    loadError.value = apiErrorMessage(error, '读取划转记录失败')
  } finally {
    adjustLoading.value = false
  }
}

function searchAdjustments(): void {
  adjustPage.value = 1
  void loadAdjustments()
}

function resetAdjustFilters(): void {
  adjustQuery.userId = ''
  adjustQuery.walletType = ''
  adjustPage.value = 1
  void loadAdjustments()
}

function onAdjustPage(next: number): void {
  adjustPage.value = next
  void loadAdjustments()
}

async function submitAdjustment(): Promise<void> {
  const userId = adjustForm.userId.trim()
  if (!/^\d+$/.test(userId)) {
    ElMessage.warning('请填写数字用户 ID')
    return
  }
  const amountFen = parseYuanToFen(adjustForm.amountYuan)
  if (amountFen == null || amountFen <= 0) {
    ElMessage.warning('请填写正确的金额（元，最多两位小数）')
    return
  }
  const remark = adjustForm.remark.trim()
  if (!remark) {
    ElMessage.warning('请填写备注')
    return
  }
  let cashAmountFen: string | undefined
  if (adjustForm.cashDirection !== 'none') {
    if (adjustForm.cashAmountYuan.trim() === '') {
      cashAmountFen = String(amountFen)
    } else {
      const parsed = parseYuanToFen(adjustForm.cashAmountYuan)
      if (parsed == null || parsed <= 0) {
        ElMessage.warning('请填写正确的现金金额（元，最多两位小数）')
        return
      }
      cashAmountFen = String(parsed)
    }
  }
  const summary =
    `对用户 ${userId} 的${walletLabel(adjustForm.walletType)}执行${directionLabel(adjustForm.direction)} ` +
    `${formatDecimalFen(String(amountFen))} 元` +
    (adjustForm.cashDirection === 'none'
      ? '，不涉及现金。'
      : `；同时按${CASH_LABELS[adjustForm.cashDirection]} ${formatDecimalFen(String(cashAmountFen))} 元记现金流水。`) +
    `备注：${remark}`
  try {
    await ElMessageBox.confirm(summary, '确认调账', {
      confirmButtonText: '确认',
      cancelButtonText: '取消',
      type: 'warning',
    })
  } catch {
    return
  }
  adjusting.value = true
  try {
    await createWalletAdjustment({
      userId,
      walletType: adjustForm.walletType,
      direction: adjustForm.direction,
      amountFen: String(amountFen),
      remark,
      cashDirection: adjustForm.cashDirection,
      cashAmountFen,
    })
    ElMessage.success('调账已完成')
    adjustForm.amountYuan = ''
    adjustForm.remark = ''
    adjustForm.cashAmountYuan = ''
    adjustPage.value = 1
    await loadAdjustments()
  } catch (error) {
    ElMessage.error(apiErrorMessage(error, '调账失败'))
  } finally {
    adjusting.value = false
  }
}
</script>

<template>
  <section class="page">
    <header class="page__header">
      <h1>提现&调账</h1>
    </header>
    <el-alert v-if="loadError" type="error" :title="loadError" show-icon :closable="false" />

    <el-tabs v-model="activeTab">
      <el-tab-pane label="提现审核" name="withdrawals">
        <p class="hint">
          可按状态和用户 ID
          筛选。驳回会解冻申请金额。确认已打款表示财务已经按申请金额完成线下转账，系统不会自动打款。平台不收取提现手续费，账上按申请金额全额记支出；银行若另行扣费，由银行向用户收取。重复处理会提示「提现申请已处理」。「导出
          CSV」按当前筛选条件下载全部命中申请，可直接作为线下打款清单。
        </p>
        <div class="toolbar">
          <el-select v-model="filters.status" placeholder="全部状态" clearable class="filter">
            <el-option
              v-for="item in withdrawalStatusOptions"
              :key="item.value"
              :label="item.label"
              :value="item.value"
            />
          </el-select>
          <el-input
            v-model="filters.userId"
            placeholder="用户 ID"
            clearable
            class="filter filter--id"
            @keyup.enter="search"
          />
          <el-date-picker
            v-model="range"
            type="daterange"
            value-format="YYYY-MM-DD"
            range-separator="至"
            start-placeholder="申请开始日"
            end-placeholder="申请结束日"
            class="range"
          />
          <el-button type="primary" @click="search">查询</el-button>
          <el-button @click="resetFilters">重置</el-button>
          <el-button :loading="exporting" @click="onExport">导出 CSV</el-button>
        </div>

        <div v-loading="loading" class="table">
          <el-table :data="withdrawals" empty-text="没有提现申请">
            <el-table-column prop="id" label="申请 ID" min-width="110" />
            <el-table-column prop="userId" label="用户 ID" min-width="110" />
            <el-table-column label="状态" width="100">
              <template #default="{ row }">
                <el-tag size="small" effect="plain" :type="withdrawalStatusTag(row.status)">
                  {{ withdrawalStatusLabel(row.status) }}
                </el-tag>
              </template>
            </el-table-column>
            <el-table-column label="申请金额" min-width="120">
              <template #default="{ row }">{{ decimalFenText(row.amountFen) }}</template>
            </el-table-column>
            <el-table-column label="开户名" min-width="120">
              <template #default="{ row }">{{ row.accountName || '—' }}</template>
            </el-table-column>
            <el-table-column label="开户银行" min-width="140">
              <template #default="{ row }">{{ row.bankName || '—' }}</template>
            </el-table-column>
            <el-table-column label="申请时间" min-width="170">
              <template #default="{ row }">{{ formatShanghaiTime(row.appliedAt) }}</template>
            </el-table-column>
            <el-table-column label="操作" width="90" fixed="right">
              <template #default="{ row }">
                <el-button link type="primary" @click="openDetail(row)">详情</el-button>
              </template>
            </el-table-column>
          </el-table>
        </div>

        <el-pagination
          v-if="total > 0"
          layout="total, prev, pager, next"
          :total="total"
          :page-size="pageSize"
          :current-page="page"
          @current-change="onPage"
        />
      </el-tab-pane>

      <el-tab-pane label="划转记录" name="adjustments">
        <p class="hint">
          对指定用户的积分或消费账户加款或扣款，每笔都必须填写备注（计入记录与审计）。
          若调账对应系统外的线下现金收付（收到用户现金或向用户转出现金），请选择现金联动，
          系统会按关联单号（调账单号）同步在「财务对账 → 现金流水」里记一条流入/流出，保证现金账完整对平。
          可提现账户不走调账，请使用提现审核流程。扣款不能超过可用余额。
        </p>

        <div class="adjust-card">
          <h2 class="adjust-card__title">发起调账</h2>
          <div class="adjust-form">
            <el-input v-model="adjustForm.userId" placeholder="用户 ID" class="filter filter--id" />
            <el-select v-model="adjustForm.walletType" class="filter">
              <el-option label="积分账户" value="points" />
              <el-option label="消费账户" value="consumption" />
            </el-select>
            <el-select v-model="adjustForm.direction" class="filter">
              <el-option label="加款" value="credit" />
              <el-option label="扣款" value="debit" />
            </el-select>
            <el-input
              v-model="adjustForm.amountYuan"
              placeholder="金额（元）"
              class="filter filter--id"
            />
            <el-select v-model="adjustForm.cashDirection" class="filter filter--wide">
              <el-option label="不涉及现金" value="none" />
              <el-option label="收到该用户线下现金" value="inflow" />
              <el-option label="向该用户线下转出现金" value="outflow" />
            </el-select>
            <el-input
              v-if="adjustForm.cashDirection !== 'none'"
              v-model="adjustForm.cashAmountYuan"
              placeholder="现金金额（元，默认同调账金额）"
              class="filter filter--wide"
            />
            <el-input
              v-model="adjustForm.remark"
              placeholder="备注（必填，如：收到线下转账补录）"
              class="adjust-form__remark"
              maxlength="200"
              show-word-limit
            />
            <el-button type="primary" :loading="adjusting" @click="submitAdjustment">
              提交调账
            </el-button>
          </div>
        </div>

        <div class="toolbar">
          <el-input
            v-model="adjustQuery.userId"
            placeholder="用户 ID"
            clearable
            class="filter filter--id"
            @keyup.enter="searchAdjustments"
          />
          <el-select
            v-model="adjustQuery.walletType"
            placeholder="全部账户"
            clearable
            class="filter"
          >
            <el-option label="积分账户" value="points" />
            <el-option label="消费账户" value="consumption" />
          </el-select>
          <el-button type="primary" @click="searchAdjustments">查询</el-button>
          <el-button @click="resetAdjustFilters">重置</el-button>
        </div>

        <div v-loading="adjustLoading" class="table">
          <el-table :data="adjustRecords" empty-text="没有划转记录">
            <el-table-column prop="id" label="调账单号" min-width="100" />
            <el-table-column prop="userId" label="用户 ID" min-width="100" />
            <el-table-column label="昵称" min-width="130">
              <template #default="{ row }">{{ row.userNickname || '—' }}</template>
            </el-table-column>
            <el-table-column label="账户" width="100">
              <template #default="{ row }">{{ walletLabel(row.walletType) }}</template>
            </el-table-column>
            <el-table-column label="方向" width="80">
              <template #default="{ row }">
                <el-tag size="small" effect="plain" :type="directionTag(row.direction)">
                  {{ directionLabel(row.direction) }}
                </el-tag>
              </template>
            </el-table-column>
            <el-table-column label="金额" min-width="110">
              <template #default="{ row }">{{ decimalFenText(row.amountFen) }}</template>
            </el-table-column>
            <el-table-column label="备注" min-width="200" show-overflow-tooltip>
              <template #default="{ row }">{{ row.remark }}</template>
            </el-table-column>
            <el-table-column label="现金联动" min-width="170">
              <template #default="{ row }">{{ cashLabel(row) }}</template>
            </el-table-column>
            <el-table-column label="操作人" width="100">
              <template #default="{ row }">{{ row.operatorName }}</template>
            </el-table-column>
            <el-table-column label="操作时间" min-width="170">
              <template #default="{ row }">{{ formatShanghaiTime(row.createdAt) }}</template>
            </el-table-column>
          </el-table>
        </div>

        <el-pagination
          v-if="adjustTotal > 0"
          layout="total, prev, pager, next"
          :total="adjustTotal"
          :page-size="pageSize"
          :current-page="adjustPage"
          @current-change="onAdjustPage"
        />
      </el-tab-pane>
    </el-tabs>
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
  width: 140px;
}

.filter--id {
  width: 180px;
}

.filter--wide {
  width: 260px;
}

.range {
  width: 240px;
}

.table {
  min-height: 160px;
}

.adjust-card {
  display: flex;
  flex-direction: column;
  gap: 12px;
  padding: 16px;
  border: 1px solid var(--aurel-line);
  border-radius: 10px;
  background: var(--aurel-surface);
}

.adjust-card__title {
  font-size: 15px;
  font-weight: 600;
}

.adjust-form {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  align-items: center;
}

.adjust-form__remark {
  width: 320px;
}
</style>
