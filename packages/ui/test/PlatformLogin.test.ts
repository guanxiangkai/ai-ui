import { mount } from "@vue/test-utils";
import { describe, expect, it } from "vitest";

import PlatformLogin from "../src/PlatformLogin.vue";

describe("PlatformLogin", () => {
  it("校验必填字段后发出登录信息", async () => {
    const wrapper = mount(PlatformLogin);

    await wrapper.get("form").trigger("submit");
    expect(wrapper.text()).toContain("请输入账号和密码");

    await wrapper.get('input[name="username"]').setValue(" tester ");
    await wrapper.get('input[name="password"]').setValue("secret");
    await wrapper.get("form").trigger("submit");

    expect(wrapper.emitted("submit")?.at(0)).toEqual([{ username: "tester", password: "secret" }]);
  });
});

it("标题关联可用，提交中不重复发送", async () => {
  const first = mount(PlatformLogin);
  const second = mount(PlatformLogin, { props: { loading: true } });
  expect(first.get("h1").attributes("id")).toBe(first.attributes("aria-labelledby"));
  expect(second.get("form").attributes("aria-busy")).toBe("true");
  await second.get("form").trigger("submit");
  expect(second.text()).not.toContain("请输入账号和密码");
  expect(second.emitted("submit")).toBeUndefined();
  first.unmount();
  second.unmount();
});
