import { describe, it, expect, vi } from "vitest";
import { renderHook } from "@testing-library/react";

vi.mock("../../../app/hooks/useDataHub", () => ({
  useDataHub: () => ({
    data: null,
    updatedAt: null,
    entry: null,
    hydrated: false,
    write: vi.fn(),
  }),
}));

vi.mock("../../../app/widgets/rss/utils", () => ({
  fetchFeed: vi.fn(() => new Promise(() => {})),
  rssItemTime: () => 0,
}));

import { useRssMulti } from "../../../app/widgets/rss/useRssMulti";

describe("useRssMulti", () => {
  it("returns the same empty items array on every render when there is no data", () => {
    const feeds = [{ label: "A", url: "https://example.com/feed" }];
    const { result, rerender } = renderHook(() => useRssMulti(feeds));
    const first = result.current.items;
    rerender();
    rerender();
    expect(result.current.items).toBe(first);
    expect(first).toHaveLength(0);
  });
});
