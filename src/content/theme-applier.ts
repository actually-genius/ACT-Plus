import {
  DATA_ATTR_ACTIVE,
  DATA_ATTR_GLITCH,
  DATA_ATTR_MODE,
  DATA_ATTR_THEME,
} from "@/shared/constants";
import { getThemeCssVariables, THEME_TOKENS } from "@/shared/themes";
import type { ConcreteThemeId, ExtensionSettings } from "@/shared/types";
import { buildVazirmatnFontCss } from "@/typography/rtl-detector";

const FONT_STYLE_ID = "aclg-font-faces";
const DATA_ATTR_REDUCED_MOTION = "data-aclg-reduced-motion";
const DATA_ATTR_PERF_MODE = "data-aclg-perf-mode";
const DATA_ATTR_GLASS_FALLBACK = "data-aclg-glass-fallback";
const DATA_ATTR_GLASS_INTENSITY = "data-aclg-glass-intensity";
const DATA_ATTR_ORIG_SPECTRUM = "data-aclg-orig-spectrum";

const SPECTRUM_SCHEME_CLASSES = [
  "spectrum--light",
  "spectrum--dark",
  "spectrum--darkest",
  "spectrum--darkest2",
] as const;

const appliedVarsByDoc = new WeakMap<Document, Set<string>>();

function resolveExtensionUrl(path: string): string {
  try {
    if (typeof browser !== "undefined" && browser.runtime?.getURL) {
      return browser.runtime.getURL(path);
    }
  } catch {
    // Fallback for unit test / non-extension environments
  }
  return path;
}

function ensureFontStyleElement(doc: Document): void {
  const existing = doc.getElementById(FONT_STYLE_ID);
  if (existing) {
    if (!existing.textContent) {
      existing.textContent = buildVazirmatnFontCss(resolveExtensionUrl);
    }
    return;
  }

  const styleEl = doc.createElement("style");
  styleEl.id = FONT_STYLE_ID;
  styleEl.textContent = buildVazirmatnFontCss(resolveExtensionUrl);
  const target = doc.head ?? doc.documentElement;
  target?.appendChild(styleEl);
}

function syncSpectrumContainerClasses(
  doc: Document,
  colorScheme: "light" | "dark"
): void {
  const container = doc.getElementById("container");
  if (!container) return;

  const hasSpectrumMarker =
    container.classList.contains("spectrum") ||
    SPECTRUM_SCHEME_CLASSES.some((cls) => container.classList.contains(cls));
  if (!hasSpectrumMarker) return;

  if (!container.hasAttribute(DATA_ATTR_ORIG_SPECTRUM)) {
    const origClasses = SPECTRUM_SCHEME_CLASSES.filter((cls) =>
      container.classList.contains(cls)
    ).join(" ");
    container.setAttribute(DATA_ATTR_ORIG_SPECTRUM, origClasses);
  }

  if (colorScheme === "dark") {
    container.classList.remove("spectrum--light");
    container.classList.add("spectrum--darkest");
  } else {
    container.classList.remove("spectrum--darkest", "spectrum--dark", "spectrum--darkest2");
    container.classList.add("spectrum--light");
  }
}

function restoreSpectrumContainerClasses(doc: Document): void {
  const container = doc.getElementById("container");
  if (!container || !container.hasAttribute(DATA_ATTR_ORIG_SPECTRUM)) return;

  const origClasses = container.getAttribute(DATA_ATTR_ORIG_SPECTRUM) ?? "";
  container.classList.remove(...SPECTRUM_SCHEME_CLASSES);

  for (const cls of origClasses.split(/\s+/)) {
    if (cls) {
      container.classList.add(cls);
    }
  }

  container.removeAttribute(DATA_ATTR_ORIG_SPECTRUM);
}

export function applyThemeToDocument(
  doc: Document,
  concreteThemeId: ConcreteThemeId,
  settings: ExtensionSettings
): void {
  const root = doc.documentElement;
  if (!root) return;

  ensureFontStyleElement(doc);

  const tokens = THEME_TOKENS[concreteThemeId];
  const cssVars = getThemeCssVariables(concreteThemeId, settings.glassIntensity);

  const isReducedMotion = Boolean(
    settings.reducedMotion || !settings.animationsEnabled
  );
  const isGlassFallback = Boolean(
    settings.transparencyFallback || !settings.liquidGlassEnabled
  );

  root.setAttribute(DATA_ATTR_ACTIVE, "true");
  root.setAttribute(DATA_ATTR_THEME, concreteThemeId);
  root.setAttribute(DATA_ATTR_MODE, tokens.colorScheme);
  root.setAttribute(DATA_ATTR_REDUCED_MOTION, String(isReducedMotion));
  root.setAttribute(DATA_ATTR_PERF_MODE, String(Boolean(settings.performanceMode)));
  root.setAttribute(DATA_ATTR_GLASS_FALLBACK, String(isGlassFallback));
  root.setAttribute(DATA_ATTR_GLASS_INTENSITY, settings.glassIntensity);

  if (concreteThemeId === "purple-glitch") {
    root.setAttribute(DATA_ATTR_GLITCH, "true");
  } else {
    root.removeAttribute(DATA_ATTR_GLITCH);
  }

  let tracked = appliedVarsByDoc.get(doc);
  if (!tracked) {
    tracked = new Set<string>();
    appliedVarsByDoc.set(doc, tracked);
  }

  for (const prevProp of tracked) {
    if (!(prevProp in cssVars)) {
      root.style.removeProperty(prevProp);
      tracked.delete(prevProp);
    }
  }

  for (const [prop, value] of Object.entries(cssVars)) {
    root.style.setProperty(prop, value);
    tracked.add(prop);
  }

  syncSpectrumContainerClasses(doc, tokens.colorScheme);
}

export function removeThemeFromDocument(doc: Document): void {
  const fontStyle = doc.getElementById(FONT_STYLE_ID);
  fontStyle?.remove();

  const root = doc.documentElement;
  if (root) {
    const tracked = appliedVarsByDoc.get(doc);
    if (tracked) {
      for (const prop of tracked) {
        root.style.removeProperty(prop);
      }
      tracked.clear();
      appliedVarsByDoc.delete(doc);
    }

    // Defensive cleanup for any leftover --aclg-* inline properties
    for (let i = root.style.length - 1; i >= 0; i--) {
      const propName = root.style.item(i);
      if (propName.startsWith("--aclg-")) {
        root.style.removeProperty(propName);
      }
    }

    root.removeAttribute(DATA_ATTR_ACTIVE);
    root.removeAttribute(DATA_ATTR_THEME);
    root.removeAttribute(DATA_ATTR_MODE);
    root.removeAttribute(DATA_ATTR_GLITCH);
    root.removeAttribute(DATA_ATTR_REDUCED_MOTION);
    root.removeAttribute(DATA_ATTR_PERF_MODE);
    root.removeAttribute(DATA_ATTR_GLASS_FALLBACK);
    root.removeAttribute(DATA_ATTR_GLASS_INTENSITY);
  }

  restoreSpectrumContainerClasses(doc);
}
