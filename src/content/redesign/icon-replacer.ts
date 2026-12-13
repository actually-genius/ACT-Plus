import { createLucideIcon, type IconName } from "@/shared/icons";

const DATA_ATTR_ORIG_ICON = "data-aclg-orig-icon";
const DATA_ATTR_ICON_NAME = "data-aclg-icon";
const CSS_VAR_ICON_SVG = "--aclg-icon-svg";
const CSS_VAR_ICON_SIZE = "--aclg-icon-size";

const iconMaskCache = new Map<string, string>();

interface IconTargetRule {
  selector: string;
  size: number;
  resolveIcon: (el: HTMLElement) => IconName | null;
}

function getControlLabel(el: HTMLElement): string {
  return [
    el.getAttribute("aria-label") ?? "",
    el.getAttribute("title") ?? "",
    el.id ?? "",
    typeof el.className === "string" ? el.className : "",
  ]
    .join(" ")
    .toLowerCase();
}

function isDropdownArrowOnlyButton(el: HTMLElement): boolean {
  const label = getControlLabel(el);
  if (
    label.includes("dropdowntriggerbtn") ||
    label.includes("dropdownicondiv") ||
    label.includes("dropdown arrow") ||
    label.includes("drop down button") ||
    label.includes("menu trigger") ||
    label.includes("caret") ||
    label.includes("chevron")
  ) {
    return true;
  }

  // Only skip explicit tiny horizontal arrow bars (e.g. height <= 12px dropdown triggers)
  if (typeof el.getBoundingClientRect === "function") {
    const rect = el.getBoundingClientRect();
    if (rect.height > 0 && rect.height <= 12 && rect.width > 0) {
      return true;
    }
  }

  return false;
}

function isControlInactive(el: HTMLElement): boolean {
  if (el.getAttribute("aria-pressed") === "false") {
    return true;
  }
  const label = getControlLabel(el);
  if (
    label.includes("unmute") ||
    label.includes("turn on") ||
    label.includes("start my") ||
    label.includes("muted") ||
    label.includes("disabled")
  ) {
    return true;
  }
  return Boolean(
    el.querySelector('[class*="InactiveIcon--"], [class*="Muted"], [class*="Off"]')
  );
}

