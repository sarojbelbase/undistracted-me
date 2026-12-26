/**
 * Page side of AI access. A new tab asks the worker to connect now: on its own
 * the worker tries only once a minute, and an AI app that has just been opened
 * answers "open a new tab" until it does.
 */
import { STORAGE_KEYS } from '../constants/storageKeys';

export async function wakeMcpBridge() {
  if (!globalThis.chrome?.storage?.local) return;
  try {
    const stored = await chrome.storage.local.get(STORAGE_KEYS.MCP);
    // Nobody without AI access pays for this: their worker stays asleep.
    if (stored?.[STORAGE_KEYS.MCP]?.enabled) await chrome.runtime.sendMessage({ type: 'MCP_WAKE' });
  } catch {
    /* the minute tick still connects */
  }
}
