import { DATA_ATTR_RTL } from "@/shared/constants";

const DATA_ATTR_BIDI = "data-aclg-bidi";

const ARABIC_PERSIAN_RANGE =
  "U+0600-06FF, U+0750-077F, U+0870-088E, U+0890-0891, U+0898-08E1, U+08E3-08FF, " +
  "U+200C-200E, U+2010-2011, U+204F, U+2E41, U+FB50-FDFF, U+FE70-FE74, U+FE76-FEFC, " +
  "U+102E0-102FB, U+10E60-10E7E, U+1EE00-1EE03, U+1EE05-1EE1F, U+1EE21-1EE22, U+1EE24, " +
  "U+1EE27, U+1EE29-1EE32, U+1EE34-1EE37, U+1EE39, U+1EE3B, U+1EE42, U+1EE47, U+1EE49, " +
  "U+1EE4B, U+1EE4D-1EE4F, U+1EE51-1EE52, U+1EE54, U+1EE57, U+1EE59, U+1EE5B, U+1EE5D, " +
  "U+1EE5F, U+1EE61-1EE62, U+1EE64, U+1EE67-1EE6A, U+1EE6C-1EE72, U+1EE74-1EE77, " +
  "U+1EE79-1EE7C, U+1EE7E, U+1EE80-1EE89, U+1EE8B-1EE9B, U+1EEA1-1EEA3, U+1EEA5-1EEA9, " +
  "U+1EEAB-1EEBB, U+1EEF0-1EEF1";

const LATIN_EXT_RANGE =
  "U+0100-02BA, U+02BD-02C5, U+02C7-02CC, U+02CE-02D1, U+02D7-02FF, U+0304, " +
  "U+0308, U+0329, U+1D00-1DBF, U+1E00-1E9F, U+1EF2-1EFF, U+2020, U+20A0-20AB, " +
  "U+20AD-20C0, U+2113, U+2C60-2C7F, U+A720-A7FF";

const LATIN_RANGE =
  "U+0000-00FF, U+0131, U+0152-0153, U+02BB-02BC, U+02C6, U+02DA, U+02DC, " +
  "U+0304, U+0308, U+0329, U+2000-206F, U+20AC, U+2122, U+2191, U+2193, U+2212, " +
  "U+FEFF, U+FFFD";

const ARABIC_PERSIAN_CHAR_RE = /[\u0600-\u06FF\u0750-\u077F\u0870-\u08FF\uFB50-\uFDFF\uFE70-\uFEFF]/;

// Strong RTL letters + RLM (excluding Arabic-Indic digits U+0660-0669 and U+06F0-06F9).
const STRONG_RTL_CHAR_RE =
  /[\u0590-\u05FF\u0608\u060B\u060D\u061B-\u064A\u066E-\u066F\u0671-\u06D3\u06D5\u06E5-\u06E6\u06EE-\u06EF\u06FA-\u074F\u0750-\u077F\u0780-\u07B1\u07C0-\u07EA\u07F4-\u07F5\u07FA\u0800-\u082D\u0840-\u085B\u0860-\u08FF\u200F\uFB1D-\uFDFF\uFE70-\uFEFC]/;

// Strong LTR characters + LRM.
const STRONG_LTR_CHAR_RE =
  /[A-Za-z\u00C0-\u00D6\u00D8-\u00F6\u00F8-\u02B8\u02BB-\u02C1\u02D0-\u02D1\u02E0-\u02E4\u02EE\u0370-\u0373\u0376-\u0377\u037A-\u037D\u037F\u0386\u0388-\u038A\u038C\u038E-\u03A1\u03A3-\u052F\u1E00-\u1FFF\u200E]/;

