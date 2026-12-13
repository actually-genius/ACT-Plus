import {
  DEFAULT_FAMILY,
  DEFAULT_SETTINGS,
  DEFAULT_THEME,
  STORAGE_KEY,
} from "./constants";
import { getThemeFamily, sanitizeThemeId } from "./themes";
import type {
  BoardMode,
  ExtensionSettings,
  GlassIntensity,
  OriginConfig,
  StoredState,
  ThemeFamily,
  ThemeId,
} from "./types";

const VALID_BOARD_MODES: readonly BoardMode[] = ["original", "inverted", "match-theme"];
const VALID_GLASS_INTENSITIES: readonly GlassIntensity[] = ["subtle", "balanced", "vivid"];
const VALID_FAMILIES: readonly ThemeFamily[] = ["purple", "ember", "ocean", "grove", "citrus", "boring"];

let memoryState: StoredState = createInitialState();
const memoryListeners = new Set<(state: StoredState) => void>();

function getBrowser(): typeof browser | undefined {
  return (globalThis as { browser?: typeof browser }).browser;
}

function createInitialState(): StoredState {
  return {
    schemaVersion: 1,
    originConfigs: {},
    settings: { ...DEFAULT_SETTINGS },
  };
}

function cloneState(state: StoredState): StoredState {
  const originConfigs: Record<string, OriginConfig> = {};
  for (const [key, cfg] of Object.entries(state.originConfigs)) {
    originConfigs[key] = { ...cfg };
  }
  return {
    schemaVersion: 1,
    originConfigs,
    settings: { ...state.settings },
  };
}

function sanitizeFamily(value: unknown, fallbackTheme: ThemeId): ThemeFamily {
  if (typeof value === "string" && (VALID_FAMILIES as readonly string[]).includes(value)) {
    return value as ThemeFamily;
  }
  return fallbackTheme !== "auto" ? getThemeFamily(fallbackTheme) : DEFAULT_FAMILY;
}

function sanitizeSettings(raw: unknown): ExtensionSettings {
  if (!raw || typeof raw !== "object") {
    return { ...DEFAULT_SETTINGS };
  }
  const input = raw as Partial<ExtensionSettings>;
  return {
    globalEnabled: typeof input.globalEnabled === "boolean" ? input.globalEnabled : DEFAULT_SETTINGS.globalEnabled,
    boardMode:
      typeof input.boardMode === "string" && (VALID_BOARD_MODES as readonly string[]).includes(input.boardMode)
        ? (input.boardMode as BoardMode)
        : DEFAULT_SETTINGS.boardMode,
    liquidGlassEnabled:
      typeof input.liquidGlassEnabled === "boolean"
        ? input.liquidGlassEnabled
        : DEFAULT_SETTINGS.liquidGlassEnabled,
    glassIntensity:
      typeof input.glassIntensity === "string" &&
      (VALID_GLASS_INTENSITIES as readonly string[]).includes(input.glassIntensity)
        ? (input.glassIntensity as GlassIntensity)
        : DEFAULT_SETTINGS.glassIntensity,
    animationsEnabled:
      typeof input.animationsEnabled === "boolean" ? input.animationsEnabled : DEFAULT_SETTINGS.animationsEnabled,
    performanceMode:
      typeof input.performanceMode === "boolean" ? input.performanceMode : DEFAULT_SETTINGS.performanceMode,
    reducedMotion: typeof input.reducedMotion === "boolean" ? input.reducedMotion : DEFAULT_SETTINGS.reducedMotion,
    transparencyFallback:
      typeof input.transparencyFallback === "boolean"
        ? input.transparencyFallback
        : DEFAULT_SETTINGS.transparencyFallback,
    replaceRoomLogo:
      typeof input.replaceRoomLogo === "boolean"
        ? input.replaceRoomLogo
        : DEFAULT_SETTINGS.replaceRoomLogo,
    debugMode: typeof input.debugMode === "boolean" ? input.debugMode : DEFAULT_SETTINGS.debugMode,
  };
}

function sanitizeOriginConfig(originKey: string, raw: unknown): OriginConfig {
  const input = raw && typeof raw === "object" ? (raw as Partial<OriginConfig>) : {};
  const themeId = sanitizeThemeId(typeof input.themeId === "string" ? input.themeId : undefined);
  const family = sanitizeFamily(input.family, themeId);
  return {
    origin: typeof input.origin === "string" && input.origin ? input.origin : originKey,
    themeId,
    family,
    onboarded: typeof input.onboarded === "boolean" ? input.onboarded : false,
    enabled: typeof input.enabled === "boolean" ? input.enabled : true,
    updatedAt: typeof input.updatedAt === "number" && Number.isFinite(input.updatedAt) ? input.updatedAt : Date.now(),
  };
}

function normalizeStoredState(raw: unknown): StoredState {
  if (!raw || typeof raw !== "object") {
    return createInitialState();
  }
  const input = raw as Partial<StoredState>;
  const originConfigs: Record<string, OriginConfig> = {};
  if (input.originConfigs && typeof input.originConfigs === "object") {
    for (const [key, cfg] of Object.entries(input.originConfigs)) {
      if (!key) continue;
      originConfigs[key] = sanitizeOriginConfig(key, cfg);
    }
  }
  return {
    schemaVersion: 1,
    originConfigs,
    settings: sanitizeSettings(input.settings),
  };
}

/**
 * Resolves the top-level origin safely, even when called from inside a same-origin iframe.
 */
