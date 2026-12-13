import { DEFAULT_FAMILY, DEFAULT_THEME, EXCLUDED_THEME_IDS } from "./constants";
import type {
  ConcreteThemeId,
  ThemeDefinition,
  ThemeFamily,
  ThemeId,
  ThemeTokens,
} from "./types";

const DARK_ROLE_TOKENS = {
  roleOwnerFg: "#fbbf24",
  roleOwnerBg: "color-mix(in srgb, #f59e0b 16%, transparent)",
  roleOwnerBorder: "color-mix(in srgb, #f59e0b 35%, transparent)",
  roleModFg: "#38bdf8",
  roleModBg: "color-mix(in srgb, #38bdf8 16%, transparent)",
  roleModBorder: "color-mix(in srgb, #38bdf8 35%, transparent)",
};

const LIGHT_ROLE_TOKENS = {
  roleOwnerFg: "#854d0e",
  roleOwnerBg: "color-mix(in srgb, #f59e0b 14%, transparent)",
  roleOwnerBorder: "color-mix(in srgb, #b45309 35%, transparent)",
  roleModFg: "#075985",
  roleModBg: "color-mix(in srgb, #0284c7 14%, transparent)",
  roleModBorder: "color-mix(in srgb, #075985 35%, transparent)",
};

export const THEME_TOKENS: Record<ConcreteThemeId, ThemeTokens> = {
  "purple-dark": {
    colorScheme: "dark",
    canvas: "#090514",
    paper: "#120b22",
    paperRaised: "#1c1233",
    soft: "#251744",
    ink: "#f5f3ff",
    muted: "#a396be",
    line: "#352358",
    accent: "#a855f7",
    accentStrong: "#c084fc",
    accentSoft: "#271448",
    positive: "#34d399",
    negative: "#f87171",
    tickSeen: "#c084fc",
    shadow: "0 16px 45px rgb(0 0 0 / 50%)",
    glassBg: "rgba(18, 11, 34, 0.78)",
    glassBorder: "rgba(168, 85, 247, 0.25)",
    msgAccentBg: "#9333ea",
    msgAccentFg: "#ffffff",
    msgAccentFgMuted: "#f3e8ff",
    msgAccentInk: "#c084fc",
    msgMuted: "#b2a7cc",
    msgDangerBg: "#3b1219",
    msgDangerBorder: "#f87171",
    msgDangerInk: "#fecaca",
    msgDangerSolid: "#f87171",
    msgDangerSolidFg: "#180303",
    onAccent: "#09090b",
    onAccentStrong: "#09090b",
    ...DARK_ROLE_TOKENS,
  },
  purple: {
    colorScheme: "light",
    canvas: "#f5f3ff",
    paper: "#faf8ff",
    paperRaised: "#ffffff",
    soft: "#ede9fe",
    ink: "#201a35",
    muted: "#72688b",
    line: "#ddd6fe",
    accent: "#8b5cf6",
    accentStrong: "#7c3aed",
    accentSoft: "#f3e8ff",
    positive: "#10b981",
    negative: "#ef4444",
    tickSeen: "#7c3aed",
    shadow: "0 16px 45px rgb(139 92 246 / 10%)",
    glassBg: "rgba(255, 255, 255, 0.74)",
    glassBorder: "rgba(139, 92, 246, 0.2)",
    msgAccentBg: "#7c3aed",
    msgAccentFg: "#ffffff",
    msgAccentFgMuted: "#f3e8ff",
    msgAccentInk: "#6d28d9",
    msgMuted: "#5a5073",
    msgDangerBg: "#fef2f2",
    msgDangerBorder: "#dc2626",
    msgDangerInk: "#991b1b",
    msgDangerSolid: "#dc2626",
    msgDangerSolidFg: "#ffffff",
    onAccent: "#ffffff",
    onAccentStrong: "#ffffff",
    ...LIGHT_ROLE_TOKENS,
  },
  "purple-glitch": {
    colorScheme: "dark",
    canvas: "#090611",
    paper: "#120c22",
    paperRaised: "#1c1333",
    soft: "#241842",
    ink: "#f5f2fd",
    muted: "#a395be",
    line: "#332356",
    accent: "#a855f7",
    accentStrong: "#c084fc",
    accentSoft: "#2c1a4d",
    positive: "#34d399",
    negative: "#f87171",
    tickSeen: "#c084fc",
    shadow: "0 16px 45px rgb(0 0 0 / 50%)",
    glassBg: "rgba(18, 12, 34, 0.8)",
    glassBorder: "rgba(168, 85, 247, 0.35)",
    msgAccentBg: "#9333ea",
    msgAccentFg: "#ffffff",
    msgAccentFgMuted: "#f3e8ff",
    msgAccentInk: "#c084fc",
    msgMuted: "#b2a7cc",
    msgDangerBg: "#3b1219",
    msgDangerBorder: "#f87171",
    msgDangerInk: "#fecaca",
    msgDangerSolid: "#f87171",
    msgDangerSolidFg: "#180303",
    onAccent: "#09090b",
    onAccentStrong: "#09090b",
    isGlitch: true,
    ...DARK_ROLE_TOKENS,
  },
  "boring-dark": {
    colorScheme: "dark",
    canvas: "#09090b",
    paper: "#121214",
    paperRaised: "#18181b",
    soft: "#27272a",
    ink: "#f4f4f5",
    muted: "#a1a1aa",
    line: "#2e2e32",
    accent: "#52525b",
    accentStrong: "#fafafa",
    accentSoft: "#27272a",
    positive: "#22c55e",
    negative: "#ef4444",
    tickSeen: "#fafafa",
    shadow: "0 16px 45px rgb(0 0 0 / 55%)",
    glassBg: "rgba(18, 18, 20, 0.8)",
    glassBorder: "rgba(255, 255, 255, 0.12)",
    msgAccentBg: "#e4e4e7",
    msgAccentFg: "#09090b",
    msgAccentFgMuted: "#27272a",
    msgAccentInk: "#fafafa",
    msgMuted: "#a8a8b2",
    msgDangerBg: "#3b1219",
    msgDangerBorder: "#f87171",
    msgDangerInk: "#fecaca",
    msgDangerSolid: "#f87171",
    msgDangerSolidFg: "#180303",
    onAccent: "#09090b",
    onAccentStrong: "#09090b",
    ...DARK_ROLE_TOKENS,
  },
  "boring-light": {
    colorScheme: "light",
    canvas: "#f4f4f5",
    paper: "#ffffff",
    paperRaised: "#ffffff",
    soft: "#e4e4e7",
    ink: "#09090b",
    muted: "#71717a",
    line: "#e4e4e7",
    accent: "#18181b",
    accentStrong: "#09090b",
    accentSoft: "#f4f4f5",
    positive: "#16a34a",
    negative: "#dc2626",
    tickSeen: "#09090b",
    shadow: "0 16px 45px rgb(0 0 0 / 7%)",
    glassBg: "rgba(255, 255, 255, 0.8)",
    glassBorder: "rgba(0, 0, 0, 0.08)",
    msgAccentBg: "#09090b",
    msgAccentFg: "#ffffff",
    msgAccentFgMuted: "#e4e4e7",
    msgAccentInk: "#09090b",
    msgMuted: "#52525b",
    msgDangerBg: "#fef2f2",
    msgDangerBorder: "#dc2626",
    msgDangerInk: "#991b1b",
    msgDangerSolid: "#dc2626",
    msgDangerSolidFg: "#ffffff",
    onAccent: "#ffffff",
    onAccentStrong: "#ffffff",
    ...LIGHT_ROLE_TOKENS,
  },
  ember: {
    colorScheme: "light",
    canvas: "#f7eeeb",
    paper: "#fffaf8",
    paperRaised: "#ffffff",
    soft: "#f2e5e0",
    ink: "#33211f",
    muted: "#826b68",
    line: "#ead9d5",
    accent: "#c85e43",
    accentStrong: "#a94730",
    accentSoft: "#f7e5df",
    positive: "#397452",
    negative: "#a84d46",
    tickSeen: "#a94730",
    shadow: "0 16px 45px rgb(68 39 32 / 9%)",
    glassBg: "rgba(255, 250, 248, 0.76)",
    glassBorder: "rgba(200, 94, 67, 0.2)",
    msgAccentBg: "#a94730",
    msgAccentFg: "#ffffff",
    msgAccentFgMuted: "#ffedd5",
    msgAccentInk: "#943a25",
    msgMuted: "#614b48",
    msgDangerBg: "#fef2f2",
    msgDangerBorder: "#dc2626",
    msgDangerInk: "#991b1b",
    msgDangerSolid: "#dc2626",
    msgDangerSolidFg: "#ffffff",
    onAccent: "#ffffff",
    onAccentStrong: "#ffffff",
    ...LIGHT_ROLE_TOKENS,
  },
  "ember-dark": {
    colorScheme: "dark",
    canvas: "#170d0a",
    paper: "#221410",
    paperRaised: "#2f1c16",
    soft: "#3c241c",
    ink: "#fff7ed",
    muted: "#a8a29e",
    line: "#4a2d23",
    accent: "#fb923c",
    accentStrong: "#fdba74",
    accentSoft: "#2e1a13",
    positive: "#34d399",
    negative: "#f87171",
    tickSeen: "#fb923c",
    shadow: "0 16px 45px rgb(0 0 0 / 45%)",
    glassBg: "rgba(34, 20, 16, 0.78)",
    glassBorder: "rgba(251, 146, 60, 0.25)",
    msgAccentBg: "#fb923c",
    msgAccentFg: "#170d0a",
    msgAccentFgMuted: "#221410",
    msgAccentInk: "#fb923c",
    msgMuted: "#b5aeaa",
    msgDangerBg: "#3b1219",
    msgDangerBorder: "#f87171",
    msgDangerInk: "#fecaca",
    msgDangerSolid: "#f87171",
    msgDangerSolidFg: "#180303",
    onAccent: "#09090b",
    onAccentStrong: "#09090b",
    ...DARK_ROLE_TOKENS,
  },
  ocean: {
    colorScheme: "light",
    canvas: "#edf5f7",
    paper: "#fbfeff",
    paperRaised: "#ffffff",
    soft: "#e3eff2",
    ink: "#203039",
    muted: "#697b82",
    line: "#d4e2e6",
    accent: "#387f9e",
    accentStrong: "#286580",
    accentSoft: "#dceef3",
    positive: "#397452",
    negative: "#a84d46",
    tickSeen: "#286580",
    shadow: "0 16px 45px rgb(28 57 68 / 9%)",
    glassBg: "rgba(251, 254, 255, 0.76)",
    glassBorder: "rgba(56, 127, 158, 0.2)",
    msgAccentBg: "#286580",
    msgAccentFg: "#ffffff",
    msgAccentFgMuted: "#e0f2fe",
    msgAccentInk: "#286580",
    msgMuted: "#4b5d64",
    msgDangerBg: "#fef2f2",
    msgDangerBorder: "#dc2626",
    msgDangerInk: "#991b1b",
    msgDangerSolid: "#dc2626",
    msgDangerSolidFg: "#ffffff",
    onAccent: "#ffffff",
    onAccentStrong: "#ffffff",
    ...LIGHT_ROLE_TOKENS,
  },
  "ocean-dark": {
    colorScheme: "dark",
    canvas: "#07151e",
    paper: "#0c202d",
    paperRaised: "#112a3b",
    soft: "#16364a",
    ink: "#f0f9ff",
    muted: "#94a3b8",
    line: "#1e455e",
    accent: "#38bdf8",
    accentStrong: "#7dd3fc",
    accentSoft: "#122838",
    positive: "#34d399",
    negative: "#f87171",
    tickSeen: "#38bdf8",
    shadow: "0 16px 45px rgb(0 0 0 / 45%)",
    glassBg: "rgba(12, 32, 45, 0.78)",
    glassBorder: "rgba(56, 189, 248, 0.25)",
    msgAccentBg: "#38bdf8",
    msgAccentFg: "#07151e",
    msgAccentFgMuted: "#0c202d",
    msgAccentInk: "#38bdf8",
    msgMuted: "#9cb1c7",
    msgDangerBg: "#3b1219",
    msgDangerBorder: "#f87171",
    msgDangerInk: "#fecaca",
    msgDangerSolid: "#f87171",
    msgDangerSolidFg: "#180303",
    onAccent: "#09090b",
    onAccentStrong: "#09090b",
    ...DARK_ROLE_TOKENS,
  },
  grove: {
    colorScheme: "light",
    canvas: "#eff4ee",
    paper: "#fcfefb",
    paperRaised: "#ffffff",
    soft: "#e6eee4",
    ink: "#263329",
    muted: "#6b796d",
    line: "#dce7d9",
    accent: "#4e805e",
    accentStrong: "#396947",
    accentSoft: "#e0eee2",
    positive: "#397452",
    negative: "#a84d46",
    tickSeen: "#396947",
    shadow: "0 16px 45px rgb(38 58 39 / 9%)",
    glassBg: "rgba(252, 254, 251, 0.76)",
    glassBorder: "rgba(78, 128, 94, 0.2)",
    msgAccentBg: "#396947",
    msgAccentFg: "#ffffff",
    msgAccentFgMuted: "#e0f2e6",
    msgAccentInk: "#396947",
    msgMuted: "#4d5b4f",
    msgDangerBg: "#fef2f2",
    msgDangerBorder: "#dc2626",
    msgDangerInk: "#991b1b",
    msgDangerSolid: "#dc2626",
    msgDangerSolidFg: "#ffffff",
    onAccent: "#ffffff",
    onAccentStrong: "#ffffff",
    ...LIGHT_ROLE_TOKENS,
  },
  "grove-dark": {
    colorScheme: "dark",
    canvas: "#06160d",
    paper: "#0c2114",
    paperRaised: "#122d1c",
    soft: "#183a24",
    ink: "#f0fdf4",
    muted: "#9ca3af",
    line: "#1e492e",
    accent: "#4ade80",
    accentStrong: "#86efac",
    accentSoft: "#112a1a",
    positive: "#34d399",
    negative: "#f87171",
    tickSeen: "#4ade80",
    shadow: "0 16px 45px rgb(0 0 0 / 45%)",
    glassBg: "rgba(12, 33, 20, 0.78)",
    glassBorder: "rgba(74, 222, 128, 0.25)",
    msgAccentBg: "#4ade80",
    msgAccentFg: "#06160d",
    msgAccentFgMuted: "#0c2114",
    msgAccentInk: "#4ade80",
    msgMuted: "#9ca3af",
    msgDangerBg: "#3b1219",
    msgDangerBorder: "#f87171",
    msgDangerInk: "#fecaca",
    msgDangerSolid: "#f87171",
    msgDangerSolidFg: "#180303",
    onAccent: "#09090b",
    onAccentStrong: "#09090b",
    ...DARK_ROLE_TOKENS,
  },
  citrus: {
    colorScheme: "light",
    canvas: "#f8f3e8",
    paper: "#fffdf8",
    paperRaised: "#ffffff",
    soft: "#f1ead8",
    ink: "#352f21",
    muted: "#7e755f",
    line: "#e8dfca",
    accent: "#a87920",
    accentStrong: "#876115",
    accentSoft: "#f5edda",
    positive: "#397452",
    negative: "#a84d46",
    tickSeen: "#876115",
    shadow: "0 16px 45px rgb(65 52 28 / 9%)",
    glassBg: "rgba(255, 253, 248, 0.76)",
    glassBorder: "rgba(168, 121, 32, 0.2)",
    msgAccentBg: "#876115",
    msgAccentFg: "#ffffff",
    msgAccentFgMuted: "#fef3c7",
    msgAccentInk: "#74520f",
    msgMuted: "#5d5540",
    msgDangerBg: "#fef2f2",
    msgDangerBorder: "#dc2626",
    msgDangerInk: "#991b1b",
    msgDangerSolid: "#dc2626",
    msgDangerSolidFg: "#ffffff",
    onAccent: "#ffffff",
    onAccentStrong: "#ffffff",
    ...LIGHT_ROLE_TOKENS,
  },
  "citrus-dark": {
    colorScheme: "dark",
    canvas: "#161205",
    paper: "#221c08",
    paperRaised: "#2f270b",
    soft: "#3c320e",
    ink: "#fefce8",
    muted: "#a1a1aa",
    line: "#4b3e12",
    accent: "#facc15",
    accentStrong: "#fde047",
    accentSoft: "#2e2609",
    positive: "#34d399",
    negative: "#f87171",
    tickSeen: "#facc15",
    shadow: "0 16px 45px rgb(0 0 0 / 45%)",
    glassBg: "rgba(34, 28, 8, 0.78)",
    glassBorder: "rgba(250, 204, 21, 0.25)",
    msgAccentBg: "#facc15",
    msgAccentFg: "#161205",
    msgAccentFgMuted: "#221c08",
    msgAccentInk: "#facc15",
    msgMuted: "#b0b0b8",
    msgDangerBg: "#3b1219",
    msgDangerBorder: "#f87171",
    msgDangerInk: "#fecaca",
    msgDangerSolid: "#f87171",
    msgDangerSolidFg: "#180303",
    onAccent: "#09090b",
    onAccentStrong: "#09090b",
    ...DARK_ROLE_TOKENS,
  },
};

