import { createActLogoSvg } from "@/shared/brand-logo";

const DATA_ATTR_ORIG_LOGO = "data-aclg-orig-logo";
const DATA_ATTR_ORIG_DISPLAY = "data-aclg-orig-logo-display";
const DATA_ATTR_LOGO_HOST = "data-aclg-logo-host";
const BRAND_WRAPPER_CLASS = "aclg-room-logo";

const PANE_BOUNDARY_SELECTOR = [
  '[class^="actionBar--"]',
  '[class*=" actionBar--"]',
  '[class^="leftPane--"]',
  '[class*=" leftPane--"]',
  '[class^="centrePane--"]',
  '[class*=" centrePane--"]',
  '[class^="rightPane--"]',
  '[class*=" rightPane--"]',
].join(", ");

const LOGO_TARGET_SELECTOR = [
  '[class^="actionBar--"] [class^="roomLogoImage--"]',
  '[class*=" actionBar--"] [class*=" roomLogoImage--"]',
  '[class^="actionBar--"] [class^="brandIcon--"]',
  '[class*=" actionBar--"] [class*=" brandIcon--"]',
  '[class^="leftPane--"] [class^="roomLogoImage--"]',
  '[class*=" leftPane--"] [class*=" roomLogoImage--"]',
  '[class^="leftPane--"] [class^="brandIcon--"]',
  '[class*=" leftPane--"] [class*=" brandIcon--"]',
].join(", ");

function resolveLogoElement(candidate: HTMLElement): HTMLElement {
  if (candidate.tagName.toLowerCase() === "img") {
    return candidate;
  }
  const childImg = candidate.querySelector<HTMLElement>("img, svg:not(.aclg-brand-logo-svg)");
  return childImg ?? candidate;
}

function markLogoWrapperHosts(target: HTMLElement): void {
  let cursor = target.parentElement;
  let depth = 0;
  while (cursor && depth < 3) {
    if (cursor.matches(PANE_BOUNDARY_SELECTOR) || cursor.tagName === "BODY") {
      break;
    }
    cursor.setAttribute(DATA_ATTR_LOGO_HOST, "true");
    cursor = cursor.parentElement;
    depth += 1;
  }
}

export function syncRoomLogo(doc: Document, replaceEnabled: boolean): void {
  if (!replaceEnabled) {
    restoreRoomLogo(doc);
    return;
  }

  const candidates = doc.querySelectorAll<HTMLElement>(LOGO_TARGET_SELECTOR);
  const visited = new Set<HTMLElement>();

  for (const candidate of candidates) {
    if (candidate.closest(`.${BRAND_WRAPPER_CLASS}`)) continue;
    const target = resolveLogoElement(candidate);
    if (visited.has(target)) continue;
    visited.add(target);

    if (target.getAttribute(DATA_ATTR_ORIG_LOGO) !== "true") {
      target.setAttribute(DATA_ATTR_ORIG_LOGO, "true");
      target.setAttribute(DATA_ATTR_ORIG_DISPLAY, target.style.display ?? "");
      target.style.display = "none";
    }

    const parent = target.parentElement;
    if (!parent) continue;

    markLogoWrapperHosts(target);

    if (!parent.querySelector(`.${BRAND_WRAPPER_CLASS}`)) {
      const wrapper = doc.createElement("span");
      wrapper.className = BRAND_WRAPPER_CLASS;
      wrapper.setAttribute("aria-label", "ACT+ Adobe Connect Theme Plus");
      wrapper.appendChild(
        createActLogoSvg(doc, { height: 18, className: "aclg-brand-logo-svg" })
      );
      target.insertAdjacentElement("afterend", wrapper);
    }
  }
}

export function restoreRoomLogo(doc: Document): void {
  const wrappers = doc.querySelectorAll(`.${BRAND_WRAPPER_CLASS}`);
  for (const wrapper of wrappers) {
    wrapper.remove();
  }

  const hosts = doc.querySelectorAll<HTMLElement>(`[${DATA_ATTR_LOGO_HOST}]`);
  for (const host of hosts) {
    host.removeAttribute(DATA_ATTR_LOGO_HOST);
  }

  const originals = doc.querySelectorAll<HTMLElement>(`[${DATA_ATTR_ORIG_LOGO}]`);
  for (const orig of originals) {
    const prevDisplay = orig.getAttribute(DATA_ATTR_ORIG_DISPLAY) ?? "";
    if (prevDisplay) {
      orig.style.display = prevDisplay;
    } else {
      orig.style.removeProperty("display");
    }
    orig.removeAttribute(DATA_ATTR_ORIG_LOGO);
    orig.removeAttribute(DATA_ATTR_ORIG_DISPLAY);
  }
}
