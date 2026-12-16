import { basename } from "node:path";
import { build } from "vite-plus";
import { describe, expect, it } from "vitest";

import {
  collectLibraryStyles,
  libraryStyleEntries,
  createExternalMatcher,
  createLibraryConfig,
} from "../src/index.js";

describe("createExternalMatcher", () => {
  it("识别依赖本身和子路径", () => {
    const isExternal = createExternalMatcher(["vue", "@scope/client"]);

    expect(isExternal("vue")).toBe(true);
    expect(isExternal("vue/runtime-dom")).toBe(true);
    expect(isExternal("@scope/client/auth")).toBe(true);
    expect(isExternal("vue-router")).toBe(false);
  });
});

describe("createLibraryConfig", () => {
  it("默认生成单一 ESM 入口", () => {
    const config = createLibraryConfig({
      entry: ["/workspace/src/index.ts"],
      test: { environment: "node", include: ["test/**/*.test.ts"] },
    });

    expect(config.pack).toMatchObject({
      entry: ["/workspace/src/index.ts"],
      format: ["esm"],
      dts: true,
    });
    expect(config.test).toMatchObject({
      environment: "node",
      include: ["test/**/*.test.ts"],
    });
  });
});

it("只收集当前入口的静态样式并处理共享依赖和循环", () => {
  const chunks = new Map([
    ["base", { imports: ["shared", "vue"], styles: ["tokens.css", "login.css"] }],
    ["shared", { imports: ["base"], styles: ["tokens.css"] }],
    ["admin", { imports: ["shared"], styles: ["admin.css"] }],
  ]);
  expect(collectLibraryStyles("base", chunks)).toEqual(["tokens.css", "login.css"]);
});

it("多入口库构建为各域生成可解析且独立的样式入口", async () => {
  const sources: Record<string, string> = {
    "login.js": 'import "shared.css"; import "login.css"; export const login=true;',
    "admin.js": 'import "shared.css"; import "admin.css"; export const admin=true;',
    "shared.css": ".shared{color:blue}",
    "admin.css": ".admin{color:green}",
    "login.css": ".login{color:red}",
  };
  const result = await build({
    configFile: false,
    logLevel: "error",
    plugins: [
      {
        name: "style-example",
        resolveId(id) {
          return Object.hasOwn(sources, basename(id)) ? basename(id) : null;
        },
        load(id) {
          return sources[id] ?? null;
        },
      },
      libraryStyleEntries(),
    ],
    build: {
      write: false,
      cssCodeSplit: true,
      lib: { entry: { login: "login.js", admin: "admin.js" }, formats: ["es"] },
    },
  });
  const items = Array.isArray(result) ? result : [result];
  const files = new Map<string, string>();
  for (const item of items) {
    if (!("output" in item)) throw new Error("预期一次性构建结果");
    for (const output of item.output)
      if (output.type === "asset") files.set(output.fileName, String(output.source));
  }
  for (const name of ["login", "admin"]) {
    const css = files.get("styles/" + name + ".css") ?? "";
    const contents = [...css.matchAll(/@import "\.\.\/([^"]+)";/gu)]
      .map(([, file]) => files.get(file ?? ""))
      .join("");
    expect(contents).toContain(".shared");
    expect(contents).toContain("." + name);
    expect(contents).not.toContain(name === "login" ? ".admin" : ".login");
  }
});
