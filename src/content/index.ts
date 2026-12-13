import "../glass/glass-styles.css";
import "./redesign/layout.css";
import "./redesign/chat.css";
import "./redesign/whiteboard.css";

import { DATA_ATTR_ROLE } from "@/shared/constants";
import { sendRuntimeMessage } from "@/shared/messaging";
import {
  getOriginConfig,
  loadState,
  setOriginOnboarded,
  setOriginTheme,
  subscribeStateChanges,
} from "@/shared/storage";
import {
  getMsUntilNextTimeOfDayTransition,
  resolveConcreteTheme,
} from "@/shared/themes";
import type {
  ConcreteThemeId,
  ExtensionSettings,
  OriginConfig,
  PageContextInfo,
  RuntimeMessage,
  StoredState,
  ThemeId,
} from "@/shared/types";
import { applyBidiTypography, clearBidiTypography } from "@/typography/rtl-detector";
import { classifyFrame } from "./detector";
import { syncGlassSurfaces, teardownGlassSurfaces } from "./glass-surfaces";
import { createDomObserver, type DomObserverController } from "./observer";
import { enhanceChatPod, restoreChatPod } from "./redesign/chat-enhancer";
import { enhanceIcons, restoreIcons } from "./redesign/icon-replacer";
import { restoreRoomLogo, syncRoomLogo } from "./redesign/logo-replacer";
import { applyWhiteboardMode, restoreWhiteboard } from "./redesign/whiteboard";
import { restoreWorkspaceLayout, syncWorkspaceLayout } from "./redesign/workspace-layout";
import { applyThemeToDocument, removeThemeFromDocument } from "./theme-applier";
import { hideOnboardingModal, showOnboardingModal } from "./ui/shadow-host";

const EXTRA_BIDI_SELECTOR = [
  '[class^="attendeeUserName--"]',
  '[class*=" attendeeUserName--"]',
  '[class^="questionText--"]',
  '[class*=" questionText--"]',
  '[class^="qnaInput--"]',
  '[class*=" qnaInput--"]',
  ".note-editor-root",
  '[class^="meetingName--"]',
  '[class*=" meetingName--"]',
].join(", ");

interface ActiveRuntime {
  context: PageContextInfo;
  observer: DomObserverController;
  autoTimer: ReturnType<typeof setTimeout> | null;
  unsubscribeStorage: (() => void) | null;
  currentState: StoredState | null;
  previewThemeOverride: ThemeId | null;
  isDisposed: boolean;
}

function getEffectiveOriginConfig(state: StoredState, origin: string): OriginConfig {
  const existing = state.originConfigs[origin];
  if (existing) {
    return existing;
  }
  return {
    origin,
    themeId: "purple-dark",
    family: "purple",
    onboarded: false,
    enabled: true,
    updatedAt: 0,
  };
}

function resolveEffectiveSettings(settings: ExtensionSettings): ExtensionSettings {
  const osReducedMotion =
    typeof window !== "undefined" &&
    typeof window.matchMedia === "function" &&
    window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  return {
    ...settings,
    reducedMotion: Boolean(settings.reducedMotion || osReducedMotion),
  };
}

function applyBidiToExtraRegions(root: ParentNode): void {
  if (root instanceof HTMLElement && root.matches(EXTRA_BIDI_SELECTOR)) {
    applyBidiTypography(root);
  }
  const targets = root.querySelectorAll<HTMLElement>(EXTRA_BIDI_SELECTOR);
  for (const el of targets) {
    applyBidiTypography(el);
  }
}

function applyAllEnhancements(
  doc: Document,
  concreteThemeId: ConcreteThemeId,
  settings: ExtensionSettings,
  context: PageContextInfo
): void {
  const effectiveSettings = resolveEffectiveSettings(settings);

  applyThemeToDocument(doc, concreteThemeId, effectiveSettings);

  if (context.frameRole === "meeting-client") {
    syncWorkspaceLayout(doc, context.origin);
    enhanceChatPod(doc);
    enhanceIcons(doc);
    syncRoomLogo(doc, effectiveSettings.replaceRoomLogo);
    applyWhiteboardMode(doc, effectiveSettings.boardMode, concreteThemeId);
    applyBidiToExtraRegions(doc);
  } else {
    applyBidiToExtraRegions(doc);
  }

  syncGlassSurfaces(doc, concreteThemeId, effectiveSettings);
}

