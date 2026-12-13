import React, { useEffect, useMemo, useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import { GlassScene, GlassSwitch, useGlass } from "glassy-liquid/react";
import {
  Check,
  Hand,
  Layers,
  Mic,
  MicOff,
  MonitorUp,
  Palette,
  PenTool,
  RotateCcw,
  Settings,
  SlidersHorizontal,
  Trash2,
  Video,
  VideoOff,
} from "lucide-react";
import {
  DEFAULT_FAMILY,
  DEFAULT_SETTINGS,
  DEFAULT_THEME,
} from "../shared/constants";
import { ACT_LOGO_PATHS, ACT_LOGO_VIEWBOX } from "../shared/brand-logo";
import {
  loadState,
  resetAllState,
  saveState,
  setOriginEnabled,
  setOriginTheme,
  subscribeStateChanges,
  updateSettings,
} from "../shared/storage";
import {
  getThemeCssVariables,
  getThemeDefinition,
  getThemeFamily,
  resolveConcreteTheme,
  THEME_TOKENS,
  THEMES,
} from "../shared/themes";
import type {
  BoardMode,
  GlassIntensity,
  OriginConfig,
  StoredState,
  ThemeId,
  ThemeTokens,
} from "../shared/types";
import "./options.css";

type SectionId = "appearance" | "whiteboard" | "general" | "advanced";
type ThemeFilter = "all" | "light" | "dark";

function drawAmbientCanvas(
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

  const blobs = [
    {
      x: w * (0.18 + Math.sin(phase) * 0.08),
      y: h * (0.22 + Math.cos(phase * 0.7) * 0.06),
      r: Math.max(w, h) * 0.45,
      color: tokens.accent,
      alpha: tokens.colorScheme === "dark" ? 0.3 : 0.22,
    },
    {
      x: w * (0.82 + Math.cos(phase * 0.8) * 0.08),
      y: h * (0.26 + Math.sin(phase * 0.9) * 0.07),
      r: Math.max(w, h) * 0.4,
      color: tokens.accentStrong,
      alpha: tokens.colorScheme === "dark" ? 0.22 : 0.16,
    },
    {
      x: w * (0.52 + Math.sin(phase * 0.6) * 0.1),
      y: h * (0.82 + Math.cos(phase * 0.5) * 0.07),
      r: Math.max(w, h) * 0.44,
      color: tokens.accent,
      alpha: tokens.colorScheme === "dark" ? 0.2 : 0.15,
    },
  ];

  for (const blob of blobs) {
    const grad = ctx.createRadialGradient(blob.x, blob.y, 12, blob.x, blob.y, blob.r);
    grad.addColorStop(0, blob.color);
    grad.addColorStop(1, "transparent");
    ctx.globalAlpha = blob.alpha;
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);
  }
  ctx.globalAlpha = 1;
}

