<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { ElMessage } from 'element-plus'

import OrgTreeChart, { type OrgTreeNode } from '@/components/OrgTreeChart.vue'
import { apiErrorMessage } from '@/api/http'
import {
  fetchMarketSubtree,
  fetchMarketTree,
  type MarketMember,
  type MarketSubtreeItem,
  type MarketTree,
} from '@/api/markets'
import {
  fetchMovePreview,
  fetchSeatPreview,
  lookupTreeUser,
  moveTree,
  seatTree,
  type TreeLookup,
  type TreeMovePreview,
  type TreeSeatPreview,
} from '@/api/tree-ops'
import { formatShanghaiTime } from '@/utils/datetime'

const route = useRoute()
const router = useRouter()

const userId = ref('')
const userQuery = ref('')
const loading = ref(false)
const loadError = ref('')
const tree = ref<MarketTree | null>(null)

/** 树形结构展示层数。 */
const treeDepth = ref(6)
const subtree = ref<MarketSubtreeItem[] | null>(null)
const subtreeError = ref('')

/** 操作弹窗状态。 */
type OpMode = 'move' | 'seat'
const opDialogVisible = ref(false)
const opMode = ref<OpMode>('move')
const opTargetQuery = ref('')
const opTarget = ref<TreeLookup | null>(null)
const opTargetLoading = ref(false)
const opPreview = ref<TreeMovePreview | TreeSeatPreview | null>(null)
const opPreviewLoading = ref(false)
const opPreviewError = ref('')
const opSubmitting = ref(false)

watch(
  () => queryText(route.query.userId),
  (id) => {
    userId.value = id
    if (/^\d+$/.test(id)) void load(id)
  },
  { immediate: true },
)

function queryText(value: unknown): string {
  if (typeof value === 'string') return value.trim()
  if (Array.isArray(value) && typeof value[0] === 'string') return value[0].trim()
  return ''
}

async function resolveQuery(raw: string): Promise<string | null> {
  const text = raw.trim()
  if (/^\d+$/.test(text)) return text
  try {
    const found = await lookupTreeUser(text)
    return found?.userId ?? null
  } catch (error) {
    loadError.value = apiErrorMessage(error, '查询会员失败')
    return null
  }
}

async function search(): Promise<void> {
  const text = userQuery.value.trim()
  if (text === '') {
    loadError.value = '请输入用户 ID 或邀请码'
    tree.value = null
    return
  }
  const id = await resolveQuery(text)
  if (!id) {
    loadError.value = loadError.value || '没有找到这个会员'
    tree.value = null
    return
  }
  if (id === queryText(route.query.userId)) {
    void load(id)
    return
  }
  void router.replace({ query: { userId: id } })
}

function openUser(id: string): void {
  if (!/^\d+$/.test(id) || id === queryText(route.query.userId)) return
  void router.replace({ query: { userId: id } })
}

async function load(id: string): Promise<void> {
  loading.value = true
  loadError.value = ''
  tree.value = null
  subtree.value = null
  subtreeError.value = ''
  try {
    tree.value = await fetchMarketTree(id)
  } catch (error) {
    loadError.value = apiErrorMessage(error, '读取市场关系失败')
    loading.value = false
    return
  }
  loading.value = false
  await loadSubtree(id)
}

async function loadSubtree(id: string): Promise<void> {
  const levels = treeDepth.value
  if (!Number.isInteger(levels) || levels < 1 || levels > 20) {
    subtreeError.value = '层数必须是 1 到 20 的整数'
    return
  }
  subtreeError.value = ''
  try {
    const result = await fetchMarketSubtree(id, levels)
    subtree.value = result.seated ? result.items : []
  } catch (error) {
    subtree.value = null
    subtreeError.value = apiErrorMessage(error, '读取市场子树失败')
  }
}

function reloadSubtree(): void {
  const id = tree.value?.userId
  if (id) void loadSubtree(id)
}

