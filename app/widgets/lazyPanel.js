import { lazy, createElement, useState } from "react";

/**
 * lazyPanel: split click-time UI (a widget's Settings panel, ExpandedView or
 * Add/Edit dialog) into its own chunk, loaded when the user opens it.
 *
 *   const SettingsPanel = lazyPanel(() => import("./Settings"), "Settings");
 *   <Suspense fallback={null}><SettingsPanel.Component {...props} /></Suspense>
 *   <button onPointerEnter={SettingsPanel.preload} onFocus={SettingsPanel.preload}>
 *
 * The import promise is memoized, so a hover preload and the render share one
 * request, and every later preload is free. Once the module has loaded, a new
 * mount renders the panel straight away instead of suspending for a tick. A
 * failed import is forgotten so a later preload or render can try again.
 *
 * Always wrap the Component in a Suspense boundary next to it (around the
 * whole modal shell, fallback={null}), never rely on a boundary higher up:
 * that one would blank the whole canvas.
 *
 * Widget cards stay eager (see AGENTS.md "Lazy loading"): only code that cannot
 * render on first paint goes through this helper.
 *
 * @param {() => Promise<object>} importFn  dynamic import of the module
 * @param {string} [exportName="default"]   export holding the component
 * @returns {{ Component: Function, preload: () => Promise<object> }}
 */
export function lazyPanel(importFn, exportName = "default") {
  let promise = null;
  let loaded = null;

  const load = () => {
    if (!promise) {
      promise = importFn()
        .then((mod) => {
          const component = mod?.[exportName];
          if (!component) {
            throw new Error(`lazyPanel: module has no export "${exportName}"`);
          }
          loaded = component;
          return mod;
        })
        .catch((err) => {
          promise = null;
          throw err;
        });
    }
    return promise;
  };

  const LazyImpl = lazy(() => load().then(() => ({ default: loaded })));

  // Pick the implementation once per mount: swapping the element type on a
  // later render would remount the panel and drop its state.
  function Component(props) {
    const [Impl] = useState(() => loaded || LazyImpl);
    return createElement(Impl, props);
  }
  Component.displayName = `lazyPanel(${exportName})`;

  // Preload is fire-and-forget from event handlers: swallow the rejection here
  // (the render path reports it) but still hand the promise back for callers
  // that want to await it.
  const preload = () => {
    const p = load();
    p.catch(() => {});
    return p;
  };

  return { Component, preload };
}

/**
 * Combine preloads for a control that opens more than one panel:
 * `onPointerEnter={preloadAll(SettingsPanel, ExpandedPanel)}`.
 */
export const preloadAll =
  (...panels) =>
  () => {
    for (const panel of panels) panel?.preload?.();
  };
