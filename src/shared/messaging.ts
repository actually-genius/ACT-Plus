import type { RuntimeMessage } from "./types";

function getBrowser(): typeof browser | undefined {
  return (globalThis as { browser?: typeof browser }).browser;
}

export async function sendRuntimeMessage<T = unknown>(msg: RuntimeMessage): Promise<T | undefined> {
  const b = getBrowser();
  if (!b?.runtime?.sendMessage) {
    return undefined;
  }
  try {
    const response = await b.runtime.sendMessage(msg);
    return response as T | undefined;
  } catch {
    return undefined;
  }
}

export async function sendTabMessage<T = unknown>(
  tabId: number,
  msg: RuntimeMessage
): Promise<T | undefined> {
  const b = getBrowser();
  if (!b?.tabs?.sendMessage || !Number.isFinite(tabId) || tabId < 0) {
    return undefined;
  }
  try {
    const response = await b.tabs.sendMessage(tabId, msg);
    return response as T | undefined;
  } catch {
    return undefined;
  }
}
