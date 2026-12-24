import { useEffect, useState } from "react";
import { fetchPage } from "../../utilities/watcher";
import { isOfflineError } from "../../utilities/online";
import { WATCHER_COPY } from "./copy";
import { problemOf } from "./describe";
import { readPage } from "./reading";

const IDLE = Object.freeze({ status: "idle" });
/** Typing an address stops for this long before the page is opened. */
const PAUSE_MS = 500;

/** What a watch would read on this page, null when it cannot be read. */
export function tryRead(html, watch) {
  try {
    return html ? readPage(html, watch) : null;
  } catch {
    return null;
  }
}

/**
 * Open the page while its watch is being set up, to show what we see on it.
 * @returns {{ status: 'idle'|'busy'|'ok'|'failed', html?: string, title?: string, problem?: string, retry: () => void }}
 */
export function usePagePreview(url) {
  const [page, setPage] = useState(IDLE);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (!url) {
      setPage(IDLE);
      return undefined;
    }
    let current = true;
    setPage({ status: "busy" });
    const open = async () => {
      try {
        const html = await fetchPage(url);
        const { title } = readPage(html, { url, kind: "page" });
        if (current) setPage({ status: "ok", html, title });
      } catch (err) {
        const problem = isOfflineError(err) ? WATCHER_COPY.problem.offline : problemOf(String(err?.message ?? err));
        if (current) setPage({ status: "failed", problem });
      }
    };
    const timer = setTimeout(open, PAUSE_MS);
    return () => {
      current = false;
      clearTimeout(timer);
    };
  }, [url, attempt]);

  return { ...page, retry: () => setAttempt((n) => n + 1) };
}
