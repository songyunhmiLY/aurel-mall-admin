<script setup lang="ts">
import { computed, ref } from 'vue'

/**
 * 组织页（邀请关系 / 市场关系）通用的树形图：递归渲染节点卡片，
 * 父子之间用横纵总线连接，样式与演练页的 UserTreeChart 一致。
 * 点击节点由父页面决定行为（通常是换根重查）。
 */
export interface OrgTreeNode {
  key: string
  userId: string
  nickname: string
  /** 卡片上的标签（右上角小 tag）。 */
  tags: { text: string; type: 'success' | 'info' | 'warning' | 'danger' }[]
  /** 卡片第二行的补充信息。 */
  lines: string[]
  children: OrgTreeNode[]
}

const props = withDefaults(
  defineProps<{ node: OrgTreeNode; depth?: number; defaultCollapsed?: boolean }>(),
  { depth: 0, defaultCollapsed: false },
)

const emit = defineEmits<{ select: [node: OrgTreeNode] }>()

const collapsed = ref(props.defaultCollapsed && props.depth > 0 && props.node.children.length > 0)

const visibleChildren = computed(() => (collapsed.value ? [] : props.node.children))
</script>

<template>
  <div class="otc-node">
    <div class="otc-card" @click="emit('select', node)">
      <div class="otc-card__head">
        <span class="otc-card__id">#{{ node.userId }}</span>
        <span class="otc-card__nick" :title="node.nickname">{{ node.nickname || `#${node.userId}` }}</span>
        <el-tag
          v-for="tag in node.tags"
          :key="tag.text"
          size="small"
          effect="plain"
          :type="tag.type"
        >
          {{ tag.text }}
        </el-tag>
      </div>
      <div v-if="node.lines.length > 0" class="otc-card__lines">
        <span v-for="line in node.lines" :key="line">{{ line }}</span>
      </div>
    </div>

    <button
      v-if="node.children.length > 0"
      class="otc-toggle"
      type="button"
      :title="collapsed ? `展开 ${node.children.length} 个下级` : '收起下级'"
      @click.stop="collapsed = !collapsed"
    >
      {{ collapsed ? `+${node.children.length}` : '−' }}
    </button>

    <div v-if="node.children.length > 0" class="otc-children">
      <div v-for="child in visibleChildren" :key="child.key" class="otc-child">
        <OrgTreeChart
          :node="child"
          :depth="depth + 1"
          :default-collapsed="defaultCollapsed"
          @select="emit('select', $event)"
        />
      </div>
    </div>
  </div>
</template>

<style scoped>
/* ---------- 节点卡片 ---------- */

.otc-card {
  position: relative;
  z-index: 1;
  box-sizing: border-box;
  display: flex;
  flex-direction: column;
  gap: 3px;
  width: 180px;
  padding: 5px 9px;
  border: 1px solid var(--aurel-line);
  border-radius: 8px;
  background: var(--aurel-surface);
  cursor: pointer;
  transition:
    border-color 0.15s ease,
    box-shadow 0.15s ease;
}

.otc-card:hover {
  border-color: var(--el-color-primary);
  box-shadow: 0 2px 8px rgb(0 0 0 / 8%);
}

.otc-card__head {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 2px 6px;
}

.otc-card__id {
  color: var(--aurel-muted);
  font-size: 12px;
}

.otc-card__nick {
  max-width: 96px;
  overflow: hidden;
  font-weight: 600;
  font-size: 13px;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.otc-card__lines {
  display: flex;
  flex-wrap: wrap;
  gap: 0 7px;
  color: var(--aurel-muted);
  font-size: 10.5px;
  line-height: 1.4;
}

/* ---------- 折叠按钮 ---------- */

.otc-toggle {
  position: relative;
  z-index: 1;
  margin: 3px 0;
  padding: 0 7px;
  height: 18px;
  min-width: 22px;
  border: 1px solid var(--tc-line);
  border-radius: 9px;
  background: var(--aurel-surface);
  color: var(--aurel-muted);
  font-size: 11px;
  line-height: 16px;
  cursor: pointer;
}

.otc-toggle:hover {
  border-color: var(--el-color-primary);
  color: var(--el-color-primary);
}

/* ---------- 连线：父卡右侧竖干 + 纵向总线 + 子卡左侧竖线（从左往右生长） ---------- */

.otc-node {
  --tc-line: #c3cad8;

  display: inline-flex;
  align-items: center;
}

.otc-children {
  position: relative;
  display: flex;
  flex-direction: column;
  justify-content: center;
  padding-left: 18px;
}

.otc-children::before {
  content: '';
  position: absolute;
  top: 50%;
  left: 0;
  width: 18px;
  border-top: 1px solid var(--tc-line);
}

.otc-child {
  position: relative;
  padding-left: 18px;
}

.otc-child::before,
.otc-child::after {
  content: '';
  position: absolute;
  left: 0;
  border-left: 1px solid var(--tc-line);
}

.otc-child::before {
  top: 0;
  bottom: 50%;
}

.otc-child::after {
  top: 50%;
  bottom: 0;
}

.otc-child > .otc-node::before {
  content: '';
  position: absolute;
  top: 50%;
  left: 0;
  width: 18px;
  border-top: 1px solid var(--tc-line);
}

.otc-child:first-child::before {
  display: none;
}

.otc-child:last-child::after {
  display: none;
}
</style>
