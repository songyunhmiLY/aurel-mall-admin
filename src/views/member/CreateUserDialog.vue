<script setup lang="ts">
import { computed, reactive, ref, watch } from 'vue'
import { ElMessage } from 'element-plus'

import { createBlankUser } from '@/api/member-create'
import { fetchMarketTree, type MarketTree } from '@/api/markets'
import { apiErrorMessage } from '@/api/http'
import { lookupTreeUser, type TreeLookup } from '@/api/tree-ops'

const props = defineProps<{ modelValue: boolean }>()
const emit = defineEmits<{ 'update:modelValue': [value: boolean]; created: [] }>()

const inviterQuery = ref('')
const inviter = ref<TreeLookup | null>(null)
const inviterSearching = ref(false)
const form = reactive({
  nickname: '',
  account: '',
  password: '123456',
  seatTargetUserId: '',
})
const seatOptions = ref<Array<{ userId: string; label: string }>>([])
const submitting = ref(false)

const seatDisabled = computed(() => !inviter.value || !inviter.value.seated)
const seatHint = computed(() => {
  if (!inviter.value) return '先查找邀请者'
  if (!inviter.value.seated) return '邀请者尚未入座，暂不能选择市场节点'
  return '留空则默认不占座'
})

watch(
  () => props.modelValue,
  (open) => {
    if (open) reset()
  },
)

function reset(): void {
  inviterQuery.value = ''
  inviter.value = null
  form.nickname = ''
  form.account = ''
  form.password = '123456'
  form.seatTargetUserId = ''
  seatOptions.value = []
}

async function searchInviter(): Promise<void> {
  const query = inviterQuery.value.trim()
  if (!query) {
    ElMessage.warning('请输入邀请者的用户 ID 或邀请码')
    return
  }
  inviterSearching.value = true
  try {
    inviter.value = await lookupTreeUser(query)
    if (!inviter.value) {
      ElMessage.error('没有找到该用户')
      return
    }
    await loadSeatOptions()
  } catch (error) {
    ElMessage.error(apiErrorMessage(error, '查找邀请者失败'))
  } finally {
    inviterSearching.value = false
  }
}

/** 目标节点 = 邀请者本人 + 其市场树内的所有节点。 */
async function loadSeatOptions(): Promise<void> {
  seatOptions.value = []
  form.seatTargetUserId = ''
  const current = inviter.value
  if (!current || !current.seated) return
  try {
    const tree: MarketTree = await fetchMarketTree(current.userId)
    const options: Array<{ userId: string; label: string }> = [
      { userId: current.userId, label: `${current.nickname}（${current.userId}）· 邀请者本人` },
    ]
    for (const branch of tree.markets) {
      options.push({
        userId: branch.userId,
        label: `${branch.nickname}（${branch.userId}）· 直属市场`,
      })
      for (const member of branch.members) {
        if (member.userId === branch.userId) continue
        options.push({
          userId: member.userId,
          label: `${member.nickname}（${member.userId}）· 层级 ${member.depth}`,
        })
      }
    }
    seatOptions.value = options
  } catch (error) {
    ElMessage.warning(apiErrorMessage(error, '读取邀请者市场树失败，不能选择入座节点'))
  }
}

async function submit(): Promise<void> {
  if (!inviter.value) {
    ElMessage.warning('请先查找邀请者')
    return
  }
  if (form.password.length < 6) {
    ElMessage.warning('密码至少 6 位')
    return
  }
  submitting.value = true
  try {
    const result = await createBlankUser({
      inviterId: inviter.value.userId,
      account: form.account.trim() || undefined,
      nickname: form.nickname.trim() || undefined,
      password: form.password,
      seatTargetUserId: form.seatTargetUserId || undefined,
    })
    const seatText = result.seat
      ? `，已免报单入座到「${result.seat.targetUserId}」第 ${result.seat.slot} 位`
      : '，未占座'
    ElMessage.success(`已创建用户 ${result.nickname}（${result.userId}），账号 ${result.account}${seatText}`)
    emit('created')
    emit('update:modelValue', false)
  } catch (error) {
    ElMessage.error(apiErrorMessage(error, '创建用户失败'))
  } finally {
    submitting.value = false
  }
}
</script>

<template>
  <el-dialog
    :model-value="modelValue"
    title="创建用户"
    width="520px"
    @update:model-value="emit('update:modelValue', $event)"
  >
    <el-form label-width="110px">
      <el-form-item label="邀请者" required>
        <div class="inviter-row">
          <el-input
            v-model="inviterQuery"
            placeholder="邀请者的用户 ID 或邀请码"
            class="inviter-input"
            @keyup.enter="searchInviter"
          />
          <el-button :loading="inviterSearching" @click="searchInviter">查找</el-button>
        </div>
        <div v-if="inviter" class="inviter-info">
          {{ inviter.nickname }}（{{ inviter.userId }}）
          <template v-if="inviter.inviteCode">· 邀请码 {{ inviter.inviteCode }}</template>
          · {{ inviter.seated ? `已入座（${inviter.childCount}/3）` : '未入座' }}
        </div>
      </el-form-item>
      <el-form-item label="昵称">
        <el-input
          v-model="form.nickname"
          maxlength="64"
          :placeholder="inviter ? `留空默认为「${inviter.nickname}占座」` : '留空默认为「邀请者昵称+占座」'"
        />
      </el-form-item>
      <el-form-item label="登录账号">
        <el-input v-model="form.account" maxlength="64" placeholder="留空自动生成（H5 登录用）" />
      </el-form-item>
      <el-form-item label="登录密码">
        <el-input v-model="form.password" maxlength="64" show-password />
      </el-form-item>
      <el-form-item label="市场节点">
        <el-select
          v-model="form.seatTargetUserId"
          class="seat-select"
          :disabled="seatDisabled"
          :loading="inviterSearching"
          placeholder="不占座（默认）"
          clearable
        >
          <el-option
            v-for="option in seatOptions"
            :key="option.userId"
            :value="option.userId"
            :label="option.label"
          />
        </el-select>
        <div class="seat-hint">{{ seatHint }}。选择节点后自动免报单入座，目标只能是邀请者本人或邀请者市场树中的节点。</div>
      </el-form-item>
    </el-form>
    <template #footer>
      <el-button @click="emit('update:modelValue', false)">取消</el-button>
      <el-button type="primary" :loading="submitting" @click="submit">创建</el-button>
    </template>
  </el-dialog>
</template>

<style scoped>
.inviter-row {
  display: flex;
  gap: 8px;
  width: 100%;
}

.inviter-input {
  flex: 1;
}

.inviter-info {
  width: 100%;
  margin-top: 4px;
  color: var(--aurel-muted);
}

.seat-select {
  width: 100%;
}

.seat-hint {
  width: 100%;
  margin-top: 4px;
  color: var(--aurel-muted);
}
</style>
