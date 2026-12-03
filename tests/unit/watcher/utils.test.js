/**
 * Unit tests for the Page Watcher price helpers: extractFirstPrice,
 * extractPrice and priceDelta.
 */

import { describe, it, expect } from "vitest";
import {
  extractFirstPrice,
  extractPrice,
  priceDelta,
  watchState,
} from "../../../app/widgets/watcher/utils";

describe("extractFirstPrice", () => {
  it("detects common currency formats", () => {
    expect(extractFirstPrice("$1,299.99")).toBe("$1,299.99");
    expect(extractFirstPrice("₹1,299")).toBe("₹1,299");
    expect(extractFirstPrice("Rs. 1,299")).toBe("Rs. 1,299");
    expect(extractFirstPrice("NPR 1,299.00")).toBe("NPR 1,299.00");
    expect(extractFirstPrice("Buy now at $1,299.99 with free shipping")).toBe("$1,299.99");
  });

  it("returns null when there is no recognizable price", () => {
    expect(extractFirstPrice("Hacker News jobs, apply now")).toBeNull();
    expect(extractFirstPrice("")).toBeNull();
    expect(extractFirstPrice("1,299.99")).toBeNull(); // no currency symbol
  });
});

describe("extractPrice", () => {
  it("reads the price from schema.org JSON-LD", () => {
    const html = `<html><head><script type="application/ld+json">{"@type":"Product","offers":{"@type":"Offer","price":"1299.99","priceCurrency":"USD"}}</script></head><body>nav</body></html>`;
    expect(extractPrice(html)).toBe("$1,299.99");
  });

  it("reads the price from meta tags", () => {
    const amazon = `<html><head><meta itemprop="price" content="1299.99"><meta itemprop="priceCurrency" content="USD"></head><body></body></html>`;
    expect(extractPrice(amazon)).toBe("$1,299.99");

    const nike = `<html><head><meta property="og:price:amount" content="170"><meta property="og:price:currency" content="USD"></head><body></body></html>`;
    expect(extractPrice(nike)).toBe("$170");
  });

  it("maps currency codes to symbols", () => {
    const html = `<html><head><meta property="product:price:amount" content="45000"><meta property="product:price:currency" content="NPR"></head><body></body></html>`;
    expect(extractPrice(html)).toBe("रु45,000");
  });

  it("falls back to the first visible currency amount", () => {
    const html = `<html><body><div>header</div><div>Rs. 1,299</div></body></html>`;
    expect(extractPrice(html)).toBe("Rs. 1,299");
  });

  it("returns null for a page with no price", () => {
    const html = `<html><body><div>no money here</div></body></html>`;
    expect(extractPrice(html)).toBeNull();
  });
});

describe("priceDelta", () => {
  it("reports a price drop", () => {
    expect(priceDelta("$1,099.99", "$1,299.99")).toEqual({ dir: "down", text: "$200" });
  });

  it("reports a price rise", () => {
    expect(priceDelta("$1,399.99", "$1,299.99")).toEqual({ dir: "up", text: "$100" });
  });

  it("returns null when either side is not a price or they are equal", () => {
    expect(priceDelta("$1,299.99", "some nav text")).toBeNull();
    expect(priceDelta("$1,299.99", "$1,299.99")).toBeNull();
    expect(priceDelta(null, "$1,299.99")).toBeNull();
  });
});

describe("watchState", () => {
  it("reports changed before any other state", () => {
    expect(watchState({ newChange: true, status: "error", enabled: false, lastCheckedAt: null })).toBe("changed");
  });

  it("reports error before paused, new or ok", () => {
    expect(watchState({ status: "error", enabled: false, lastCheckedAt: "2026-01-01" })).toBe("error");
  });

  it("reports paused when checks are disabled", () => {
    expect(watchState({ enabled: false, lastCheckedAt: "2026-01-01" })).toBe("paused");
  });

  it("reports changed for a paused watch that also has an unread change", () => {
    expect(watchState({ newChange: true, status: "ok", enabled: false, lastCheckedAt: "2026-01-01" })).toBe("changed");
  });

  it("reports error over a paused watch that has never been checked", () => {
    expect(watchState({ status: "error", enabled: false, lastCheckedAt: null })).toBe("error");
  });

  it("reports paused over new when a disabled watch has never been checked", () => {
    expect(watchState({ enabled: false, lastCheckedAt: null })).toBe("paused");
  });

  it("reports new when the page has never been checked", () => {
    expect(watchState({ enabled: true, lastCheckedAt: null })).toBe("new");
  });

  it("reports ok for an enabled watch with a completed check", () => {
    expect(watchState({ enabled: true, lastCheckedAt: "2026-01-01" })).toBe("ok");
  });
});
