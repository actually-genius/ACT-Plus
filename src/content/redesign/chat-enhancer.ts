import { createLucideIcon } from "@/shared/icons";
import { applyBidiTypography, clearBidiTypography } from "@/typography/rtl-detector";

const DATA_ATTR_MSG_MINE = "data-aclg-msg-mine";
const STICK_BTN_CLASS = "aclg-chat-stick-btn";

const CHAT_POD_SELECTOR = '#chatPod, [class^="chatPod--"], [class*=" chatPod--"]';
const CHAT_SCROLL_SELECTOR = [
  "#chatContentAreaContainer",
  "#chatContentArea",
  '[class^="chatContentArea--"]',
  '[class*=" chatContentArea--"]',
].join(", ");
const CHAT_MSG_SELECTOR = '[class^="chatIndividualMessage--"], [class*=" chatIndividualMessage--"]';
const CHAT_MSG_WRAPPER_SELECTOR =
  '[class^="chatIndividualMessageContentWrapperDiv--"], [class*=" chatIndividualMessageContentWrapperDiv--"]';
const CHAT_SENDER_SELECTOR = '[class^="chatMessageSender--"], [class*=" chatMessageSender--"]';
const CHAT_CONTENT_SELECTOR = [
  '[class^="chatIndividualMessageContent--"]',
  '[class*=" chatIndividualMessageContent--"]',
  "#chatIndividualMessageContentDiv",
].join(", ");
const CHAT_INPUT_SELECTOR = [
  "#chatTypingArea",
  'textarea[class^="typingArea--"]',
  'textarea[class*=" typingArea--"]',
  '#chatPod textarea',
  '[class^="chatPod--"] textarea',
  '[class*=" chatPod--"] textarea',
].join(", ");

interface ChatStickController {
  pod: HTMLElement;
  button: HTMLButtonElement;
  sticky: boolean;
  lastProgrammaticAt: number;
  rafId: number | null;
  resizeObserver: ResizeObserver | null;
  boundScrollEls: Set<HTMLElement>;
  unbindFns: Array<() => void>;
  cleanup: () => void;
}

const boundInputs = new Map<HTMLElement, () => void>();
const stickControllers = new Map<HTMLElement, ChatStickController>();

function normalizeIdentity(raw: string | null | undefined): string {
  if (!raw) return "";
  return raw
    .replace(/\s*\(you\)\s*$/i, "")
    .replace(/\s+/g, " ")
    .trim()
    .toLowerCase();
}

function detectCurrentUserName(root: ParentNode): string | null {
  const doc = root instanceof Document ? root : root.ownerDocument;
  if (!doc) return null;

  const selfCandidates = doc.querySelectorAll<HTMLElement>(
    [
      '[class^="attendeeUserName--"]',
      '[class*=" attendeeUserName--"]',
      '#attendeePodContainerDiv [aria-label*="(You)" i]',
      '[data-self="true"]',
      '[class*="selfAttendee"]',
    ].join(", ")
  );

  for (const el of selfCandidates) {
    const aria = el.getAttribute("aria-label") ?? "";
    const text = el.textContent ?? "";

    if (/\(you\)/i.test(aria)) {
      const normalized = normalizeIdentity(aria);
      if (normalized) return normalized;
    }

    if (/\(you\)/i.test(text)) {
      const normalized = normalizeIdentity(text);
      if (normalized) return normalized;
    }

    if (el.getAttribute("data-self") === "true") {
      const normalized = normalizeIdentity(text || aria);
      if (normalized) return normalized;
    }
  }

  return null;
}

function getScrollTargets(pod: HTMLElement): HTMLElement[] {
  const targets: HTMLElement[] = [];
  const seen = new Set<HTMLElement>();
  for (const el of pod.querySelectorAll<HTMLElement>(CHAT_SCROLL_SELECTOR)) {
    if (!seen.has(el)) {
      seen.add(el);
      targets.push(el);
    }
  }
  return targets;
}

function isPodNearBottom(pod: HTMLElement): boolean {
  const targets = getScrollTargets(pod);
  for (const el of targets) {
    if (el.scrollHeight > el.clientHeight + 4) {
      const gap = el.scrollHeight - el.scrollTop - el.clientHeight;
      if (gap > 32) {
        return false;
      }
    }
  }
  return true;
}

function scrollPodToBottom(controller: ChatStickController): void {
  const applyScroll = () => {
    controller.lastProgrammaticAt = Date.now();
    for (const el of getScrollTargets(controller.pod)) {
      el.scrollTop = el.scrollHeight;
    }
  };

  applyScroll();
  if (typeof requestAnimationFrame === "function") {
    if (controller.rafId !== null) {
      cancelAnimationFrame(controller.rafId);
    }
    controller.rafId = requestAnimationFrame(() => {
      controller.rafId = null;
      if (controller.sticky) {
        applyScroll();
      }
    });
  }
}

