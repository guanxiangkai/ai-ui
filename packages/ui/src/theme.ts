import { inject, type InjectionKey, type ShallowRef, computed } from "vue";
export const overlayKey: InjectionKey<Readonly<ShallowRef<HTMLElement | null>>> =
  Symbol("platform-overlay");
/** 获取当前主题的浮层挂载节点，未设置主题时使用文档主体。 */
export function usePlatformOverlayTarget() {
  const target = inject(overlayKey, null);
  return computed(() => target?.value ?? "body");
}
