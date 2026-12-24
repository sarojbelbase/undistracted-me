import { describe, it, expect, vi } from "vitest";
import { renderHook, waitFor } from "@testing-library/react";

const hub = vi.hoisted(() => ({ data: null, updatedAt: null, entry: null, hydrated: false, write: () => {} }));
const net = vi.hoisted(() => ({ online: true }));
vi.mock("../../../app/hooks/useDataHub", () => ({ useDataHub: () => hub }));
vi.mock("../../../app/hooks/useOnline", () => ({ useOnline: () => net.online }));

vi.mock("../../../app/widgets/rss/utils", () => ({
  fetchFeed: vi.fn(() => new Promise(() => {})),
  rssItemTime: () => 0,
}));

import { useRssMulti } from "../../../app/widgets/rss/useRssMulti";
import { fetchFeed } from "../../../app/widgets/rss/utils";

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

  it("asks for nothing without internet and loads by itself when it is back", async () => {
    Object.assign(hub, { hydrated: true });
    net.online = false;
    const feeds = [{ label: "A", url: "https://example.com/feed" }];
    const { result, rerender } = renderHook(() => useRssMulti(feeds));
    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(result.current.offline).toBe(true);
    expect(fetchFeed).not.toHaveBeenCalled();
    net.online = true;
    rerender();
    await waitFor(() => expect(fetchFeed).toHaveBeenCalledTimes(1));
    expect(result.current.offline).toBe(false);
  });
});