export function getOriginKey(
  win: Window | undefined = typeof window !== "undefined" ? window : undefined
): string {
  if (!win) {
    return "";
  }

  try {
    const topOrigin = win.top?.location?.origin;
    if (topOrigin && topOrigin !== "null") {
      return topOrigin;
    }
  } catch {
    // Cross-origin frame access blocked; fall back to ancestorOrigins / own origin.
  }

  try {
    const ancestors = (win.location as Location & { ancestorOrigins?: DOMStringList | string[] }).ancestorOrigins;
    if (ancestors && ancestors.length > 0) {
      const topAncestor = ancestors[ancestors.length - 1] ?? ancestors[0];
      if (topAncestor && topAncestor !== "null") {
        return topAncestor;
      }
    }
  } catch {
    // Ignore restricted ancestorOrigins access.
  }

  try {
    const ownOrigin = win.location?.origin;
    if (ownOrigin && ownOrigin !== "null") {
      return ownOrigin;
    }
  } catch {
    // Ignore restricted location access.
  }

  return "";
}

export async function loadState(): Promise<StoredState> {
  const b = getBrowser();
  if (!b?.storage?.local) {
    return cloneState(memoryState);
  }
  try {
    const result = await b.storage.local.get(STORAGE_KEY);
    return normalizeStoredState(result?.[STORAGE_KEY]);
  } catch {
    return cloneState(memoryState);
  }
}

export async function saveState(next: StoredState): Promise<void> {
  const normalized = normalizeStoredState(next);
  memoryState = cloneState(normalized);
  const b = getBrowser();
  if (!b?.storage?.local) {
    const snapshot = cloneState(normalized);
    for (const listener of memoryListeners) {
      listener(cloneState(snapshot));
    }
    return;
  }
  await b.storage.local.set({ [STORAGE_KEY]: normalized });
}

export async function getOriginConfig(origin: string): Promise<OriginConfig> {
  const state = await loadState();
  const existing = state.originConfigs[origin];
  if (existing) {
    return { ...existing };
  }
  return {
    origin,
    themeId: DEFAULT_THEME,
    family: DEFAULT_FAMILY,
    onboarded: false,
    enabled: true,
    updatedAt: Date.now(),
  };
}

export async function setOriginTheme(
  origin: string,
  themeId: ThemeId,
  markOnboarded?: boolean
): Promise<StoredState> {
  const state = await loadState();
  const safeThemeId = sanitizeThemeId(themeId);
  const current = state.originConfigs[origin] ?? {
    origin,
    themeId: DEFAULT_THEME,
    family: DEFAULT_FAMILY,
    onboarded: false,
    enabled: true,
    updatedAt: Date.now(),
  };

  const nextConfig: OriginConfig = {
    ...current,
    origin,
    themeId: safeThemeId,
    family: safeThemeId !== "auto" ? getThemeFamily(safeThemeId) : current.family,
    onboarded: markOnboarded !== undefined ? markOnboarded : current.onboarded,
    updatedAt: Date.now(),
  };

  const nextState: StoredState = {
    ...state,
    originConfigs: {
      ...state.originConfigs,
      [origin]: nextConfig,
    },
  };
  await saveState(nextState);
  return normalizeStoredState(nextState);
}

export async function setOriginOnboarded(origin: string, onboarded = true): Promise<StoredState> {
  const state = await loadState();
  const current = state.originConfigs[origin] ?? {
    origin,
    themeId: DEFAULT_THEME,
    family: DEFAULT_FAMILY,
    onboarded: false,
    enabled: true,
    updatedAt: Date.now(),
  };

  const nextState: StoredState = {
    ...state,
    originConfigs: {
      ...state.originConfigs,
      [origin]: {
        ...current,
        origin,
        onboarded,
        updatedAt: Date.now(),
      },
    },
  };
  await saveState(nextState);
  return normalizeStoredState(nextState);
}

export async function setOriginEnabled(origin: string, enabled: boolean): Promise<StoredState> {
  const state = await loadState();
  const current = state.originConfigs[origin] ?? {
    origin,
    themeId: DEFAULT_THEME,
    family: DEFAULT_FAMILY,
    onboarded: false,
    enabled: true,
    updatedAt: Date.now(),
  };

  const nextState: StoredState = {
    ...state,
    originConfigs: {
      ...state.originConfigs,
      [origin]: {
        ...current,
        origin,
        enabled,
        updatedAt: Date.now(),
      },
    },
  };
  await saveState(nextState);
  return normalizeStoredState(nextState);
}

export async function updateSettings(patch: Partial<ExtensionSettings>): Promise<StoredState> {
  const state = await loadState();
  const nextState: StoredState = {
    ...state,
    settings: sanitizeSettings({
      ...state.settings,
      ...patch,
    }),
  };
  await saveState(nextState);
  return normalizeStoredState(nextState);
}

export async function resetAllState(): Promise<StoredState> {
  const fresh = createInitialState();
  await saveState(fresh);
  return fresh;
}

export function subscribeStateChanges(cb: (state: StoredState) => void): () => void {
  const b = getBrowser();
  if (!b?.storage?.onChanged) {
    memoryListeners.add(cb);
    return () => {
      memoryListeners.delete(cb);
    };
  }

  const listener = (
    changes: Record<string, browser.storage.StorageChange>,
    areaName?: string
  ): void => {
    if (areaName && areaName !== "local") {
      return;
    }
    const change = changes[STORAGE_KEY];
    if (!change) {
      return;
    }
    cb(normalizeStoredState(change.newValue));
  };

  b.storage.onChanged.addListener(listener);
  return () => {
    b.storage.onChanged.removeListener(listener);
  };
}
