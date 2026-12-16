import type { PlatformRequestClient } from "./types.js";
import type {
  PlatformAuditFields,
  PlatformCreatedFields,
  PlatformIdentity,
  PlatformPage,
} from "./models.js";

/** 通用智能体提供方协议。 */
export type AgentProviderType = "OPENAI_COMPATIBLE" | "DIFY";

/** 通用智能体调用形态。 */
export type AgentInvocationMode = "CHAT" | "WORKFLOW";

/** 智能体发布状态。 */
export type AgentPublishState = "DRAFT" | "PUBLISHED";

/** 会话生命周期。 */
export type AgentSessionState = "ACTIVE" | "COMPLETED" | "FAILED";

/** 单次调用状态。 */
export type AgentInvocationState = "RUNNING" | "SUCCEEDED" | "FAILED";

/** 平台标准分页结果。 */
export interface AgentPage<T> extends PlatformPage<T> {}

/** 不含提供方密钥的智能体定义。 */
export interface AgentDefinition extends PlatformIdentity, PlatformAuditFields<string | null> {
  agentCode: string;
  agentName: string;
  description?: string | null;
  providerType: AgentProviderType;
  invocationMode: AgentInvocationMode;
  endpointUrl: string;
  modelName?: string | null;
  credentialConfigured: boolean;
  systemPrompt?: string | null;
  temperature?: number | null;
  runtimeConfig?: string | null;
  publishState: AgentPublishState;
  revision: number;
  enabled: boolean;
  remark?: string | null;
}

/** 创建或更新智能体定义的期望配置。 */
export interface AgentDefinitionInput {
  agentCode: string;
  agentName: string;
  description?: string | null;
  providerType: AgentProviderType;
  invocationMode: AgentInvocationMode;
  endpointUrl: string;
  modelName?: string | null;
  /** 更新时不传或留空即保留已配置密钥。 */
  credential?: string | null;
  systemPrompt?: string | null;
  temperature?: number | null;
  runtimeConfig?: string | null;
  publishState?: AgentPublishState;
  enabled?: boolean;
  remark?: string | null;
}

/** 会话消息。 */
export interface AgentMessage {
  id: string;
  sequenceNo: number;
  role: string;
  content: string;
  metadataJson?: string | null;
  createTime?: string | null;
}

/** 产品无关的智能体会话。 */
export interface AgentSession extends PlatformIdentity, PlatformAuditFields<string | null> {
  sessionCode: string;
  agentId: string;
  agentCode: string;
  userId: string;
  title?: string | null;
  contextNamespace?: string | null;
  contextReference?: string | null;
  contextJson?: string | null;
  messageCount: number;
  sessionState: AgentSessionState;
  startedAt?: string | null;
  endedAt?: string | null;
  messages?: AgentMessage[];
}

/** 智能体调用审计。 */
export interface AgentInvocation extends PlatformIdentity, PlatformCreatedFields<string | null> {
  invocationCode: string;
  sessionId: string;
  agentId: string;
  agentCode: string;
  providerType: AgentProviderType;
  modelName?: string | null;
  operation: string;
  invocationState: AgentInvocationState;
  inputTokens?: number | null;
  outputTokens?: number | null;
  latencyMs?: number | null;
  requestSummary?: string | null;
  responseSummary?: string | null;
  errorCode?: string | null;
  errorMessage?: string | null;
}

/** 语音转写审计。 */
export interface AgentVoiceRecord extends PlatformIdentity, PlatformCreatedFields<string | null> {
  sessionId?: string | null;
  userId: string;
  fileName: string;
  contentType: string;
  contentLength: number;
  language?: string | null;
  durationSeconds?: number | null;
  transcript?: string | null;
  recognitionStatus: string;
  errorMessage?: string | null;
}

/** 智能体调用输入。 */
export interface AgentInvocationInput {
  sessionId?: string | null;
  message: string;
  sessionTitle?: string | null;
  contextNamespace?: string | null;
  contextReference?: string | null;
  variables?: Record<string, unknown>;
}

/** 智能体调用结果。 */
export interface AgentInvocationResult {
  sessionId: string;
  invocationId: string;
  messageId: string;
  text: string;
  inputTokens?: number | null;
  outputTokens?: number | null;
}