export const THEMES: readonly ThemeDefinition[] = [
  { id: "auto", name: "Auto (Time of Day)", swatchColor: "#71717a", mode: "auto" },
  { id: "purple-dark", name: "Purple Black", swatchColor: "#a855f7", mode: "dark", family: "purple", tokens: THEME_TOKENS["purple-dark"] },
  { id: "purple", name: "Purple", swatchColor: "#8b5cf6", mode: "light", family: "purple", tokens: THEME_TOKENS.purple },
  { id: "purple-glitch", name: "Purple Glitch", swatchColor: "#a855f7", mode: "dark", family: "purple", tokens: THEME_TOKENS["purple-glitch"] },
  { id: "ocean-dark", name: "Ocean Dark", swatchColor: "#38bdf8", mode: "dark", family: "ocean", tokens: THEME_TOKENS["ocean-dark"] },
  { id: "ocean", name: "Ocean", swatchColor: "#387f9e", mode: "light", family: "ocean", tokens: THEME_TOKENS.ocean },
  { id: "grove-dark", name: "Grove Dark", swatchColor: "#4ade80", mode: "dark", family: "grove", tokens: THEME_TOKENS["grove-dark"] },
  { id: "grove", name: "Grove", swatchColor: "#4e805e", mode: "light", family: "grove", tokens: THEME_TOKENS.grove },
  { id: "ember-dark", name: "Ember Dark", swatchColor: "#fb923c", mode: "dark", family: "ember", tokens: THEME_TOKENS["ember-dark"] },
  { id: "ember", name: "Ember", swatchColor: "#c85e43", mode: "light", family: "ember", tokens: THEME_TOKENS.ember },
  { id: "citrus-dark", name: "Citrus Dark", swatchColor: "#facc15", mode: "dark", family: "citrus", tokens: THEME_TOKENS["citrus-dark"] },
  { id: "citrus", name: "Citrus", swatchColor: "#a87920", mode: "light", family: "citrus", tokens: THEME_TOKENS.citrus },
  { id: "boring-dark", name: "Boring Dark", swatchColor: "#27272a", mode: "dark", family: "boring", tokens: THEME_TOKENS["boring-dark"] },
  { id: "boring-light", name: "Boring Light", swatchColor: "#e4e4e7", mode: "light", family: "boring", tokens: THEME_TOKENS["boring-light"] },
] as const;

