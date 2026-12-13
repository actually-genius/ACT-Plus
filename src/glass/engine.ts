import {
  GlassSurface,
  adoptStyles,
  attachPress,
  getSurface,
  glass,
  type GlassOptions,
  type PressController,
} from "glassy-liquid";
import type { GlassIntensity } from "@/shared/types";

export interface GlassMountOptions {
  material?: "regular" | "clear";
  radius?: number | "capsule" | "circle";
  tint?: string | null;
  interactive?: boolean;
  root?: ShadowRoot | HTMLElement;
  appearance?: "light" | "dark";
  intensity?: GlassIntensity;
  reducedMotion?: boolean;
  performanceMode?: boolean;
  transparencyFallback?: boolean;
  glint?: boolean;
}

export interface ManagedGlassSurface {
  readonly element: HTMLElement;
  dispose(): void;
  update(opts: Partial<GlassMountOptions>): void;
}

const FX_FALLBACK_CSS = `
gl-fx{position:absolute;inset:0;z-index:-1;display:block;pointer-events:none;border-radius:inherit;}
gl-fx>*{position:absolute;inset:0;display:block;border-radius:inherit;box-sizing:border-box;}
gl-fx>.s,gl-fx>.b{opacity:var(--gl-o,1);}
gl-fx>.s{box-shadow:var(--gl-shadow,none);}
gl-fx>.b{background-color:var(--gl-fill,transparent);}
gl-fx>.b>canvas{position:absolute;inset:0;width:100%;height:100%;border-radius:inherit;}
gl-fx>.t{background:var(--gl-tint,transparent);opacity:calc(var(--gl-tint-opacity,0) * var(--gl-o,1));mix-blend-mode:var(--gl-tint-blend,normal);}
gl-fx>.r{border-style:solid;border-color:transparent;opacity:calc(var(--gl-rim-o,1) * var(--gl-o,1));}
gl-fx>.g{overflow:hidden;opacity:calc(var(--gl-glow,0) * var(--gl-o,1));}
gl-fx>.g>i{position:absolute;left:0;top:0;width:var(--gl-glow-size,120px);height:var(--gl-glow-size,120px);border-radius:50%;
  translate:calc(var(--gl-glow-x,50%) - 50%) calc(var(--gl-glow-y,50%) - 50%);
  background:radial-gradient(closest-side,rgba(255,255,255,var(--gl-glow-core,.5)),rgba(255,255,255,calc(var(--gl-glow-core,.5)*.35)) 55%,rgba(255,255,255,0));}
gl-fx>svg{position:absolute;inset:auto;width:0;height:0;overflow:hidden;}
`;

const activeSurfaces = new Set<ManagedGlassSurface>();
const mountedByElement = new WeakMap<HTMLElement, ManagedGlassSurface>();

function isShadowRoot(node: unknown): node is ShadowRoot {
  return typeof ShadowRoot !== "undefined" && node instanceof ShadowRoot;
}

function resolveGlassOptions(opts: GlassMountOptions): GlassOptions {
  const intensity: GlassIntensity = opts.intensity ?? "balanced";
  const performance = Boolean(opts.performanceMode);
  const fallback = Boolean(opts.transparencyFallback);

  let blur: number;
  if (fallback) {
    blur = 0;
  } else if (performance) {
    blur = intensity === "subtle" ? 8 : intensity === "vivid" ? 16 : 12;
  } else {
    blur = intensity === "subtle" ? 12 : intensity === "vivid" ? 28 : 20;
  }

  const specular = fallback
    ? 0.45
    : intensity === "subtle"
      ? 0.7
      : intensity === "vivid"
        ? 1.35
        : 1.0;

  return {
    material: opts.material ?? "regular",
    radius: opts.radius ?? 18,
    tint: opts.tint ?? null,
    appearance: opts.appearance ?? "auto",
    blur,
    specular,
    backdrop: !fallback,
    engine: fallback ? "css" : "auto",
  };
}

export function ensureGlassDocumentStyles(root?: ShadowRoot | Document): void {
  if (root && isShadowRoot(root)) {
    if (typeof Document !== "undefined") {
      adoptStyles(root);
    } else if (!root.querySelector("#aclg-glass-fx-styles")) {
      const style = root.ownerDocument.createElement("style");
      style.id = "aclg-glass-fx-styles";
      style.textContent = FX_FALLBACK_CSS;
      root.prepend(style);
    }
    return;
  }

  const targetDoc =
    root && "head" in root
      ? root
      : typeof document !== "undefined"
        ? document
        : undefined;

  if (!targetDoc?.head) {
    return;
  }
  if (
    targetDoc.getElementById("glassy-liquid-fx") ||
    targetDoc.getElementById("aclg-glass-fx-styles")
  ) {
    return;
  }

  const style = targetDoc.createElement("style");
  style.id = "aclg-glass-fx-styles";
  style.textContent = FX_FALLBACK_CSS;
  targetDoc.head.appendChild(style);
}

