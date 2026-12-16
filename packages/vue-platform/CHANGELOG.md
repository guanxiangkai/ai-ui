# @guanxiangkai/vue-platform

## 0.3.0

### Minor Changes

- 路由与组合函数支持 PlatformPermissionPolicy 附加限制。切换用户或租户时按身份重建页面上下文。

### Patch Changes

- Updated dependencies [5606241]
- Updated dependencies
  - @guanxiangkai/platform-client@0.7.0

## 0.2.5

### Patch Changes

- aed9e7e: 构建配置要求 Vite+ 1.7，工具链配套升级到 Vitest 5.1、Node.js 26 LTS 和 pnpm 12。同步升级 Vue 与 SFC 编译器至 3.5.46。页面查询回调可将 AbortSignal 传给请求层，取消已失效的请求。
- Updated dependencies [aed9e7e]
  - @guanxiangkai/platform-client@0.6.0

## 0.2.4

### Patch Changes

- 9bd8dd5: 核验并升级满足依赖隔离期的 Vite+、Vue 及构建测试依赖；迁移 Rolldown 配置。新增仅依赖 Node 内置模块的制品签名与验签子路径，摘要改为有界分块读取，避免整块载入大型资源。

  将传递依赖 nanoid 的固定版本更新为 3.3.18，修复 GHSA-2v37-7h3g-55p8。

  将根工具链与纯 TypeScript 包升级至 TypeScript 7.0.2；Vue UI 包通过独立命名 catalog 保留 SFC 宏解析和声明生成所需的 TypeScript 6.0.3。

  库构建支持指定 TypeScript 配置；声明生成只读取发布源码，避免测试和构建配置中的跨包源码引用产生额外声明文件。

- 9bd8dd5: 修复替换会话时的到期时间规范化，并保证跨窗口会话传输在单个发送器和订阅内保持调用及接收顺序。

## 0.2.3

### Patch Changes

- Updated dependencies
  - @guanxiangkai/platform-client@0.5.0

## 0.2.2

### Patch Changes

- f993c04: 拆分 HTTP 单次请求构造与恢复流程，保留动态令牌重建和冲突校验；流式请求体不自动重放，异步身份提供器与转换钩子等待期间支持取消。注销接口支持固定访问令牌，防止会话切换后误用新身份。

  以会话代次隔离登录、刷新、替换和注销的异步结果，并统一系统管理页面查询的最新结果提交语义。修复过期请求覆盖新页面数据、旧刷新恢复已退出会话等并发问题。

  升级兼容的 Vite+、Vue 及配套工具，采用 unplugin-dts 的 Vue 声明生成和 publint 包入口检查；只输出 UI 源码声明，并将外部依赖及子路径保持外置。build-config 的 Vite+ peer 基线升级到 0.3。

- Updated dependencies [f993c04]
  - @guanxiangkai/platform-client@0.4.0

## 0.2.1

### Patch Changes

- Updated dependencies
  - @guanxiangkai/platform-client@0.3.0

## 0.2.0

### Minor Changes

- cb3c86d: 统一软件包的 Vite+ 构建配置；通过请求提交策略、传输适配接口与平台客户端工厂复用稳定契约，并新增仅最新请求生效的 Vue 异步控制器，避免快速切换查询时旧响应覆盖新页面状态。刷新令牌改为只通过 JSON 请求体传输，避免进入 URL、代理访问日志和浏览器历史；会话 Store 默认改为内存存储，浏览器持久化必须由产品显式选择。

  四个软件包统一使用 Apache-2.0 许可证并声明公开 GitHub Package；实际包可见性仍在发布后按 GitHub 权限设置复核。

### Patch Changes

- Updated dependencies [cb3c86d]
- Updated dependencies [cb3c86d]
- Updated dependencies [2b42bbe]
- Updated dependencies [cb3c86d]
- Updated dependencies [cb3c86d]
- Updated dependencies [cb3c86d]
- Updated dependencies [cb3c86d]
  - @guanxiangkai/platform-client@0.2.0
