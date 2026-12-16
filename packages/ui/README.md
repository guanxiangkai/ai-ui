# @guanxiangkai/ui

按页面选择入口，共享 Vue、Element Plus 和应用提供的客户端。应用负责加载所用的 Element Plus 样式，并注册页面使用的 v-loading 指令。

| 入口       | 用途                             | 样式           |
| ---------- | -------------------------------- | -------------- |
| /base      | 登录、主题、水印、异常和查询状态 | /base.css      |
| /system    | 组织、权限、消息、审计等系统页面 | /system.css    |
| /agent     | 智能体管理与调用审计             | /agent.css     |
| /scheduler | 调度任务和执行记录               | /scheduler.css |
| 包根       | 全量导出                         | /style.css     |

## 在登录页使用局部主题

```vue
<script setup lang="ts">
import { PlatformTheme, PlatformLogin, type PlatformLoginCredentials } from "@guanxiangkai/ui/base";
import "@guanxiangkai/ui/base.css";

defineProps<{ pending: boolean }>();
const emit = defineEmits<{ login: [credentials: PlatformLoginCredentials] }>();
</script>

<template>
  <PlatformTheme primary="#1459b2" density="comfortable" scheme="light">
    <PlatformLogin :loading="pending" @submit="emit('login', $event)" />
  </PlatformTheme>
</template>
```

每个 PlatformTheme 在文档主体中维护独立浮层节点。内置对话框、抽屉和封装的下拉组件使用当前主题节点。需要自行传送的浮层可在主题的子组件中调用 usePlatformOverlayTarget()。density 可选 compact 或 comfortable，scheme 可选 light 或 dark。主色需在所选背景上验证文字对比度。

## 数据和身份切换

PlatformAgent 与 PlatformScheduler 接收 client、permissions、superAdmin 及可选的 contextKey。应用复用客户端时，登录身份或租户变化应同时改变 contextKey，例如使用应用维护的会话序号。请勿传入令牌。切换时会清空查询结果、关闭详情并终止过期的读取。已发送的写操作仍需核对服务端结果。

PlatformQueryState 依次处理无权访问、加载、失败和空数据。正常数据放默认插槽，失败处理 retry 事件，开启 resettable 后用 reset 重置过滤条件。

## 只读模式和身份切换

将平台客户端、路由守卫使用的同一附加限制函数作为 permissionPolicy 传给智能体、调度和系统管理页面。策略可读取响应式状态。例如只读模式下保留列表与详情，通过平台授权后再限制其余操作。

```ts
import { ref } from "vue";
import type { PlatformPermissionPolicy } from "@guanxiangkai/platform-client";

const readOnly = ref(false);
const permissionPolicy: PlatformPermissionPolicy = (code) =>
  !readOnly.value || code.endsWith(":list") || code.endsWith(":query");
```

应用负责把当前账户的权限和管理员标志传给页面。身份或租户切换时同步更新 contextKey。管理表单在权限变化时关闭，异步校验和确认操作在提交前核对身份。系统管理页中的列表由产品路由负责控制访问，切换租户时应同步更新页面的 Vue key 以重建列表。页面判断不能取代接口权限检查。
