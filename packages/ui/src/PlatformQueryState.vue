<script setup lang="ts">
import { ElButton } from "element-plus";

defineProps<{
  /** 当前查询是否仍在进行。 */
  loading: boolean;
  /** 最近一次查询失败的提示。 */
  error?: string;
  /** 当前身份没有查看权限。 */
  forbidden?: boolean;
  /** 成功且没有匹配记录。 */
  empty?: boolean;
  /** 允许用户清空过滤条件。 */
  resettable?: boolean;
  /** 空列表提示。 */
  emptyText?: string;
}>();
defineEmits<{
  /** 使用当前条件重试。 */
  retry: [];
  /** 清除筛选条件并重新查询。 */
  reset: [];
}>();
</script>
<template>
  <div v-if="forbidden" class="platform-query-state" role="status">
    <strong>暂无查看权限</strong><span>当前账号没有可用的分类。</span>
  </div>
  <div v-else-if="loading" class="platform-query-state" role="status" aria-busy="true">
    <span>正在加载…</span>
    <span v-for="n in 3" :key="n" aria-hidden="true" class="platform-query-state__line" />
  </div>
  <div v-else-if="error" class="platform-query-state" role="alert">
    <strong>加载失败</strong><span>{{ error }}</span>
    <ElButton @click="$emit('retry')">重新加载</ElButton>
  </div>
  <div v-else-if="empty" class="platform-query-state" role="status">
    <strong>{{ emptyText || "没有匹配的记录" }}</strong>
    <slot name="empty-actions">
      <ElButton v-if="resettable" @click="$emit('reset')">清空筛选</ElButton>
    </slot>
  </div>
  <slot v-else />
</template>
<style scoped>
.platform-query-state {
  display: grid;
  justify-items: center;
  gap: var(--platform-space-3);
  padding: var(--platform-space-8) var(--platform-space-4);
  color: var(--platform-color-text-muted);
  background: var(--platform-color-surface);
  border: 1px solid var(--platform-color-border);
  border-radius: var(--platform-radius-md);
  overflow-wrap: anywhere;
}
.platform-query-state strong {
  color: var(--platform-color-text);
  font-weight: 600;
}
.platform-query-state__line {
  width: 100%;
  height: 12px;
  border-radius: var(--platform-radius-sm);
  background: linear-gradient(
    100deg,
    var(--platform-color-surface-muted),
    var(--platform-color-primary-soft),
    var(--platform-color-surface-muted)
  );
}
.platform-query-state__line:last-child {
  width: 65%;
  justify-self: start;
}
</style>
