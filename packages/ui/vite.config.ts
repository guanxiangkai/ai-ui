import ts from "typescript";
import vue from "@vitejs/plugin-vue";
import { defineConfig } from "vite-plus";
import dts from "unplugin-dts/vite";

import { createExternalMatcher, libraryStyleEntries } from "../build-config/src/index.js";

export default defineConfig({
  plugins: [
    vue(),
    libraryStyleEntries(),
    dts({
      processor: "vue",
      tsconfigPath: "./tsconfig.build.json",
      entryRoot: "src",
      afterDiagnostic(diagnostics) {
        const errors = diagnostics.filter((item) => item.category === ts.DiagnosticCategory.Error);
        if (errors.length > 0) throw new Error(`Vue 声明生成遇到 ${errors.length} 个类型错误`);
      },
    }),
  ],
  build: {
    emptyOutDir: true,
    sourcemap: true,
    cssCodeSplit: true,
    lib: {
      entry: {
        index: "src/index.ts",
        base: "src/base.ts",
        system: "src/system.ts",
        agent: "src/agent.ts",
        scheduler: "src/scheduler.ts",
      },
      formats: ["es"],
      fileName: (_format, name) => name + ".js",
    },
    rolldownOptions: {
      external: createExternalMatcher([
        "@guanxiangkai/platform-client",
        "@tanstack/query-core",
        "@element-plus/icons-vue",
        "element-plus",
        "vue",
      ]),
    },
  },
  lint: {
    options: { typeAware: true, typeCheck: true },
  },
  fmt: {},
  test: {
    environment: "happy-dom",
    include: ["test/**/*.test.ts"],
  },
});
