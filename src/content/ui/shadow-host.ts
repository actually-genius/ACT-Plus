/// <reference types="vite/client" />
import React from "react";
import { createRoot, type Root } from "react-dom/client";
import { SHADOW_HOST_ID } from "../../shared/constants";
import type { ThemeFamily, ThemeId } from "../../shared/types";
import { ensureGlassDocumentStyles } from "../../glass/engine";
import { buildVazirmatnFontCss } from "../../typography/rtl-detector";
import { OnboardingModal } from "./onboarding-modal";
import shadowUiCss from "./shadow-ui.css?inline";
import glassStylesCss from "../../glass/glass-styles.css?inline";

let hostElement: HTMLDivElement | null = null;
let reactRoot: Root | null = null;

function resolveExtensionUrl(path: string): string {
  try {
    const b = (globalThis as { browser?: typeof browser }).browser;
    if (b?.runtime?.getURL) {
      return b.runtime.getURL(path);
    }
  } catch {
    // Fallback for test environments
  }
  return path;
}

function injectShadowStyles(shadowRoot: ShadowRoot, doc: Document): void {
  ensureGlassDocumentStyles(shadowRoot);

  const fontCss = buildVazirmatnFontCss(resolveExtensionUrl);

  // Firefox resolves Shadow DOM @font-face reliably when registered in the owner document too
  if (!doc.getElementById("aclg-font-faces")) {
    const docFontStyle = doc.createElement("style");
    docFontStyle.id = "aclg-font-faces";
    docFontStyle.textContent = fontCss;
    (doc.head ?? doc.documentElement)?.appendChild(docFontStyle);
  }

  const fontStyle = doc.createElement("style");
  fontStyle.setAttribute("data-aclg-shadow-style", "fonts");
  fontStyle.textContent = fontCss;

  const glassStyle = doc.createElement("style");
  glassStyle.setAttribute("data-aclg-shadow-style", "glass");
  glassStyle.textContent = glassStylesCss;

  const uiStyle = doc.createElement("style");
  uiStyle.setAttribute("data-aclg-shadow-style", "ui");
  uiStyle.textContent = shadowUiCss;

  shadowRoot.appendChild(fontStyle);
  shadowRoot.appendChild(glassStyle);
  shadowRoot.appendChild(uiStyle);
}

export function hideOnboardingModal(): void {
  if (reactRoot) {
    try {
      reactRoot.unmount();
    } catch {
      // Ignore unmount race
    }
    reactRoot = null;
  }

  if (hostElement) {
    hostElement.remove();
    hostElement = null;
  }

  const existing =
    typeof document !== "undefined" ? document.getElementById(SHADOW_HOST_ID) : null;
  existing?.remove();
}

export function showOnboardingModal(
  origin: string,
  currentTheme: ThemeId,
  family: ThemeFamily,
  onConfirm: (themeId: ThemeId) => void,
  onDismiss: () => void,
  onPreview?: (themeId: ThemeId) => void
): void {
  if (typeof document === "undefined" || !document.documentElement) {
    return;
  }

  hideOnboardingModal();

  const host = document.createElement("div");
  host.id = SHADOW_HOST_ID;
  host.style.cssText =
    "all: initial; position: fixed; inset: 0; z-index: 2147483647; display: block;";

  const shadowRoot = host.attachShadow({ mode: "open" });
  injectShadowStyles(shadowRoot, document);

  const mountPoint = document.createElement("div");
  mountPoint.setAttribute("data-aclg-shadow-mount", "true");
  shadowRoot.appendChild(mountPoint);

  document.documentElement.appendChild(host);
  hostElement = host;

  reactRoot = createRoot(mountPoint);
  reactRoot.render(
    React.createElement(OnboardingModal, {
      origin,
      currentTheme,
      family,
      onPreview,
      onConfirm: (chosenTheme: ThemeId) => {
        hideOnboardingModal();
        onConfirm(chosenTheme);
      },
      onDismiss: () => {
        hideOnboardingModal();
        onDismiss();
      },
    })
  );
}
