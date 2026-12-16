import { createLucideIcon } from "@/shared/icons";

const DATA_ATTR_ORIG_STYLE = "data-aclg-orig-pod-style";
const DATA_ATTR_MANAGED = "data-aclg-workspace-managed";
const DATA_ATTR_ATTENDEES_COLLAPSED = "data-aclg-attendees-collapsed";
const DATA_ATTR_ATTENDEES_POPOVER = "data-aclg-attendees-popover";
const DATA_ATTR_CHAT_EXPANDED = "data-aclg-chat-expanded";
const RESIZER_CLASS = "aclg-workspace-resizer";
const ATTENDEES_BTN_CLASS = "aclg-attendees-toggle-btn";
const STORAGE_WIDTH_PREFIX = "aclg:chat-width:";

const DEFAULT_SIDE_WIDTH = 316;
const MIN_SIDE_WIDTH = 220;
const MAX_SIDE_WIDTH = 460;
const WORKSPACE_PADDING = 8;
const PANEL_GAP = 8;

let activeSideWidth: number | null = null;
let dragCleanup: (() => void) | null = null;
let attendeesOpen = false;
let escapeCleanup: (() => void) | null = null;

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

function getAllPods(doc: Document): HTMLElement[] {
  const pods = Array.from(
    doc.querySelectorAll<HTMLElement>('[id^="connectPod"], [class^="pod--"], [class*=" pod--"]')
  );
  return Array.from(new Set(pods)).filter((pod) => pod.isConnected);
}

function isNaturallyVisiblePod(doc: Document, pod: HTMLElement): boolean {
  if (
    pod.hasAttribute(DATA_ATTR_ATTENDEES_COLLAPSED) ||
    pod.hasAttribute(DATA_ATTR_ATTENDEES_POPOVER)
  ) {
    return true;
  }
  const style = doc.defaultView?.getComputedStyle(pod);
  if (!style || style.display === "none" || style.visibility === "hidden") return false;
  const rect = pod.getBoundingClientRect();
  return rect.width > 40 && rect.height > 40;
}

function isPodFullscreen(pod: HTMLElement): boolean {
  if (pod.className && /fullContent--/i.test(pod.className)) return true;
  if (
    pod.hasAttribute(DATA_ATTR_MANAGED) ||
    pod.hasAttribute(DATA_ATTR_CHAT_EXPANDED) ||
    pod.hasAttribute(DATA_ATTR_ATTENDEES_POPOVER)
  ) {
    return false;
  }
  const w = pod.style.width ?? "";
  const h = pod.style.height ?? "";
  return w.includes("100%") && h.includes("100%") && pod.style.left === "0%";
}

