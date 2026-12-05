import { PLATFORM_HTTP_STATUS } from "./constants.js";
import { PlatformError } from "./error.js";
import type { PlatformRequestClient } from "./types.js";

/** 平台推送消息。业务内容由订阅方按消息类型校验。 */
export interface PlatformSseMessage {
  /** 消息标识。 */
  id: string;
  /** 平台或业务定义的消息类型。 */
  type: string;
  /** 消息内容。 */
  content: unknown;
}

/** 一次平台 SSE 订阅的生命周期。 */
export interface PlatformSseSubscription {
  /** 收到有效消息时调用，包括连接事件和心跳。 */
  onMessage: (message: PlatformSseMessage) => void;
  /** 页面卸载或登录身份变化时取消本次订阅。 */
  signal?: AbortSignal;
}

function parseMessage(data: string): PlatformSseMessage | undefined {
  let value: unknown;
  try {
    value = JSON.parse(data);
  } catch {
    return undefined;
  }
  if (
    typeof value === "object" &&
    value !== null &&
    "id" in value &&
    typeof value.id === "string" &&
    "type" in value &&
    typeof value.type === "string" &&
    "content" in value
  ) {
    return { id: value.id, type: value.type, content: value.content };
  }
  return undefined;
}

/** 通过共享鉴权传输领票，并以浏览器原生 EventSource 连接网关。 */
export class PlatformSseClient {
  /**
   * 创建平台 SSE 客户端。
   * @param http 已使用当前登录身份和相同网关的请求传输。
   * @param gatewayPath 同源网关路径，例如 `/api`。
   */
  constructor(
    private readonly http: PlatformRequestClient,
    private readonly gatewayPath: string,
  ) {
    if (!/^\/(?!\/)[\w/-]*$/u.test(gatewayPath)) {
      throw new TypeError("SSE 网关必须使用同源路径");
    }
  }

  /**
   * 开始订阅。断线后退避并重新领票；领票返回 401 或 403 时结束订阅。
   * 浏览器不暴露连接失败的 HTTP 状态，连续连接失败时最多重连六次。
   * @returns 停止订阅并取消待定的领票请求。
   */
  subscribe({ onMessage, signal }: PlatformSseSubscription): () => void {
    if (signal?.aborted || typeof EventSource === "undefined") return () => {};

    const lifetime = new AbortController();
    let source: EventSource | undefined;
    let retry: ReturnType<typeof setTimeout> | undefined;
    let handshake: ReturnType<typeof setTimeout> | undefined;
    let consecutiveFailures = 0;

    function closeSource() {
      clearTimeout(handshake);
      source?.close();
      source = undefined;
    }

    function stop() {
      lifetime.abort();
      signal?.removeEventListener("abort", stop);
      clearTimeout(retry);
      closeSource();
    }

    const retryWithNewTicket = () => {
      if (lifetime.signal.aborted) return;
      if (consecutiveFailures === 6) {
        stop();
        return;
      }
      const delay = Math.min(1_000 * 2 ** consecutiveFailures, 30_000);
      consecutiveFailures += 1;
      retry = setTimeout(() => void connect(), delay);
    };

    const connect = async () => {
      try {
        const ticket = await this.http.request<unknown>("/sse/ticket", {
          method: "POST",
          signal: lifetime.signal,
        });
        if (lifetime.signal.aborted) return;
        if (typeof ticket !== "string" || !/^[\w-]{1,256}$/u.test(ticket)) {
          stop();
          return;
        }
        const query = new URLSearchParams({ ticket });
        const current = new EventSource(
          `${this.gatewayPath.replace(/\/+$/u, "")}/sse/connect?${query}`,
        );
        source = current;
        const disconnected = () => {
          if (source !== current) return;
          closeSource();
          retryWithNewTicket();
        };
        handshake = setTimeout(disconnected, 10_000);
        current.onerror = disconnected;
        current.onmessage = ({ data }) => {
          if (source !== current || typeof data !== "string") return;
          const message = parseMessage(data);
          if (message === undefined) return;
          if (message.type === "connect") {
            clearTimeout(handshake);
            consecutiveFailures = 0;
          }
          onMessage(message);
        };
      } catch (error) {
        if (
          error instanceof PlatformError &&
          (error.status === PLATFORM_HTTP_STATUS.UNAUTHORIZED ||
            error.status === PLATFORM_HTTP_STATUS.FORBIDDEN)
        ) {
          stop();
          return;
        }
        retryWithNewTicket();
      }
    };

    signal?.addEventListener("abort", stop, { once: true });
    void connect();
    return stop;
  }
}
