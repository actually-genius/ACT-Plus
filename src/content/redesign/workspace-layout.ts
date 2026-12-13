const DATA_ATTR_ORIG_STYLE = "data-aclg-orig-pod-style";
const DATA_ATTR_MANAGED = "data-aclg-workspace-managed";
const RESIZER_CLASS = "aclg-workspace-resizer";
const STORAGE_WIDTH_PREFIX = "aclg:chat-width:";

const DEFAULT_SIDE_WIDTH = 316;
const MIN_SIDE_WIDTH = 220;
const MAX_SIDE_WIDTH = 460;
const WORKSPACE_PADDING = 8;
const PANEL_GAP = 8;

let activeSideWidth: number | null = null;
let dragCleanup: (() => void) | null = null;

function loadSavedWidth(origin: string): number {
  if (activeSideWidth !== null) return activeSideWidth;
  try {
    const raw = window.localStorage?.getItem(`${STORAGE_WIDTH_PREFIX}${origin}`);
    if (raw) {
      const parsed = Number.parseFloat(raw);
      if (Number.isFinite(parsed) && parsed >= MIN_SIDE_WIDTH && parsed <= MAX_SIDE_WIDTH) {
        activeSideWidth = parsed;
        return parsed;
      }
    }
  } catch {
    // Ignore storage access issues in restricted contexts
  }
  return DEFAULT_SIDE_WIDTH;
}

function persistWidth(origin: string, width: number): void {
  activeSideWidth = width;
  try {
    window.localStorage?.setItem(`${STORAGE_WIDTH_PREFIX}${origin}`, String(Math.round(width)));
  } catch {
    // Ignore storage access issues
  }
}

function getAllVisiblePods(doc: Document): HTMLElement[] {
  const pods = Array.from(
    doc.querySelectorAll<HTMLElement>('[id^="connectPod"], [class^="pod--"], [class*=" pod--"]')
  );
  const unique = Array.from(new Set(pods));
  return unique.filter((pod) => {
    if (!pod.isConnected) return false;
    const style = doc.defaultView?.getComputedStyle(pod);
    if (!style || style.display === "none" || style.visibility === "hidden") return false;
    const rect = pod.getBoundingClientRect();
    return rect.width > 40 && rect.height > 40;
  });
}

function isPodFullscreen(pod: HTMLElement): boolean {
  if (pod.className && /fullContent--/i.test(pod.className)) return true;
  const w = pod.style.width ?? "";
  const h = pod.style.height ?? "";
  return w.includes("100%") && h.includes("100%") && pod.style.left === "0%";
}

function findPrimaryAndSidePods(
  doc: Document,
  pods: HTMLElement[],
  stageWidth: number
): { primaryPod: HTMLElement; sidePod: HTMLElement; sideOnRight: boolean } | null {
  if (pods.length !== 2 || stageWidth < 1024) {
    return null;
  }

  for (const pod of pods) {
    if (isPodFullscreen(pod)) return null;
  }

  const [a, b] = pods;
  const ra = a.getBoundingClientRect();
  const rb = b.getBoundingClientRect();

  // Confirm pods are side-by-side (substantial vertical overlap)
  const overlapY = Math.min(ra.bottom, rb.bottom) - Math.max(ra.top, rb.top);
  const minHeight = Math.min(ra.height, rb.height);
  if (overlapY < minHeight * 0.7) {
    return null;
  }

  const aIsShare = Boolean(a.querySelector('[class*="shareContent--"], [class*="whiteboardWrapper--"]'));
  const bIsShare = Boolean(b.querySelector('[class*="shareContent--"], [class*="whiteboardWrapper--"]'));
  const aIsSideChat = Boolean(a.querySelector('#chatPod, [class*="chatPod--"], #attendeePodContainerDiv'));
  const bIsSideChat = Boolean(b.querySelector('#chatPod, [class*="chatPod--"], #attendeePodContainerDiv'));

  let primaryPod: HTMLElement | null = null;
  let sidePod: HTMLElement | null = null;

  if (aIsShare && bIsSideChat) {
    primaryPod = a;
    sidePod = b;
  } else if (bIsShare && aIsSideChat) {
    primaryPod = b;
    sidePod = a;
  } else if (aIsSideChat && ra.width < stageWidth * 0.3 && rb.width > stageWidth * 0.55) {
    primaryPod = b;
    sidePod = a;
  } else if (bIsSideChat && rb.width < stageWidth * 0.3 && ra.width > stageWidth * 0.55) {
    primaryPod = a;
    sidePod = b;
  }

  if (!primaryPod || !sidePod) {
    return null;
  }

  const primaryRect = primaryPod.getBoundingClientRect();
  const sideRect = sidePod.getBoundingClientRect();
  const sideOnRight = sideRect.left >= primaryRect.left;

  return { primaryPod, sidePod, sideOnRight };
}

