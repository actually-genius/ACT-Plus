import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  DATA_ATTR_ACTIVE,
  DATA_ATTR_GLITCH,
  DATA_ATTR_MODE,
  DATA_ATTR_THEME,
} from "../../shared/constants";
import {
  getThemeCssVariables,
  getThemeDefinition,
  getThemeFamily,
  resolveConcreteTheme,
  THEME_TOKENS,
  THEMES,
} from "../../shared/themes";
import type {
  ConcreteThemeId,
  ThemeDefinition,
  ThemeFamily,
  ThemeId,
} from "../../shared/types";
import { ACT_LOGO_PATHS, ACT_LOGO_VIEWBOX } from "../../shared/brand-logo";
import { mountGlassSurface, type ManagedGlassSurface } from "../../glass/engine";

export interface OnboardingModalProps {
  origin: string;
  currentTheme: ThemeId;
  family: ThemeFamily;
  onConfirm: (themeId: ThemeId) => void;
  onDismiss: () => void;
  onPreview?: (themeId: ThemeId) => void;
}

type FilterMode = "all" | "light" | "dark";

function applyLivePreviewToHostPage(
  themeId: ThemeId,
  family: ThemeFamily
): ConcreteThemeId {
  const effectiveFamily = themeId !== "auto" ? getThemeFamily(themeId) : family;
  const concreteId = resolveConcreteTheme(themeId, effectiveFamily);
  const tokens = THEME_TOKENS[concreteId];
  const vars = getThemeCssVariables(concreteId, "balanced");

  if (typeof document !== "undefined" && document.documentElement) {
    const root = document.documentElement;
    if (root.getAttribute(DATA_ATTR_ACTIVE) === "true") {
      root.setAttribute(DATA_ATTR_THEME, concreteId);
      root.setAttribute(DATA_ATTR_MODE, tokens.colorScheme);
      if (concreteId === "purple-glitch") {
        root.setAttribute(DATA_ATTR_GLITCH, "true");
      } else {
        root.removeAttribute(DATA_ATTR_GLITCH);
      }
      for (const [prop, val] of Object.entries(vars)) {
        root.style.setProperty(prop, val);
      }
    }
  }

  return concreteId;
}

function ActLogoSvg() {
  return (
    <svg width="32" height="14" viewBox={ACT_LOGO_VIEWBOX} aria-hidden="true" style={{ display: "block" }}>
      {ACT_LOGO_PATHS.map((d, i) => (
        <path key={i} d={d} fill="currentColor" />
      ))}
    </svg>
  );
}

function CheckSvg({ size = 12 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M20 6 9 17l-5-5" />
    </svg>
  );
}

function CloseSvg() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M18 6 6 18" />
      <path d="m6 6 12 12" />
    </svg>
  );
}