/** 以查询用户为根的市场树（点击节点换根重查）。 */
const marketTree = computed<OrgTreeNode | null>(() => {
  if (!subtree.value || subtree.value.length === 0) return null
  const byParent = new Map<string, MarketSubtreeItem[]>()
  for (const item of subtree.value) {
    if (item.depth === 0) continue
    const key = item.parentUserId ?? ''
    const list = byParent.get(key) ?? []
    list.push(item)
    byParent.set(key, list)
  }
  const nodeOf = (item: MarketSubtreeItem): OrgTreeNode => ({
    key: item.userId,
    userId: item.userId,
    nickname: item.nickname,
    tags: item.member ? [{ text: '会员', type: 'success' }] : [],
    lines: [`槽位 ${item.slot ?? '—'} · 下级 ${item.childCount}/3`],
    children: [],
  })
  const rootItem = subtree.value.find((item) => item.depth === 0)
  if (!rootItem) return null
  const root = nodeOf(rootItem)
  const attach = (node: OrgTreeNode): void => {
    const list = (byParent.get(node.userId) ?? []).slice().sort((a, b) => (a.slot ?? 0) - (b.slot ?? 0))
    for (const item of list) {
      if (item.userId === node.userId) continue
      const child = nodeOf(item)
      node.children.push(child)
      attach(child)
    }
  }
  attach(root)
  return root
})

function onSelectTree(node: OrgTreeNode): void {
  openUser(node.userId)
}

function depthText(depth: number | null): string {
  return depth == null ? '—' : String(depth)
}

// ------------------------------------------------------------------
// 操作弹窗
// ------------------------------------------------------------------

function openOp(mode: OpMode): void {
  opMode.value = mode
  opTargetQuery.value = ''
  opTarget.value = null
  opPreview.value = null
  opPreviewError.value = ''
  opDialogVisible.value = true
}

const opTitle = computed(() => {
  if (opMode.value === 'move') return '移动市场'
  return '手动入座'
})

const opIntro = computed(() => {
  const who = tree.value
    ? `${tree.value.userId}${tree.value.parent ? '' : '（根）'}`
    : ''
  if (opMode.value === 'move') {
    return `把 ${who} 及其整棵子树移动到新的上级市场名下。移动后子树内部结构不变，历史奖励不受影响。目标节点满 3 个下级时，可先用本功能把挡位置的子树移走腾出空位。`
  }
  return `把尚未入座的会员 ${who} 手动入座到指定的上级市场名下（免报单入座，会员标记与邀请码会同时写入）。`
})

const movePreviewView = computed(() =>
  opPreview.value && opMode.value !== 'seat' ? (opPreview.value as TreeMovePreview) : null,
)

const seatPreviewView = computed(() =>
  opPreview.value && opMode.value === 'seat' ? (opPreview.value as TreeSeatPreview) : null,
)

const canConfirm = computed(() => {
  const preview = opPreview.value
  return Boolean(opTarget.value && preview && preview.ok && !opSubmitting.value)
})

watch(opTargetQuery, () => {
  opTarget.value = null
  opPreview.value = null
  opPreviewError.value = ''
})

async function searchTarget(): Promise<void> {
  const text = opTargetQuery.value.trim()
  if (text === '') return
  opTargetLoading.value = true
  try {
    opTarget.value = await lookupTreeUser(text)
    if (!opTarget.value) {
      opPreviewError.value = '没有找到这个会员'
    }
  } catch (error) {
    opPreviewError.value = apiErrorMessage(error, '查询目标失败')
  } finally {
    opTargetLoading.value = false
  }
}

watch(opTarget, (target) => {
  opPreview.value = null
  opPreviewError.value = ''
  if (target) void runPreview()
})

async function runPreview(): Promise<void> {
  const who = tree.value?.userId
  const target = opTarget.value
  if (!who || !target) return
  opPreviewLoading.value = true
  opPreviewError.value = ''
  try {
    if (opMode.value === 'seat') {
      opPreview.value = await fetchSeatPreview(who, target.userId)
    } else {
      opPreview.value = await fetchMovePreview(who, target.userId)
    }
  } catch (error) {
    opPreviewError.value = apiErrorMessage(error, '预检失败')
  } finally {
    opPreviewLoading.value = false
  }
}

function gateText(preview: TreeMovePreview | TreeSeatPreview): string {
  const gate = preview.gate
  if (!gate.open) return '当前没有待发放的职位分红期，时点检查通过。'
  const period = `待发放分红期：业绩月 ${gate.performanceMonth ?? '—'}，发放日 ${gate.payoutDate ?? '—'}`
  if (gate.blocked) return `${period}。${gate.reason ?? '该操作会影响本期分红，暂不能执行。'}`
  return `${period}。受影响市场没有待结算业绩和职位持有者，不影响本期分红。`
}

function pathText(preview: TreeMovePreview): string {
  if (preview.maxNewPathLength <= 0) return '—'
  return `${preview.maxNewPathLength} / 2048`
}