const OptionsApp: React.FC = () => {
  const [state, setState] = useState<StoredState | null>(null);
  const [activeSection, setActiveSection] = useState<SectionId>("appearance");
  const [selectedOrigin, setSelectedOrigin] = useState<string>("");
  const [previewTheme, setPreviewTheme] = useState<ThemeId>(DEFAULT_THEME);
  const [themeFilter, setThemeFilter] = useState<ThemeFilter>("all");
  const [confirmReset, setConfirmReset] = useState(false);
  const [toastMsg, setToastMsg] = useState<string | null>(null);

  // Interactive mockup toolbar states
  const [mockMicOn, setMockMicOn] = useState(true);
  const [mockCamOn, setMockCamOn] = useState(false);
  const [mockHandOn, setMockHandOn] = useState(false);

  const sceneRef = useRef<HTMLElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const sidebarRef = useRef<HTMLElement | null>(null);
  const panelRef = useRef<HTMLElement | null>(null);

  const notify = (msg: string) => {
    setToastMsg(msg);
  };

  useEffect(() => {
    if (!toastMsg) return;
    const id = window.setTimeout(() => setToastMsg(null), 2600);
    return () => window.clearTimeout(id);
  }, [toastMsg]);

  useEffect(() => {
    let active = true;
    loadState().then((loaded) => {
      if (!active) return;
      setState(loaded);
      const origins = Object.keys(loaded.originConfigs);
      if (origins.length > 0) {
        const firstOrigin = origins[0];
        setSelectedOrigin(firstOrigin);
        setPreviewTheme(loaded.originConfigs[firstOrigin].themeId);
      }
    });

    const unsub = subscribeStateChanges((next) => {
      if (!active) return;
      setState(next);
    });

    return () => {
      active = false;
      unsub();
    };
  }, []);

  const settings = state?.settings ?? DEFAULT_SETTINGS;
  const originEntries = useMemo<OriginConfig[]>(
    () =>
      Object.values(state?.originConfigs ?? {}).sort(
        (a, b) => b.updatedAt - a.updatedAt
      ),
    [state?.originConfigs]
  );

  useEffect(() => {
    if (selectedOrigin && state?.originConfigs[selectedOrigin]) {
      setPreviewTheme(state.originConfigs[selectedOrigin].themeId);
    }
  }, [selectedOrigin, state?.originConfigs]);

  const activeFamily = useMemo(() => {
    if (selectedOrigin && state?.originConfigs[selectedOrigin]) {
      return state.originConfigs[selectedOrigin].family;
    }
    return previewTheme !== "auto" ? getThemeFamily(previewTheme) : DEFAULT_FAMILY;
  }, [selectedOrigin, state?.originConfigs, previewTheme]);

  const concreteThemeId = useMemo(
    () => resolveConcreteTheme(previewTheme, activeFamily),
    [previewTheme, activeFamily]
  );

  const tokens = THEME_TOKENS[concreteThemeId];
  const cssVars = useMemo(
    () => getThemeCssVariables(concreteThemeId, settings.glassIntensity),
    [concreteThemeId, settings.glassIntensity]
  );

  useEffect(() => {
    const root = document.documentElement;
    for (const [key, val] of Object.entries(cssVars)) {
      root.style.setProperty(key, val);
    }
    root.style.setProperty("color-scheme", tokens.colorScheme);
    root.style.setProperty("--glass-appearance", tokens.colorScheme);
    root.style.setProperty("--glass-accent", tokens.accent);
    root.style.setProperty("--glass-switch-on", tokens.accent);
  }, [cssVars, tokens]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const resize = () => {
      canvas.width = Math.max(640, window.innerWidth);
      canvas.height = Math.max(480, window.innerHeight);
      drawAmbientCanvas(canvas, tokens, 0.35);
      (sceneRef.current as (HTMLElement & { invalidate?: () => void }) | null)?.invalidate?.();
    };
    resize();
    window.addEventListener("resize", resize);

    let rafId = 0;
    let lastDraw = 0;
    const start = performance.now();
    const animate = !settings.reducedMotion && settings.animationsEnabled && !settings.performanceMode;

    if (animate) {
      const loop = (now: number) => {
        if (now - lastDraw >= 50) {
          lastDraw = now;
          drawAmbientCanvas(canvas, tokens, (now - start) * 0.00045);
          (sceneRef.current as (HTMLElement & { invalidate?: () => void }) | null)?.invalidate?.();
        }
        rafId = requestAnimationFrame(loop);
      };
      rafId = requestAnimationFrame(loop);
    }

    return () => {
      window.removeEventListener("resize", resize);
      if (rafId) cancelAnimationFrame(rafId);
    };
  }, [tokens, settings.reducedMotion, settings.animationsEnabled, settings.performanceMode]);

  const glassActive = settings.liquidGlassEnabled && !settings.transparencyFallback;

  const panelGlassOpts = useMemo(
    () => ({
      material: "regular" as const,
      radius: 26,
      appearance: tokens.colorScheme,
      blur: glassActive
        ? settings.glassIntensity === "subtle"
          ? 12
          : settings.glassIntensity === "vivid"
            ? 28
            : 20
        : 0,
      dispersion: glassActive ? 0.25 : 0,
      backdrop: glassActive,
    }),
    [tokens.colorScheme, glassActive, settings.glassIntensity]
  );

  useGlass(sidebarRef, panelGlassOpts);
  useGlass(panelRef, panelGlassOpts);

  const filteredThemes = useMemo(() => {
    if (themeFilter === "all") return THEMES;
    return THEMES.filter((t) => t.mode === themeFilter);
  }, [themeFilter]);

  const handleSelectTheme = async (themeId: ThemeId) => {
    setPreviewTheme(themeId);
    if (selectedOrigin) {
      const next = await setOriginTheme(selectedOrigin, themeId, true);
      setState(next);
      notify(`Applied ${getThemeDefinition(themeId).name} to ${selectedOrigin}`);
    } else if (originEntries.length > 0) {
      const target = originEntries[0].origin;
      setSelectedOrigin(target);
      const next = await setOriginTheme(target, themeId, true);
      setState(next);
      notify(`Applied ${getThemeDefinition(themeId).name} to ${target}`);
    } else {
      notify(`Previewing ${getThemeDefinition(themeId).name}`);
    }
  };

  const handleApplyToAllSites = async () => {
    if (!state || originEntries.length === 0) return;
    const nextConfigs: Record<string, OriginConfig> = {};
    const family = previewTheme !== "auto" ? getThemeFamily(previewTheme) : activeFamily;
    for (const [origin, cfg] of Object.entries(state.originConfigs)) {
      nextConfigs[origin] = {
        ...cfg,
        themeId: previewTheme,
        family: previewTheme !== "auto" ? family : cfg.family,
        updatedAt: Date.now(),
      };
    }
    const nextState: StoredState = {
      ...state,
      originConfigs: nextConfigs,
    };
    await saveState(nextState);
    setState(nextState);
    notify(`Applied ${getThemeDefinition(previewTheme).name} to ${originEntries.length} site(s)`);
  };

  const handleRemoveOrigin = async (origin: string) => {
    if (!state) return;
    const nextConfigs = { ...state.originConfigs };
    delete nextConfigs[origin];
    const nextState: StoredState = {
      ...state,
      originConfigs: nextConfigs,
    };
    await saveState(nextState);
    setState(nextState);
    if (selectedOrigin === origin) {
      const remaining = Object.keys(nextConfigs);
      setSelectedOrigin(remaining[0] ?? "");
    }
    notify(`Cleared override for ${origin}`);
  };

  const handleRestoreOriginal = async () => {
    const next = await updateSettings({ globalEnabled: false });
    setState(next);
    notify("Original Adobe Connect appearance restored globally");
  };

  const handleResetAll = async () => {
    const fresh = await resetAllState();
    setState(fresh);
    setSelectedOrigin("");
    setPreviewTheme(DEFAULT_THEME);
    setConfirmReset(false);
    notify("All extension preferences reset to defaults");
  };

  const navItems: Array<{ id: SectionId; label: string; icon: React.ReactNode }> = [
    { id: "appearance", label: "Appearance", icon: <Palette size={16} /> },
    { id: "whiteboard", label: "Whiteboard", icon: <PenTool size={16} /> },
    { id: "general", label: "General", icon: <Settings size={16} /> },
    { id: "advanced", label: "Advanced", icon: <SlidersHorizontal size={16} /> },
  ];

  return (
    <GlassScene
      ref={sceneRef}
      className="aclg-options-scene"
      data-glass-fallback={String(!glassActive)}
    >
      <canvas
        ref={canvasRef}
        data-glass-backdrop=""
        className="aclg-options-canvas"
        width={1280}
        height={800}
      />

      <div className="aclg-options-layout">
        <aside ref={sidebarRef} className="aclg-sidebar">
          <div className="aclg-sidebar-brand">
            <div className="aclg-brand-badge" aria-hidden="true" style={{ width: 44, padding: "0 6px" }}>
              <svg viewBox={ACT_LOGO_VIEWBOX} width="32" height="14" aria-hidden="true" style={{ display: "block" }}>
                {ACT_LOGO_PATHS.map((d, i) => (
                  <path key={i} d={d} fill="currentColor" />
                ))}
              </svg>
            </div>
            <div>
              <h1 className="aclg-sidebar-title">ACT+</h1>
              <p className="aclg-sidebar-sub">Adobe Connect Theme Plus</p>
            </div>
          </div>

          <nav className="aclg-nav-list" aria-label="Settings sections">
            {navItems.map((item) => (
              <button
                key={item.id}
                type="button"
                className="aclg-nav-item"
                aria-current={activeSection === item.id ? "page" : undefined}
                onClick={() => setActiveSection(item.id)}
              >
                {item.icon}
                <span>{item.label}</span>
              </button>
            ))}
          </nav>

          <div className="aclg-sidebar-status">
            <span className="aclg-engine-chip">
              <Layers size={12} />
              {glassActive ? "Liquid Glass Active" : "Solid Frosted Fallback"}
            </span>
            <span>Theme: {getThemeDefinition(previewTheme).name}</span>
            <span>
              Global status:{" "}
              <strong style={{ color: settings.globalEnabled ? "var(--aclg-positive)" : "var(--aclg-negative)" }}>
                {settings.globalEnabled ? "Enabled" : "Paused"}
              </strong>
            </span>
          </div>
        </aside>

        <main ref={panelRef} className="aclg-main-col aclg-panel">
          {activeSection === "appearance" && (
            <section aria-labelledby="sec-appearance">
              <div className="aclg-panel-header">
                <div>
                  <h2 id="sec-appearance" className="aclg-panel-title">
                    Appearance
                  </h2>
                  <p className="aclg-panel-desc">
                    Customize ACT+ color palettes, iOS 26 Liquid Glass intensity, room branding, and interactive preview.
                  </p>
                </div>

                {originEntries.length > 0 && (
                  <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
                    <select
                      aria-label="Target site"
                      value={selectedOrigin}
                      onChange={(e) => setSelectedOrigin(e.target.value)}
                      style={{
                        padding: "7px 12px",
                        borderRadius: 999,
                        border: "1px solid var(--aclg-line)",
                        background: "var(--aclg-paper-raised)",
                        color: "var(--aclg-ink)",
                        fontFamily: "inherit",
                        fontSize: 12,
                        fontWeight: 600,
                      }}
                    >
                      {originEntries.map((cfg) => (
                        <option key={cfg.origin} value={cfg.origin}>
                          {cfg.origin}
                        </option>
                      ))}
                    </select>
                    {originEntries.length > 1 && (
                      <button
                        type="button"
                        className="aclg-btn"
                        onClick={handleApplyToAllSites}
                      >
                        Apply to All Sites
                      </button>
                    )}
                  </div>
                )}
              </div>

              {/* Live Interactive Preview */}
              <div
                className="aclg-live-stage"
                style={{
                  background: tokens.canvas,
                  borderColor: tokens.line,
                  color: tokens.ink,
                }}
              >
                <div
                  className="aclg-preview-toolbar"
                  style={{
                    background: glassActive ? tokens.glassBg : tokens.paperRaised,
                    borderColor: tokens.glassBorder,
                  }}
                >
                  <div className="aclg-preview-pill-group">
                    <button
                      type="button"
                      className="aclg-preview-tool-btn"
                      onClick={() => setMockMicOn((v) => !v)}
                      style={{
                        background: mockMicOn ? tokens.positive : tokens.soft,
                        color: mockMicOn ? "#09090b" : tokens.ink,
                      }}
                    >
                      {mockMicOn ? <Mic size={13} /> : <MicOff size={13} />}
                      <span>{mockMicOn ? "Mic On" : "Muted"}</span>
                    </button>

                    <button
                      type="button"
                      className="aclg-preview-tool-btn"
                      onClick={() => setMockCamOn((v) => !v)}
                      style={{
                        background: mockCamOn ? tokens.accent : tokens.soft,
                        color: mockCamOn ? tokens.onAccent : tokens.ink,
                      }}
                    >
                      {mockCamOn ? <Video size={13} /> : <VideoOff size={13} />}
                      <span>Camera</span>
                    </button>

                    <button
                      type="button"
                      className="aclg-preview-tool-btn"
                      onClick={() => setMockHandOn((v) => !v)}
                      style={{
                        background: mockHandOn ? tokens.accentStrong : tokens.soft,
                        color: mockHandOn ? tokens.onAccentStrong : tokens.ink,
                      }}
                    >
                      <Hand size={13} />
                      <span>{mockHandOn ? "Raised" : "Raise Hand"}</span>
                    </button>
                  </div>

                  <span
                    style={{
                      fontSize: 11,
                      fontWeight: 600,
                      color: tokens.muted,
                      paddingRight: 4,
                    }}
                  >
                    {getThemeDefinition(previewTheme).name}
                  </span>
                </div>

                <div
                  className="aclg-preview-pod"
                  style={{
                    background: glassActive ? tokens.glassBg : tokens.paper,
                    borderColor: tokens.glassBorder,
                    backdropFilter: glassActive ? "blur(18px)" : "none",
                  }}
                >
                  <div
                    className="aclg-preview-pod-bar"
                    style={{ borderColor: tokens.line }}
                  >
                    <span>Chat Pod • Vazirmatn RTL &amp; LTR</span>
                    <span
                      style={{
                        fontSize: 10.5,
                        padding: "2px 8px",
                        borderRadius: 999,
                        background: tokens.accentSoft,
                        color: tokens.accentStrong,
                      }}
                    >
                      {glassActive ? `Glass: ${settings.glassIntensity}` : "Solid Fallback"}
                    </span>
                  </div>

                  <div className="aclg-preview-messages">
                    <div
                      className="aclg-preview-msg aclg-preview-msg--in"
                      dir="rtl"
                      style={{
                        background: tokens.paperRaised,
                        color: tokens.ink,
                        border: `1px solid ${tokens.line}`,
                      }}
                    >
                      سلام به همگی! اسلایدها و کیفیت صدا عالیه.
                    </div>
                    <div
                      className="aclg-preview-msg aclg-preview-msg--out"
                      dir="ltr"
                      style={{
                        background: tokens.msgAccentBg,
                        color: tokens.msgAccentFg,
                      }}
                    >
                      Awesome — sharing the presentation now!
                    </div>
                    <div
                      className="aclg-preview-msg aclg-preview-msg--in"
                      dir="auto"
                      style={{
                        background: tokens.paperRaised,
                        color: tokens.ink,
                        border: `1px solid ${tokens.line}`,
                        unicodeBidi: "plaintext",
                      }}
                    >
                      فایل جلسه: connect.example.edu/deck.pdf
                    </div>
                  </div>
                </div>
              </div>

              {/* Theme Filter & Swatches */}
              <div className="aclg-panel-header" style={{ marginBottom: 12 }}>
                <div>
                  <h3 className="aclg-setting-label">ACT+ Theme Palette</h3>
                  <p className="aclg-setting-help">
                    {selectedOrigin
                      ? `Editing theme for ${selectedOrigin}`
                      : "Select a theme to preview live"}
                  </p>
                </div>
                <div className="aclg-segmented-row" role="group" aria-label="Filter themes">
                  {(["all", "light", "dark"] as const).map((mode) => (
                    <button
                      key={mode}
                      type="button"
                      aria-pressed={themeFilter === mode}
                      onClick={() => setThemeFilter(mode)}
                    >
                      {mode === "all" ? "All (14)" : mode === "light" ? "Light" : "Dark"}
                    </button>
                  ))}
                </div>
              </div>

              <div className="aclg-theme-grid" role="listbox" aria-label="Theme selector">
                {filteredThemes.map((theme) => {
                  const selected = previewTheme === theme.id;
                  const t = theme.tokens;

                  return (
                    <button
                      key={theme.id}
                      type="button"
                      role="option"
                      aria-selected={selected}
                      data-selected={selected}
                      className="aclg-theme-card"
                      onClick={() => handleSelectTheme(theme.id)}
                    >
                      {theme.id === "auto" || !t ? (
                        <div className="aclg-swatch-preview aclg-swatch-preview--auto">
                          <div className="aclg-swatch-bars">
                            <span className="aclg-swatch-chip" style={{ background: "#8b5cf6" }} />
                          </div>
                          <span className="aclg-swatch-bubble" style={{ background: "#ffffff" }} />
                        </div>
                      ) : (
                        <div
                          className="aclg-swatch-preview"
                          style={{ background: t.canvas, borderColor: t.line }}
                        >
                          <div className="aclg-swatch-bars">
                            <span className="aclg-swatch-chip" style={{ background: t.accent }} />
                          </div>
                          <span
                            className="aclg-swatch-bubble"
                            style={{ background: t.paperRaised, border: `1px solid ${t.line}` }}
                          />
                        </div>
                      )}

                      <div className="aclg-theme-card-foot">
                        <span className="aclg-theme-card-name">{theme.name}</span>
                        {selected && <Check size={14} color="var(--aclg-accent)" />}
                      </div>
                    </button>
                  );
                })}
              </div>

              <div className="aclg-settings-list">
                <div className="aclg-setting-row">
                  <div className="aclg-setting-info">
                    <p className="aclg-setting-label">Enable Liquid Glass</p>
                    <p className="aclg-setting-help">
                      Applies frosted refraction, specular rim highlights, and layered depth to toolbars and pods.
                    </p>
                  </div>
                  <GlassSwitch
                    checked={settings.liquidGlassEnabled}
                    onCheckedChange={async (checked) => {
                      const next = await updateSettings({ liquidGlassEnabled: checked });
                      setState(next);
                    }}
                  />
                </div>

                <div className="aclg-setting-row">
                  <div className="aclg-setting-info">
                    <p className="aclg-setting-label">Glass Intensity</p>
                    <p className="aclg-setting-help">
                      Controls blur radius and surface translucency across panels.
                    </p>
                  </div>
                  <div className="aclg-segmented-row" role="group" aria-label="Glass intensity">
                    {(["subtle", "balanced", "vivid"] as const).map((level: GlassIntensity) => (
                      <button
                        key={level}
                        type="button"
                        aria-pressed={settings.glassIntensity === level}
                        onClick={async () => {
                          const next = await updateSettings({ glassIntensity: level });
                          setState(next);
                        }}
                      >
                        {level[0].toUpperCase() + level.slice(1)}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="aclg-setting-row">
                  <div className="aclg-setting-info">
                    <p className="aclg-setting-label">Animations</p>
                    <p className="aclg-setting-help">
                      Smooth spring press responses, message entrances, and ambient transitions.
                    </p>
                  </div>
                  <GlassSwitch
                    checked={settings.animationsEnabled}
                    onCheckedChange={async (checked) => {
                      const next = await updateSettings({ animationsEnabled: checked });
                      setState(next);
                    }}
                  />
                </div>

                <div className="aclg-setting-row">
                  <div className="aclg-setting-info">
                    <p className="aclg-setting-label">Replace Room Logo with ACT+ Logo</p>
                    <p className="aclg-setting-help">
                      Replaces Adobe Connect&apos;s top-bar room logo with the ACT+ emblem colored to match the active theme.
                    </p>
                  </div>
                  <GlassSwitch
                    checked={settings.replaceRoomLogo}
                    onCheckedChange={async (checked) => {
                      const next = await updateSettings({ replaceRoomLogo: checked });
                      setState(next);
                      notify(checked ? "ACT+ room logo enabled" : "Original room logo restored");
                    }}
                  />
                </div>
              </div>
            </section>
          )}

          {activeSection === "whiteboard" && (
            <section aria-labelledby="sec-whiteboard">
              <div className="aclg-panel-header">
                <div>
                  <h2 id="sec-whiteboard" className="aclg-panel-title">
                    Whiteboard
                  </h2>
                  <p className="aclg-panel-desc">
                    Choose how Adobe Connect whiteboards adapt without touching underlying slides, coordinates, or Draft.js text.
                  </p>
                </div>
              </div>

              <div className="aclg-wb-modes" role="radiogroup" aria-label="Whiteboard mode">
                {(
                  [
                    {
                      id: "original" as BoardMode,
                      title: "Original",
                      desc: "Leaves Adobe Connect whiteboards and overlays completely untouched.",
                      bg: "#ffffff",
                      stroke: "#18181b",
                      accent: "#2563eb",
                    },
                    {
                      id: "inverted" as BoardMode,
                      title: "Inverted",
                      desc: "Inverts board luminance while preserving hue relationships (red/blue/green).",
                      bg: "#111216",
                      stroke: "#f4f4f5",
                      accent: "#60a5fa",
                    },
                    {
                      id: "match-theme" as BoardMode,
                      title: "Match Theme",
                      desc: "Blends whiteboard surface and tool palette into your active ACT+ theme.",
                      bg: tokens.paper,
                      stroke: tokens.ink,
                      accent: tokens.accent,
                    },
                  ] as const
                ).map((mode) => {
                  const selected = settings.boardMode === mode.id;
                  return (
                    <button
                      key={mode.id}
                      type="button"
                      role="radio"
                      aria-checked={selected}
                      data-selected={selected}
                      className="aclg-wb-card"
                      onClick={async () => {
                        const next = await updateSettings({ boardMode: mode.id });
                        setState(next);
                        notify(`Whiteboard mode set to ${mode.title}`);
                      }}
                    >
                      <div
                        className="aclg-wb-canvas-mock"
                        style={{ background: mode.bg }}
                      >
                        <svg width="110" height="58" viewBox="0 0 110 58" fill="none" aria-hidden="true">
                          <path
                            d="M10 42 C26 14, 48 48, 66 18"
                            stroke={mode.stroke}
                            strokeWidth="3"
                            strokeLinecap="round"
                          />
                          <rect
                            x="74"
                            y="14"
                            width="26"
                            height="26"
                            rx="6"
                            stroke={mode.accent}
                            strokeWidth="2.5"
                          />
                        </svg>
                        {selected && <Check size={16} color={mode.accent} />}
                      </div>
                      <div>
                        <p className="aclg-wb-title">{mode.title}</p>
                        <p className="aclg-wb-desc">{mode.desc}</p>
                      </div>
                    </button>
                  );
                })}
              </div>

              <div className="aclg-setting-row">
                <div className="aclg-setting-info">
                  <p className="aclg-setting-label">PDF &amp; Screen Share Protection</p>
                  <p className="aclg-setting-help">
                    Shared slides, videos, and screen shares remain protected from background or color inversion in all modes.
                  </p>
                </div>
                <span className="aclg-engine-chip">Always Protected</span>
              </div>
            </section>
          )}

          {activeSection === "general" && (
            <section aria-labelledby="sec-general">
              <div className="aclg-panel-header">
                <div>
                  <h2 id="sec-general" className="aclg-panel-title">
                    General
                  </h2>
                  <p className="aclg-panel-desc">
                    Manage global redesign state, per-site theme overrides, and quick restoration.
                  </p>
                </div>
              </div>

              <div className="aclg-settings-list">
                <div className="aclg-setting-row">
                  <div className="aclg-setting-info">
                    <p className="aclg-setting-label">Enable Redesign Globally</p>
                    <p className="aclg-setting-help">
                      Master switch across all Adobe Connect servers. Turning this off restores original DOM styling instantly.
                    </p>
                  </div>
                  <GlassSwitch
                    checked={settings.globalEnabled}
                    onCheckedChange={async (checked) => {
                      const next = await updateSettings({ globalEnabled: checked });
                      setState(next);
                      notify(checked ? "Redesign enabled globally" : "Redesign paused globally");
                    }}
                  />
                </div>
              </div>

              <div style={{ marginTop: 20 }}>
                <h3 className="aclg-setting-label">Per-Site Overrides</h3>
                <p className="aclg-setting-help">
                  Origins where you have selected a theme or toggled the redesign.
                </p>

                {originEntries.length === 0 ? (
                  <div className="aclg-site-row" style={{ marginTop: 10 }}>
                    <span className="aclg-setting-help" style={{ margin: 0 }}>
                      No per-site overrides saved yet. Visit an Adobe Connect room to configure one.
                    </span>
                  </div>
                ) : (
                  <div className="aclg-sites-list">
                    {originEntries.map((cfg) => (
                      <div key={cfg.origin} className="aclg-site-row">
                        <div>
                          <div className="aclg-site-origin">{cfg.origin}</div>
                          <div className="aclg-site-meta">
                            Theme: {getThemeDefinition(cfg.themeId).name} •{" "}
                            {cfg.enabled ? "Enabled" : "Original Appearance"}
                          </div>
                        </div>
                        <div className="aclg-site-actions">
                          <GlassSwitch
                            checked={cfg.enabled}
                            onCheckedChange={async (checked) => {
                              const next = await setOriginEnabled(cfg.origin, checked);
                              setState(next);
                            }}
                          />
                          <button
                            type="button"
                            className="aclg-btn"
                            aria-label={`Remove ${cfg.origin}`}
                            onClick={() => handleRemoveOrigin(cfg.origin)}
                          >
                            <Trash2 size={13} />
                            <span>Clear</span>
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="aclg-actions-bar" style={{ marginTop: 22 }}>
                <button
                  type="button"
                  className="aclg-btn"
                  onClick={handleRestoreOriginal}
                >
                  <RotateCcw size={14} />
                  <span>Restore Original Adobe Connect Appearance</span>
                </button>

                {!confirmReset ? (
                  <button
                    type="button"
                    className="aclg-btn aclg-btn--danger"
                    onClick={() => setConfirmReset(true)}
                  >
                    <Trash2 size={14} />
                    <span>Reset Extension Preferences</span>
                  </button>
                ) : (
                  <>
                    <button
                      type="button"
                      className="aclg-btn aclg-btn--danger"
                      onClick={handleResetAll}
                    >
                      <span>Confirm Reset All</span>
                    </button>
                    <button
                      type="button"
                      className="aclg-btn"
                      onClick={() => setConfirmReset(false)}
                    >
                      <span>Cancel</span>
                    </button>
                  </>
                )}
              </div>
            </section>
          )}

          {activeSection === "advanced" && (
            <section aria-labelledby="sec-advanced">
              <div className="aclg-panel-header">
                <div>
                  <h2 id="sec-advanced" className="aclg-panel-title">
                    Advanced
                  </h2>
                  <p className="aclg-panel-desc">
                    Fine-tune GPU/blur budget, accessibility motion preferences, and diagnostics.
                  </p>
                </div>
              </div>

              <div className="aclg-settings-list">
                <div className="aclg-setting-row">
                  <div className="aclg-setting-info">
                    <p className="aclg-setting-label">Performance-Friendly Mode</p>
                    <p className="aclg-setting-help">
                      Caps active glass surfaces (max 8), reduces blur radius, and disables pointer-tracking glints during heavy screen shares.
                    </p>
                  </div>
                  <GlassSwitch
                    checked={settings.performanceMode}
                    onCheckedChange={async (checked) => {
                      const next = await updateSettings({ performanceMode: checked });
                      setState(next);
                    }}
                  />
                </div>

                <div className="aclg-setting-row">
                  <div className="aclg-setting-info">
                    <p className="aclg-setting-label">Reduced Motion</p>
                    <p className="aclg-setting-help">
                      Disables gel press springs, glint transitions, and glitch flicker effects.
                    </p>
                  </div>
                  <GlassSwitch
                    checked={settings.reducedMotion}
                    onCheckedChange={async (checked) => {
                      const next = await updateSettings({ reducedMotion: checked });
                      setState(next);
                    }}
                  />
                </div>

                <div className="aclg-setting-row">
                  <div className="aclg-setting-info">
                    <p className="aclg-setting-label">Transparency Fallback</p>
                    <p className="aclg-setting-help">
                      Replaces backdrop-filter blur with crisp semi-opaque layered ACT+ surfaces.
                    </p>
                  </div>
                  <GlassSwitch
                    checked={settings.transparencyFallback}
                    onCheckedChange={async (checked) => {
                      const next = await updateSettings({ transparencyFallback: checked });
                      setState(next);
                    }}
                  />
                </div>

                <div className="aclg-setting-row">
                  <div className="aclg-setting-info">
                    <p className="aclg-setting-label">Debug Mode</p>
                    <p className="aclg-setting-help">
                      Logs frame classification and theme sync diagnostics to the browser console.
                    </p>
                  </div>
                  <GlassSwitch
                    checked={settings.debugMode}
                    onCheckedChange={async (checked) => {
                      const next = await updateSettings({ debugMode: checked });
                      setState(next);
                    }}
                  />
                </div>
              </div>
            </section>
          )}
        </main>
      </div>

      {toastMsg && (
        <div className="aclg-toast" role="status">
          {toastMsg}
        </div>
      )}
    </GlassScene>
  );
};

const rootEl = document.getElementById("root");
if (rootEl) {
  createRoot(rootEl).render(<OptionsApp />);
}
