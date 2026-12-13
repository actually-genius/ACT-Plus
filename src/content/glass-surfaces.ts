import {
  disposeAllGlassSurfaces,
  ensureGlassDocumentStyles,
  mountGlassSurface,
  type GlassMountOptions,
  type ManagedGlassSurface,
} from "@/glass/engine";
import { SHADOW_HOST_ID } from "@/shared/constants";
import { THEME_TOKENS } from "@/shared/themes";
import type { ConcreteThemeId, ExtensionSettings } from "@/shared/types";

interface GlassCandidateRule {
  selector: string;
  material: "regular" | "clear";
  radius: number | "capsule" | "circle";
}

const GLASS_CANDIDATE_RULES: readonly GlassCandidateRule[] = [
  {
    selector: '[class^="actionBar--"], [class*=" actionBar--"]',
    material: "regular",
    radius: "capsule",
  },
  {
    selector: '[class^="layoutBar--"], [class*=" layoutBar--"]',
    material: "regular",
    radius: 18,
  },
  {
    selector: '.spectrum-Dialog, [class^="spectrumModalDialog--"], [class*=" spectrumModalDialog--"]',
    material: "regular",
    radius: 24,
  },
  {
    selector: ".spectrum-Popover",
    material: "regular",
    radius: 14,
  },
  {
    selector: [
      '[class^="connectCurtain--"] [class^="connectingScreen--"]',
      '[class*=" connectCurtain--"] [class*=" connectingScreen--"]',
      '[class^="connectCurtain--"] [class^="waitingScreen--"]',
      '[class*=" connectCurtain--"] [class*=" waitingScreen--"]',
    ].join(", "),
    material: "clear",
    radius: 24,
  },
];

const EXCLUDED_ANCESTOR_SELECTOR = [
  `#${SHADOW_HOST_ID}`,
  ".shareContent",
  ".whiteboardWrapper",
  ".whiteboardOverlay",
  '[class^="shareContent--"]',
  '[class*=" shareContent--"]',
  '[class^="whiteboardWrapper--"]',
  '[class*=" whiteboardWrapper--"]',
  '[class^="whiteboardOverlay--"]',
  '[class*=" whiteboardOverlay--"]',
].join(", ");

const mountedSurfaces = new Map<HTMLElement, ManagedGlassSurface>();

function isEligibleGlassTarget(el: HTMLElement, doc: Document): boolean {
  if (!el.isConnected || !doc.contains(el)) {
    return false;
  }
  if (el.getAttribute("aria-hidden") === "true" || el.style.display === "none") {
    return false;
  }
  if (el.closest(EXCLUDED_ANCESTOR_SELECTOR)) {
    return false;
  }
  return true;
}

export function syncGlassSurfaces(
  doc: Document,
  concreteThemeId: ConcreteThemeId,
  settings: ExtensionSettings
): void {
  if (
    !settings.globalEnabled ||
    !settings.liquidGlassEnabled ||
    settings.transparencyFallback
  ) {
    teardownGlassSurfaces();
    return;
  }

  ensureGlassDocumentStyles(doc);

  const tokens = THEME_TOKENS[concreteThemeId];
  const maxSurfaces = settings.performanceMode ? 8 : 24;
  const isReducedMotion = Boolean(settings.reducedMotion || !settings.animationsEnabled);
  const enableGlint = !settings.performanceMode && !isReducedMotion;

  for (const [el, surface] of mountedSurfaces.entries()) {
    if (!isEligibleGlassTarget(el, doc)) {
      surface.dispose();
      mountedSurfaces.delete(el);
    }
  }

  while (mountedSurfaces.size > maxSurfaces) {
    const lastKey = Array.from(mountedSurfaces.keys()).pop();
    if (!lastKey) break;
    mountedSurfaces.get(lastKey)?.dispose();
    mountedSurfaces.delete(lastKey);
  }

  for (const rule of GLASS_CANDIDATE_RULES) {
    const candidates = doc.querySelectorAll<HTMLElement>(rule.selector);
    for (const el of candidates) {
      if (!isEligibleGlassTarget(el, doc)) continue;

      const opts: GlassMountOptions = {
        material: rule.material,
        radius: rule.radius,
        tint: tokens.glassBg,
        interactive: false,
        appearance: tokens.colorScheme,
        intensity: settings.glassIntensity,
        reducedMotion: isReducedMotion,
        performanceMode: settings.performanceMode,
        transparencyFallback: settings.transparencyFallback,
        glint: enableGlint,
      };

      const existing = mountedSurfaces.get(el);
      if (existing) {
        existing.update(opts);
        continue;
      }

      if (mountedSurfaces.size >= maxSurfaces) {
        return;
      }

      const surface = mountGlassSurface(el, opts);
      mountedSurfaces.set(el, surface);
    }
  }
}

export function teardownGlassSurfaces(): void {
  for (const surface of mountedSurfaces.values()) {
    surface.dispose();
  }
  mountedSurfaces.clear();
  disposeAllGlassSurfaces();
}
