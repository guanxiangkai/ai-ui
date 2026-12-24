import { describe, expect, it, vi } from "vitest";

import {
  addAccessTokenToJsonBody,
  addAccessTokenToQuery,
  PlatformClientFactory,
  PlatformHttpClient,
} from "../src/index.js";
import { RecordingTransport } from "./support/recording-transport.js";

describe("PlatformHttpClient", () => {
  it("通过传输适配接口创建共享同一请求实现的客户端外观", async () => {
    const transport = new RecordingTransport();
    const client = PlatformClientFactory.fromTransport(transport);

    await client.agent.definitions({ page: 1, size: 20 });
    await client.scheduler.tasks({ page: 1, size: 20 });

    expect(client.http).toBe(transport);
    expect(transport.calls).toEqual([
      {
        path: "/agent/definitions",
        options: { query: { page: 1, size: 20 } },
      },
      {
        path: "/scheduler/tasks",
        options: { query: { page: 1, size: 20 } },
      },
    ]);
  });

  it("使用浏览器原生 Fetch 时保留全局对象接收者", async () => {
    const originalFetch = globalThis.fetch;
    const nativeFetch = vi.fn<typeof fetch>().mockImplementation(() =>
      Promise.resolve(
        new Response(JSON.stringify({ code: 200, message: "ok", data: { ready: true } }), {
          status: 200,
          headers: { "Content-Type": "application/json" },
        }),
      ),
    );

    Object.defineProperty(globalThis, "fetch", {
      configurable: true,
      writable: true,
      value: nativeFetch,
    });

    try {
      const client = new PlatformHttpClient({ baseUrl: "/api" });
      await expect(client.request("/health")).resolves.toEqual({ ready: true });
      expect(nativeFetch.mock.contexts[0]).toBe(globalThis);
    } finally {
      Object.defineProperty(globalThis, "fetch", {
        configurable: true,
        writable: true,
        value: originalFetch,
      });
    }
  });

  it("发送 Token、租户和 JSON 请求并解开响应", async () => {
    const fetchMock = vi.fn<typeof fetch>().mockResolvedValue(
      new Response(JSON.stringify({ code: 200, message: "ok", data: { id: 7 } }), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      }),
    );
    const client = new PlatformHttpClient({
      baseUrl: "https://platform.example/api",
      fetch: fetchMock,
      tokenProvider: () => "access-token",
      tenantProvider: () => "tenant-a",
    });

    await expect(
      client.request<{ id: number }>("/items", {
        method: "POST",
        query: { active: true },
        body: { name: "共享能力" },
      }),
    ).resolves.toEqual({ id: 7 });

    const request = fetchMock.mock.calls.at(0);
    expect(request?.[0]).toBe("https://platform.example/api/items?active=true");
    const init = request?.[1];
    const headers = new Headers(init?.headers);
    expect(headers.get("Authorization")).toBe("Bearer access-token");
    expect(headers.get("X-Tenant-Id")).toBe("tenant-a");
    expect(headers.get("Content-Type")).toBe("application/json");
    expect(init?.body).toBe('{"name":"共享能力"}');
  });

  it("默认仅通过 Authorization 发送访问令牌", async () => {
    const fetchMock = vi
      .fn<typeof fetch>()
      .mockResolvedValue(
        new Response(JSON.stringify({ code: 200, message: "ok", data: null }), { status: 200 }),
      );
    const client = new PlatformHttpClient({
      baseUrl: "/api",
      fetch: fetchMock,
      tokenProvider: () => "access-token",
    });

    await client.request("/items", { method: "POST", body: { name: "共享能力" } });

    expect(fetchMock.mock.calls[0]?.[0]).toBe("/api/items");
    expect(fetchMock.mock.calls[0]?.[1]?.body).toBe('{"name":"共享能力"}');
    expect(new Headers(fetchMock.mock.calls[0]?.[1]?.headers).get("Authorization")).toBe(
      "Bearer access-token",
    );
  });

  it("显式配置时在 query 添加 token，且不修改输入", async () => {
    const fetchMock = vi
      .fn<typeof fetch>()
      .mockResolvedValue(
        new Response(JSON.stringify({ code: 200, message: "ok", data: null }), { status: 200 }),
      );
    const query = { page: 1 };
    const client = new PlatformHttpClient({
      baseUrl: "/api",
      fetch: fetchMock,
      tokenProvider: () => "access-token",
      accessTokenPlacement: "query",
    });

    await client.request("/items", { query });

    expect(query).toEqual({ page: 1 });
    expect(fetchMock.mock.calls[0]?.[0]).toBe("/api/items?page=1&token=access-token");
    expect(new Headers(fetchMock.mock.calls[0]?.[1]?.headers).get("Authorization")).toBe(
      "Bearer access-token",
    );
  });

  it.each([
    "/items?token=caller-value",
    "/items?to%6ben=caller-value",
    "/items?token=caller-value&token=duplicate-value",
  ])("拒绝路径中已有或编码的 token 参数", async (path) => {
    const fetchMock = vi.fn<typeof fetch>();
    const client = new PlatformHttpClient({
      baseUrl: "/api",
      fetch: fetchMock,
      tokenProvider: () => "access-token",
      accessTokenPlacement: "query",
    });

    await expect(client.request(path)).rejects.toMatchObject({
      code: "TOKEN_FIELD_CONFLICT",
      message: "请求路径已包含 token 参数，无法安全添加访问令牌",
    });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("显式配置时在 JSON 请求体顶层添加 token，且不修改输入", async () => {
    const fetchMock = vi
      .fn<typeof fetch>()
      .mockResolvedValue(
        new Response(JSON.stringify({ code: 200, message: "ok", data: null }), { status: 200 }),
      );
    const requestBody = { name: "共享能力" };
    const client = new PlatformHttpClient({
      baseUrl: "/api",
      fetch: fetchMock,
      tokenProvider: () => "access-token",
      accessTokenPlacement: "json-body",
    });

    await client.request("/items", { method: "POST", body: requestBody });

    expect(requestBody).toEqual({ name: "共享能力" });
    expect(fetchMock.mock.calls[0]?.[1]?.body).toBe('{"name":"共享能力","token":"access-token"}');
  });

  it("拒绝无效令牌和已有 token 字段", () => {
    expect(() => addAccessTokenToQuery({ page: 1 }, "")).toThrow("访问令牌不能为空");
    expect(() => addAccessTokenToJsonBody({ name: "共享能力" }, "has space")).toThrow(
      "访问令牌不能为空",
    );
    expect(() => addAccessTokenToQuery({ token: "caller-value" }, "access-token")).toThrow(
      "查询参数已包含 token",
    );
    expect(() => addAccessTokenToJsonBody({ token: "caller-value" }, "access-token")).toThrow(
      "JSON 请求体已包含 token",
    );
    expect(() => addAccessTokenToQuery({}, "before\u0000after")).toThrow();
    expect(() => addAccessTokenToJsonBody([], "access-token")).toThrow("必须是对象");
  });

  it("JSON 正文令牌策略拒绝 GET，避免 Fetch 丢弃身份或产生隐式失败", async () => {
    const fetchMock = vi.fn<typeof fetch>();
    const client = new PlatformHttpClient({
      baseUrl: "/api",
      fetch: fetchMock,
      accessTokenPlacement: "json-body",
      tokenProvider: () => "access-token",
    });
    await expect(client.request("/items")).rejects.toMatchObject({
      code: "TOKEN_BODY_METHOD_UNSUPPORTED",
    });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("把业务失败转换为 PlatformError", async () => {
    const fetchMock = vi.fn<typeof fetch>().mockResolvedValue(
      new Response(JSON.stringify({ code: 40301, message: "无权访问", data: null }), {
        status: 200,
      }),
    );
    const client = new PlatformHttpClient({ baseUrl: "/api", fetch: fetchMock });

    await expect(client.request("/protected")).rejects.toMatchObject({
      name: "PlatformError",
      status: 200,
      code: 40301,
      message: "无权访问",
    });
  });

  it("允许单次请求覆盖或显式禁止访问令牌", async () => {
    const fetchMock = vi
      .fn<typeof fetch>()
      .mockImplementation(
        async () =>
          new Response(JSON.stringify({ code: 200, message: "ok", data: null }), { status: 200 }),
      );
    const tokenProvider = vi.fn(() => "provider-token");
    const client = new PlatformHttpClient({
      baseUrl: "/api",
      fetch: fetchMock,
      tokenProvider,
      defaultHeaders: { Authorization: "Bearer default-token" },
    });

    await client.request("/override", { accessToken: "request-token" });
    await client.request("/anonymous", { accessToken: null });

    expect(tokenProvider).not.toHaveBeenCalled();
    expect(new Headers(fetchMock.mock.calls[0]?.[1]?.headers).get("Authorization")).toBe(
      "Bearer request-token",
    );
    expect(new Headers(fetchMock.mock.calls[1]?.[1]?.headers).has("Authorization")).toBe(false);
  });

  it("匿名请求不添加 Authorization 或额外 token 参数", async () => {
    const fetchMock = vi
      .fn<typeof fetch>()
      .mockResolvedValue(
        new Response(JSON.stringify({ code: 200, message: "ok", data: null }), { status: 200 }),
      );
    const client = new PlatformHttpClient({
      baseUrl: "/api",
      fetch: fetchMock,
      tokenProvider: () => "provider-token",
      accessTokenPlacement: "query",
    });

    await client.request("/anonymous", { accessToken: null, query: { page: 1 } });

    expect(fetchMock.mock.calls[0]?.[0]).toBe("/api/anonymous?page=1");
    expect(new Headers(fetchMock.mock.calls[0]?.[1]?.headers).has("Authorization")).toBe(false);
  });

  it("服务端返回 401 时通知产品清理会话", async () => {
    const fetchMock = vi.fn<typeof fetch>().mockResolvedValue(
      new Response(JSON.stringify({ code: 401, message: "会话已失效" }), {
        status: 401,
        headers: { "Content-Type": "application/json" },
      }),
    );
    const onUnauthorized = vi.fn(() => false);
    const client = new PlatformHttpClient({ baseUrl: "/api", fetch: fetchMock, onUnauthorized });

    await expect(client.request("/protected")).rejects.toMatchObject({
      name: "PlatformError",
      status: 401,
      code: 401,
      message: "会话已失效",
    });
    expect(onUnauthorized).toHaveBeenCalledOnce();
  });

  it("HTTP 错误只接受标准 message，不接受历史 error 别名", async () => {
    const fetchMock = vi.fn<typeof fetch>().mockResolvedValue(
      new Response(JSON.stringify({ error: "历史错误别名" }), {
        status: 400,
        headers: { "Content-Type": "application/json" },
      }),
    );
    const client = new PlatformHttpClient({ baseUrl: "/api", fetch: fetchMock });

    await expect(client.request("/invalid")).rejects.toMatchObject({
      name: "PlatformError",
      status: 400,
      message: "平台请求失败（HTTP 400）",
    });
  });

  it("使用 401 恢复策略仅重试一次，并重新读取访问令牌", async () => {
    const fetchMock = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ code: 401, message: "会话已失效", data: null }), {
          status: 401,
        }),
      )
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ code: 200, message: "ok", data: { refreshed: true } }), {
          status: 200,
        }),
      );
    let accessToken = "expired-token";
    const client = new PlatformHttpClient({
      baseUrl: "/api",
      fetch: fetchMock,
      tokenProvider: () => accessToken,
      onUnauthorized: () => {
        accessToken = "fresh-token";
        return true;
      },
    });

    await expect(client.request("/protected")).resolves.toEqual({ refreshed: true });
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(new Headers(fetchMock.mock.calls[1]?.[1]?.headers).get("Authorization")).toBe(
      "Bearer fresh-token",
    );
  });

  it("401 恢复后重新构造令牌、租户和请求转换结果", async () => {
    const fetchMock = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ code: 401, message: "会话已失效", data: null }), {
          status: 401,
        }),
      )
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ code: 200, message: "ok", data: { recovered: true } }), {
          status: 200,
        }),
      );
    let accessToken = "expired-token";
    let tenantId = "tenant-before";
    let traceId = "trace-before";
    const client = new PlatformHttpClient({
      baseUrl: "/api",
      fetch: fetchMock,
      tokenProvider: () => accessToken,
      tenantProvider: () => tenantId,
      transformRequest: ({ headers }) => headers.set("X-Trace-Id", traceId),
      onUnauthorized: () => {
        accessToken = "fresh-token";
        tenantId = "tenant-after";
        traceId = "trace-after";
        return true;
      },
    });

    await expect(
      client.request("/protected", { method: "POST", body: { state: "pending" } }),
    ).resolves.toEqual({ recovered: true });

    const firstHeaders = new Headers(fetchMock.mock.calls[0]?.[1]?.headers);
    const secondHeaders = new Headers(fetchMock.mock.calls[1]?.[1]?.headers);
    expect(firstHeaders.get("Authorization")).toBe("Bearer expired-token");
    expect(firstHeaders.get("X-Tenant-Id")).toBe("tenant-before");
    expect(firstHeaders.get("X-Trace-Id")).toBe("trace-before");
    expect(secondHeaders.get("Authorization")).toBe("Bearer fresh-token");
    expect(secondHeaders.get("X-Tenant-Id")).toBe("tenant-after");
    expect(secondHeaders.get("X-Trace-Id")).toBe("trace-after");
    expect(fetchMock.mock.calls[0]?.[1]?.body).toBe('{"state":"pending"}');
    expect(fetchMock.mock.calls[1]?.[1]?.body).toBe('{"state":"pending"}');
  });

  it("收到 401 时不恢复或重放 ReadableStream 请求体", async () => {
    const fetchMock = vi.fn<typeof fetch>().mockResolvedValue(
      new Response(JSON.stringify({ code: 401, message: "会话已失效", data: null }), {
        status: 401,
      }),
    );
    const onUnauthorized = vi.fn(() => true);
    const client = new PlatformHttpClient({ baseUrl: "/api", fetch: fetchMock, onUnauthorized });
    const stream = new ReadableStream<Uint8Array>({
      start(controller) {
        controller.enqueue(new Uint8Array([1]));
        controller.close();
      },
    });

    await expect(client.request("/upload", { method: "POST", body: stream })).rejects.toMatchObject(
      {
        status: 401,
        code: 401,
      },
    );
    expect(onUnauthorized).not.toHaveBeenCalled();
    expect(fetchMock).toHaveBeenCalledOnce();
  });

  it("转换钩子生成流式正文时也不恢复或重放", async () => {
    const fetchMock = vi.fn<typeof fetch>().mockResolvedValue(
      new Response(JSON.stringify({ code: 401, message: "会话已失效", data: null }), {
        status: 401,
      }),
    );
    const onUnauthorized = vi.fn(() => true);
    const client = new PlatformHttpClient({
      baseUrl: "/api",
      fetch: fetchMock,
      onUnauthorized,
      transformRequest: ({ init }) => {
        init.body = new ReadableStream<Uint8Array>({
          start(controller) {
            controller.enqueue(new Uint8Array([1]));
            controller.close();
          },
        });
      },
    });

    await expect(
      client.request("/upload", { method: "POST", body: "source" }),
    ).rejects.toMatchObject({
      status: 401,
      code: 401,
    });
    expect(onUnauthorized).not.toHaveBeenCalled();
    expect(fetchMock).toHaveBeenCalledOnce();
  });

  it("在等待令牌提供器时取消请求，不再发送 Fetch", async () => {
    let resolveToken: ((value: string) => void) | undefined;
    const token = new Promise<string>((resolve) => {
      resolveToken = resolve;
    });
    const fetchMock = vi.fn<typeof fetch>();
    const controller = new AbortController();
    const client = new PlatformHttpClient({
      baseUrl: "/api",
      fetch: fetchMock,
      tokenProvider: () => token,
    });

    const request = client.request("/protected", { signal: controller.signal });
    controller.abort("cancelled while loading token");

    await expect(request).rejects.toMatchObject({ code: "REQUEST_ABORTED" });
    expect(fetchMock).not.toHaveBeenCalled();
    resolveToken?.("late-token");
  });

  it("在等待请求转换时取消请求，不再发送 Fetch", async () => {
    let resolveTransform: (() => void) | undefined;
    const transformStarted = new Promise<void>((resolve) => {
      resolveTransform = resolve;
    });
    let signalTransformStarted: (() => void) | undefined;
    const transformStartedSignal = new Promise<void>((resolve) => {
      signalTransformStarted = resolve;
    });
    const fetchMock = vi.fn<typeof fetch>();
    const controller = new AbortController();
    const client = new PlatformHttpClient({
      baseUrl: "/api",
      fetch: fetchMock,
      transformRequest: () => {
        signalTransformStarted?.();
        return transformStarted;
      },
    });

    const request = client.request("/protected", { signal: controller.signal });
    await transformStartedSignal;
    controller.abort("cancelled while transforming request");

    await expect(request).rejects.toMatchObject({ code: "REQUEST_ABORTED" });
    expect(fetchMock).not.toHaveBeenCalled();
    resolveTransform?.();
  });

  it("401 重试时用新令牌重新计算 query", async () => {
    const fetchMock = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ code: 401, message: "会话已失效", data: null }), {
          status: 401,
        }),
      )
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ code: 200, message: "ok", data: null }), { status: 200 }),
      );
    let accessToken = "expired-token";
    const client = new PlatformHttpClient({
      baseUrl: "/api",
      fetch: fetchMock,
      tokenProvider: () => accessToken,
      accessTokenPlacement: "query",
      onUnauthorized: () => {
        accessToken = "fresh-token";
        return true;
      },
    });

    await client.request("/protected?scope=exam", { query: { page: 1 } });

    expect(fetchMock.mock.calls[0]?.[0]).toBe(
      "/api/protected?scope=exam&page=1&token=expired-token",
    );
    expect(fetchMock.mock.calls[1]?.[0]).toBe("/api/protected?scope=exam&page=1&token=fresh-token");
    for (const [url] of fetchMock.mock.calls) {
      expect(
        new URL(url as string, "https://platform.example").searchParams.getAll("token"),
      ).toHaveLength(1);
    }
  });

  it("401 重试时用新令牌重新计算 JSON 请求体", async () => {
    const fetchMock = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ code: 401, message: "会话已失效", data: null }), {
          status: 401,
        }),
      )
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ code: 200, message: "ok", data: null }), { status: 200 }),
      );
    let accessToken = "expired-token";
    const client = new PlatformHttpClient({
      baseUrl: "/api",
      fetch: fetchMock,
      tokenProvider: () => accessToken,
      accessTokenPlacement: "json-body",
      onUnauthorized: () => {
        accessToken = "fresh-token";
        return true;
      },
    });

    await client.request("/protected", { method: "POST", body: { state: "pending" } });

    expect(fetchMock.mock.calls[0]?.[1]?.body).toBe('{"state":"pending","token":"expired-token"}');
    expect(fetchMock.mock.calls[1]?.[1]?.body).toBe('{"state":"pending","token":"fresh-token"}');
  });

  it("保留 BodyInit，并按产品钩子转换请求和响应", async () => {
    const fetchMock = vi
      .fn<typeof fetch>()
      .mockResolvedValue(new Response("encrypted", { status: 200 }));
    const client = new PlatformHttpClient({
      baseUrl: "/api",
      fetch: fetchMock,
      transformRequest: ({ headers }) => headers.set("X-Trace-Id", "trace-1"),
      transformResponse: ({ payload }) => ({ code: 200, message: "ok", data: payload }),
    });
    const body = new URLSearchParams({ state: "verified" });

    await expect(
      client.request<string>("/callback", {
        method: "POST",
        body,
        responseType: "text",
        credentials: "include",
      }),
    ).resolves.toBe("encrypted");

    const init = fetchMock.mock.calls[0]?.[1];
    expect(init?.body).toBe(body);
    expect(init?.credentials).toBe("include");
    expect(new Headers(init?.headers).get("X-Trace-Id")).toBe("trace-1");
  });

  it("拒绝绕过统一网关的绝对端点", async () => {
    const fetchMock = vi.fn<typeof fetch>();
    const client = new PlatformHttpClient({ baseUrl: "/api", fetch: fetchMock });

    await expect(client.request("https://service.example/items")).rejects.toMatchObject({
      name: "PlatformError",
      code: "ABSOLUTE_ENDPOINT_REJECTED",
      message: "平台端点必须使用网关内相对路径",
    });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("拒绝缺少 code 或 data 的无效响应信封", async () => {
    const fetchMock = vi.fn<typeof fetch>().mockResolvedValue(
      new Response(JSON.stringify({ success: true, msg: "ok" }), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      }),
    );
    const client = new PlatformHttpClient({ baseUrl: "/api", fetch: fetchMock });

    await expect(client.request("/items")).rejects.toMatchObject({
      name: "PlatformError",
      code: "INVALID_API_ENVELOPE",
      message: "平台服务返回了无效响应信封",
    });
  });

  it("仅允许非 JSON 响应按声明类型直通", async () => {
    const fetchMock = vi.fn<typeof fetch>().mockResolvedValue(
      new Response("ready", {
        status: 200,
        headers: { "Content-Type": "text/plain" },
      }),
    );
    const client = new PlatformHttpClient({ baseUrl: "/api", fetch: fetchMock });

    await expect(client.request("/health", { responseType: "text" })).resolves.toBe("ready");
  });

  it("允许无响应体的 204 成功结果", async () => {
    const fetchMock = vi.fn<typeof fetch>().mockResolvedValue(new Response(null, { status: 204 }));
    const client = new PlatformHttpClient({ baseUrl: "/api", fetch: fetchMock });

    await expect(client.request("/resource", { method: "DELETE" })).resolves.toBeUndefined();
  });

  it("拒绝缺少 message 或使用非数字 code 的响应信封", async () => {
    const fetchMock = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ code: 200, data: { id: 7 } }), {
          status: 200,
          headers: { "Content-Type": "application/json" },
        }),
      )
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ code: "200", message: "ok", data: { id: 8 } }), {
          status: 200,
          headers: { "Content-Type": "application/json" },
        }),
      );
    const client = new PlatformHttpClient({ baseUrl: "/api", fetch: fetchMock });

    await expect(client.request("/missing-message")).rejects.toMatchObject({
      name: "PlatformError",
      code: "INVALID_API_ENVELOPE",
    });
    await expect(client.request("/string-code")).rejects.toMatchObject({
      name: "PlatformError",
      code: "INVALID_API_ENVELOPE",
    });
  });
});