/** 通用智能体页面依赖的客户端契约。 */
export interface AgentClient {
  definitions(
    query: {
      page: number;
      size: number;
      keyword?: string;
      providerType?: AgentProviderType;
      publishState?: AgentPublishState;
      enabled?: boolean;
    },
    options?: { signal?: AbortSignal },
  ): Promise<AgentPage<AgentDefinition>>;
  definition(id: string, options?: { signal?: AbortSignal }): Promise<AgentDefinition>;
  create(input: AgentDefinitionInput): Promise<AgentDefinition>;
  update(id: string, input: AgentDefinitionInput): Promise<AgentDefinition>;
  changeEnabled(id: string, enabled: boolean): Promise<AgentDefinition>;
  test(id: string, input: AgentInvocationInput): Promise<AgentInvocationResult>;
  invoke(id: string, input: AgentInvocationInput): Promise<AgentInvocationResult>;
  delete(id: string): Promise<boolean>;
  sessions(
    query: {
      page: number;
      size: number;
      keyword?: string;
      agentId?: string;
      state?: AgentSessionState;
    },
    options?: { signal?: AbortSignal },
  ): Promise<AgentPage<AgentSession>>;
  session(id: string, options?: { signal?: AbortSignal }): Promise<AgentSession>;
  invocations(
    query: {
      page: number;
      size: number;
      keyword?: string;
      agentId?: string;
      state?: AgentInvocationState;
    },
    options?: { signal?: AbortSignal },
  ): Promise<AgentPage<AgentInvocation>>;
  voices(
    query: {
      page: number;
      size: number;
      keyword?: string;
      status?: string;
    },
    options?: { signal?: AbortSignal },
  ): Promise<AgentPage<AgentVoiceRecord>>;
}

/** 基于平台 HTTP 传输的通用智能体客户端。 */
export class PlatformAgentClient implements AgentClient {
  /** 创建绑定到当前产品网关和租户上下文的客户端。 */
  constructor(
    private readonly http: PlatformRequestClient,
    private readonly basePath = "/agent",
  ) {}

  definitions(
    query: Parameters<AgentClient["definitions"]>[0],
    options?: { signal?: AbortSignal },
  ): Promise<AgentPage<AgentDefinition>> {
    return this.http.request(`${this.basePath}/definitions`, { query, ...options });
  }

  definition(id: string, options?: { signal?: AbortSignal }): Promise<AgentDefinition> {
    return this.http.request(`${this.basePath}/definitions/${encodeURIComponent(id)}`, options);
  }

  create(input: AgentDefinitionInput): Promise<AgentDefinition> {
    return this.http.request(`${this.basePath}/definitions`, { method: "POST", body: input });
  }

  update(id: string, input: AgentDefinitionInput): Promise<AgentDefinition> {
    return this.http.request(`${this.basePath}/definitions/${encodeURIComponent(id)}`, {
      method: "PUT",
      body: input,
    });
  }

  changeEnabled(id: string, enabled: boolean): Promise<AgentDefinition> {
    return this.http.request(`${this.basePath}/definitions/${encodeURIComponent(id)}/enabled`, {
      method: "PUT",
      query: { enabled },
    });
  }

  test(id: string, input: AgentInvocationInput): Promise<AgentInvocationResult> {
    return this.http.request(`${this.basePath}/definitions/${encodeURIComponent(id)}/test`, {
      method: "POST",
      body: input,
      timeoutMs: 600_000,
    });
  }

  invoke(id: string, input: AgentInvocationInput): Promise<AgentInvocationResult> {
    return this.http.request(`${this.basePath}/definitions/${encodeURIComponent(id)}/invoke`, {
      method: "POST",
      body: input,
      timeoutMs: 600_000,
    });
  }

  delete(id: string): Promise<boolean> {
    return this.http.request(`${this.basePath}/definitions/${encodeURIComponent(id)}`, {
      method: "DELETE",
    });
  }

  sessions(
    query: Parameters<AgentClient["sessions"]>[0],
    options?: { signal?: AbortSignal },
  ): Promise<AgentPage<AgentSession>> {
    return this.http.request(`${this.basePath}/sessions`, { query, ...options });
  }

  session(id: string, options?: { signal?: AbortSignal }): Promise<AgentSession> {
    return this.http.request(`${this.basePath}/sessions/${encodeURIComponent(id)}`, options);
  }

  invocations(
    query: Parameters<AgentClient["invocations"]>[0],
    options?: { signal?: AbortSignal },
  ): Promise<AgentPage<AgentInvocation>> {
    return this.http.request(`${this.basePath}/invocations`, { query, ...options });
  }

  voices(
    query: Parameters<AgentClient["voices"]>[0],
    options?: { signal?: AbortSignal },
  ): Promise<AgentPage<AgentVoiceRecord>> {
    return this.http.request(`${this.basePath}/voices`, { query, ...options });
  }
}