export const THEME_FAMILIES: Record<ThemeFamily, { name: string; light: ConcreteThemeId; dark: ConcreteThemeId }> = {
  purple: { name: "Purple", light: "purple", dark: "purple-dark" },
  ocean: { name: "Ocean", light: "ocean", dark: "ocean-dark" },
  grove: { name: "Grove", light: "grove", dark: "grove-dark" },
  ember: { name: "Ember", light: "ember", dark: "ember-dark" },
  citrus: { name: "Citrus", light: "citrus", dark: "citrus-dark" },
  boring: { name: "Boring", light: "boring-light", dark: "boring-dark" },
};

export function isValidThemeId(value: string): value is ThemeId {
  if ((EXCLUDED_THEME_IDS as readonly string[]).includes(value)) {
    return false;
  }
  return THEMES.some((theme) => theme.id === value);
}

export function sanitizeThemeId(value: string | undefined | null): ThemeId {
  if (!value || !isValidThemeId(value)) {
    return DEFAULT_THEME;
  }
  return value;
}

export function getThemeFamily(themeId: string): ThemeFamily {
  if (themeId.startsWith("boring")) return "boring";
  if (themeId.startsWith("ember")) return "ember";
  if (themeId.startsWith("ocean")) return "ocean";
  if (themeId.startsWith("grove")) return "grove";
  if (themeId.startsWith("citrus")) return "citrus";
  if (themeId.startsWith("purple")) return "purple";
  return DEFAULT_FAMILY;
}

