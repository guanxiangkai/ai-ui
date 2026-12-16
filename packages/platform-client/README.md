# @guanxiangkai/platform-client

智能体定义、会话、调用审计和语音记录的查询支持在第二个参数传入 AbortSignal。查询条件和传输选项分开传递。取消读取不会撤销已经提交的写入或执行。

```ts
import type { AgentClient } from "@guanxiangkai/platform-client";

export function listSessions(client: AgentClient, signal: AbortSignal) {
  return client.sessions({ page: 1, size: 20 }, { signal });
}
```

hasPlatformPermission 接受精确权限、单独的全局星号和按冒号分段的通配符。system:role:* 匹配 system:role:edit。system:role 和 system:* 均不匹配该三段操作。迁移时请逐项检查原有短前缀授权，并按实际操作分配权限。

## 附加权限策略

PlatformPermissionPolicy 是接收单个操作编码的同步函数。先检查平台授权，再调用策略。返回 true 保留授权，返回 false 或抛错均拒绝。策略只接收操作编码，可通过闭包读取当前业务约束。无策略时沿用平台判断，管理员也受显式策略限制。

```ts
import {
  PlatformHttpClient,
  type PlatformPermissionContext,
  type PlatformPermissionPolicy,
} from "@guanxiangkai/platform-client";

const readOnly: PlatformPermissionPolicy = (permission) => permission.endsWith(":read");

function createReportClient(getPermissionContext: () => PlatformPermissionContext | null) {
  const http = new PlatformHttpClient({
    baseUrl: "/api",
    getPermissionContext,
    permissionPolicy: readOnly,
  });
  return () => http.request("/reports", { requiredPermission: "reports:read" });
}
```

只有显式声明 requiredPermission 的请求启用客户端权限检查。没有授权上下文、权限不足或请求期间 contextKey 变化时抛出 PERMISSION_DENIED。为同权限用户或租户提供不同的 contextKey。请求转换、重试和响应处理都可能再次检查，策略应无副作用。发出后丢弃结果不会撤销写操作，必要时先向服务端核对。业务接口必须独立鉴权。