export const OnboardingModal: React.FC<OnboardingModalProps> = ({
  origin,
  currentTheme,
  family,
  onConfirm,
  onDismiss,
  onPreview,
}) => {
  const [selectedTheme, setSelectedTheme] = useState<ThemeId>(currentTheme);
  const selectedThemeRef = useRef<ThemeId>(currentTheme);
  const [filter, setFilter] = useState<FilterMode>("all");

  const cardRef = useRef<HTMLDivElement | null>(null);
  const ctaBtnRef = useRef<HTMLButtonElement | null>(null);
  const cardGlassRef = useRef<ManagedGlassSurface | null>(null);
  const ctaGlassRef = useRef<ManagedGlassSurface | null>(null);

  const previewFamily = useMemo(
    () => (selectedTheme !== "auto" ? getThemeFamily(selectedTheme) : family),
    [selectedTheme, family]
  );

  const concreteThemeId = useMemo(
    () => resolveConcreteTheme(selectedTheme, previewFamily),
    [selectedTheme, previewFamily]
  );

  const activeVars = useMemo(
    () => getThemeCssVariables(concreteThemeId, "balanced") as React.CSSProperties,
    [concreteThemeId]
  );

  const activeTokens = THEME_TOKENS[concreteThemeId];

  const filteredThemes = useMemo<readonly ThemeDefinition[]>(() => {
    if (filter === "all") return THEMES;
    return THEMES.filter((t) => t.mode === filter);
  }, [filter]);

  useEffect(() => {
    const cardEl = cardRef.current;
    if (cardEl) {
      cardGlassRef.current = mountGlassSurface(cardEl, {
        material: "regular",
        radius: 28,
        appearance: activeTokens.colorScheme,
        intensity: "balanced",
        glint: true,
      });
    }

    const ctaEl = ctaBtnRef.current;
    if (ctaEl) {
      ctaGlassRef.current = mountGlassSurface(ctaEl, {
        material: "clear",
        radius: "capsule",
        tint: activeTokens.accent,
        interactive: true,
        appearance: activeTokens.colorScheme,
        intensity: "vivid",
        glint: true,
      });
    }

    return () => {
      cardGlassRef.current?.dispose();
      cardGlassRef.current = null;
      ctaGlassRef.current?.dispose();
      ctaGlassRef.current = null;
    };
  }, []);

  useEffect(() => {
    cardGlassRef.current?.update({
      appearance: activeTokens.colorScheme,
    });
    ctaGlassRef.current?.update({
      tint: activeTokens.accent,
      appearance: activeTokens.colorScheme,
    });
  }, [activeTokens]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        handleDismiss();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  });

  const handleSelectTheme = (themeId: ThemeId) => {
    selectedThemeRef.current = themeId;
    setSelectedTheme(themeId);
    applyLivePreviewToHostPage(themeId, family);
    onPreview?.(themeId);
  };

  const handleDismiss = () => {
    applyLivePreviewToHostPage(currentTheme, family);
    onPreview?.(currentTheme);
    onDismiss();
  };

  const handleConfirm = () => {
    onConfirm(selectedThemeRef.current);
  };

  const selectedDef = getThemeDefinition(selectedTheme);

  return (
    <div
      className="aclg-onboard-backdrop"
      style={activeVars}
      role="dialog"
      aria-modal="true"
      aria-labelledby="aclg-onboard-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) {
          handleDismiss();
        }
      }}
    >
      <div ref={cardRef} className="aclg-onboard-card">
        <header className="aclg-onboard-header">
          <div className="aclg-onboard-brand">
            <div className="aclg-onboard-logo" style={{ width: 46, padding: "0 6px" }}>
              <ActLogoSvg />
            </div>
            <div className="aclg-onboard-titles">
              <h2 id="aclg-onboard-title" className="aclg-onboard-title">
                Choose Your ACT+ Theme
              </h2>
              <p className="aclg-onboard-subtitle">
                <span>Adobe Connect Theme Plus •</span>
                <span className="aclg-origin-pill" title={origin}>
                  {origin || "Adobe Connect"}
                </span>
              </p>
            </div>
          </div>

          <div className="aclg-onboard-controls">
            <div className="aclg-filter-segmented" role="group" aria-label="Theme mode filter">
              {(["all", "light", "dark"] as const).map((mode) => (
                <button
                  key={mode}
                  type="button"
                  className="aclg-filter-pill"
                  aria-pressed={filter === mode}
                  onClick={() => setFilter(mode)}
                >
                  {mode === "all" ? "All" : mode === "light" ? "Light" : "Dark"}
                </button>
              ))}
            </div>

            <button
              type="button"
              className="aclg-close-btn"
              aria-label="Close theme selector"
              onClick={handleDismiss}
            >
              <CloseSvg />
            </button>
          </div>
        </header>

        <div className="aclg-onboard-body">
          <div className="aclg-theme-grid" role="listbox" aria-label="Available themes">
            {filteredThemes.map((theme) => {
              const isSelected = selectedTheme === theme.id;
              const isAuto = theme.id === "auto";
              const tokens = theme.tokens;

              return (
                <button
                  key={theme.id}
                  type="button"
                  role="option"
                  aria-selected={isSelected}
                  data-selected={isSelected}
                  className="aclg-theme-card"
                  onClick={() => handleSelectTheme(theme.id)}
                >
                  {isSelected && (
                    <span className="aclg-card-check" aria-hidden="true">
                      <CheckSvg size={11} />
                    </span>
                  )}

                  {isAuto || !tokens ? (
                    <div className="aclg-card-preview aclg-card-preview--auto">
                      <div
                        className="aclg-mini-bar"
                        style={{
                          background: "rgba(255, 255, 255, 0.72)",
                          border: "1px solid rgba(0,0,0,0.08)",
                        }}
                      >
                        <div className="aclg-mini-dots">
                          <span className="aclg-mini-dot" style={{ background: "#8b5cf6" }} />
                          <span className="aclg-mini-dot" style={{ background: "#38bdf8" }} />
                        </div>
                        <span className="aclg-mini-pill" style={{ background: "#8b5cf6" }} />
                      </div>
                      <div className="aclg-mini-chat">
                        <span
                          className="aclg-mini-bubble aclg-mini-bubble--in"
                          dir="rtl"
                          style={{ background: "#ffffff", color: "#201a35" }}
                        >
                          سلام! حالت خودکار
                        </span>
                        <span
                          className="aclg-mini-bubble aclg-mini-bubble--out"
                          dir="ltr"
                          style={{ background: "#9333ea", color: "#ffffff" }}
                        >
                          Day &amp; Night sync
                        </span>
                      </div>
                    </div>
                  ) : (
                    <div
                      className="aclg-card-preview"
                      style={{
                        background: tokens.canvas,
                        borderColor: tokens.line,
                      }}
                    >
                      <div
                        className="aclg-mini-bar"
                        style={{
                          background: tokens.glassBg,
                          border: `1px solid ${tokens.glassBorder}`,
                        }}
                      >
                        <div className="aclg-mini-dots">
                          <span className="aclg-mini-dot" style={{ background: tokens.positive }} />
                          <span className="aclg-mini-dot" style={{ background: tokens.muted }} />
                        </div>
                        <span className="aclg-mini-pill" style={{ background: tokens.accent }} />
                      </div>

                      <div className="aclg-mini-chat">
                        <span
                          className="aclg-mini-bubble aclg-mini-bubble--in"
                          dir="rtl"
                          style={{
                            background: tokens.paperRaised,
                            color: tokens.ink,
                            border: `1px solid ${tokens.line}`,
                          }}
                        >
                          سلام! جلسه شروع شد
                        </span>
                        <span
                          className="aclg-mini-bubble aclg-mini-bubble--out"
                          dir="ltr"
                          style={{
                            background: tokens.msgAccentBg,
                            color: tokens.msgAccentFg,
                          }}
                        >
                          Looks crisp!
                        </span>
                      </div>
                    </div>
                  )}

                  <div className="aclg-card-meta">
                    <div className="aclg-card-name-row">
                      <span
                        className="aclg-swatch-dot"
                        style={{ background: theme.swatchColor }}
                      />
                      <span className="aclg-card-name">{theme.name}</span>
                    </div>
                    <span className="aclg-card-badge">{theme.mode}</span>
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        <footer className="aclg-onboard-footer">
          <p className="aclg-footer-hint">
            Selected: <strong>{selectedDef.name}</strong> • Saved per site, changeable anytime from the toolbar popup.
          </p>
          <div className="aclg-footer-actions">
            <button
              type="button"
              className="aclg-btn-secondary"
              onClick={handleDismiss}
            >
              Keep Default
            </button>
            <button
              ref={ctaBtnRef}
              type="button"
              className="aclg-btn-primary"
              onClick={handleConfirm}
            >
              <CheckSvg size={14} />
              <span>Apply Theme</span>
            </button>
          </div>
        </footer>
      </div>
    </div>
  );
};
