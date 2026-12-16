import { ElSelect, ElDropdown } from "element-plus";
import { defineComponent, h, type Component } from "vue";
import { usePlatformOverlayTarget } from "./theme.js";

/** 在共享边界转发原始事件、属性及插槽，让下拉浮层复用当前主题节点。 */
function withOverlayTarget(component: Component) {
  return defineComponent({
    inheritAttrs: false,
    setup(_props, { attrs, slots }) {
      const target = usePlatformOverlayTarget();
      return () => h(component, { ...attrs, appendTo: target.value }, slots);
    },
  });
}
export const PlatformSelect = withOverlayTarget(ElSelect);
export const PlatformDropdown = withOverlayTarget(ElDropdown);
