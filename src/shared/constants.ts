import type { ExtensionSettings, StoredState, ThemeFamily, ThemeId } from "./types";

export const STORAGE_KEY = "aclg_state_v1";
export const DEFAULT_THEME: ThemeId = "purple-dark";
export const DEFAULT_FAMILY: ThemeFamily = "purple";

export const EXCLUDED_THEME_IDS = ["plum", "plum-dark", "midnight", "blood-noir"] as const;

export const DEFAULT_SETTINGS: ExtensionSettings = {
  globalEnabled: true,
  boardMode: "match-theme",
  liquidGlassEnabled: true,
  glassIntensity: "balanced",
  animationsEnabled: true,
  performanceMode: false,
  reducedMotion: false,
  transparencyFallback: false,
  replaceRoomLogo: true,
  debugMode: false,
};

export const INITIAL_STORED_STATE: StoredState = {
  schemaVersion: 1,
  originConfigs: {},
  settings: { ...DEFAULT_SETTINGS },
};

export const DATA_ATTR_ACTIVE = "data-aclg-active";
export const DATA_ATTR_THEME = "data-aclg-theme";
export const DATA_ATTR_MODE = "data-aclg-mode";
export const DATA_ATTR_BOARD_MODE = "data-aclg-board-mode";
export const DATA_ATTR_ROLE = "data-aclg-frame-role";
export const DATA_ATTR_RTL = "data-aclg-rtl";
export const DATA_ATTR_PROCESSED = "data-aclg-done";
export const DATA_ATTR_GLITCH = "data-aclg-glitch";

export const SHADOW_HOST_ID = "aclg-extension-shadow-host";
