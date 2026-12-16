import { flushPromises, mount } from "@vue/test-utils";
import { describe, expect, it, vi } from "vitest";
import PlatformAgent from "../src/PlatformAgent.vue";

function fakeClient() {
  return {
    definitions: vi.fn().mockResolvedValue({ records: [], total: 0 }),
    definition: vi.fn(),
    create: vi.fn(),
    update: vi.fn(),
    delete: vi.fn(),
    test: vi.fn(),
    invoke: vi.fn(),
    changeEnabled: vi.fn(),
    sessions: vi.fn().mockResolvedValue({ records: [], total: 0 }),
    session: vi.fn(),
    invocations: vi.fn(),
    voices: vi.fn(),
  };
}
const definitionPermission = "agent:definition:list";
const sessionPermission = "agent:session:list";
const global = {
  directives: { loading: () => undefined },
  stubs: {
    AgentDefinitionTable: { props: ["rows"], template: "<div>{{rows[0].agentName}}</div>" },
    AgentDefinitionDialog: true,
    AgentProtocolTestDialog: true,
    AgentSessionDetailDialog: true,
  },
};

describe("智能体查询", () => {
  it("撤权会清除已展示的行，关闭所有入口，恢复后仅查询可见分类", async () => {
    const client = fakeClient();
    client.definitions.mockResolvedValue({ records: [{ agentName: "已有定义" }], total: 1 });
    const view = mount(PlatformAgent, {
      props: { client, permissions: [definitionPermission] },
      global,
    });
    await flushPromises();
    expect(view.text()).toContain("已有定义");
    await view.setProps({ permissions: [] });
    expect(view.text()).not.toContain("已有定义");
    expect(view.text()).toContain("暂无查看权限");
    expect(view.find("button").exists()).toBe(false);
    await view.setProps({ permissions: [sessionPermission] });
    await flushPromises();
    expect(view.get("nav button").attributes("aria-pressed")).toBe("true");
    expect(client.sessions).toHaveBeenCalledOnce();
    expect(client.definitions).toHaveBeenCalledOnce();
    view.unmount();
  });
  it("切换分类和卸载会取消旧请求，过期回调不会进入错误状态", async () => {
    const client = fakeClient();
    const old = Promise.withResolvers<never>();
    client.definitions.mockReturnValue(old.promise);
    client.sessions.mockReturnValue(new Promise(() => undefined));
    const view = mount(PlatformAgent, {
      props: { client, permissions: [definitionPermission, sessionPermission] },
      global,
    });
    const first = client.definitions.mock.calls[0]?.[1].signal as AbortSignal;
    await view.findAll("nav button")[1]?.trigger("click");
    expect(first.aborted).toBe(true);
    old.reject(new Error("已过期"));
    await flushPromises();
    expect(view.text()).not.toContain("已过期");
    const second = client.sessions.mock.calls[0]?.[1].signal as AbortSignal;
    view.unmount();
    expect(second.aborted).toBe(true);
  });
  it("展示可重试的失败状态，重试成功后区分空结果", async () => {
    const client = fakeClient();
    client.definitions.mockRejectedValueOnce(new Error("加载超时"));
    const view = mount(PlatformAgent, {
      props: { client, permissions: [definitionPermission] },
      global,
    });
    await flushPromises();
    expect(view.get('[role="alert"]').text()).toContain("加载超时");
    await view.get('[role="alert"] button').trigger("click");
    await flushPromises();
    expect(client.definitions).toHaveBeenCalledTimes(2);
    expect(view.text()).toContain("没有匹配的记录");
    view.unmount();
  });
});

it("同一客户端切换租户时取消旧请求，晚到记录不会显示在新租户中", async () => {
  const client = fakeClient();
  const old = Promise.withResolvers<{ records: { agentName: string }[]; total: number }>();
  client.definitions.mockReturnValueOnce(old.promise);
  const view = mount(PlatformAgent, {
    props: { client, permissions: ["agent:definition:*"], contextKey: "tenant-a" },
    global,
  });
  const signal = client.definitions.mock.calls[0]?.[1].signal as AbortSignal;
  await view.setProps({ contextKey: "tenant-b" });
  expect(signal.aborted).toBe(true);
  old.resolve({ records: [{ agentName: "原租户" }], total: 1 });
  await flushPromises();
  expect(client.definitions).toHaveBeenCalledTimes(2);
  expect(view.text()).not.toContain("原租户");
  expect(view.text()).toContain("没有匹配的记录");
  view.unmount();
});

it("替换策略后撤销分类，同权限的放行策略不能越过基础授权", async () => {
  const client = fakeClient();
  const view = mount(PlatformAgent, {
    props: { client, permissions: [definitionPermission], permissionPolicy: () => true },
    global,
  });
  await flushPromises();
  expect(client.definitions).toHaveBeenCalledOnce();
  expect(view.text()).not.toContain("新建智能体");
  expect(client.sessions).not.toHaveBeenCalled();
  await view.setProps({ permissionPolicy: () => false });
  expect(view.text()).toContain("暂无查看权限");
  expect(view.find("button").exists()).toBe(false);
  await view.setProps({ permissions: [], permissionPolicy: () => true });
  expect(view.text()).toContain("暂无查看权限");
  expect(client.definitions).toHaveBeenCalledOnce();
  view.unmount();
});
