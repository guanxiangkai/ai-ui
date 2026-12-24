import { describe, expect, it, vi } from "vitest";
import { createOptionQueries } from "../src/system/option-queries.js";

describe("form options", () => {
  it("coalesces matching paths including empty results and refreshes after expiry", async () => {
    vi.useFakeTimers();
    const queries = createOptionQueries();
    try {
      const source = { listOptions: vi.fn(async () => []) };
      const load = () => queries.load(source, "/roles");
      await Promise.all([load(), load()]);
      await load();
      expect(source.listOptions).toHaveBeenCalledTimes(1);
      await queries.load(source, "/posts");
      await createOptionQueries().load(source, "/roles");
      expect(source.listOptions).toHaveBeenCalledTimes(3);
      vi.advanceTimersByTime(30_001);
      await load();
      expect(source.listOptions).toHaveBeenCalledTimes(4);
    } finally {
      queries.clear();
      vi.useRealTimers();
    }
  });

  it("aborts old access and never reuses late results after clear", async () => {
    const queries = createOptionQueries();
    let aborted = false;
    const pending = Promise.withResolvers<[]>();
    const old = queries.load(
      {
        listOptions: (_path, options) => {
          options?.signal?.addEventListener("abort", () => {
            aborted = true;
          });
          return pending.promise;
        },
      },
      "/roles",
    );
    queries.clear();
    expect(aborted).toBe(true);
    pending.resolve([]);
    await expect(old).rejects.toBeDefined();
    const fresh = [{ label: "new", value: "1" }];
    expect(await queries.load({ listOptions: async () => fresh }, "/roles")).toEqual(fresh);
    queries.clear();
  });

  it("does not retry errors or retain failures", async () => {
    const queries = createOptionQueries();
    const source = {
      listOptions: vi.fn(async () => []).mockRejectedValueOnce(new Error("denied")),
    };
    await expect(queries.load(source, "/roles")).rejects.toThrow("denied");
    expect(source.listOptions).toHaveBeenCalledTimes(1);
    await expect(queries.load(source, "/roles")).resolves.toEqual([]);
    queries.clear();
  });
});