function getIconMaskDataUri(iconName: IconName, size: number): string {
  const key = `${iconName}:${size}`;
  const cached = iconMaskCache.get(key);
  if (cached) return cached;

  const svg = createLucideIcon(iconName, {
    size,
    strokeWidth: 1.9,
  });
  svg.setAttribute("xmlns", "http://www.w3.org/2000/svg");
  svg.setAttribute("stroke", "#000000");

  const encoded = encodeURIComponent(svg.outerHTML)
    .replace(/'/g, "%27")
    .replace(/"/g, "%22");
  const uri = `url("data:image/svg+xml,${encoded}")`;
  iconMaskCache.set(key, uri);
  return uri;
}

const ICON_RULES: readonly IconTargetRule[] = [
  {
    selector: '#sendButton, [class^="sendButton--"], [class*=" sendButton--"]',
    size: 16,
    resolveIcon: () => "send",
  },
  {
    selector: '#fullScreen, #toggle-fullscreen, [class^="podControls--"] button[aria-label*="fullscreen" i], [class*=" podControls--"] button[aria-label*="fullscreen" i]',
    size: 16,
    resolveIcon: (el) => {
      const label = getControlLabel(el);
      const isExit =
        label.includes("exit") ||
        label.includes("restore") ||
        label.includes("minimize") ||
        el.getAttribute("aria-pressed") === "true" ||
        Boolean(el.closest('[class*="fullContent--"]'));
      return isExit ? "minimize-2" : "maximize-2";
    },
  },
  {
    selector: '#MultiLevelMenuButton, [class^="btnMore--"], [class*=" btnMore--"]',
    size: 16,
    resolveIcon: () => "more-horizontal",
  },
  {
    selector: '[class^="centrePaneAudioDropDownBtn--"], [class*=" centrePaneAudioDropDownBtn--"]',
    size: 17,
    resolveIcon: (el) => {
      const label = getControlLabel(el);
      const inactive = isControlInactive(el);
      if (label.includes("speaker") || label.includes("volume")) {
        return inactive ? "volume-x" : "volume-2";
      }
      return inactive ? "mic-off" : "mic";
    },
  },
  {
    selector: [
      '[class^="actionBar--"] button',
      '[class*=" actionBar--"] button',
      '[class^="centrePaneMeetingDropDownButton--"]',
      '[class*=" centrePaneMeetingDropDownButton--"]',
      '[class^="centrePaneMeetingDropDownButtonUserStatus--"]',
      '[class*=" centrePaneMeetingDropDownButtonUserStatus--"]',
    ].join(", "),
    size: 17,
    resolveIcon: (el) => {
      if (isDropdownArrowOnlyButton(el)) {
        return null;
      }
      // Do not replace buttons that display visible text labels alongside icons
      const visibleText = (el.textContent ?? "").trim();
      if (visibleText.length > 0) {
        return null;
      }

      const label = getControlLabel(el);
      const inactive = isControlInactive(el);
      if (label.includes("speaker") || label.includes("volume")) {
        return inactive ? "volume-x" : "volume-2";
      }
      if (label.includes("mic") || label.includes("audio") || label.includes("mute")) {
        return inactive ? "mic-off" : "mic";
      }
      if (label.includes("camera") || label.includes("webcam") || label.includes("video")) {
        return inactive ? "video-off" : "video";
      }
      if (label.includes("share") || label.includes("screen")) {
        return label.includes("stop") ? "monitor-off" : "monitor-up";
      }
      if (label.includes("hand") || label.includes("status") || label.includes("raise")) {
        return "hand";
      }
      if (label.includes("help") || label.includes("support")) {
        return "help-circle";
      }
      if (label.includes("connection") || label.includes("network") || label.includes("signal")) {
        return "wifi";
      }
      return null;
    },
  },
  {
    selector: '[class*="UsRaiseHandAttendeePod18Cls"]',
    size: 15,
    resolveIcon: () => "hand",
  },
  {
    selector: '[class*="UsAgreeAttendeePod18Cls"]',
    size: 15,
    resolveIcon: () => "check",
  },
  {
    selector: '[class*="UsStepAwayAttendeePod18Cls"]',
    size: 15,
    resolveIcon: () => "moon",
  },
];

function applyIconToHost(host: HTMLElement, iconName: IconName, size: number): void {
  const origSvg = host.querySelector<SVGElement>("svg");
  if (origSvg && origSvg.getAttribute(DATA_ATTR_ORIG_ICON) !== "true") {
    origSvg.setAttribute(DATA_ATTR_ORIG_ICON, "true");
  }

  if (host.getAttribute(DATA_ATTR_ICON_NAME) !== iconName) {
    host.setAttribute(DATA_ATTR_ICON_NAME, iconName);
  }

  const maskUri = getIconMaskDataUri(iconName, size);
  if (host.style.getPropertyValue(CSS_VAR_ICON_SVG) !== maskUri) {
    host.style.setProperty(CSS_VAR_ICON_SVG, maskUri);
  }
  const sizePx = `${size}px`;
  if (host.style.getPropertyValue(CSS_VAR_ICON_SIZE) !== sizePx) {
    host.style.setProperty(CSS_VAR_ICON_SIZE, sizePx);
  }
}

export function enhanceIcons(root: ParentNode): void {
  for (const rule of ICON_RULES) {
    const targets: HTMLElement[] = [];
    if (root instanceof HTMLElement && root.matches(rule.selector)) {
      targets.push(root);
    }
    targets.push(...root.querySelectorAll<HTMLElement>(rule.selector));

    for (const target of targets) {
      if (target.closest('.shareContent, [class^="shareContent--"], [class*=" shareContent--"]')) {
        continue;
      }
      const iconName = rule.resolveIcon(target);
      if (!iconName) continue;
      applyIconToHost(target, iconName, rule.size);
    }
  }
}

export function restoreIcons(root: ParentNode): void {
  const hosts = root.querySelectorAll<HTMLElement>(`[${DATA_ATTR_ICON_NAME}]`);
  for (const host of hosts) {
    host.removeAttribute(DATA_ATTR_ICON_NAME);
    host.style.removeProperty(CSS_VAR_ICON_SVG);
    host.style.removeProperty(CSS_VAR_ICON_SIZE);
  }

  const hiddenOriginals = root.querySelectorAll<SVGElement>(`[${DATA_ATTR_ORIG_ICON}]`);
  for (const orig of hiddenOriginals) {
    orig.removeAttribute(DATA_ATTR_ORIG_ICON);
  }
}
