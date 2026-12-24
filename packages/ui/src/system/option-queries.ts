import { QueryClient } from "@tanstack/query-core";
import type { SystemOption } from "@guanxiangkai/platform-client";

interface OptionSource {
  listOptions(path: string, options?: { signal?: AbortSignal }): Promise<SystemOption[]>;
}

// One client per form. watchSystemAccess clears it on identity or grant changes.
export function createOptionQueries() {
  const queries = new QueryClient();
  return {
    load(source: OptionSource, path: string) {
      return queries.fetchQuery({
        queryKey: ["options", path],
        queryFn: ({ signal }) => source.listOptions(path, { signal }),
        staleTime: 30_000,
        gcTime: 60_000,
        retry: false,
        networkMode: "always",
      });
    },
    clear() {
      queries.clear();
    },
  };
}