function updateStickButtonUi(controller: ChatStickController): void {
  const { button, sticky } = controller;
  button.setAttribute("data-aclg-stick", String(sticky));
  button.setAttribute("aria-pressed", String(sticky));
  button.title = sticky
    ? "Following latest messages (click to unpin)"
    : "Scroll to end & stay at latest messages";
}

function resolveStickHost(pod: HTMLElement): { host: HTMLElement; inPod: boolean } {
  const container = pod.querySelector<HTMLElement>("#chatContentAreaContainer");
  const parent = container?.parentElement;
  if (parent && parent !== pod && pod.contains(parent)) {
    return { host: parent, inPod: false };
  }
  return { host: pod, inPod: true };
}

function bindScrollTargets(controller: ChatStickController): void {
  const onWheel = (event: WheelEvent) => {
    if (event.deltaY < 0 && controller.sticky) {
      controller.sticky = false;
      updateStickButtonUi(controller);
    }
  };

  const onScroll = (event: Event) => {
    if (!controller.sticky) return;
    if (Date.now() - controller.lastProgrammaticAt < 120) return;
    const target = event.currentTarget;
    if (!(target instanceof HTMLElement)) return;
    if (target.scrollHeight > target.clientHeight + 4) {
      const gap = target.scrollHeight - target.scrollTop - target.clientHeight;
      if (gap > 32) {
        controller.sticky = false;
        updateStickButtonUi(controller);
      }
    }
  };

  for (const el of getScrollTargets(controller.pod)) {
    if (controller.boundScrollEls.has(el)) continue;
    el.addEventListener("wheel", onWheel, { passive: true });
    el.addEventListener("scroll", onScroll, { passive: true });
    controller.boundScrollEls.add(el);
    controller.unbindFns.push(() => {
      el.removeEventListener("wheel", onWheel);
      el.removeEventListener("scroll", onScroll);
    });
    controller.resizeObserver?.observe(el);
  }
}

function ensureChatStickController(pod: HTMLElement): ChatStickController {
  const doc = pod.ownerDocument;
  let controller = stickControllers.get(pod);

  if (!controller) {
    const button = doc.createElement("button");
    button.type = "button";
    button.className = STICK_BTN_CLASS;
    button.setAttribute("aria-label", "Scroll to end and stay at latest messages");
    button.appendChild(createLucideIcon("arrow-down-to-line", { size: 15, strokeWidth: 2.1 }));

    const nextController: ChatStickController = {
      pod,
      button,
      sticky: false,
      lastProgrammaticAt: 0,
      rafId: null,
      resizeObserver: null,
      boundScrollEls: new Set<HTMLElement>(),
      unbindFns: [],
      cleanup: () => {
        if (nextController.rafId !== null && typeof cancelAnimationFrame === "function") {
          cancelAnimationFrame(nextController.rafId);
          nextController.rafId = null;
        }
        nextController.resizeObserver?.disconnect();
        nextController.resizeObserver = null;
        for (const unbind of nextController.unbindFns) {
          unbind();
        }
        nextController.unbindFns = [];
        nextController.boundScrollEls.clear();
        nextController.button.remove();
      },
    };

    if (typeof ResizeObserver !== "undefined") {
      nextController.resizeObserver = new ResizeObserver(() => {
        if (nextController.sticky) {
          scrollPodToBottom(nextController);
        }
      });
    }

    button.addEventListener("click", () => {
      if (!nextController.sticky || !isPodNearBottom(nextController.pod)) {
        nextController.sticky = true;
        updateStickButtonUi(nextController);
        scrollPodToBottom(nextController);
      } else {
        nextController.sticky = false;
        updateStickButtonUi(nextController);
      }
    });

    updateStickButtonUi(nextController);
    stickControllers.set(pod, nextController);
    controller = nextController;
  }

  const { host, inPod } = resolveStickHost(pod);
  controller.button.setAttribute("data-aclg-stick-host", inPod ? "pod" : "wrapper");
  if (!host.contains(controller.button)) {
    host.appendChild(controller.button);
  }

  bindScrollTargets(controller);
  return controller;
}

function findChatPods(root: ParentNode): HTMLElement[] {
  const pods: HTMLElement[] = [];
  const seen = new Set<HTMLElement>();

  if (root instanceof HTMLElement) {
    const enclosing = root.closest<HTMLElement>(CHAT_POD_SELECTOR);
    if (enclosing && !seen.has(enclosing)) {
      seen.add(enclosing);
      pods.push(enclosing);
    }
    if (root.matches(CHAT_POD_SELECTOR) && !seen.has(root)) {
      seen.add(root);
      pods.push(root);
    }
  }

  for (const pod of root.querySelectorAll<HTMLElement>(CHAT_POD_SELECTOR)) {
    const parentPod = pod.parentElement?.closest<HTMLElement>(CHAT_POD_SELECTOR);
    if (parentPod && seen.has(parentPod)) continue;
    if (!seen.has(pod)) {
      seen.add(pod);
      pods.push(pod);
    }
  }

  return pods;
}

