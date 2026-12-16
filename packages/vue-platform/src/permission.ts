import { computed, toValue, type MaybeRefOrGetter } from "vue";
import {
  hasPlatformPermission,
  type AuthSession,
  type PlatformPermissionPolicy,
} from "@guanxiangkai/platform-client";
import type { NavigationGuard, RouteLocationNormalized, RouteLocationRaw } from "vue-router";

/** 多权限匹配策略。 */
export type PermissionMode = "all" | "any";

declare module "vue-router" {
  interface RouteMeta {
    /** 无需认证即可访问。 */
    public?: boolean;
    /** 访问路由所需的平台权限编码。 */
    permissions?: readonly string[];
    /** 多权限匹配策略，默认为 all。 */
    permissionMode?: PermissionMode;
  }
}

/**
 * 判断权限集合是否满足要求。
 *
 * @param grantedPermissions 当前用户拥有的权限。
 * @param requiredPermissions 目标操作要求的权限。
 * @param mode 要求全部满足或任一满足。
 * @param policy 产品附加限制。
 * @param superAdmin 当前用户是否为平台管理员。
 */
export function hasPermissions(
  grantedPermissions: readonly string[],
  requiredPermissions: readonly string[],
  mode: PermissionMode = "all",
  policy?: PlatformPermissionPolicy,
  superAdmin = false,
): boolean {
  if (requiredPermissions.length === 0) return true;
  const granted = (permission: string) =>
    hasPlatformPermission(grantedPermissions, permission, superAdmin, policy);
  return mode === "all"
    ? requiredPermissions.every((permission) => granted(permission))
    : requiredPermissions.some((permission) => granted(permission));
}

/** 根据当前会话创建响应式页面权限。会话、权限数组或管理员身份变化时，已绑定的按钮和分类重新求值。 */
export function usePlatformAccess(
  source: MaybeRefOrGetter<AuthSession | null>,
  permissionPolicy?: PlatformPermissionPolicy,
) {
  const session = computed(() => toValue(source));
  const permissions = computed(() => session.value?.permissions ?? []);
  const superAdmin = computed(() => session.value?.superAdmin === true);

  /** 判断单个操作是否可见。 */
  function can(permission: string): boolean {
    return hasPlatformPermission(permissions.value, permission, superAdmin.value, permissionPolicy);
  }
  /** 按原顺序保留有权访问的分类。 */
  function visible<T extends { permission: string }>(items: readonly T[]) {
    return computed(() => items.filter((item) => can(item.permission)));
  }
  return { permissions, superAdmin, can, visible };
}

/** 权限路由守卫参数。 */
export interface PermissionGuardOptions {
  /** 逐项追加产品限制，同样适用于平台管理员。 */
  permissionPolicy?: PlatformPermissionPolicy;
  /** 获取当前认证会话。 */
  getSession: () => AuthSession | null;
  /** 未登录时决定跳转地址或取消导航。 */
  onUnauthenticated: (to: RouteLocationNormalized) => RouteLocationRaw | false;
  /** 已登录但权限不足时决定跳转地址或取消导航。 */
  onForbidden: (to: RouteLocationNormalized) => RouteLocationRaw | false;
}

/**
 * 创建产品无关的 Vue Router 权限守卫。
 *
 * @param options 会话来源和由产品定义的失败导航策略。
 */
export function createPermissionGuard(options: PermissionGuardOptions): NavigationGuard {
  return (to) => {
    // Router 合并后的 meta 会让子级覆盖父级权限，按实际命中的记录逐级判断。
    const requirements = to.matched
      .map((record) => record.meta)
      .filter((meta) => meta.permissions?.length);
    if (!requirements.length && to.meta.permissions?.length) requirements.push(to.meta);
    if (to.meta.public === true && !requirements.length) return true;
    const session = options.getSession();
    if (session === null) return options.onUnauthenticated(to);
    return requirements.every(({ permissions = [], permissionMode }) =>
      hasPermissions(
        session.permissions,
        permissions,
        permissionMode,
        options.permissionPolicy,
        session.superAdmin,
      ),
    )
      ? true
      : options.onForbidden(to);
  };
}