function ensureOrigStyleSaved(pod: HTMLElement): void {
  if (!pod.hasAttribute(DATA_ATTR_ORIG_STYLE)) {
    pod.setAttribute(DATA_ATTR_ORIG_STYLE, pod.getAttribute("style") ?? "");
  }
  pod.setAttribute(DATA_ATTR_MANAGED, "true");
}

function applySplitGeometry(
  primaryPod: HTMLElement,
  sidePod: HTMLElement,
  sideOnRight: boolean,
  sideWidth: number
): void {
  ensureOrigStyleSaved(primaryPod);
  ensureOrigStyleSaved(sidePod);

  const clamped = Math.max(MIN_SIDE_WIDTH, Math.min(MAX_SIDE_WIDTH, Math.round(sideWidth)));
  const primaryWidthExpr = `calc(100% - ${clamped + WORKSPACE_PADDING * 2 + PANEL_GAP}px)`;
  const fullHeightExpr = `calc(100% - ${WORKSPACE_PADDING * 2}px)`;

  primaryPod.style.top = `${WORKSPACE_PADDING}px`;
  primaryPod.style.height = fullHeightExpr;
  primaryPod.style.width = primaryWidthExpr;

  sidePod.style.top = `${WORKSPACE_PADDING}px`;
  sidePod.style.height = fullHeightExpr;
  sidePod.style.width = `${clamped}px`;

  if (sideOnRight) {
    primaryPod.style.left = `${WORKSPACE_PADDING}px`;
    sidePod.style.left = `calc(100% - ${clamped + WORKSPACE_PADDING}px)`;
  } else {
    sidePod.style.left = `${WORKSPACE_PADDING}px`;
    primaryPod.style.left = `${WORKSPACE_PADDING + clamped + PANEL_GAP}px`;
  }
}