async function submitOp(): Promise<void> {
  const who = tree.value?.userId
  const target = opTarget.value
  if (!who || !target || !opPreview.value) return
  opSubmitting.value = true
  try {
    if (opMode.value === 'seat') {
      const result = await seatTree(who, target.userId)
      ElMessage.success(`已入座，占用槽位 ${result.slot}`)
    } else {
      const result = await moveTree(who, target.userId, 'move')
      ElMessage.success(`已移动，共 ${result.movedCount} 人，占用槽位 ${result.slot}`)
    }
    opDialogVisible.value = false
    await load(who)
  } catch (error) {
    ElMessage.error(apiErrorMessage(error, '操作失败'))
  } finally {
    opSubmitting.value = false
  }
}
</script>

<template>
  <section class="ops-page">
    <header>
      <h1>市场关系</h1>
    </header>
    <p class="ops-hint">
      查看会员在市场树上的席位、市场上级，以及最多 3 个直接市场和每个市场里的会员。点上级或会员可以继续查看。
      已入座的会员可以移动整棵子树（移动后每个人仍能在树上找到邀请者；目标满 3 个下级时，可先把挡位置的子树移走腾出空位）；未入座的会员可以手动入座到其邀请者市场范围内的节点。
    </p>
    <el-alert v-if="loadError" type="error" :title="loadError" show-icon :closable="false" />

    <div class="ops-toolbar">
      <el-input
        v-model="userQuery"
        placeholder="用户 ID 或邀请码"
        clearable
        class="ops-filter"
        @keyup.enter="search"
      />
      <el-button type="primary" @click="search">查询</el-button>
    </div>

    <div v-loading="loading">
      <template v-if="tree">
        <el-descriptions :column="2" border>
          <el-descriptions-item label="用户 ID">{{ tree.userId }}</el-descriptions-item>
          <el-descriptions-item label="席位">
            {{ tree.seated ? '已入座' : '未入座' }}
          </el-descriptions-item>
          <el-descriptions-item label="市场上级">
            <el-button v-if="tree.parent" link type="primary" @click="openUser(tree.parent.userId)">
              {{ tree.parent.nickname || tree.parent.userId }}（{{ tree.parent.userId }}）
            </el-button>
            <span v-else>无（根）</span>
          </el-descriptions-item>
          <el-descriptions-item label="层级">{{ depthText(tree.depth) }}</el-descriptions-item>
          <el-descriptions-item label="入座时间">
            {{ formatShanghaiTime(tree.placedAt) }}
          </el-descriptions-item>
          <el-descriptions-item label="操作">
            <template v-if="tree.seated">
              <el-button
                v-if="tree.parent"
                type="primary"
                plain
                size="small"
                @click="openOp('move')"
              >
                移动市场
              </el-button>
              <span v-if="!tree.parent" class="ops-meta">根市场不能移动</span>
            </template>
            <el-button v-else type="primary" plain size="small" @click="openOp('seat')">
              手动入座
            </el-button>
          </el-descriptions-item>
        </el-descriptions>

        <h2>树形结构</h2>
        <div class="ops-toolbar">
          <span>层数</span>
          <el-input-number v-model="treeDepth" :min="1" :max="20" :step="1" :precision="0" />
          <el-button @click="reloadSubtree">刷新树形</el-button>
        </div>
        <el-alert
          v-if="subtreeError"
          type="error"
          :title="subtreeError"
          show-icon
          :closable="false"
        />
        <p v-if="tree.seated && marketTree" class="ops-hint">
          以查询用户为根，展开 {{ treeDepth }} 层市场树。点击任意节点可换成以他为根重新查询（即可对他执行移动等操作）。
        </p>
        <div v-if="tree.seated && marketTree" class="ops-tree">
          <OrgTreeChart :node="marketTree" @select="onSelectTree" />
        </div>
        <p v-else-if="tree.seated && !subtreeError" class="ops-hint">没有下级市场，树形结构为空。</p>

        <h2>直接市场</h2>
        <p v-if="!tree.seated" class="ops-hint">尚未入座，没有直接市场。可用「手动入座」指定上级落座。</p>
        <p v-else-if="tree.markets.length === 0" class="ops-hint">没有直接市场。</p>
        <div v-else class="ops-grid">
          <section v-for="(market, index) in tree.markets" :key="market.userId" class="ops-card">
            <h2>市场 {{ index + 1 }}</h2>
            <p>
              <el-button link type="primary" @click="openUser(market.userId)">
                {{ market.nickname || market.userId }}（{{ market.userId }}）
              </el-button>
            </p>
            <p class="ops-meta">
              {{ market.memberCount }} 人 · 入座 {{ formatShanghaiTime(market.placedAt) }}
            </p>
            <el-table :data="market.members" empty-text="这个市场里没有会员">
              <el-table-column prop="userId" label="用户 ID" min-width="100" />
              <el-table-column label="昵称" min-width="120">
                <template #default="{ row }: { row: MarketMember }">
                  {{ row.nickname || '—' }}
                </template>
              </el-table-column>
              <el-table-column prop="depth" label="层级" width="70" />
              <el-table-column label="操作" width="70">
                <template #default="{ row }: { row: MarketMember }">
                  <el-button link type="primary" @click="openUser(row.userId)">查看</el-button>
                </template>
              </el-table-column>
            </el-table>
          </section>
        </div>
      </template>
    </div>

    <el-dialog v-model="opDialogVisible" :title="opTitle" width="640px">
      <p class="ops-hint">{{ opIntro }}</p>

      <el-form label-width="120px">
        <el-form-item label="目标上级">
          <div class="op-target-row">
            <el-input
              v-model="opTargetQuery"
              placeholder="用户 ID 或邀请码"
              clearable
              @keyup.enter="searchTarget"
            />
            <el-button :loading="opTargetLoading" @click="searchTarget">查找</el-button>
          </div>
          <p v-if="opTarget" class="ops-meta">
            {{ opTarget.nickname || '会员' }}（{{ opTarget.userId }}）·
            {{ opTarget.seated ? `已入座，下级 ${opTarget.childCount}/3` : '未入座，不能作为上级' }}
          </p>
        </el-form-item>
      </el-form>

      <div v-loading="opPreviewLoading">
        <el-alert
          v-if="opPreviewError"
          type="error"
          :title="opPreviewError"
          show-icon
          :closable="false"
        />
        <template v-if="opPreview">
          <el-alert
            v-if="opPreview.blockers.length > 0"
            type="error"
            show-icon
            :closable="false"
          >
            <p v-for="message in opPreview.blockers" :key="message" class="op-blocker">
              {{ message }}
            </p>
          </el-alert>
          <el-descriptions v-else :column="1" border class="op-preview">
            <el-descriptions-item v-if="movePreviewView" label="操作对象">
              {{ movePreviewView.source?.nickname || '会员' }}（{{ movePreviewView.source?.userId }}）· 层级
              {{ movePreviewView.source?.depth }}
            </el-descriptions-item>
            <el-descriptions-item v-if="seatPreviewView?.user" label="操作对象">
              {{ seatPreviewView.user.nickname || '会员' }}（{{ seatPreviewView.user.userId }}）·
              {{ seatPreviewView.user.seated ? '已入座' : '未入座' }}
            </el-descriptions-item>
            <el-descriptions-item v-if="opPreview.target" label="目标上级">
              {{ opPreview.target.nickname || '会员' }}（{{ opPreview.target.userId }}）· 已占用
              {{ opPreview.target.childCount }}/3
            </el-descriptions-item>
            <el-descriptions-item v-if="movePreviewView" label="子树规模">
              {{ movePreviewView.subtreeSize }} 人将随操作对象一起移动，子树内部结构不变
            </el-descriptions-item>
            <el-descriptions-item v-if="movePreviewView" label="路径长度">
              移动后最长路径 {{ pathText(movePreviewView) }}
            </el-descriptions-item>
            <el-descriptions-item label="分红时点检查">
              <span :class="opPreview.gate.blocked ? 'op-gate-blocked' : 'op-gate-ok'">
                {{ gateText(opPreview) }}
              </span>
            </el-descriptions-item>
          </el-descriptions>
        </template>
      </div>

      <template #footer>
        <el-button @click="opDialogVisible = false">取消</el-button>
        <el-button type="primary" :disabled="!canConfirm" :loading="opSubmitting" @click="submitOp">
          确认执行
        </el-button>
      </template>
    </el-dialog>
  </section>
</template>

<style scoped>
.op-target-row {
  display: flex;
  gap: 8px;
  width: 100%;
}

.op-target-row .el-input {
  max-width: 320px;
}

.op-blocker {
  margin: 2px 0;
}

.op-preview {
  margin-top: 8px;
}

.op-gate-ok {
  color: var(--el-color-success);
}

.op-gate-blocked {
  color: var(--el-color-danger);
}
</style>
