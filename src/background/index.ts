import type { FrameRole, RuntimeMessage } from "../shared/types";

interface TrackedTabInfo {
  origin: string;
  frameRoles: FrameRole[];
}

export interface StatusResponse {
  type: "ACLG_STATUS_RESPONSE";
  origin: string;
  isConnectTab: boolean;
  frameRoles: FrameRole[];
}

const tabFrames = new Map<number, TrackedTabInfo>();

function extractOrigin(url: string | undefined): string {
  if (!url) return "";
  try {
    const parsed = new URL(url);
    if (parsed.protocol === "http:" || parsed.protocol === "https:") {
      return parsed.origin;
    }
    return "";
  } catch {
    return "";
  }
}

function recordTabFrames(
  tabId: number,
  origin: string,
  frameRoles: FrameRole[]
): void {
  const cleanRoles = frameRoles.filter((role) => role !== "skip");
  if (cleanRoles.length === 0) {
    return;
  }

  const existing = tabFrames.get(tabId);
  if (existing && existing.origin === origin) {
    const merged = new Set<FrameRole>([...existing.frameRoles, ...cleanRoles]);
    tabFrames.set(tabId, { origin, frameRoles: Array.from(merged) });
  } else {
    tabFrames.set(tabId, { origin, frameRoles: Array.from(new Set(cleanRoles)) });
  }
}

async function resolveTabStatus(requestedTabId?: number): Promise<StatusResponse> {
  let tabId = requestedTabId;
  let tabOrigin = "";

  if (typeof browser !== "undefined" && browser.tabs) {
    try {
      if (typeof tabId === "number") {
        const tab = await browser.tabs.get(tabId);
        tabOrigin = extractOrigin(tab.url);
      } else {
        const [activeTab] = await browser.tabs.query({
          active: true,
          currentWindow: true,
        });
        if (activeTab) {
          tabId = activeTab.id;
          tabOrigin = extractOrigin(activeTab.url);
        }
      }
    } catch {
      // Tab may have closed or lacks URL access
    }
  }

  if (typeof tabId !== "number") {
    return {
      type: "ACLG_STATUS_RESPONSE",
      origin: tabOrigin,
      isConnectTab: false,
      frameRoles: [],
    };
  }

  const tracked = tabFrames.get(tabId);
  let frameRoles = tracked?.frameRoles ?? [];
  let origin = tracked?.origin || tabOrigin;

  if (
    tracked &&
    tabOrigin &&
    tracked.origin &&
    tracked.origin !== tabOrigin
  ) {
    // Top-level origin changed; discard stale frame tracking
    tabFrames.delete(tabId);
    frameRoles = [];
    origin = tabOrigin;
  }

  if (frameRoles.length === 0 && typeof browser !== "undefined" && browser.tabs) {
    try {
      const reply = (await browser.tabs.sendMessage(tabId, {
        type: "ACLG_GET_STATUS",
      } satisfies RuntimeMessage)) as Partial<StatusResponse> | undefined;

      if (reply && Array.isArray(reply.frameRoles)) {
        const replyRoles = reply.frameRoles.filter(
          (r): r is FrameRole => r !== "skip"
        );
        if (replyRoles.length > 0) {
          origin = reply.origin || origin;
          recordTabFrames(tabId, origin, replyRoles);
          frameRoles = tabFrames.get(tabId)?.frameRoles ?? replyRoles;
        }
      }
    } catch {
      // Content script not running in this tab (e.g. about:blank, moz-extension:, restricted page)
    }
  }

  return {
    type: "ACLG_STATUS_RESPONSE",
    origin,
    isConnectTab: frameRoles.some((role) => role !== "skip"),
    frameRoles,
  };
}

export function initBackgroundListeners(): void {
  if (typeof browser === "undefined" || !browser.runtime?.onMessage) {
    return;
  }

  browser.runtime.onMessage.addListener((rawMessage, sender) => {
    const msg = rawMessage as RuntimeMessage | undefined;
    if (!msg || typeof msg !== "object" || !("type" in msg)) {
      return undefined;
    }

    if (msg.type === "ACLG_OPEN_OPTIONS") {
      return browser.runtime
        .openOptionsPage()
        .then(() => ({ ok: true }))
        .catch(() => ({ ok: false }));
    }

    if (msg.type === "ACLG_STATUS_RESPONSE") {
      const tabId = sender.tab?.id;
      if (typeof tabId === "number") {
        const origin = msg.origin || extractOrigin(sender.tab?.url);
        if (msg.isConnectTab && msg.frameRoles.length > 0) {
          recordTabFrames(tabId, origin, msg.frameRoles);
        }
      }
      return Promise.resolve({ ok: true });
    }

    if (msg.type === "ACLG_GET_STATUS") {
      return resolveTabStatus(msg.tabId);
    }

    if (msg.type === "ACLG_SHOW_ONBOARDING") {
      return browser.tabs
        .query({ active: true, currentWindow: true })
        .then(async ([activeTab]) => {
          if (typeof activeTab?.id === "number") {
            await browser.tabs.sendMessage(activeTab.id, msg);
            return { ok: true };
          }
          return { ok: false };
        })
        .catch(() => ({ ok: false }));
    }

    return undefined;
  });

  if (browser.tabs?.onRemoved) {
    browser.tabs.onRemoved.addListener((tabId) => {
      tabFrames.delete(tabId);
    });
  }

  if (browser.tabs?.onUpdated) {
    browser.tabs.onUpdated.addListener((tabId, changeInfo) => {
      if (changeInfo.status === "loading" && changeInfo.url) {
        const nextOrigin = extractOrigin(changeInfo.url);
        const prev = tabFrames.get(tabId);
        if (prev && (!nextOrigin || prev.origin !== nextOrigin)) {
          tabFrames.delete(tabId);
        }
      }
    });
  }
}

initBackgroundListeners();