function mountResizerHandle(
  doc: Document,
  stageParent: HTMLElement,
  primaryPod: HTMLElement,
  sidePod: HTMLElement,
  sideOnRight: boolean,
  origin: string,
  initialWidth: number
): void {
  let handle = stageParent.querySelector<HTMLDivElement>(`.${RESIZER_CLASS}`);
  if (!handle) {
    handle = doc.createElement("div");
    handle.className = RESIZER_CLASS;
    handle.setAttribute("role", "separator");
    handle.setAttribute("aria-orientation", "vertical");
    handle.setAttribute("aria-label", "Resize chat panel");
    handle.title = "Drag to resize panel (double-click to reset)";
    stageParent.appendChild(handle);
  }

  const positionHandle = (w: number) => {
    handle!.style.top = `${WORKSPACE_PADDING + 12}px`;
    handle!.style.height = `calc(100% - ${(WORKSPACE_PADDING + 12) * 2}px)`;
    if (sideOnRight) {
      handle!.style.left = `calc(100% - ${w + WORKSPACE_PADDING + PANEL_GAP / 2 + 4}px)`;
    } else {
      handle!.style.left = `${WORKSPACE_PADDING + w + PANEL_GAP / 2 - 4}px`;
    }
  };

  positionHandle(initialWidth);

  if (dragCleanup) {
    dragCleanup();
    dragCleanup = null;
  }

  const onPointerDown = (e: PointerEvent) => {
    e.preventDefault();
    const startX = e.clientX;
    const startWidth = sidePod.getBoundingClientRect().width;
    handle!.setAttribute("data-dragging", "true");

    const onMove = (moveEvt: PointerEvent) => {
      const dx = moveEvt.clientX - startX;
      const nextWidth = sideOnRight ? startWidth - dx : startWidth + dx;
      const clamped = Math.max(MIN_SIDE_WIDTH, Math.min(MAX_SIDE_WIDTH, Math.round(nextWidth)));
      applySplitGeometry(primaryPod, sidePod, sideOnRight, clamped);
      positionHandle(clamped);
    };

    const onUp = () => {
      handle!.removeAttribute("data-dragging");
      doc.removeEventListener("pointermove", onMove);
      doc.removeEventListener("pointerup", onUp);
      const finalWidth = Math.round(sidePod.getBoundingClientRect().width);
      persistWidth(origin, finalWidth);
      // Notify Adobe Connect stage listeners so canvas/SVG resizers recompute cleanly
      doc.defaultView?.dispatchEvent(new Event("resize"));
    };

    doc.addEventListener("pointermove", onMove);
    doc.addEventListener("pointerup", onUp);
  };

  const onDblClick = () => {
    applySplitGeometry(primaryPod, sidePod, sideOnRight, DEFAULT_SIDE_WIDTH);
    positionHandle(DEFAULT_SIDE_WIDTH);
    persistWidth(origin, DEFAULT_SIDE_WIDTH);
    doc.defaultView?.dispatchEvent(new Event("resize"));
  };

  handle.addEventListener("pointerdown", onPointerDown);
  handle.addEventListener("dblclick", onDblClick);

  dragCleanup = () => {
    handle?.removeEventListener("pointerdown", onPointerDown);
    handle?.removeEventListener("dblclick", onDblClick);
  };
}

export function syncWorkspaceLayout(doc: Document, origin: string): void {
  const pods = getAllVisiblePods(doc);
  if (pods.length === 0) return;

  const stageParent = pods[0].parentElement;
  if (!stageParent) return;

  const stageWidth = stageParent.getBoundingClientRect().width || doc.defaultView?.innerWidth || 0;
  const split = findPrimaryAndSidePods(doc, pods, stageWidth);

  if (!split) {
    // Yield back to Adobe Connect when fullscreen or non-split layout is active
    restoreWorkspaceLayout(doc);
    return;
  }

  const targetWidth = loadSavedWidth(origin);
  applySplitGeometry(split.primaryPod, split.sidePod, split.sideOnRight, targetWidth);
  mountResizerHandle(
    doc,
    stageParent,
    split.primaryPod,
    split.sidePod,
    split.sideOnRight,
    origin,
    targetWidth
  );
}

export function restoreWorkspaceLayout(doc: Document): void {
  if (dragCleanup) {
    dragCleanup();
    dragCleanup = null;
  }

  const resizers = doc.querySelectorAll(`.${RESIZER_CLASS}`);
  for (const r of resizers) {
    r.remove();
  }

  const managed = doc.querySelectorAll<HTMLElement>(`[${DATA_ATTR_MANAGED}]`);
  for (const pod of managed) {
    const orig = pod.getAttribute(DATA_ATTR_ORIG_STYLE);
    if (orig !== null) {
      if (orig) {
        pod.setAttribute("style", orig);
      } else {
        pod.removeAttribute("style");
      }
      pod.removeAttribute(DATA_ATTR_ORIG_STYLE);
    }
    pod.removeAttribute(DATA_ATTR_MANAGED);
  }
}