export function enhanceChatPod(root: ParentNode): void {
  const selfName = detectCurrentUserName(root);

  const messages: HTMLElement[] = [];
  if (root instanceof HTMLElement && root.matches(CHAT_MSG_SELECTOR)) {
    messages.push(root);
  }
  messages.push(...root.querySelectorAll<HTMLElement>(CHAT_MSG_SELECTOR));

  for (const msgEl of messages) {
    const senderEl = msgEl.querySelector<HTMLElement>(CHAT_SENDER_SELECTOR);
    const wrapperEl = msgEl.querySelector<HTMLElement>(CHAT_MSG_WRAPPER_SELECTOR);

    if (selfName && senderEl) {
      const senderNorm = normalizeIdentity(senderEl.textContent);
      const isMine = Boolean(senderNorm && senderNorm === selfName);
      msgEl.setAttribute(DATA_ATTR_MSG_MINE, String(isMine));
      wrapperEl?.setAttribute(DATA_ATTR_MSG_MINE, String(isMine));
    } else {
      msgEl.removeAttribute(DATA_ATTR_MSG_MINE);
      wrapperEl?.removeAttribute(DATA_ATTR_MSG_MINE);
    }

    if (senderEl) {
      applyBidiTypography(senderEl);
    }
    const contentEls = msgEl.querySelectorAll<HTMLElement>(CHAT_CONTENT_SELECTOR);
    let anyContentRtl = false;
    for (const contentEl of contentEls) {
      applyBidiTypography(contentEl);
      if (contentEl.getAttribute("data-aclg-rtl") === "true") {
        anyContentRtl = true;
      }
    }
    if (wrapperEl) {
      if (contentEls.length === 0) {
        applyBidiTypography(wrapperEl);
      } else {
        wrapperEl.setAttribute("dir", "auto");
        wrapperEl.style.unicodeBidi = "plaintext";
        if (anyContentRtl) {
          wrapperEl.setAttribute("data-aclg-rtl", "true");
        } else {
          wrapperEl.removeAttribute("data-aclg-rtl");
        }
      }
    }
  }

  const standaloneContents = root.querySelectorAll<HTMLElement>(CHAT_CONTENT_SELECTOR);
  for (const contentEl of standaloneContents) {
    applyBidiTypography(contentEl);
  }

  const standaloneSenders = root.querySelectorAll<HTMLElement>(CHAT_SENDER_SELECTOR);
  for (const senderEl of standaloneSenders) {
    applyBidiTypography(senderEl);
  }

  const textareas = root.querySelectorAll<HTMLElement>(CHAT_INPUT_SELECTOR);
  for (const textarea of textareas) {
    applyBidiTypography(textarea);
    if (!boundInputs.has(textarea)) {
      const onInput = () => {
        applyBidiTypography(textarea);
      };
      textarea.addEventListener("input", onInput);
      boundInputs.set(textarea, onInput);
    }
  }

  for (const pod of findChatPods(root)) {
    const controller = ensureChatStickController(pod);
    if (controller.sticky) {
      scrollPodToBottom(controller);
    }
  }
}

export function restoreChatPod(root: ParentNode): void {
  const tagged = root.querySelectorAll<HTMLElement>(`[${DATA_ATTR_MSG_MINE}]`);
  for (const el of tagged) {
    el.removeAttribute(DATA_ATTR_MSG_MINE);
  }

  for (const [pod, controller] of stickControllers.entries()) {
    if (root instanceof Document || root === pod || (root instanceof Node && root.contains(pod))) {
      controller.cleanup();
      stickControllers.delete(pod);
    }
  }
  const leftoverButtons = root.querySelectorAll<HTMLElement>(`.${STICK_BTN_CLASS}`);
  for (const btn of leftoverButtons) {
    btn.remove();
  }

  const textareas = root.querySelectorAll<HTMLElement>(CHAT_INPUT_SELECTOR);
  for (const textarea of textareas) {
    const handler = boundInputs.get(textarea);
    if (handler) {
      textarea.removeEventListener("input", handler);
      boundInputs.delete(textarea);
    }
  }

  const chatContainer =
    root instanceof Element && root.id === "chatPod"
      ? root
      : root.querySelector<HTMLElement>("#chatPod, [class^='chatPod--'], [class*=' chatPod--']");

  if (chatContainer) {
    clearBidiTypography(chatContainer);
  } else {
    clearBidiTypography(root);
  }
}
