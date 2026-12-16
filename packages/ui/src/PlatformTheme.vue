<script setup lang="ts">
import { ElConfigProvider } from "element-plus";
import { computed, provide, useTemplateRef, h, defineComponent, type Component } from "vue";
import { overlayKey } from "./theme.js";

const props = withDefaults(
  defineProps<{
    /** 品牌主色，使用可访问的 CSS 颜色值。 */
    primary?: string;
    /** 控件和布局密度。 */
    density?: "compact" | "comfortable";
    /** 当前界面的配色。 */
    scheme?: "light" | "dark";
  }>(),
  { density: "comfortable", scheme: "light" },
);
const styles = computed(() => (props.primary ? { "--platform-color-primary": props.primary } : {}));
const ThemeProvider = defineComponent({
  setup(_props, { slots }) {
    return () =>
      h(
        ElConfigProvider as Component,
        { size: props.density === "compact" ? "small" : "default" },
        slots,
      );
  },
});
provide(overlayKey, useTemplateRef<HTMLElement>("overlay"));
</script>
<template>
  <ThemeProvider>
    <Teleport to="body">
      <div
        ref="overlay"
        class="platform-theme platform-theme-overlay"
        :style="styles"
        :data-density="density"
        :data-scheme="scheme"
      />
    </Teleport>
    <div class="platform-theme" :style="styles" :data-density="density" :data-scheme="scheme">
      <slot />
    </div>
  </ThemeProvider>
</template>
