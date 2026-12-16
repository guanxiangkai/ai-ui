# @guanxiangkai/vue-platform

把应用当前有效的会话交给 usePlatformAccess。权限、管理员身份和可见分类会随会话更新。

```ts
import { usePlatformAccess } from "@guanxiangkai/vue-platform";
import type { AuthSession } from "@guanxiangkai/platform-client";
import { ref } from "vue";

const activeSession = ref<AuthSession | null>(null);
const access = usePlatformAccess(activeSession);
const tabs = access.visible([{ permission: "agent:session:list", label: "会话记录" }]);
```

使用会话 Store 时，可传入读取函数，在 isAuthenticated 为假时返回 null。createPermissionGuard 逐级检查匹配的路由记录，各级独立使用 all 或 any。仅当完整链路没有权限要求时，public 标记允许匿名导航。超级管理员使用会话中的 superAdmin 标志。界面权限不能代替服务端鉴权。

## 为路由和页面注入相同限制

将同一个 PlatformPermissionPolicy 传给 createPermissionGuard 的 permissionPolicy 和 usePlatformAccess 的第二个参数。策略逐项应用，先判断单项权限，再按各级路由的 all 或 any 组合。策略读取的响应式业务状态发生变化时，已绑定的入口自动更新。路由守卫只在导航时执行。

```ts
import { createPermissionGuard, usePlatformAccess } from "@guanxiangkai/vue-platform";
import type { AuthSession, PlatformPermissionPolicy } from "@guanxiangkai/platform-client";
import { ref } from "vue";

const active = ref<AuthSession | null>(null);
const readOnly = ref(false);
const policy: PlatformPermissionPolicy = (permission) =>
  !readOnly.value || permission.endsWith(":read");
const access = usePlatformAccess(active, policy);
const guard = createPermissionGuard({
  getSession: () => active.value,
  permissionPolicy: policy,
  onUnauthenticated: () => false,
  onForbidden: () => false,
});
```
