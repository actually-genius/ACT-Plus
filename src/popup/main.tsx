import React, { useEffect, useMemo, useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import { GlassScene, useGlass } from "glassy-liquid/react";
import {
  Check,
  ChevronRight,
  Monitor,
  Moon,
  Power,
  RotateCcw,
  Settings,
  Sun,
} from "lucide-react";
import { ACT_LOGO_PATHS, ACT_LOGO_VIEWBOX } from "../shared/brand-logo";
import {
  DEFAULT_FAMILY,
  DEFAULT_SETTINGS,
  DEFAULT_THEME,
} from "../shared/constants";
import { sendRuntimeMessage } from "../shared/messaging";
import {
  loadState,
  setOriginEnabled,
  setOriginTheme,
  subscribeStateChanges,
  updateSettings,
} from "../shared/storage";
import {
  getThemeCssVariables,
  getThemeFamily,
  resolveConcreteTheme,
  THEME_TOKENS,
  THEMES,
} from "../shared/themes";
import type {
  BoardMode,
  FrameRole,
  StoredState,
  ThemeId,
  ThemeTokens,
} from "../shared/types";
import "./popup.css";

interface TabStatus {
  origin: string;
  isConnectTab: boolean;
  frameRoles: FrameRole[];
}

type ThemeFilter = "all" | "light" | "dark";

function drawAmbientBackdrop(
  canvas: HTMLCanvasElement,
  tokens: ThemeTokens,
  phase: number
): void {
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  const w = canvas.width;
  const h = canvas.height;

  ctx.fillStyle = tokens.canvas;
  ctx.fillRect(0, 0, w, h);

  const x1 = w * (0.24 + Math.sin(phase) * 0.12);
  const y1 = h * (0.18 + Math.cos(phase * 0.8) * 0.08);
  const g1 = ctx.createRadialGradient(x1, y1, 10, x1, y1, w * 0.72);
  g1.addColorStop(0, tokens.accent);
  g1.addColorStop(1, "transparent");
  ctx.globalAlpha = tokens.colorScheme === "dark" ? 0.34 : 0.24;
  ctx.fillStyle = g1;
  ctx.fillRect(0, 0, w, h);

  const x2 = w * (0.78 + Math.cos(phase * 0.7) * 0.12);
  const y2 = h * (0.74 + Math.sin(phase * 0.9) * 0.1);
  const g2 = ctx.createRadialGradient(x2, y2, 10, x2, y2, w * 0.68);
  g2.addColorStop(0, tokens.accentStrong);
  g2.addColorStop(1, "transparent");
  ctx.globalAlpha = tokens.colorScheme === "dark" ? 0.28 : 0.2;
  ctx.fillStyle = g2;
  ctx.fillRect(0, 0, w, h);

  ctx.globalAlpha = 1;
}

const PopupApp: React.FC = () => {
  const [state, setState] = useState<StoredState | null>(null);
  const [status, setStatus] = useState<TabStatus>({
    origin: "",
    isConnectTab: false,
    frameRoles: [],
  });
  const [filter, setFilter] = useState<ThemeFilter>("all");

  const sceneRef = useRef<HTMLElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const headerCardRef = useRef<HTMLDivElement | null>(null);
  const themesCardRef = useRef<HTMLDivElement | null>(null);
  const boardCardRef = useRef<HTMLDivElement | null>(null);
  const footerBtnRef = useRef<HTMLButtonElement | null>(null);

  useEffect(() => {
    let active = true;

    loadState().then((loaded) => {
      if (active) setState(loaded);
    });

    const unsub = subscribeStateChanges((next) => {
      if (active) setState(next);
    });

    (async () => {
      let resolved: TabStatus = { origin: "", isConnectTab: false, frameRoles: [] };
      const reply = await sendRuntimeMessage<{
        origin?: string;
        isConnectTab?: boolean;
        frameRoles?: FrameRole[];
      }>({ type: "ACLG_GET_STATUS" });

      if (reply) {
        resolved = {
          origin: reply.origin ?? "",
          isConnectTab: Boolean(reply.isConnectTab),
          frameRoles: Array.isArray(reply.frameRoles) ? reply.frameRoles : [],
        };
      }

      if (!resolved.origin && typeof browser !== "undefined" && browser.tabs) {
        try {
          const [tab] = await browser.tabs.query({
            active: true,
            currentWindow: true,
          });
          if (tab?.url) {
            const parsed = new URL(tab.url);
            if (parsed.protocol === "http:" || parsed.protocol === "https:") {
              resolved.origin = parsed.origin;
            }
          }
        } catch {
          // Ignore tab URL errors
        }
      }

      if (active) setStatus(resolved);
    })();

    return () => {
      active = false;
      unsub();
    };
  }, []);

  const settings = state?.settings ?? DEFAULT_SETTINGS;
  const originConfig = status.origin ? state?.originConfigs[status.origin] : undefined;
  const activeThemeId: ThemeId = originConfig?.themeId ?? DEFAULT_THEME;
  const activeFamily =
    originConfig?.family ??
    (activeThemeId !== "auto" ? getThemeFamily(activeThemeId) : DEFAULT_FAMILY);
  const siteEnabled = originConfig ? originConfig.enabled : true;

  const concreteThemeId = useMemo(
    () => resolveConcreteTheme(activeThemeId, activeFamily),
    [activeThemeId, activeFamily]
  );

  const tokens = THEME_TOKENS[concreteThemeId];
  const cssVars = useMemo(
    () => getThemeCssVariables(concreteThemeId, settings.glassIntensity),
    [concreteThemeId, settings.glassIntensity]
  );

  useEffect(() => {
    const root = document.documentElement;
    for (const [key, value] of Object.entries(cssVars)) {
      root.style.setProperty(key, value);
    }
    root.style.setProperty("color-scheme", tokens.colorScheme);
  }, [cssVars, tokens.colorScheme]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    drawAmbientBackdrop(canvas, tokens, 0.4);
    (sceneRef.current as (HTMLElement & { invalidate?: () => void }) | null)?.invalidate?.();

    if (settings.reducedMotion || !settings.animationsEnabled || settings.performanceMode) {
      return;
    }

    let rafId = 0;
    let lastDraw = 0;
    const start = performance.now();

    const loop = (now: number) => {
      if (now - lastDraw >= 45) {
        lastDraw = now;
        const phase = (now - start) * 0.00055;
        drawAmbientBackdrop(canvas, tokens, phase);
        (sceneRef.current as (HTMLElement & { invalidate?: () => void }) | null)?.invalidate?.();
      }
      rafId = requestAnimationFrame(loop);
    };
    rafId = requestAnimationFrame(loop);

    return () => cancelAnimationFrame(rafId);
  }, [tokens, settings.reducedMotion, settings.animationsEnabled, settings.performanceMode]);

  const glassBackdropActive =
    settings.liquidGlassEnabled && !settings.transparencyFallback;

  const cardGlassOpts = useMemo(
    () => ({
      material: "regular" as const,
      radius: 20,
      appearance: tokens.colorScheme,
      blur: glassBackdropActive
        ? settings.glassIntensity === "subtle"
          ? 12
          : settings.glassIntensity === "vivid"
            ? 24
            : 18
        : 0,
      dispersion: glassBackdropActive ? 0.25 : 0,
      backdrop: glassBackdropActive,
    }),
    [tokens.colorScheme, glassBackdropActive, settings.glassIntensity]
  );

  const footerGlassOpts = useMemo(
    () => ({
      material: "clear" as const,
      radius: 16,
      appearance: tokens.colorScheme,
      interactive: !settings.reducedMotion,
      dispersion: glassBackdropActive ? 0.25 : 0,
      backdrop: glassBackdropActive,
    }),
    [tokens.colorScheme, settings.reducedMotion, glassBackdropActive]
  );

  useGlass(headerCardRef, cardGlassOpts);
  useGlass(themesCardRef, cardGlassOpts);
  useGlass(boardCardRef, cardGlassOpts);
  useGlass(footerBtnRef, footerGlassOpts);

  const filteredThemes = useMemo(() => {
    if (filter === "all") return THEMES;
    return THEMES.filter((t) => t.mode === filter);
  }, [filter]);

  const handleToggleSite = async () => {
    if (!status.origin) return;
    const next = await setOriginEnabled(status.origin, !siteEnabled);
    setState(next);
  };

  const handleSelectTheme = async (themeId: ThemeId) => {
    if (!status.origin) return;
    const next = await setOriginTheme(status.origin, themeId, true);
    setState(next);
  };

  const handleBoardMode = async (boardMode: BoardMode) => {
    const next = await updateSettings({ boardMode });
    setState(next);
  };

  const handleEnableGlobal = async () => {
    const next = await updateSettings({ globalEnabled: true });
    setState(next);
  };

  const handleOpenOptions = async () => {
    try {
      if (typeof browser !== "undefined" && browser.runtime?.openOptionsPage) {
        await browser.runtime.openOptionsPage();
        window.close();
        return;
      }
    } catch {
      // Fallback to background message
    }
    await sendRuntimeMessage({ type: "ACLG_OPEN_OPTIONS" });
    window.close();
  };

  return (
    <GlassScene
      ref={sceneRef}
      className="aclg-popup-scene"
      data-glass-fallback={String(!glassBackdropActive)}
    >
      <canvas
        ref={canvasRef}
        data-glass-backdrop=""
        className="aclg-ambient-canvas"
        width={388}
        height={600}
      />

      <div className="aclg-popup-shell">
        <section ref={headerCardRef} className="aclg-glass-card">
          <div className="aclg-header-top">
            <div className="aclg-brand">
              <div className="aclg-brand-icon" aria-hidden="true" style={{ width: 42, padding: "0 6px" }}>
                <svg viewBox={ACT_LOGO_VIEWBOX} width="30" height="12" aria-hidden="true" style={{ display: "block" }}>
                  {ACT_LOGO_PATHS.map((d, i) => (
                    <path key={i} d={d} fill="currentColor" />
                  ))}
                </svg>
              </div>
              <div className="aclg-brand-text">
                <h1 className="aclg-brand-title">ACT+</h1>
                <p className="aclg-origin-text" title={status.origin || "No active site"}>
                  {status.origin || "Open a site to customize"}
                </p>
              </div>
            </div>

            <span
              className="aclg-status-badge"
              data-active={String(status.isConnectTab)}
            >
              <span className="aclg-status-dot" />
              {status.isConnectTab ? "Connect Active" : "Standby"}
            </span>
          </div>

          <div className="aclg-header-actions">
            <button
              type="button"
              className="aclg-toggle-btn"
              data-enabled={String(siteEnabled)}
              disabled={!status.origin}
              onClick={handleToggleSite}
            >
              {siteEnabled ? (
                <>
                  <RotateCcw size={13} strokeWidth={2} />
                  <span>Restore Original Appearance</span>
                </>
              ) : (
                <>
                  <Power size={13} strokeWidth={2} />
                  <span>Enable Redesign</span>
                </>
              )}
            </button>
          </div>
        </section>

        {!settings.globalEnabled && (
          <div className="aclg-global-banner" role="status">
            <span>Redesign is disabled globally</span>
            <button
              type="button"
              className="aclg-mini-link"
              onClick={handleEnableGlobal}
            >
              Re-enable
            </button>
          </div>
        )}

        <section ref={themesCardRef} className="aclg-glass-card">
          <div className="aclg-section-head">
            <h2 className="aclg-section-title">Theme</h2>
            <div className="aclg-pill-filter" role="group" aria-label="Filter themes">
              {(["all", "light", "dark"] as const).map((mode) => (
                <button
                  key={mode}
                  type="button"
                  aria-pressed={filter === mode}
                  onClick={() => setFilter(mode)}
                >
                  {mode === "all" ? "All" : mode === "light" ? "Light" : "Dark"}
                </button>
              ))}
            </div>
          </div>

          <div className="aclg-popup-themes" role="listbox" aria-label="ACT+ themes">
            {filteredThemes.map((theme) => {
              const selected = activeThemeId === theme.id;
              const isAuto = theme.id === "auto";
              const t = theme.tokens;

              return (
                <button
                  key={theme.id}
                  type="button"
                  role="option"
                  aria-selected={selected}
                  data-selected={selected}
                  className="aclg-popup-theme-item"
                  disabled={!status.origin}
                  onClick={() => handleSelectTheme(theme.id)}
                >
                  {isAuto || !t ? (
                    <div className="aclg-mini-swatch-box aclg-mini-swatch-box--auto">
                      <span
                        className="aclg-swatch-bubble aclg-swatch-bubble--in"
                        dir="rtl"
                        style={{ background: "#ffffff", color: "#201a35" }}
                      >
                        حالت خودکار
                      </span>
                      <span
                        className="aclg-swatch-bubble aclg-swatch-bubble--out"
                        style={{ background: "#9333ea", color: "#ffffff" }}
                      >
                        Day / Night
                      </span>
                    </div>
                  ) : (
                    <div
                      className="aclg-mini-swatch-box"
                      style={{
                        background: t.canvas,
                        borderColor: t.line,
                      }}
                    >
                      <span
                        className="aclg-swatch-bubble aclg-swatch-bubble--in"
                        dir="rtl"
                        style={{
                          background: t.paperRaised,
                          color: t.ink,
                        }}
                      >
                        سلام!
                      </span>
                      <span
                        className="aclg-swatch-bubble aclg-swatch-bubble--out"
                        style={{
                          background: t.msgAccentBg,
                          color: t.msgAccentFg,
                        }}
                      >
                        Ready
                      </span>
                    </div>
                  )}

                  <div className="aclg-theme-row-meta">
                    <div className="aclg-theme-row-left">
                      <span
                        className="aclg-dot"
                        style={{ background: theme.swatchColor }}
                      />
                      <span className="aclg-theme-label">{theme.name}</span>
                    </div>
                    {selected ? (
                      <span className="aclg-check-badge" aria-hidden="true">
                        <Check size={10} strokeWidth={2.75} />
                      </span>
                    ) : theme.mode === "light" ? (
                      <Sun size={11} color="var(--aclg-muted)" aria-hidden="true" />
                    ) : theme.mode === "dark" ? (
                      <Moon size={11} color="var(--aclg-muted)" aria-hidden="true" />
                    ) : (
                      <Monitor size={11} color="var(--aclg-muted)" aria-hidden="true" />
                    )}
                  </div>
                </button>
              );
            })}
          </div>
        </section>

        <section ref={boardCardRef} className="aclg-glass-card">
          <div className="aclg-section-head">
            <h2 className="aclg-section-title">Whiteboard Mode</h2>
          </div>
          <div className="aclg-segmented" role="group" aria-label="Whiteboard mode">
            {(
              [
                { id: "original", label: "Original" },
                { id: "inverted", label: "Inverted" },
                { id: "match-theme", label: "Match Theme" },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                aria-pressed={settings.boardMode === opt.id}
                onClick={() => handleBoardMode(opt.id)}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </section>

        <button
          ref={footerBtnRef}
          type="button"
          className="aclg-footer-btn"
          onClick={handleOpenOptions}
        >
          <span className="aclg-footer-btn-left">
            <Settings size={15} strokeWidth={2} />
            <span>All Settings</span>
          </span>
          <ChevronRight size={15} strokeWidth={2} />
        </button>
      </div>
    </GlassScene>
  );
};

const rootEl = document.getElementById("root");
if (rootEl) {
  createRoot(rootEl).render(<PopupApp />);
}