function findPrimaryAndSidePods(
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

  const aIsShare = Boolean(a.querySelector('[class*="shareContent--"], [class*="whiteboardWrapper--"]'));
  const bIsShare = Boolean(b.querySelector('[class*="shareContent--"], [class*="whiteboardWrapper--"]'));
  const aIsSideChat = Boolean(a.querySelector('#chatPod, [class*="chatPod--"]'));
  const bIsSideChat = Boolean(b.querySelector('#chatPod, [class*="chatPod--"]'));

  let primaryPod: HTMLElement | null = null;
  let sidePod: HTMLElement | null = null;

  if (aIsShare && bIsSideChat) {
    primaryPod = a;
    sidePod = b;
  } else if (bIsShare && aIsSideChat) {
    primaryPod = b;
    sidePod = a;
  } else if (aIsSideChat && ra.width < stageWidth * 0.35 && rb.width > stageWidth * 0.5) {
    primaryPod = b;
    sidePod = a;
  } else if (bIsSideChat && rb.width < stageWidth * 0.35 && ra.width > stageWidth * 0.5) {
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

function restorePodOrigStyle(pod: HTMLElement): void {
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
  pod.removeAttribute(DATA_ATTR_ATTENDEES_COLLAPSED);
  pod.removeAttribute(DATA_ATTR_ATTENDEES_POPOVER);
  pod.removeAttribute(DATA_ATTR_CHAT_EXPANDED);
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
  sidePod.style.setProperty("z-index", "2", "important");
  sidePod.setAttribute(DATA_ATTR_CHAT_EXPANDED, "true");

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

function resolveAttendeesLabel(attendeePod: HTMLElement): string {
  const titleText = attendeePod
    .querySelector<HTMLElement>('[class^="podTitle--"], [class*=" podTitle--"]')
    ?.textContent?.trim();
  if (titleText && /attendee/i.test(titleText)) {
    return titleText;
  }
  const count = attendeePod.querySelectorAll(
    '[id^="attendeeItemUserNameSpan-"], [class^="attendeeUserName--"], [class*=" attendeeUserName--"]'
  ).length;
  return count > 0 ? `Attendees (${count})` : "Attendees";
}

function resolveAttendeesButtonHost(doc: Document, chatPod: HTMLElement | null): HTMLElement | null {
  const rightPane = doc.querySelector<HTMLElement>(
    '[class^="actionBar--"] [class^="rightPane--"], [class*=" actionBar--"] [class*=" rightPane--"]'
  );
  if (rightPane) return rightPane;

  const actionBar = doc.querySelector<HTMLElement>('[class^="actionBar--"], [class*=" actionBar--"]');
  if (actionBar) return actionBar;

  if (chatPod) {
    const controls = chatPod.querySelector<HTMLElement>(
      '[class^="podControls--"], [class*=" podControls--"]'
    );
    if (controls) return controls;
  }

  return null;
}

function syncAttendeesToggleButton(
  doc: Document,
  attendeePod: HTMLElement,
  chatPod: HTMLElement | null,
  origin: string
): void {
  const host = resolveAttendeesButtonHost(doc, chatPod);
  if (!host) return;

  let btn = doc.querySelector<HTMLButtonElement>(`.${ATTENDEES_BTN_CLASS}`);
  if (!btn) {
    btn = doc.createElement("button");
    btn.type = "button";
    btn.className = ATTENDEES_BTN_CLASS;
    btn.appendChild(createLucideIcon("users", { size: 17, strokeWidth: 2 }));

    btn.addEventListener("click", () => {
      attendeesOpen = !attendeesOpen;
      syncWorkspaceLayout(doc, origin);
    });
  }

  const label = resolveAttendeesLabel(attendeePod);
  btn.setAttribute("aria-label", label);
  btn.setAttribute("aria-pressed", String(attendeesOpen));
  btn.setAttribute("data-aclg-open", String(attendeesOpen));
  btn.title = attendeesOpen ? `Hide ${label}` : `Show ${label}`;

  if (!host.contains(btn)) {
    host.appendChild(btn);
  }

  if (escapeCleanup) {
    escapeCleanup();
    escapeCleanup = null;
  }

  if (attendeesOpen) {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape" && attendeesOpen) {
        attendeesOpen = false;
        syncWorkspaceLayout(doc, origin);
      }
    };
    doc.addEventListener("keydown", onKeyDown);
    escapeCleanup = () => doc.removeEventListener("keydown", onKeyDown);
  }
}

export function syncWorkspaceLayout(doc: Document, origin: string): void {
  const allPods = getAllPods(doc);
  if (allPods.length === 0) return;

  for (const pod of allPods) {
    if (isPodFullscreen(pod)) {
      restoreWorkspaceLayout(doc, { preserveAttendeesState: true });
      return;
    }
  }

  const activePods = allPods.filter((pod) => isNaturallyVisiblePod(doc, pod));
  if (activePods.length === 0) return;

  const attendeePod =
    activePods.find(
      (pod) =>
        Boolean(
          pod.querySelector(
            '#attendeePodContainerDiv, [class^="attendee---"], [class*=" attendee---"]'
          )
        ) && !pod.querySelector('#chatPod, [class^="chatPod--"], [class*=" chatPod--"]')
    ) ?? null;

  const chatPod =
    activePods.find((pod) =>
      Boolean(pod.querySelector('#chatPod, [class^="chatPod--"], [class*=" chatPod--"]'))
    ) ?? null;

  if (attendeePod) {
    ensureOrigStyleSaved(attendeePod);
    syncAttendeesToggleButton(doc, attendeePod, chatPod, origin);

    if (attendeesOpen) {
      attendeePod.removeAttribute(DATA_ATTR_ATTENDEES_COLLAPSED);
      attendeePod.setAttribute(DATA_ATTR_ATTENDEES_POPOVER, "true");
      attendeePod.style.setProperty("z-index", "9500", "important");
    } else {
      attendeePod.removeAttribute(DATA_ATTR_ATTENDEES_POPOVER);
      attendeePod.setAttribute(DATA_ATTR_ATTENDEES_COLLAPSED, "true");
    }
  }

  // Remaining layout pods excluding the toggled attendees drawer/collapsed pod
  const layoutPods = attendeePod
    ? activePods.filter((pod) => pod !== attendeePod)
    : activePods;

  if (layoutPods.length === 0) return;
  const stageParent = layoutPods[0].parentElement;
  if (!stageParent) return;

  const stageWidth =
    stageParent.getBoundingClientRect().width || doc.defaultView?.innerWidth || 0;
  const split = findPrimaryAndSidePods(layoutPods, stageWidth);

  if (split) {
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
    return;
  }

  // Fallback for 3+ pods or narrower viewports: remove resizer, still expand chatPod to full column height
  if (dragCleanup) {
    dragCleanup();
    dragCleanup = null;
  }
  for (const r of doc.querySelectorAll(`.${RESIZER_CLASS}`)) {
    r.remove();
  }

  if (chatPod && attendeePod) {
    ensureOrigStyleSaved(chatPod);
    chatPod.style.top = `${WORKSPACE_PADDING}px`;
    chatPod.style.height = `calc(100% - ${WORKSPACE_PADDING * 2}px)`;
    chatPod.style.setProperty("z-index", "2", "important");
    chatPod.setAttribute(DATA_ATTR_CHAT_EXPANDED, "true");
  }
}

export function restoreWorkspaceLayout(
  doc: Document,
  opts: { preserveAttendeesState?: boolean } = {}
): void {
  if (!opts.preserveAttendeesState) {
    attendeesOpen = false;
  }

  if (dragCleanup) {
    dragCleanup();
    dragCleanup = null;
  }
  if (escapeCleanup) {
    escapeCleanup();
    escapeCleanup = null;
  }

  for (const r of doc.querySelectorAll(`.${RESIZER_CLASS}`)) {
    r.remove();
  }
  for (const btn of doc.querySelectorAll(`.${ATTENDEES_BTN_CLASS}`)) {
    btn.remove();
  }

  const managed = doc.querySelectorAll<HTMLElement>(`[${DATA_ATTR_MANAGED}]`);
  for (const pod of managed) {
    restorePodOrigStyle(pod);
  }
}