export function buildVazirmatnFontCss(resolveUrl: (path: string) => string): string {
  const arabicUrl = resolveUrl("fonts/vazirmatn-arabic.woff2");
  const latinExtUrl = resolveUrl("fonts/vazirmatn-latin-ext.woff2");
  const latinUrl = resolveUrl("fonts/vazirmatn-latin.woff2");

  return `
@font-face {
  font-family: 'VazirmatnArabic';
  font-style: normal;
  font-weight: 100 900;
  font-display: swap;
  src: url('${arabicUrl}') format('woff2');
  unicode-range: ${ARABIC_PERSIAN_RANGE};
}
@font-face {
  font-family: 'Vazirmatn';
  font-style: normal;
  font-weight: 100 900;
  font-display: swap;
  src: url('${arabicUrl}') format('woff2');
  unicode-range: ${ARABIC_PERSIAN_RANGE};
}
@font-face {
  font-family: 'Vazirmatn';
  font-style: normal;
  font-weight: 100 900;
  font-display: swap;
  src: url('${latinExtUrl}') format('woff2');
  unicode-range: ${LATIN_EXT_RANGE};
}
@font-face {
  font-family: 'Vazirmatn';
  font-style: normal;
  font-weight: 100 900;
  font-display: swap;
  src: url('${latinUrl}') format('woff2');
  unicode-range: ${LATIN_RANGE};
}
`.trim();
}

export function containsArabicOrPersian(text: string): boolean {
  return ARABIC_PERSIAN_CHAR_RE.test(text);
}

/**
 * Determines base direction using the Unicode UAX #9 first strong directional character heuristic.
 * Mixed strings starting with Latin (e.g. "Hello سلام") stay LTR-ordered while strings starting
 * with Arabic/Persian (e.g. "سلام world") return true.
 */
export function isPredominantlyRtl(text: string): boolean {
  for (const ch of text) {
    if (STRONG_RTL_CHAR_RE.test(ch)) {
      return true;
    }
    if (STRONG_LTR_CHAR_RE.test(ch)) {
      return false;
    }
  }
  return false;
}

function extractText(el: HTMLElement): string {
  const tag = el.tagName?.toUpperCase();
  if (tag === "INPUT" || tag === "TEXTAREA") {
    return (el as HTMLInputElement | HTMLTextAreaElement).value ?? "";
  }
  return el.textContent ?? "";
}

export function applyBidiTypography(el: HTMLElement): void {
  if (el.getAttribute("dir") !== "auto") {
    el.setAttribute("dir", "auto");
  }
  if (el.style.unicodeBidi !== "plaintext") {
    el.style.unicodeBidi = "plaintext";
  }
  if (el.getAttribute(DATA_ATTR_BIDI) !== "true") {
    el.setAttribute(DATA_ATTR_BIDI, "true");
  }

  const text = extractText(el);
  if (isPredominantlyRtl(text)) {
    if (el.getAttribute(DATA_ATTR_RTL) !== "true") {
      el.setAttribute(DATA_ATTR_RTL, "true");
    }
    if (el.style.direction !== "rtl") {
      el.style.direction = "rtl";
    }
    if (el.style.textAlign !== "right") {
      el.style.textAlign = "right";
    }
  } else {
    if (el.hasAttribute(DATA_ATTR_RTL)) {
      el.removeAttribute(DATA_ATTR_RTL);
    }
    if (el.style.direction) {
      el.style.removeProperty("direction");
    }
    if (el.style.textAlign) {
      el.style.removeProperty("text-align");
    }
  }
}

export function clearBidiTypography(
  root: ParentNode | undefined = typeof document !== "undefined" ? document : undefined
): void {
  if (!root) {
    return;
  }
  const selector = `[${DATA_ATTR_BIDI}], [${DATA_ATTR_RTL}]`;
  const targets = Array.from(root.querySelectorAll<HTMLElement>(selector));

  if (
    typeof HTMLElement !== "undefined" &&
    root instanceof HTMLElement &&
    (root.hasAttribute(DATA_ATTR_BIDI) || root.hasAttribute(DATA_ATTR_RTL))
  ) {
    targets.unshift(root);
  }

  for (const el of targets) {
    el.removeAttribute(DATA_ATTR_RTL);
    el.removeAttribute(DATA_ATTR_BIDI);
    if (el.getAttribute("dir") === "auto") {
      el.removeAttribute("dir");
    }
    if (el.style.unicodeBidi === "plaintext") {
      el.style.unicodeBidi = "";
    }
    if (el.style.direction === "rtl") {
      el.style.removeProperty("direction");
    }
    if (el.style.textAlign === "right") {
      el.style.removeProperty("text-align");
    }
  }
}