function restoreOriginalInterface(doc: Document, observer: DomObserverController): void {
  observer.stop();
  hideOnboardingModal();
  teardownGlassSurfaces();
  restoreWorkspaceLayout(doc);
  restoreWhiteboard(doc);
  restoreRoomLogo(doc);
  restoreIcons(doc);
  restoreChatPod(doc);
  clearBidiTypography(doc);
  removeThemeFromDocument(doc);
}

function scheduleAutoThemeRefresh(
  runtime: ActiveRuntime,
  originConfig: OriginConfig,
  settings: ExtensionSettings
): void {
  if (runtime.autoTimer !== null) {
    clearTimeout(runtime.autoTimer);
    runtime.autoTimer = null;
  }

  const activeTheme = runtime.previewThemeOverride ?? originConfig.themeId;
  if (activeTheme !== "auto") {
    return;
  }

  const delay = getMsUntilNextTimeOfDayTransition();
  runtime.autoTimer = setTimeout(() => {
    if (runtime.isDisposed || !runtime.currentState) return;
    const latestOrigin = getEffectiveOriginConfig(
      runtime.currentState,
      runtime.context.origin
    );
    if (!runtime.currentState.settings.globalEnabled || !latestOrigin.enabled) {
      return;
    }
    const concrete = resolveConcreteTheme(
      runtime.previewThemeOverride ?? latestOrigin.themeId,
      latestOrigin.family
    );
    applyAllEnhancements(
      document,
      concrete,
      runtime.currentState.settings,
      runtime.context
    );
    scheduleAutoThemeRefresh(runtime, latestOrigin, settings);
  }, delay);
}

function syncWithState(runtime: ActiveRuntime, state: StoredState): void {
  runtime.currentState = state;
  const originConfig = getEffectiveOriginConfig(state, runtime.context.origin);
  const isEnabled = Boolean(state.settings.globalEnabled && originConfig.enabled);

  if (state.settings.debugMode) {
    console.debug("[ACLG] Syncing state", {
      origin: runtime.context.origin,
      frameRole: runtime.context.frameRole,
      isEnabled,
      theme: originConfig.themeId,
      boardMode: state.settings.boardMode,
    });
  }

  if (!isEnabled) {
    if (runtime.autoTimer !== null) {
      clearTimeout(runtime.autoTimer);
      runtime.autoTimer = null;
    }
    restoreOriginalInterface(document, runtime.observer);
    return;
  }

  const selectedTheme = runtime.previewThemeOverride ?? originConfig.themeId;
  const concreteTheme = resolveConcreteTheme(selectedTheme, originConfig.family);

  applyAllEnhancements(document, concreteTheme, state.settings, runtime.context);
  scheduleAutoThemeRefresh(runtime, originConfig, state.settings);

  const observeTarget = document.getElementById("container") ?? document.body ?? document.documentElement;
  if (observeTarget) {
    runtime.observer.start(observeTarget);
  }
}

function isTopOrCrossOriginEmbed(): boolean {
  if (typeof window === "undefined") return false;
  if (window === window.top) return true;
  try {
    // Same-origin parent exists: let the top Adobe Connect frame own onboarding to avoid duplicates
    void window.top?.location.href;
    return false;
  } catch {
    // Cross-origin parent (e.g., an external LMS embedding Adobe Connect): show onboarding in this frame
    return true;
  }
}

function maybeTriggerOnboarding(runtime: ActiveRuntime, state: StoredState): void {
  if (!isTopOrCrossOriginEmbed()) {
    return;
  }

  const originConfig = getEffectiveOriginConfig(state, runtime.context.origin);
  if (originConfig.onboarded || !state.settings.globalEnabled || !originConfig.enabled) {
    return;
  }

  openOnboardingForRuntime(runtime, originConfig);
}

function openOnboardingForRuntime(
  runtime: ActiveRuntime,
  originConfig: OriginConfig
): void {
  showOnboardingModal(
    runtime.context.origin,
    originConfig.themeId,
    originConfig.family,
    async (chosenTheme) => {
      runtime.previewThemeOverride = null;
      const nextState = await setOriginTheme(runtime.context.origin, chosenTheme, true);
      syncWithState(runtime, nextState);
    },
    async () => {
      runtime.previewThemeOverride = null;
      const nextState = await setOriginOnboarded(runtime.context.origin, true);
      syncWithState(runtime, nextState);
    },
    (previewTheme) => {
      runtime.previewThemeOverride = previewTheme;
      if (runtime.currentState) {
        syncWithState(runtime, runtime.currentState);
      }
    }
  );
}

