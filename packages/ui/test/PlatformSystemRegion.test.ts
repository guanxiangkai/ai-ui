import { defineComponent, h, ref } from "vue";
import { flushPromises, mount } from "@vue/test-utils";
import { describe, expect, it, vi } from "vitest";
import type { SystemClient, SystemRegion } from "@guanxiangkai/platform-client";

import PlatformSystemRegion from "../src/system/PlatformSystemRegion.vue";

function deferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (reason: unknown) => void;
  const promise = new Promise<T>((resolvePromise, rejectPromise) => {
    resolve = resolvePromise;
    reject = rejectPromise;
  });
  return { promise, resolve, reject };
}

function region(id: string, regionName: string): SystemRegion {
  return {
    id,
    regionName,
    regionCode: id,
    regionLevel: "province",
    parentId: "0",
    enabled: true,
  };
}

describe("PlatformSystemRegion", () => {
  it("忽略乱序列表的旧错误，只提交最新查询结果", async () => {
    const first = deferred<SystemRegion[]>();
    const second = deferred<SystemRegion[]>();
    const getRegionTree = vi
      .fn()
      .mockReturnValueOnce(first.promise)
      .mockReturnValueOnce(second.promise);
    const client = { getRegionTree } as Pick<SystemClient, "getRegionTree"> as SystemClient;
    const wrapper = mount(PlatformSystemRegion, {
      props: { client },
      global: { directives: { loading: () => undefined } },
    });

    const searchButton = wrapper.findAll("button").find((button) => button.text() === "查询");
    if (!searchButton) throw new Error("区域页未渲染查询按钮");
    await searchButton.trigger("click");
    second.resolve([region("latest", "最新区域")]);
    await flushPromises();
    first.reject(new Error("旧查询失败"));
    await flushPromises();

    expect(wrapper.text()).toContain("最新区域");
    expect(wrapper.text()).not.toContain("旧查询失败");
    wrapper.unmount();
  });

  it("切换为新增区域后不回填已关闭编辑详情的旧响应", async () => {
    const detail = deferred<SystemRegion>();
    const client = {
      getRegionTree: vi.fn().mockResolvedValue([region("region-1", "列表区域")]),
      getRegion: vi.fn().mockReturnValue(detail.promise),
    } as Pick<SystemClient, "getRegionTree" | "getRegion"> as SystemClient;
    const wrapper = mount(PlatformSystemRegion, {
      props: {
        client,
        permissions: ["system:region:add", "system:region:edit"],
      },
      attachTo: document.body,
      global: { directives: { loading: () => undefined } },
    });
    await flushPromises();

    const editButton = wrapper.findAll("button").find((button) => button.text() === "编辑");
    const createButton = wrapper
      .findAll("button")
      .find((button) => button.text() === "新增顶级区域");
    if (!editButton || !createButton) throw new Error("区域页未渲染编辑或新增操作");
    await editButton.trigger("click");
    const dialogButtons = Array.from(
      document.querySelectorAll<HTMLButtonElement>(".el-dialog button"),
    );
    const cancelButton = dialogButtons.find((button) => button.textContent?.trim() === "取消");
    if (!cancelButton) throw new Error("区域编辑弹窗未渲染取消操作");
    cancelButton.click();
    await flushPromises();
    await createButton.trigger("click");
    detail.resolve({ ...region("region-1", "过期详情"), shortName: "旧简称" });
    await flushPromises();

    const dialogInputs = Array.from(
      document.querySelectorAll<HTMLInputElement>(".el-dialog input"),
    );
    expect(dialogInputs.some((input) => input.value === "过期详情")).toBe(false);
    expect(dialogInputs.some((input) => input.value === "旧简称")).toBe(false);
    wrapper.unmount();
  });
});

it.each(["切换身份", "产品撤权"])("校验等待期间%s，旧表单不能发起新增", async (reason) => {
  const gate = deferred<boolean>();
  const validate = vi.fn(() => gate.promise);
  const form = defineComponent({
    setup(_props, { expose }) {
      expose({ validate });
      return () => h("div", "表单校验中");
    },
  });
  const client = {
    getRegionTree: vi.fn().mockResolvedValue([]),
    createRegion: vi.fn(),
  } as unknown as SystemClient;
  const writable = ref(true);
  const wrapper = mount(PlatformSystemRegion, {
    props: { client, contextKey: "a", superAdmin: true, permissionPolicy: () => writable.value },
    attachTo: document.body,
    global: { directives: { loading: () => undefined }, stubs: { ElForm: form } },
  });
  await flushPromises();
  const trigger = wrapper.findAll("button").find((b) => b.text() === "新增顶级区域");
  if (!trigger) throw new Error("缺少区域入口");
  await trigger.trigger("click");
  await flushPromises();
  const save = Array.from(document.querySelectorAll<HTMLButtonElement>(".el-dialog button")).find(
    (button) => button.textContent?.trim() === "保存",
  );
  if (!save) throw new Error("缺少保存入口");
  save.click();
  expect(validate).toHaveBeenCalledOnce();
  if (reason === "切换身份") await wrapper.setProps({ contextKey: "b" });
  else writable.value = false;
  await flushPromises();
  gate.resolve(true);
  await flushPromises();
  expect(client.createRegion).not.toHaveBeenCalled();
  if (reason === "产品撤权") expect(trigger.attributes("disabled")).toBeDefined();
  wrapper.unmount();
});

it("等待确认期间切换到同权限身份，不以新身份执行旧删除", async () => {
  const client = {
    getRegionTree: vi.fn().mockResolvedValue([region("a", "原区域")]),
    deleteRegion: vi.fn(),
  } as unknown as SystemClient;
  const wrapper = mount(PlatformSystemRegion, {
    props: { client, contextKey: 1, permissions: ["system:region:delete"] },
    global: { directives: { loading: () => undefined } },
  });
  try {
    await flushPromises();
    const remove = wrapper.findAll("button").find((b) => b.text() === "删除");
    if (!remove) throw new Error("缺少删除入口");
    await remove.trigger("click");
    await flushPromises();
    const confirm = document.querySelector<HTMLButtonElement>(
      ".el-message-box .el-button--primary",
    );
    if (!confirm) throw new Error("缺少确认入口");
    await wrapper.setProps({ contextKey: 2 });
    confirm.click();
    await flushPromises();
    expect(client.deleteRegion).not.toHaveBeenCalled();
  } finally {
    wrapper.unmount();
  }
});
