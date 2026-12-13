import { afterEach, beforeEach, describe, expect, it } from "vitest";
import {
  DEFAULT_FAMILY,
  DEFAULT_SETTINGS,
  DEFAULT_THEME,
  STORAGE_KEY,
} from "@/shared/constants";
import {
  getOriginConfig,
  loadState,
  resetAllState,
  setOriginEnabled,
  setOriginTheme,
  updateSettings,
} from "@/shared/storage";

function createMockBrowserStorage(initialData: Record<string, unknown> = {}) {
  const store: Record<string, unknown> = { ...initialData };
  const listeners = new Set<
    (changes: Record<string, { oldValue?: unknown; newValue?: unknown }>, areaName: string) => void
  >();

  return {
    store,
    mockBrowser: {
      storage: {
        local: {
          async get(key?: string | string[]) {
            if (typeof key === "string") {
              return key in store ? { [key]: store[key] } : {};
            }
            return { ...store };
          },
          async set(items: Record<string, unknown>) {
            const changes: Record<string, { oldValue?: unknown; newValue?: unknown }> = {};
            for (const [k, v] of Object.entries(items)) {
              changes[k] = { oldValue: store[k], newValue: v };
              store[k] = v;
            }
            for (const listener of listeners) {
              listener(changes, "local");
            }
          },
        },
        onChanged: {
          addListener(
            fn: (
              changes: Record<string, { oldValue?: unknown; newValue?: unknown }>,
              areaName: string
            ) => void
          ) {
            listeners.add(fn);
          },
          removeListener(
            fn: (
              changes: Record<string, { oldValue?: unknown; newValue?: unknown }>,
              areaName: string
            ) => void
          ) {
            listeners.delete(fn);
          },
        },
      },
    },
  };
}

describe("Extension Storage & Per-Origin Isolation", () => {
  const originalBrowser = (globalThis as { browser?: unknown }).browser;

  beforeEach(async () => {
    delete (globalThis as { browser?: unknown }).browser;
    await resetAllState();
  });

  afterEach(() => {
    if (originalBrowser !== undefined) {
      (globalThis as { browser?: unknown }).browser = originalBrowser;
    } else {
      delete (globalThis as { browser?: unknown }).browser;
    }
  });

  it("loads initial default state and creates default OriginConfig for unseen origins", async () => {
    const state = await loadState();
    expect(state.schemaVersion).toBe(1);
    expect(state.originConfigs).toEqual({});
    expect(state.settings).toEqual(DEFAULT_SETTINGS);

    const originCfg = await getOriginConfig("https://connect.example.com");
    expect(originCfg.origin).toBe("https://connect.example.com");
    expect(originCfg.themeId).toBe(DEFAULT_THEME);
    expect(originCfg.family).toBe(DEFAULT_FAMILY);
    expect(originCfg.onboarded).toBe(false);
    expect(originCfg.enabled).toBe(true);
  });

  it("persists per-origin themes, markOnboarded, enabled state, and isolates different origins", async () => {
    const originA = "https://connect.example.com";
    const originB = "https://meet.example.org";

    await setOriginTheme(originA, "ocean-dark", true);
    await setOriginTheme(originB, "ember");
    await setOriginEnabled(originB, false);

    const cfgA = await getOriginConfig(originA);
    const cfgB = await getOriginConfig(originB);

    expect(cfgA.themeId).toBe("ocean-dark");
    expect(cfgA.family).toBe("ocean");
    expect(cfgA.onboarded).toBe(true);
    expect(cfgA.enabled).toBe(true);

    expect(cfgB.themeId).toBe("ember");
    expect(cfgB.family).toBe("ember");
    expect(cfgB.onboarded).toBe(false);
    expect(cfgB.enabled).toBe(false);

    // Updating origin A does not alter origin B
    await setOriginTheme(originA, "auto", false);
    const updatedA = await getOriginConfig(originA);
    const untouchedB = await getOriginConfig(originB);

    expect(updatedA.themeId).toBe("auto");
    expect(updatedA.family).toBe("ocean"); // preserves last concrete family when switching to auto
    expect(updatedA.onboarded).toBe(false);
    expect(untouchedB.themeId).toBe("ember");
    expect(untouchedB.enabled).toBe(false);
  });

  it("updates global settings and resets all state cleanly", async () => {
    await setOriginTheme("https://connect.example.com", "grove", true);
    const updated = await updateSettings({
      boardMode: "inverted",
      glassIntensity: "vivid",
      performanceMode: true,
      globalEnabled: false,
    });

    expect(updated.settings.boardMode).toBe("inverted");
    expect(updated.settings.glassIntensity).toBe("vivid");
    expect(updated.settings.performanceMode).toBe(true);
    expect(updated.settings.globalEnabled).toBe(false);
    expect(updated.settings.liquidGlassEnabled).toBe(DEFAULT_SETTINGS.liquidGlassEnabled);

    const reset = await resetAllState();
    expect(reset.originConfigs).toEqual({});
    expect(reset.settings).toEqual(DEFAULT_SETTINGS);

    const reloaded = await loadState();
    expect(reloaded.originConfigs).toEqual({});
    expect(reloaded.settings).toEqual(DEFAULT_SETTINGS);
  });

  it("sanitizes corrupted and excluded theme IDs from browser.storage.local to DEFAULT_THEME", async () => {
    const { mockBrowser } = createMockBrowserStorage({
      [STORAGE_KEY]: {
        schemaVersion: 1,
        originConfigs: {
          "https://connect.example.com": {
            origin: "https://connect.example.com",
            themeId: "plum",
            family: "purple",
            onboarded: true,
            enabled: true,
            updatedAt: 1700000000000,
          },
          "https://meet.example.org": {
            origin: "https://meet.example.org",
            themeId: "midnight",
            family: "invalid-family",
            onboarded: true,
            enabled: true,
            updatedAt: 1700000000000,
          },
          "https://legacy.example.net": {
            origin: "https://legacy.example.net",
            themeId: "blood-noir",
            family: "ember",
            onboarded: false,
            enabled: true,
            updatedAt: 1700000000000,
          },
          "https://broken.example.edu": {
            origin: "https://broken.example.edu",
            themeId: "plum-dark",
            onboarded: true,
            enabled: false,
          },
        },
        settings: {
          boardMode: "corrupted-mode",
          glassIntensity: "extreme",
          performanceMode: "yes",
        },
      },
    });

    (globalThis as { browser?: unknown }).browser = mockBrowser;

    const state = await loadState();
    expect(state.originConfigs["https://connect.example.com"].themeId).toBe(DEFAULT_THEME);
    expect(state.originConfigs["https://meet.example.org"].themeId).toBe(DEFAULT_THEME);
    expect(state.originConfigs["https://meet.example.org"].family).toBe("purple");
    expect(state.originConfigs["https://legacy.example.net"].themeId).toBe(DEFAULT_THEME);
    expect(state.originConfigs["https://broken.example.edu"].themeId).toBe(DEFAULT_THEME);
    expect(state.originConfigs["https://broken.example.edu"].enabled).toBe(false);

    expect(state.settings.boardMode).toBe(DEFAULT_SETTINGS.boardMode);
    expect(state.settings.glassIntensity).toBe(DEFAULT_SETTINGS.glassIntensity);
    expect(state.settings.performanceMode).toBe(DEFAULT_SETTINGS.performanceMode);

    // Also verify setOriginTheme refuses excluded IDs
    const afterSet = await setOriginTheme("https://connect.example.com", "plum-dark" as never, true);
    expect(afterSet.originConfigs["https://connect.example.com"].themeId).toBe(DEFAULT_THEME);
  });
});