export function getTimeOfDayMode(date: Date = new Date()): "light" | "dark" {
  const hours = date.getHours();
  return hours >= 6 && hours < 18 ? "light" : "dark";
}

export function resolveConcreteTheme(
  themeId: ThemeId,
  familyPreference: ThemeFamily = DEFAULT_FAMILY,
  date: Date = new Date()
): ConcreteThemeId {
  if (themeId !== "auto") {
    return themeId;
  }
  const pair = THEME_FAMILIES[familyPreference] ?? THEME_FAMILIES[DEFAULT_FAMILY];
  return getTimeOfDayMode(date) === "light" ? pair.light : pair.dark;
}

export function getMsUntilNextTimeOfDayTransition(date: Date = new Date()): number {
  const next = new Date(date);
  const hours = date.getHours();
  if (hours < 6) {
    next.setHours(6, 0, 0, 0);
  } else if (hours < 18) {
    next.setHours(18, 0, 0, 0);
  } else {
    next.setDate(next.getDate() + 1);
    next.setHours(6, 0, 0, 0);
  }
  return Math.max(1000, next.getTime() - date.getTime());
}

export function getThemeDefinition(themeId: ThemeId): ThemeDefinition {
  return THEMES.find((t) => t.id === themeId) ?? THEMES[1];
}

