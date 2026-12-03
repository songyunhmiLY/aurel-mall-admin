<script setup lang="ts">
import { onMounted, ref } from 'vue'
import { ElMessage } from 'element-plus'

import { apiErrorMessage } from '@/api/http'
import { fetchMallOpen, saveMallOpen } from '@/api/mall-open'

const loading = ref(true)
const saving = ref(false)
const loadError = ref('')
const actionError = ref('')
const enabled = ref(false)
const updatedAt = ref<string | null>(null)

onMounted(() => {
  void load()
})

async function load(): Promise<void> {
  loading.value = true
  loadError.value = ''
  try {
    const setting = await fetchMallOpen()
    enabled.value = setting.enabled
    updatedAt.value = setting.updatedAt
    actionError.value = ''
  } catch (error) {
    loadError.value = apiErrorMessage(error, '读取商城设置失败')
  } finally {
    loading.value = false
  }
}

async function save(): Promise<void> {
  if (saving.value || loading.value) return
  saving.value = true
  actionError.value = ''
  try {
    const setting = await saveMallOpen(enabled.value)
    enabled.value = setting.enabled
    updatedAt.value = setting.updatedAt
    ElMessage.success(setting.enabled ? '已开启：普通会员可购买会员商城' : '已关闭：仅会员可购买商城')
  } catch (error) {
    actionError.value = apiErrorMessage(error, '保存失败')
  } finally {
    saving.value = false
  }
}
</script>

<template>
  <section v-loading="loading" class="ops-page">
    <header class="page-head">
      <h1>商城</h1>
    </header>
    <p class="ops-hint">
      控制会员商城产品的购买资格。影响范围见下方说明，改动立即生效。
    </p>
    <el-alert v-if="loadError" type="error" :title="loadError" show-icon :closable="false" />
    <el-alert v-if="actionError" type="error" :title="actionError" show-icon :closable="false" />

    <div class="ops-card">
      <div class="switch-row">
        <el-switch v-model="enabled" :disabled="loading || saving" class="switch-row__control" />
        <div>
          <h2>允许普通会员购买会员商城</h2>
          <p class="ops-meta">
            {{
              updatedAt
                ? `最近修改 ${new Date(updatedAt).toLocaleString('zh-CN', { hour12: false })}`
                : '从未修改过（保持默认关闭）'
            }}
          </p>
        </div>
      </div>
      <p class="ops-hint">
        <strong>关闭（默认）</strong>：只有会员（已入座联创）能下单会员商城产品，普通会员下单会被拒绝。
      </p>
      <p class="ops-hint">
        <strong>开启</strong>：普通会员也能下单会员商城产品。开启后要注意的影响：
      </p>
      <ul class="impact-list">
        <li>
          奖励照常发放：商城订单的 15 层销售奖/见点奖按<strong>邀请树</strong>发放，普通会员注册时已在邀请树中，其上级照常拿奖励，与会员身份无关。
        </li>
        <li>
          分红池变大：职位分红各档池金额 = 当月<strong>全平台商城 PV</strong> × 档位比例，普通会员的商城订单会计入 PV、推高各池金额；但职位资格只看创业专区业绩，普通会员不会因此获得职位资格。
        </li>
        <li>
          联创分红、工作室补贴、运营团队分红：这三项都按订单专区计提，普通会员的商城订单同样参与计提，受益人是其对应的联创/工作室/运营团队上级。
        </li>
        <li>
          红包福利池不受影响：默认红包规则按创业专区销售额计提，商城订单不计提；红包领取对象仍限定为会员。
        </li>
        <li>
          公排/报单不受影响：只有创业专区订单参与公排，普通会员购买商城不会触发报单和入座。
        </li>
        <li>
          支付方式：普通会员账户一般没有余额，订单将全额走微信支付；有消费金/可提现余额时同样按先消费金、再可提现、剩余微信的顺序抵扣。
        </li>
        <li>
          退款与统计：退款规则与统计口径和会员订单完全一致，会员页「商城 实付/应付」等统计会包含普通会员的订单。
        </li>
      </ul>
      <div class="actions">
        <el-button type="primary" :loading="saving" :disabled="loading" @click="save">
          保存
        </el-button>
        <el-button :disabled="loading || saving" @click="load">重新读取</el-button>
      </div>
    </div>
  </section>
</template>

<style scoped>
.switch-row {
  display: flex;
  align-items: flex-start;
  gap: 12px;
  margin-bottom: 8px;
}

.switch-row__control {
  margin-top: 4px;
  flex-shrink: 0;
}

.impact-list {
  margin: 4px 0 0;
  padding-left: 20px;
  display: flex;
  flex-direction: column;
  gap: 6px;
  color: var(--aurel-muted, #606266);
  font-size: 13px;
}

.actions {
  margin-top: 16px;
  display: flex;
  gap: 8px;
}
</style>
