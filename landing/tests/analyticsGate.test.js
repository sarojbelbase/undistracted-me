import { describe, it, expect } from "vitest";
import { isDevHost, shouldLoadPostHog } from "../src/lib/analyticsGate.js";

describe("landing analytics gate", () => {
  it("skips dev and preview hosts", () => {
    for (const h of ["localhost", "127.0.0.1", "tree.localhost", "app.test", "192.168.0.3", "undistracted-me-landing.pages.dev"]) {
      expect(isDevHost(h)).toBe(true);
      expect(shouldLoadPostHog({ hostname: h })).toBe(false);
    }
  });

  it("loads on the real site", () => {
    expect(shouldLoadPostHog({ hostname: "undistracted.me", search: "?utm_source=x" })).toBe(true);
    expect(shouldLoadPostHog({ hostname: "www.undistracted.me" })).toBe(true);
  });

  it("skips pages opened by an unpacked extension build", () => {
    expect(shouldLoadPostHog({ hostname: "undistracted.me", search: "?iid=a&dev=1" })).toBe(false);
    expect(shouldLoadPostHog({ hostname: "undistracted.me", search: "?iid=a&dev=0" })).toBe(true);
  });

  it("PUBLIC_TELEMETRY_IN_DEV forces it on", () => {
    expect(shouldLoadPostHog({ hostname: "localhost", inDev: true })).toBe(true);
  });

  it("matches the app's host list", async () => {
    const app = await import("../../app/utilities/telemetry/environment.js");
    for (const h of ["localhost", "0.0.0.0", "[::1]", "10.1.2.3", "172.16.0.1", "x.local", "undistracted.me", "172.32.0.1", "app.undistracted.me"]) {
      expect(isDevHost(h)).toBe(app.isDevHost(h));
    }
  });
});