async function bootForContext(context: PageContextInfo): Promise<void> {
  if (document.documentElement.hasAttribute(DATA_ATTR_ROLE)) {
    return;
  }
  document.documentElement.setAttribute(DATA_ATTR_ROLE, context.frameRole);

  let state = await loadState();
  const originConfig = await getOriginConfig(context.origin);
  if (!state.originConfigs[context.origin]) {
    state = {
      ...state,
      originConfigs: {
        ...state.originConfigs,
        [context.origin]: originConfig,
      },
    };
  }

  const runtime: ActiveRuntime = {
    context,
    observer: createDomObserver((addedNodes) => {
      if (!runtime.currentState) return;
      const cfg = getEffectiveOriginConfig(runtime.currentState, context.origin);
      if (!runtime.currentState.settings.globalEnabled || !cfg.enabled) return;

      const effectiveSettings = resolveEffectiveSettings(runtime.currentState.settings);
      const concrete = resolveConcreteTheme(
        runtime.previewThemeOverride ?? cfg.themeId,
        cfg.family
      );

      for (const node of addedNodes) {
        if (context.frameRole === "meeting-client") {
          enhanceChatPod(node);
          enhanceIcons(node);
        }
        applyBidiToExtraRegions(node);
      }

      if (context.frameRole === "meeting-client") {
        syncWorkspaceLayout(document, context.origin);
        syncRoomLogo(document, effectiveSettings.replaceRoomLogo);
        applyWhiteboardMode(document, effectiveSettings.boardMode, concrete);
      }
      syncGlassSurfaces(document, concrete, effectiveSettings);
    }),
    autoTimer: null,
    unsubscribeStorage: null,
    currentState: state,
    previewThemeOverride: null,
    isDisposed: false,
  };

  // Report Adobe Connect tab/frame detection to background script
  void sendRuntimeMessage({
    type: "ACLG_STATUS_RESPONSE",
    origin: context.origin,
    isConnectTab: true,
    frameRoles: [context.frameRole],
  });

  syncWithState(runtime, state);
  maybeTriggerOnboarding(runtime, state);

  runtime.unsubscribeStorage = subscribeStateChanges((nextState) => {
    syncWithState(runtime, nextState);
  });

  if (typeof window !== "undefined" && typeof window.matchMedia === "function") {
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    const handleMotionChange = () => {
      if (runtime.currentState) {
        syncWithState(runtime, runtime.currentState);
      }
    };
    mq.addEventListener?.("change", handleMotionChange);
  }

  if (typeof browser !== "undefined" && browser.runtime?.onMessage) {
    browser.runtime.onMessage.addListener((message: unknown) => {
      const msg = message as Partial<RuntimeMessage> | null;
      if (!msg || typeof msg.type !== "string") return undefined;

      if (msg.type === "ACLG_GET_STATUS") {
        return Promise.resolve({
          type: "ACLG_STATUS_RESPONSE",
          origin: context.origin,
          isConnectTab: true,
          frameRoles: [context.frameRole],
        } satisfies RuntimeMessage);
      }

      if (msg.type === "ACLG_SHOW_ONBOARDING" && isTopOrCrossOriginEmbed()) {
        if (runtime.currentState) {
          const cfg = getEffectiveOriginConfig(runtime.currentState, context.origin);
          openOnboardingForRuntime(runtime, cfg);
        }
        return Promise.resolve({ ok: true });
      }

      return undefined;
    });
  }

  window.addEventListener(
    "pagehide",
    () => {
      runtime.isDisposed = true;
      if (runtime.autoTimer !== null) {
        clearTimeout(runtime.autoTimer);
        runtime.autoTimer = null;
      }
      runtime.observer.stop();
      runtime.unsubscribeStorage?.();
      teardownGlassSurfaces();
    },
    { once: true }
  );
}

function init(): void {
  const tryBoot = (): boolean => {
    const detected = classifyFrame(document, window);
    if (detected.isAdobeConnect && detected.frameRole !== "skip") {
      void bootForContext(detected);
      return true;
    }
    return false;
  };

  if (tryBoot()) {
    return;
  }

  // Handle late-hydrating SPA/launcher pages up to window load, then exit cleanly
  if (document.readyState === "loading") {
    document.addEventListener(
      "DOMContentLoaded",
      () => {
        tryBoot();
      },
      { once: true }
    );
  }

  if (document.readyState !== "complete") {
    window.addEventListener(
      "load",
      () => {
        tryBoot();
      },
      { once: true }
    );
  }
}

init();
