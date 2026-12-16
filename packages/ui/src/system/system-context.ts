import { watch, onScopeDispose, type Ref } from "vue";
import type { SystemViewProps } from "./system-types.js";
import { hasPlatformPermission } from "@guanxiangkai/platform-client";

export function hasSystemPermission(props: SystemViewProps, permission: string): boolean {
  return hasPlatformPermission(
    props.permissions ?? [],
    permission,
    props.superAdmin,
    props.permissionPolicy,
  );
}

export function systemErrorMessage(error: unknown, fallback: string): string {
  if (error instanceof Error && error.message.trim().length > 0) return error.message;
  return fallback;
}

/** 关闭已失去操作权限的表单，终止旧身份的详情查询。 */
export function watchSystemAccess(
  props: SystemViewProps,
  grants: readonly Readonly<Ref<boolean>>[],
  close: () => void,
) {
  let generation = 0;
  onScopeDispose(() => {
    generation++;
  });
  watch(
    [
      () => props.client,
      () => props.contextKey,
      () => props.superAdmin,
      () => JSON.stringify([...(props.permissions ?? [])].sort()),
      ...grants,
    ],
    () => {
      generation++;
      close();
    },
  );
  // 异步校验和二次确认后，即使新身份拥有同样权限，也不能提交旧操作。
  return () => generation;
}