describe("显式请求权限", () => {
  const requiredPermission = "reports:edit";
  const denied = { code: "PERMISSION_DENIED", status: 0 };
  it("产品策略无法为缺失权限的身份放行，未提供上下文时也拒绝", async () => {
    const fetch = vi.fn<typeof globalThis.fetch>();
    const allow = vi.fn(() => true);
    for (const getPermissionContext of [() => null, () => ({ permissions: ["reports:read"] })]) {
      const client = new PlatformHttpClient({
        baseUrl: "/api",
        fetch,
        getPermissionContext,
        permissionPolicy: allow,
      });
      await expect(client.request("/reports", { requiredPermission })).rejects.toMatchObject(
        denied,
      );
    }
    expect(allow).not.toHaveBeenCalled();
    expect(fetch).not.toHaveBeenCalled();
  });
  it("附加策略可拒绝管理员，策略出错时拒绝请求", async () => {
    const fetch = vi.fn<typeof globalThis.fetch>();
    for (const permissionPolicy of [
      () => false,
      () => {
        throw new Error("policy");
      },
    ]) {
      const http = new PlatformHttpClient({
        baseUrl: "/api",
        fetch,
        getPermissionContext: () => ({ permissions: [], superAdmin: true }),
        permissionPolicy,
      });
      await expect(http.request("/reports", { requiredPermission })).rejects.toMatchObject(denied);
    }
    expect(fetch).not.toHaveBeenCalled();
  });
  it("转换等待期间同权限身份发生变化，不发送原身份的请求", async () => {
    const fetch = vi.fn<typeof globalThis.fetch>();
    let contextKey = 1;
    const http = new PlatformHttpClient({
      baseUrl: "/api",
      fetch,
      getPermissionContext: () => ({ permissions: ["reports:*"], contextKey }),
      transformRequest: () => {
        contextKey++;
      },
    });
    await expect(http.request("/reports", { requiredPermission })).rejects.toMatchObject(denied);
    expect(fetch).not.toHaveBeenCalled();
  });
  it("401 恢复后重新执行当前策略，禁止重放已撤权的请求", async () => {
    let allowed = true;
    const fetch = vi
      .fn<typeof globalThis.fetch>()
      .mockResolvedValue(new Response("{}", { status: 401 }));
    const http = new PlatformHttpClient({
      baseUrl: "/api",
      fetch,
      getPermissionContext: () => ({ permissions: ["reports:*"] }),
      permissionPolicy: () => allowed,
      onUnauthorized: () => {
        allowed = false;
        return true;
      },
    });
    await expect(http.request("/reports", { requiredPermission })).rejects.toMatchObject(denied);
    expect(fetch).toHaveBeenCalledOnce();
  });
  it("不附加策略时保留平台授权，策略可替换为只读模式", async () => {
    const fetch = vi
      .fn<typeof globalThis.fetch>()
      .mockImplementation(async () => new Response(null, { status: 204 }));
    const options = {
      baseUrl: "/api",
      fetch,
      getPermissionContext: () => ({ permissions: ["reports:*"] }),
    };
    await new PlatformHttpClient(options).request("/reports", { requiredPermission });
    const readOnly = new PlatformHttpClient({
      ...options,
      permissionPolicy: (p) => p.endsWith(":read"),
    });
    await readOnly.request("/reports", { requiredPermission: "reports:read" });
    await expect(readOnly.request("/reports", { requiredPermission })).rejects.toMatchObject(
      denied,
    );
    expect(fetch).toHaveBeenCalledTimes(2);
  });
  it("自定义传输忽略取消信号时仍及时结束请求", async () => {
    const started = Promise.withResolvers<void>();
    const response = Promise.withResolvers<Response>();
    const controller = new AbortController();
    const transformResponse = vi.fn();
    const client = new PlatformHttpClient({
      baseUrl: "/api",
      fetch: () => {
        started.resolve();
        return response.promise;
      },
      transformResponse,
    });
    const request = client.request("/delayed", { signal: controller.signal, timeoutMs: 0 });
    await started.promise;
    controller.abort("navigation");
    await expect(request).rejects.toMatchObject({ code: "REQUEST_ABORTED", details: "navigation" });
    response.resolve(Response.json({ ok: true }));
    await response.promise;
    expect(transformResponse).not.toHaveBeenCalled();
  });
});
