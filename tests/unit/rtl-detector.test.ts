import { describe, expect, it } from "vitest";
import { DATA_ATTR_RTL } from "@/shared/constants";
import {
  applyBidiTypography,
  buildVazirmatnFontCss,
  clearBidiTypography,
  containsArabicOrPersian,
  isPredominantlyRtl,
} from "@/typography/rtl-detector";

describe("RTL/BiDi Detector & Local Vazirmatn Font Builder", () => {
  it("detects Arabic and Persian characters accurately", () => {
    expect(containsArabicOrPersian("سلام دنیا")).toBe(true);
    expect(containsArabicOrPersian("مرحبا بالعالم")).toBe(true);
    expect(containsArabicOrPersian("Hello سلام")).toBe(true);
    expect(containsArabicOrPersian("Hello world 123!")).toBe(false);
    expect(containsArabicOrPersian("")).toBe(false);
  });

  it("determines predominant direction using first strong directional character", () => {
    // Pure Persian & Pure Arabic -> RTL
    expect(isPredominantlyRtl("این یک پیام آزمایشی است")).toBe(true);
    expect(isPredominantlyRtl("مرحبا بكم في الاجتماع")).toBe(true);

    // Pure English -> LTR
    expect(isPredominantlyRtl("Welcome to the Adobe Connect room")).toBe(false);

    // Mixed strings
    expect(isPredominantlyRtl("سلام world")).toBe(true);
    expect(isPredominantlyRtl("Hello سلام")).toBe(false);

    // Numbers & punctuation only -> LTR (false)
    expect(isPredominantlyRtl("123456 - !@#$% ()")).toBe(false);
    expect(isPredominantlyRtl("")).toBe(false);

    // Leading numbers/punctuation before first strong RTL char -> RTL
    expect(isPredominantlyRtl("2026 - سلام همگی")).toBe(true);
    // Leading numbers/punctuation before first strong LTR char -> LTR
    expect(isPredominantlyRtl("2026 - Hello سلام")).toBe(false);
  });

  it("applies and clears BiDi typography attributes cleanly on elements and inputs", () => {
    document.body.innerHTML = `
      <div id="wrap">
        <div id="persianMsg" data-keep="yes">سلام همگی</div>
        <div id="englishMsg">Hello team</div>
        <div id="mixedRtl">سلام world</div>
        <div id="mixedLtr">Hello سلام</div>
        <textarea id="chatInput"></textarea>
      </div>
    `;

    const wrap = document.getElementById("wrap")!;
    const persianMsg = document.getElementById("persianMsg")!;
    const englishMsg = document.getElementById("englishMsg")!;
    const mixedRtl = document.getElementById("mixedRtl")!;
    const mixedLtr = document.getElementById("mixedLtr")!;
    const chatInput = document.getElementById("chatInput") as HTMLTextAreaElement;

    applyBidiTypography(persianMsg);
    applyBidiTypography(englishMsg);
    applyBidiTypography(mixedRtl);
    applyBidiTypography(mixedLtr);

    expect(persianMsg.getAttribute("dir")).toBe("auto");
    expect(persianMsg.style.unicodeBidi).toBe("plaintext");
    expect(persianMsg.getAttribute("data-aclg-bidi")).toBe("true");
    expect(persianMsg.getAttribute(DATA_ATTR_RTL)).toBe("true");

    expect(englishMsg.getAttribute("dir")).toBe("auto");
    expect(englishMsg.style.unicodeBidi).toBe("plaintext");
    expect(englishMsg.getAttribute("data-aclg-bidi")).toBe("true");
    expect(englishMsg.hasAttribute(DATA_ATTR_RTL)).toBe(false);

    expect(mixedRtl.getAttribute(DATA_ATTR_RTL)).toBe("true");
    expect(mixedLtr.hasAttribute(DATA_ATTR_RTL)).toBe(false);

    // Textarea input value transitions between RTL and LTR dynamically
    chatInput.value = "سلام دوستان";
    applyBidiTypography(chatInput);
    expect(chatInput.getAttribute(DATA_ATTR_RTL)).toBe("true");

    chatInput.value = "Hello friends";
    applyBidiTypography(chatInput);
    expect(chatInput.hasAttribute(DATA_ATTR_RTL)).toBe(false);

    clearBidiTypography(wrap);

    for (const el of [persianMsg, englishMsg, mixedRtl, mixedLtr, chatInput]) {
      expect(el.hasAttribute("dir")).toBe(false);
      expect(el.style.unicodeBidi).toBe("");
      expect(el.hasAttribute("data-aclg-bidi")).toBe(false);
      expect(el.hasAttribute(DATA_ATTR_RTL)).toBe(false);
    }
    expect(persianMsg.getAttribute("data-keep")).toBe("yes");
  });

  it("builds local Vazirmatn @font-face CSS with zero external URLs and unicode-range for VazirmatnArabic", () => {
    const css = buildVazirmatnFontCss((path) => `moz-extension://local-uuid/${path}`);

    expect(css).not.toMatch(/https?:\/\//i);
    expect(css).toContain("font-family: 'VazirmatnArabic'");
    expect(css).toContain("font-family: 'Vazirmatn'");
    expect(css).toContain("moz-extension://local-uuid/fonts/vazirmatn-arabic.woff2");
    expect(css).toContain("moz-extension://local-uuid/fonts/vazirmatn-latin-ext.woff2");
    expect(css).toContain("moz-extension://local-uuid/fonts/vazirmatn-latin.woff2");

    // Extract VazirmatnArabic block specifically and assert unicode-range
    const arabicFaceMatch = css.match(/@font-face\s*\{[^}]*font-family:\s*'VazirmatnArabic'[^}]*\}/);
    expect(arabicFaceMatch).not.toBeNull();
    expect(arabicFaceMatch![0]).toContain("unicode-range:");
    expect(arabicFaceMatch![0]).toContain("U+0600-06FF");
    expect(arabicFaceMatch![0]).toContain("U+FB50-FDFF");
  });
});
