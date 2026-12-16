import { describe, expect, it } from "vitest";
import { DEFAULT_THEME, EXCLUDED_THEME_IDS } from "@/shared/constants";
import {
  getThemeCssVariables,
  isValidThemeId,
  resolveConcreteTheme,
  sanitizeThemeId,
  THEME_FAMILIES,
  THEME_TOKENS,
  THEMES,
} from "@/shared/themes";
import type { BlurIntensity, ConcreteThemeId, ThemeFamily } from "@/shared/types";

const EXPECTED_CONCRETE_THEMES: ConcreteThemeId[] = [
  "purple-dark",
  "purple",
  "ocean-dark",
  "ocean",
  "grove-dark",
  "grove",
  "ember-dark",
  "ember",
  "citrus-dark",
  "citrus",
  "boring-dark",
  "boring-light",
];

const EXCLUDED_IDS = ["plum", "plum-dark", "midnight", "blood-noir"] as const;

describe("ACT+ Theme Registry & Token System", () => {
  it("contains all 12 ACT+ concrete themes plus auto (13 total entries)", () => {
    expect(THEMES).toHaveLength(13);
    const ids = THEMES.map((t) => t.id);
    expect(ids).toContain("auto");
    for (const concreteId of EXPECTED_CONCRETE_THEMES) {
      expect(ids).toContain(concreteId);
      expect(THEME_TOKENS[concreteId]).toBeDefined();
    }
    expect(Object.keys(THEME_TOKENS)).toHaveLength(12);
  });

  it("strictly excludes plum, plum-dark, midnight, and blood-noir everywhere", () => {
    expect(EXCLUDED_THEME_IDS).toEqual(["plum", "plum-dark", "midnight", "blood-noir"]);

    const themeIds = new Set<string>(THEMES.map((t) => t.id));
    const tokenKeys = new Set<string>(Object.keys(THEME_TOKENS));
    const familyRefs = new Set<string>(
      Object.values(THEME_FAMILIES).flatMap((pair) => [pair.light, pair.dark])
    );

    for (const excluded of EXCLUDED_IDS) {
      expect(themeIds.has(excluded)).toBe(false);
      expect(tokenKeys.has(excluded)).toBe(false);
      expect(familyRefs.has(excluded)).toBe(false);
      expect(isValidThemeId(excluded)).toBe(false);
      expect(sanitizeThemeId(excluded)).toBe(DEFAULT_THEME);
    }
  });

  it("validates valid theme IDs and sanitizes invalid/empty values to DEFAULT_THEME", () => {
    expect(isValidThemeId("auto")).toBe(true);
    for (const id of EXPECTED_CONCRETE_THEMES) {
      expect(isValidThemeId(id)).toBe(true);
      expect(sanitizeThemeId(id)).toBe(id);
    }

    expect(isValidThemeId("non-existent-theme")).toBe(false);
    expect(sanitizeThemeId(undefined)).toBe(DEFAULT_THEME);
    expect(sanitizeThemeId(null)).toBe(DEFAULT_THEME);
    expect(sanitizeThemeId("")).toBe(DEFAULT_THEME);
    expect(sanitizeThemeId("unknown")).toBe(DEFAULT_THEME);
  });

  it("generates complete CSS variables for all 12 concrete themes across all blur intensities", () => {
    const intensities: BlurIntensity[] = ["subtle", "balanced", "vivid"];
    const expectedBlur: Record<BlurIntensity, string> = {
      subtle: "14px",
      balanced: "22px",
      vivid: "30px",
    };

    const requiredVars = [
      "--aclg-canvas",
      "--aclg-paper",
      "--aclg-paper-raised",
      "--aclg-soft",
      "--aclg-ink",
      "--aclg-muted",
      "--aclg-line",
      "--aclg-accent",
      "--aclg-accent-strong",
      "--aclg-accent-soft",
      "--aclg-positive",
      "--aclg-negative",
      "--aclg-tick-seen",
      "--aclg-shadow",
      "--aclg-surface-bg",
      "--aclg-surface-bg-elevated",
      "--aclg-surface-border",
      "--aclg-surface-blur",
      "--aclg-surface-highlight-top",
      "--aclg-surface-highlight-bottom",
      "--aclg-msg-accent-bg",
      "--aclg-msg-accent-fg",
      "--aclg-msg-accent-fg-muted",
      "--aclg-msg-accent-ink",
      "--aclg-msg-muted",
      "--aclg-msg-danger-bg",
      "--aclg-msg-danger-border",
      "--aclg-msg-danger-ink",
      "--aclg-msg-danger-solid",
      "--aclg-msg-danger-solid-fg",
      "--aclg-on-accent",
      "--aclg-on-accent-strong",
      "--aclg-role-owner-fg",
      "--aclg-role-owner-bg",
      "--aclg-role-owner-border",
      "--aclg-role-mod-fg",
      "--aclg-role-mod-bg",
      "--aclg-role-mod-border",
    ];

    for (const themeId of EXPECTED_CONCRETE_THEMES) {
      const varsByIntensity: Record<BlurIntensity, Record<string, string>> = {
        subtle: getThemeCssVariables(themeId, "subtle"),
        balanced: getThemeCssVariables(themeId, "balanced"),
        vivid: getThemeCssVariables(themeId, "vivid"),
      };

      for (const intensity of intensities) {
        const vars = varsByIntensity[intensity];
        for (const key of requiredVars) {
          expect(vars[key]).toBeTruthy();
        }
        expect(vars["--aclg-surface-blur"]).toBe(expectedBlur[intensity]);
        expect(vars["--aclg-surface-bg"]).toContain("color-mix(in srgb,");
      }

      // Intensities produce distinct surface translucency values
      expect(varsByIntensity.subtle["--aclg-surface-bg"]).not.toBe(
        varsByIntensity.vivid["--aclg-surface-bg"]
      );
      expect(varsByIntensity.balanced["--aclg-surface-bg"]).not.toBe(
        varsByIntensity.vivid["--aclg-surface-bg"]
      );
    }
  });

  it("resolves auto theme by time of day (06:00-17:59 light, 18:00-05:59 dark) across all families", () => {
    const families = Object.keys(THEME_FAMILIES) as ThemeFamily[];
    const dayMorning = new Date(2026, 5, 1, 6, 0, 0);
    const dayNoon = new Date(2026, 5, 1, 12, 30, 0);
    const dayLate = new Date(2026, 5, 1, 17, 59, 59);
    const nightEvening = new Date(2026, 5, 1, 18, 0, 0);
    const nightMidnight = new Date(2026, 5, 1, 0, 0, 0);
    const nightPreDawn = new Date(2026, 5, 1, 5, 59, 59);

    for (const family of families) {
      const pair = THEME_FAMILIES[family];
      expect(resolveConcreteTheme("auto", family, dayMorning)).toBe(pair.light);
      expect(resolveConcreteTheme("auto", family, dayNoon)).toBe(pair.light);
      expect(resolveConcreteTheme("auto", family, dayLate)).toBe(pair.light);

      expect(resolveConcreteTheme("auto", family, nightEvening)).toBe(pair.dark);
      expect(resolveConcreteTheme("auto", family, nightMidnight)).toBe(pair.dark);
      expect(resolveConcreteTheme("auto", family, nightPreDawn)).toBe(pair.dark);
    }

    // Concrete themes bypass auto resolution regardless of clock
    expect(resolveConcreteTheme("purple-dark", "ocean", dayNoon)).toBe("purple-dark");
    expect(resolveConcreteTheme("ember", "purple", nightMidnight)).toBe("ember");
  });
});
