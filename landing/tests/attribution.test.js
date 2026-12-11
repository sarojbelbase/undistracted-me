import { describe, it, expect } from "vitest";
import {
  classifySource,
  buildFirstTouch,
  saveFirstTouch,
  readFirstTouch,
  decorateStoreUrl,
  isKnownSource,
  storeFromUrl,
} from "../src/lib/attribution.js";
import { site } from "../src/data/site.js";

const origin = "https://undistracted.me";
const mem = () => {
  const m = new Map();
  return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, v) };
};

describe("classifySource", () => {
  it("prefers utm_source over referrer", () => {
    const r = classifySource({ search: "?utm_source=ph&utm_medium=launch", referrer: "https://reddit.com/", origin });
    expect(r.source).toBe("ph");
    expect(r.medium).toBe("launch");
  });
  it.each([
    ["https://chatgpt.com/", "chatgpt", "ai"],
    ["https://www.perplexity.ai/search?q=x", "perplexity", "ai"],
    ["https://gemini.google.com/app", "gemini", "ai"],
    ["https://www.producthunt.com/posts/x", "producthunt", "referral"],
    ["https://old.reddit.com/r/x", "reddit", "social"],
    ["https://l.instagram.com/?u=x", "instagram", "social"],
    ["https://t.co/abc", "x", "social"],
    ["https://www.google.com.np/", "google", "search"],
    ["https://chromewebstore.google.com/detail/x", "chrome_web_store", "referral"],
    ["https://addons.mozilla.org/en-US/x", "amo", "referral"],
    ["https://example.org/post", "example.org", "referral"],
  ])("classifies %s", (referrer, source, medium) => {
    const r = classifySource({ referrer, origin });
    expect(r.source).toBe(source);
    expect(r.medium).toBe(medium);
  });
  it("is direct with no signals and ignores same-origin referrers", () => {
    expect(classifySource({ origin }).source).toBe("direct");
    expect(classifySource({ referrer: "https://undistracted.me/blog/", origin })).toMatchObject({
      source: "direct",
      medium: "none",
    });
  });
  it("strips query strings and clips values to 40 chars", () => {
    const r = classifySource({
      search: "?utm_source=" + "a".repeat(80),
      referrer: "https://example.org/a/b?token=secret",
      origin,
    });
    expect(r.source).toHaveLength(40);
    expect(r.referrer).toBe("example.org/a/b");
  });
});

describe("first touch storage", () => {
  it("saves only when absent", () => {
    const s = mem();
    const a = buildFirstTouch({ search: "?utm_source=a", origin, pathname: "/" });
    const b = buildFirstTouch({ search: "?utm_source=b", origin, pathname: "/" });
    saveFirstTouch(s, a);
    expect(saveFirstTouch(s, b).source).toBe("a");
    expect(readFirstTouch(s).source).toBe("a");
  });
});

describe("decorateStoreUrl", () => {
  const ft = { source: "chatgpt", medium: "ai" };
  it("adds utm params and keeps existing ones", () => {
    const u = new URL(decorateStoreUrl(site.chromeUrl + "?utm_medium=x", ft, "hero"));
    expect(u.searchParams.get("utm_source")).toBe("chatgpt");
    expect(u.searchParams.get("utm_medium")).toBe("x");
    expect(u.searchParams.get("utm_campaign")).toBe("landing_hero");
  });
  it("caps every value at 40 chars", () => {
    const u = new URL(decorateStoreUrl(site.firefoxUrl, { source: "s".repeat(90), medium: "m" }, "p".repeat(90)));
    for (const v of u.searchParams.values()) expect(v.length).toBeLessThanOrEqual(40);
  });
  it("leaves non-store urls alone and maps store hosts", () => {
    expect(decorateStoreUrl("https://example.com/", ft, "hero")).toBe("https://example.com/");
    expect(storeFromUrl(site.chromeUrl)).toBe("chrome");
    expect(storeFromUrl(site.firefoxUrl)).toBe("firefox");
    expect(storeFromUrl(site.webAppUrl)).toBe("web");
  });
});

describe("isKnownSource", () => {
  it("is true only for a real source", () => {
    expect(isKnownSource({ source: "reddit" })).toBe(true);
    expect(isKnownSource({ source: "direct" })).toBe(false);
    expect(isKnownSource(null)).toBe(false);
  });
});

describe("web app links carry ph_did", () => {
  const ft = { source: "producthunt", medium: "launch" };
  const did = "0193a1b2-c3d4-7e5f-8a9b-0c1d2e3f4a5b";
  it("adds ph_did to app.undistracted.me only", () => {
    expect(new URL(decorateStoreUrl(site.webAppUrl, ft, "hero", did)).searchParams.get("ph_did")).toBe(did);
    expect(new URL(decorateStoreUrl(site.chromeUrl, ft, "hero", did)).searchParams.has("ph_did")).toBe(false);
  });
  it("ignores a malformed id", () => {
    expect(new URL(decorateStoreUrl(site.webAppUrl, ft, "hero", "bad id!")).searchParams.has("ph_did")).toBe(false);
  });
});
