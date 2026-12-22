import { describe, it, expect, beforeEach } from "vitest";
import {
  DEFAULT_WIDGET_TYPES,
  defaultWidgetInstances,
  seedWidgetInstancesIfEmpty,
} from "../../../app/store/seedWidgetInstances";
import { useWidgetInstancesStore } from "../../../app/store/useWidgetInstancesStore";
import { WIDGET_REGISTRY } from "../../../app/widgets";

describe("seedWidgetInstancesIfEmpty", () => {
  beforeEach(() => {
    useWidgetInstancesStore.setState({ instances: [] });
  });

  it("seeds only starter widgets on a fresh install", () => {
    seedWidgetInstancesIfEmpty();
    const types = useWidgetInstancesStore.getState().instances.map((i) => i.type);
    expect(types.length).toBeGreaterThan(0);
    // The web build drops extension-only widgets (quick access), so the seed is
    // a subset of the six starters, never anything outside them.
    for (const type of types) expect(DEFAULT_WIDGET_TYPES).toContain(type);
    expect(types).toEqual(defaultWidgetInstances().map((i) => i.type));
  });

  it("names six widgets that all exist in the registry", () => {
    const registered = new Set(WIDGET_REGISTRY.map((w) => w.type));
    expect(DEFAULT_WIDGET_TYPES).toHaveLength(6);
    for (const type of DEFAULT_WIDGET_TYPES) expect(registered.has(type)).toBe(true);
  });

  it("leaves an existing layout alone", () => {
    useWidgetInstancesStore.setState({ instances: [{ id: "rss", type: "rss" }] });
    seedWidgetInstancesIfEmpty();
    expect(useWidgetInstancesStore.getState().instances).toEqual([{ id: "rss", type: "rss" }]);
  });
});
