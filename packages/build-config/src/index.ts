import { defineConfig } from "vite-plus";
import type { Plugin, UserConfig } from "vite-plus";

export { applicationSecurity } from "./security.js";
export type { ApplicationSecurityOptions } from "./security.js";

/** 统一导出 Vite+ 应用配置入口，保持产品构建配置一致。 */
export const defineApplicationConfig = defineConfig;

/** Vite 库构建配置参数。 */
export interface LibraryConfigOptions {
  /** 软件包入口文件，默认为 `src/index.ts`。 */
  entry?: readonly string[];
  /** 不应打进产物的依赖包名。 */
  external?: readonly string[];
  /** 是否生成 TypeScript 声明文件，默认生成。 */
  declarations?: boolean;
  /** 构建使用的 TypeScript 配置路径；库声明配置应仅包含待发布源码。 */
  tsconfig?: string;
  /** 仅对当前软件包生效的 Vite+ 测试配置。 */
  test?: UserConfig["test"];
}

/**
 * 创建 Rolldown external 判断器，同时识别包本身及其子路径导入。
 *
 * @param packages 不应打包的依赖包名。
 * @returns 可直接交给 Rolldown 的判断函数。
 */
export function createExternalMatcher(packages: readonly string[]): (id: string) => boolean {
  const uniquePackages = [...new Set(packages)];
  return (id) =>
    uniquePackages.some((packageName) => id === packageName || id.startsWith(`${packageName}/`));
}

/**
 * 创建统一的 ESM 软件包构建配置。
 *
 * @param options 入口、外部依赖及声明文件设置。
 * @returns 可供 `vite.config.ts` 直接导出的配置。
 */
export function createLibraryConfig(options: LibraryConfigOptions = {}) {
  return defineConfig({
    pack: {
      entry: [...(options.entry ?? ["src/index.ts"])],
      dts: options.declarations ?? true,
      ...(options.tsconfig === undefined ? {} : { tsconfig: options.tsconfig }),
      format: ["esm"],
      sourcemap: true,
      deps: {
        neverBundle: [...(options.external ?? [])],
      },
    },
    lint: {
      options: { typeAware: true, typeCheck: true },
    },
    fmt: {},
    ...(options.test === undefined ? {} : { test: options.test }),
  });
}

/** 单个库入口及其静态依赖。不包含动态导入，以免把延迟页面样式提前带进首屏。 */
export interface LibraryStyleChunk {
  /** 静态依赖的产物文件名。 */
  imports: readonly string[];
  /** 当前分块依赖的样式文件名，按原始层叠顺序排列。 */
  styles: Iterable<string>;
}

/** 按依赖顺序收集指定入口的样式，去重并处理分块循环。 */
export function collectLibraryStyles(
  entry: string,
  chunks: ReadonlyMap<string, LibraryStyleChunk>,
): string[] {
  const visited = new Set<string>();
  const files = new Set<string>();
  function visit(name: string): void {
    const chunk = chunks.get(name);
    if (!chunk || visited.has(name)) return;
    visited.add(name);
    for (const dep of chunk.imports) visit(dep);
    for (const style of chunk.styles) files.add(style);
  }
  visit(entry);
  return [...files];
}

/** 给开启 cssCodeSplit 的 Vite 多入口库生成独立的 styles/<入口>.css，保持资源 URL 相对于各原始样式文件。 */
export function libraryStyleEntries(): Plugin {
  return {
    name: "platform:library-style-entries",
    apply: "build",
    enforce: "post",
    generateBundle(_, bundle) {
      const chunks = new Map<string, LibraryStyleChunk>();
      const entries = new Map<string, string>();
      for (const chunk of Object.values(bundle)) {
        if (chunk.type !== "chunk") continue;
        chunks.set(chunk.fileName, {
          imports: chunk.imports,
          styles: chunk.viteMetadata?.importedCss ?? [],
        });
        if (chunk.isEntry) entries.set(chunk.name, chunk.fileName);
      }
      for (const [name, file] of entries) {
        if (!/^[a-z0-9_-]+$/iu.test(name))
          throw new Error("库样式入口名只能包含字母、数字、横线和下划线");
        const styles = collectLibraryStyles(file, chunks);
        if (!styles.length) continue;
        this.emitFile({
          type: "asset",
          fileName: "styles/" + name + ".css",
          source: styles.map((style) => '@import "../' + style + '";').join("\n") + "\n",
        });
      }
    },
  };
}
