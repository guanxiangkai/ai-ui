import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { PlatformError, PlatformSseClient } from "../src/index.js";
import { RecordingTransport } from "./support/recording-transport.js";

class TestEventSource {
  static readonly opened: TestEventSource[] = [];
  onerror?: () => void;
  onmessage?: (event: { data: string }) => void;
  closed = false;

  constructor(readonly url: string) {
    TestEventSource.opened.push(this);
  }

  close() {
    this.closed = true;
  }
}

describe("PlatformSseClient", () => {
  beforeEach(() => {
    TestEventSource.opened.length = 0;
    vi.stubGlobal("EventSource", TestEventSource);
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it("重新领票连接，不重放已消费的票据，并忽略旧连接事件", async () => {
    const request = vi.fn().mockResolvedValueOnce("short-1").mockResolvedValueOnce("short-2");
    const onMessage = vi.fn();
    const stop = new PlatformSseClient({ request }, "/api/").subscribe({ onMessage });
    await vi.advanceTimersByTimeAsync(0);
    expect(request).toHaveBeenNthCalledWith(1, "/sse/ticket", {
      method: "POST",
      signal: expect.any(AbortSignal),
    });
    const first = TestEventSource.opened[0]!;
    expect(first.url).toBe("/api/sse/connect?ticket=short-1");
    first.onerror?.();
    expect(first.closed).toBe(true);
    await vi.advanceTimersByTimeAsync(1_000);
    expect(request).toHaveBeenCalledTimes(2);
    const second = TestEventSource.opened[1]!;
    expect(second.url).toBe("/api/sse/connect?ticket=short-2");

    const data = JSON.stringify({
      id: "event-1",
      type: "task.completed",
      content: { id: "job-1" },
    });
    first.onmessage?.({ data });
    second.onmessage?.({ data: "{broken-json" });
    second.onmessage?.({ data });
    expect(onMessage).toHaveBeenCalledExactlyOnceWith(JSON.parse(data));
    stop();
    expect(second.closed).toBe(true);
    await vi.advanceTimersByTimeAsync(30_000);
    expect(request).toHaveBeenCalledTimes(2);
  });

  it("取消待定领票后，迟到回执无法再打开连接", async () => {
    let approve: (ticket: string) => void = () => {};
    const request = vi.fn().mockReturnValue(
      new Promise((resolve) => {
        approve = resolve;
      }),
    );
    const identity = new AbortController();
    new PlatformSseClient({ request }, "/api").subscribe({
      onMessage: vi.fn(),
      signal: identity.signal,
    });
    const [, options] = request.mock.calls[0]!;
    identity.abort();
    expect(options.signal.aborted).toBe(true);
    approve("old-session");
    await vi.advanceTimersByTimeAsync(0);
    expect(TestEventSource.opened).toHaveLength(0);
  });

  it("无权限时停止领票，丢弃缺失票据和外部网关地址", async () => {
    const request = vi.fn().mockRejectedValue(new PlatformError("拒绝", 403, 403, undefined));
    new PlatformSseClient({ request }, "/api").subscribe({ onMessage: vi.fn() });
    new PlatformSseClient(new RecordingTransport(""), "/api").subscribe({ onMessage: vi.fn() });
    await vi.advanceTimersByTimeAsync(60_000);
    expect(request).toHaveBeenCalledTimes(1);
    expect(TestEventSource.opened).toHaveLength(0);
    expect(() => new PlatformSseClient({ request }, "//external.test")).toThrow(TypeError);
  });

  it("流停在握手阶段时关闭旧流并重新领票", async () => {
    const transport = new RecordingTransport("short");
    const stop = new PlatformSseClient(transport, "/api").subscribe({ onMessage: vi.fn() });
    await vi.advanceTimersByTimeAsync(10_000);
    expect(TestEventSource.opened[0]?.closed).toBe(true);
    await vi.advanceTimersByTimeAsync(1_000);
    expect(transport.calls).toHaveLength(2);
    stop();
  });

  it("反复连接失败时停止重试，不会无限申请票据", async () => {
    const transport = new RecordingTransport("short");
    new PlatformSseClient(transport, "/api").subscribe({ onMessage: vi.fn() });
    await vi.advanceTimersByTimeAsync(180_000);
    expect(transport.calls).toHaveLength(7);
    expect(TestEventSource.opened).toHaveLength(7);
    expect(TestEventSource.opened.every((stream) => stream.closed)).toBe(true);
  });
});