export function getThemeCssVariables(
  themeId: ConcreteThemeId,
  glassIntensity: "subtle" | "balanced" | "vivid" = "balanced"
): Record<string, string> {
  const t = THEME_TOKENS[themeId];
  const isLight = t.colorScheme === "light";

  const glassAlpha =
    glassIntensity === "subtle"
      ? isLight
        ? "84%"
        : "86%"
      : glassIntensity === "vivid"
        ? isLight
          ? "58%"
          : "60%"
        : isLight
          ? "72%"
          : "74%";

  const blurPx =
    glassIntensity === "subtle"
      ? "14px"
      : glassIntensity === "vivid"
        ? "30px"
        : "22px";

  const specularTop = isLight
    ? "rgba(255, 255, 255, 0.85)"
    : "rgba(255, 255, 255, 0.24)";

  const specularBottom = isLight
    ? "rgba(255, 255, 255, 0.35)"
    : "rgba(255, 255, 255, 0.06)";

  return {
    "--aclg-canvas": t.canvas,
    "--aclg-paper": t.paper,
    "--aclg-paper-raised": t.paperRaised,
    "--aclg-soft": t.soft,
    "--aclg-ink": t.ink,
    "--aclg-muted": t.muted,
    "--aclg-line": t.line,
    "--aclg-accent": t.accent,
    "--aclg-accent-strong": t.accentStrong,
    "--aclg-accent-soft": t.accentSoft,
    "--aclg-positive": t.positive,
    "--aclg-negative": t.negative,
    "--aclg-tick-seen": t.tickSeen,
    "--aclg-shadow": t.shadow,
    "--aclg-glass-bg": `color-mix(in srgb, ${t.paperRaised} ${glassAlpha}, transparent)`,
    "--aclg-glass-bg-elevated": `color-mix(in srgb, ${t.paper} ${glassAlpha}, transparent)`,
    "--aclg-glass-border": t.glassBorder,
    "--aclg-glass-blur": blurPx,
    "--aclg-glass-specular-top": specularTop,
    "--aclg-glass-specular-bottom": specularBottom,
    "--aclg-msg-accent-bg": t.msgAccentBg,
    "--aclg-msg-accent-fg": t.msgAccentFg,
    "--aclg-msg-accent-fg-muted": t.msgAccentFgMuted,
    "--aclg-msg-accent-ink": t.msgAccentInk,
    "--aclg-msg-muted": t.msgMuted,
    "--aclg-msg-danger-bg": t.msgDangerBg,
    "--aclg-msg-danger-border": t.msgDangerBorder,
    "--aclg-msg-danger-ink": t.msgDangerInk,
    "--aclg-msg-danger-solid": t.msgDangerSolid,
    "--aclg-msg-danger-solid-fg": t.msgDangerSolidFg,
    "--aclg-on-accent": t.onAccent,
    "--aclg-on-accent-strong": t.onAccentStrong,
    "--aclg-role-owner-fg": t.roleOwnerFg,
    "--aclg-role-owner-bg": t.roleOwnerBg,
    "--aclg-role-owner-border": t.roleOwnerBorder,
    "--aclg-role-mod-fg": t.roleModFg,
    "--aclg-role-mod-bg": t.roleModBg,
    "--aclg-role-mod-border": t.roleModBorder,
  };
}