export function mountGlassSurface(
  el: HTMLElement,
  opts: GlassMountOptions = {}
): ManagedGlassSurface {
  const existing = mountedByElement.get(el);
  if (existing) {
    existing.update(opts);
    return existing;
  }

  let currentOpts: GlassMountOptions = { ...opts };

  if (currentOpts.root && isShadowRoot(currentOpts.root)) {
    ensureGlassDocumentStyles(currentOpts.root);
  } else {
    ensureGlassDocumentStyles(el.ownerDocument);
  }

  const hadGlassClass = el.classList.contains("aclg-glass-surface");
  el.classList.add("aclg-glass-surface");
  el.setAttribute("data-aclg-glass", "true");

  const glassOpts = resolveGlassOptions(currentOpts);
  let surface: GlassSurface;
  if (currentOpts.root) {
    const existingSurface = getSurface(el);
    if (existingSurface) {
      existingSurface.set(glassOpts);
      surface = existingSurface;
    } else {
      surface = new GlassSurface(el, glassOpts, { root: currentOpts.root });
    }
  } else {
    surface = glass(el, glassOpts);
  }

  let pressCtrl: PressController | null = null;
  let glintCleanup: (() => void) | null = null;
  let disposed = false;

  const syncPress = (): void => {
    const shouldPress = Boolean(currentOpts.interactive) && !currentOpts.reducedMotion;
    if (shouldPress && !pressCtrl) {
      pressCtrl = attachPress(el, surface);
    } else if (!shouldPress && pressCtrl) {
      pressCtrl.dispose();
      pressCtrl = null;
    }
  };

  const syncGlint = (): void => {
    const shouldGlint =
      currentOpts.glint !== false &&
      !currentOpts.transparencyFallback &&
      !currentOpts.performanceMode;

    if (shouldGlint) {
      el.setAttribute("data-aclg-glint", "true");
      if (!glintCleanup) {
        const onPointerMove = (ev: PointerEvent): void => {
          const rect = el.getBoundingClientRect();
          if (rect.width <= 0 || rect.height <= 0) {
            return;
          }
          const xPct = Math.max(0, Math.min(100, ((ev.clientX - rect.left) / rect.width) * 100));
          const yPct = Math.max(0, Math.min(100, ((ev.clientY - rect.top) / rect.height) * 100));
          el.style.setProperty("--aclg-ngx", `${xPct.toFixed(1)}%`);
          el.style.setProperty("--aclg-ngy", `${yPct.toFixed(1)}%`);
        };
        const onPointerLeave = (): void => {
          el.style.setProperty("--aclg-ngx", "50%");
          el.style.setProperty("--aclg-ngy", "50%");
        };
        el.addEventListener("pointermove", onPointerMove, { passive: true });
        el.addEventListener("pointerleave", onPointerLeave, { passive: true });
        glintCleanup = () => {
          el.removeEventListener("pointermove", onPointerMove);
          el.removeEventListener("pointerleave", onPointerLeave);
        };
      }
    } else {
      el.removeAttribute("data-aclg-glint");
      if (glintCleanup) {
        glintCleanup();
        glintCleanup = null;
      }
      el.style.removeProperty("--aclg-ngx");
      el.style.removeProperty("--aclg-ngy");
    }
  };

  const syncFlags = (): void => {
    if (currentOpts.transparencyFallback) {
      el.setAttribute("data-aclg-glass-fallback", "true");
    } else {
      el.removeAttribute("data-aclg-glass-fallback");
    }
    if (currentOpts.reducedMotion) {
      el.setAttribute("data-aclg-reduced-motion", "true");
    } else {
      el.removeAttribute("data-aclg-reduced-motion");
    }
  };

  syncFlags();
  syncPress();
  syncGlint();

  const managed: ManagedGlassSurface = {
    element: el,
    update(nextOpts: Partial<GlassMountOptions>): void {
      if (disposed) {
        return;
      }
      currentOpts = { ...currentOpts, ...nextOpts };
      surface.set(resolveGlassOptions(currentOpts));
      syncFlags();
      syncPress();
      syncGlint();
    },
    dispose(): void {
      if (disposed) {
        return;
      }
      disposed = true;
      if (pressCtrl) {
        pressCtrl.dispose();
        pressCtrl = null;
      }
      if (glintCleanup) {
        glintCleanup();
        glintCleanup = null;
      }
      surface.destroy();
      el.removeAttribute("data-aclg-glass");
      el.removeAttribute("data-aclg-glint");
      el.removeAttribute("data-aclg-glass-fallback");
      el.removeAttribute("data-aclg-reduced-motion");
      el.style.removeProperty("--aclg-ngx");
      el.style.removeProperty("--aclg-ngy");
      if (!hadGlassClass) {
        el.classList.remove("aclg-glass-surface");
      }
      mountedByElement.delete(el);
      activeSurfaces.delete(managed);
    },
  };

  mountedByElement.set(el, managed);
  activeSurfaces.add(managed);
  return managed;
}

export function disposeAllGlassSurfaces(): void {
  for (const surface of Array.from(activeSurfaces)) {
    surface.dispose();
  }
  activeSurfaces.clear();
}

export function getActiveGlassCount(): number {
  return activeSurfaces.size;
}
