export type ConcreteThemeId =
  | "boring-dark"
  | "boring-light"
  | "purple-dark"
  | "purple"
  | "purple-glitch"
  | "ember"
  | "ember-dark"
  | "ocean"
  | "ocean-dark"
  | "grove"
  | "grove-dark"
  | "citrus"
  | "citrus-dark";

export type ThemeId = "auto" | ConcreteThemeId;

export type ThemeFamily =
  | "purple"
  | "ember"
  | "ocean"
  | "grove"
  | "citrus"
  | "boring";

export type BoardMode = "original" | "inverted" | "match-theme";
export type GlassIntensity = "subtle" | "balanced" | "vivid";

export interface ThemeTokens {
  colorScheme: "dark" | "light";
  canvas: string;
  paper: string;
  paperRaised: string;
  soft: string;
  ink: string;
  muted: string;
  line: string;
  accent: string;
  accentStrong: string;
  accentSoft: string;
  positive: string;
  negative: string;
  tickSeen: string;
  shadow: string;
  glassBg: string;
  glassBorder: string;
  msgAccentBg: string;
  msgAccentFg: string;
  msgAccentFgMuted: string;
  msgAccentInk: string;
  msgMuted: string;
  msgDangerBg: string;
  msgDangerBorder: string;
  msgDangerInk: string;
  msgDangerSolid: string;
  msgDangerSolidFg: string;
  onAccent: string;
  onAccentStrong: string;
  roleOwnerFg: string;
  roleOwnerBg: string;
  roleOwnerBorder: string;
  roleModFg: string;
  roleModBg: string;
  roleModBorder: string;
  isGlitch?: boolean;
}

export interface ThemeDefinition {
  id: ThemeId;
  name: string;
  swatchColor: string;
  mode: "auto" | "dark" | "light";
  family?: ThemeFamily;
  tokens?: ThemeTokens;
}

export interface OriginConfig {
  origin: string;
  themeId: ThemeId;
  family: ThemeFamily;
  onboarded: boolean;
  enabled: boolean;
  updatedAt: number;
}

export interface ExtensionSettings {
  globalEnabled: boolean;
  boardMode: BoardMode;
  liquidGlassEnabled: boolean;
  glassIntensity: GlassIntensity;
  animationsEnabled: boolean;
  performanceMode: boolean;
  reducedMotion: boolean;
  transparencyFallback: boolean;
  replaceRoomLogo: boolean;
  debugMode: boolean;
}

export interface StoredState {
  schemaVersion: 1;
  originConfigs: Record<string, OriginConfig>;
  settings: ExtensionSettings;
}

export type FrameRole =
  | "skip"
  | "outer-launcher"
  | "meeting-client"
  | "connect-central";

export interface PageContextInfo {
  isAdobeConnect: boolean;
  frameRole: FrameRole;
  origin: string;
  url: string;
}

export type RuntimeMessage =
  | { type: "ACLG_GET_STATUS"; tabId?: number }
  | { type: "ACLG_SET_ORIGIN_THEME"; origin: string; themeId: ThemeId; markOnboarded?: boolean }
  | { type: "ACLG_SET_ORIGIN_ENABLED"; origin: string; enabled: boolean }
  | { type: "ACLG_UPDATE_SETTINGS"; patch: Partial<ExtensionSettings> }
  | { type: "ACLG_RESET_ALL" }
  | { type: "ACLG_OPEN_OPTIONS" }
  | { type: "ACLG_SHOW_ONBOARDING"; origin: string }
  | { type: "ACLG_STATUS_RESPONSE"; origin: string; isConnectTab: boolean; frameRoles: FrameRole[] };
