import { mount } from "@vue/test-utils";
import { defineComponent, nextTick, h, Teleport } from "vue";
import { expect, it } from "vitest";
import PlatformTheme from "../src/PlatformTheme.vue";
import { usePlatformOverlayTarget } from "../src/theme.js";

const Popup = defineComponent({
  setup() {
    const target = usePlatformOverlayTarget();
    return () => h(Teleport, { to: target.value }, [h("span", { class: "sample-popup" }, "浮层")]);
  },
});
it("两个局部主题各自挂载浮层，切换密度和配色不会影响另一棵树", async () => {
  const a = mount(PlatformTheme, {
    props: { primary: "#3178aa", density: "compact" },
    slots: { default: Popup },
  });
  const b = mount(PlatformTheme, { props: { primary: "#367300" }, slots: { default: Popup } });
  await nextTick();
  const containers = document.querySelectorAll<HTMLElement>(".platform-theme-overlay");
  expect(containers).toHaveLength(2);
  expect(containers[0]?.querySelector(".sample-popup")?.textContent).toBe("浮层");
  expect(containers[1]?.querySelector(".sample-popup")?.textContent).toBe("浮层");
  expect(containers[0]?.style.getPropertyValue("--platform-color-primary")).toBe("#3178aa");
  await a.setProps({ scheme: "dark" });
  expect(containers[0]?.dataset.scheme).toBe("dark");
  expect(containers[1]?.dataset.scheme).toBe("light");
  expect(containers[1]?.dataset.density).toBe("comfortable");
  a.unmount();
  b.unmount();
  expect(document.querySelector(".platform-theme-overlay")).toBeNull();
});
