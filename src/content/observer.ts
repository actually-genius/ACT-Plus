import { SHADOW_HOST_ID } from "@/shared/constants";

export interface DomObserverController {
  start(root: Element): void;
  stop(): void;
}

function isExtensionOwnedNode(node: Element): boolean {
  if (
    node.id === SHADOW_HOST_ID ||
    node.id === "aclg-font-faces" ||
    node.tagName.toLowerCase() === "gl-fx" ||
    node.classList.contains("aclg-icon")
  ) {
    return true;
  }

  for (const cls of node.classList) {
    if (cls.startsWith("aclg-")) {
      return true;
    }
  }

  if (node.closest(`#${SHADOW_HOST_ID}, gl-fx`)) {
    return true;
  }

  return false;
}

export function createDomObserver(
  onBatch: (addedNodes: Element[]) => void
): DomObserverController {
  let observer: MutationObserver | null = null;
  let pendingNodes: Element[] = [];
  let rafId: number | null = null;
  let timerId: ReturnType<typeof setTimeout> | null = null;
  const processed = new WeakSet<Element>();
  const queued = new WeakSet<Element>();

  const cancelScheduled = () => {
    if (rafId !== null && typeof cancelAnimationFrame === "function") {
      cancelAnimationFrame(rafId);
      rafId = null;
    }
    if (timerId !== null) {
      clearTimeout(timerId);
      timerId = null;
    }
  };

  const flush = () => {
    rafId = null;
    timerId = null;
    if (pendingNodes.length === 0) return;

    const batch: Element[] = [];
    for (const el of pendingNodes) {
      queued.delete(el);
      if (!el.isConnected || processed.has(el) || isExtensionOwnedNode(el)) {
        continue;
      }
      processed.add(el);
      batch.push(el);
    }
    pendingNodes = [];

    if (batch.length > 0) {
      onBatch(batch);
    }
  };

  const scheduleFlush = () => {
    if (rafId !== null || timerId !== null) return;
    if (typeof requestAnimationFrame === "function") {
      rafId = requestAnimationFrame(flush);
    } else {
      timerId = setTimeout(flush, 16);
    }
  };

  return {
    start(root: Element): void {
      if (observer) {
        observer.disconnect();
      }
      cancelScheduled();
      pendingNodes = [];

      observer = new MutationObserver((mutations) => {
        let added = false;
        for (const mutation of mutations) {
          const target = mutation.target;
          if (target instanceof Element && isExtensionOwnedNode(target)) {
            continue;
          }

          if (mutation.type === "childList") {
            for (const node of mutation.addedNodes) {
              if (!(node instanceof Element)) continue;
              if (isExtensionOwnedNode(node)) continue;
              if (processed.has(node) || queued.has(node)) continue;
              queued.add(node);
              pendingNodes.push(node);
              added = true;
            }
          } else if (mutation.type === "attributes" && target instanceof Element) {
            if (!isExtensionOwnedNode(target) && !queued.has(target)) {
              // Allow re-evaluation of toggled buttons (e.g. fullscreen / mute / hand)
              processed.delete(target);
              queued.add(target);
              pendingNodes.push(target);
              added = true;
            }
          } else if (mutation.type === "characterData" && target.parentElement) {
            const parent = target.parentElement;
            if (!isExtensionOwnedNode(parent) && !queued.has(parent)) {
              processed.delete(parent);
              queued.add(parent);
              pendingNodes.push(parent);
              added = true;
            }
          }
        }
        if (added) {
          scheduleFlush();
        }
      });

      observer.observe(root, {
        childList: true,
        subtree: true,
        characterData: true,
        attributes: true,
        attributeFilter: ["aria-pressed", "aria-label", "title", "class"],
      });
    },

    stop(): void {
      if (observer) {
        observer.disconnect();
        observer = null;
      }
      cancelScheduled();
      pendingNodes = [];
    },
  };
}
