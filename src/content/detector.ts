import type { PageContextInfo } from "@/shared/types";

const SLIDE_OR_MEDIA_CONTAINER_SELECTOR = [
  ".pptLoaderScreen",
  ".cptLoaderScreen",
  ".shareContent",
  '[class^="pptLoaderScreen--"]',
  '[class*=" pptLoaderScreen--"]',
  '[class^="cptLoaderScreen--"]',
  '[class*=" cptLoaderScreen--"]',
  '[class^="shareContent--"]',
  '[class*=" shareContent--"]',
].join(", ");

const MEETING_DOM_SELECTOR = [
  "#container.spectrum",
  '[class^="actionBar--"]',
  '[class*=" actionBar--"]',
  '[id^="connectPod"]',
  "#chatPod",
  "#attendeePodContainerDiv",
  '[class^="connectCurtain--"]',
  '[class*=" connectCurtain--"]',
].join(", ");

const OUTER_LAUNCHER_SELECTOR = [
  'iframe#html-meeting-frame[src*="/common/meetinghtml"]',
  "#meetingPagesGuideDiv",
  "#troubleshooting-how-to",
].join(", ");

function resolveTopOrigin(win: Window): string {
  try {
    const ancestors = (win.location as Location & { ancestorOrigins?: DOMStringList }).ancestorOrigins;
    if (ancestors && ancestors.length > 0) {
      const topAncestor = ancestors[ancestors.length - 1];
      if (topAncestor && topAncestor !== "null") {
        return topAncestor;
      }
    }
  } catch {
    // Ignore cross-origin restrictions on ancestorOrigins
  }

  try {
    if (win.top && win.top !== win && win.top.location?.origin && win.top.location.origin !== "null") {
      return win.top.location.origin;
    }
  } catch {
    // Cross-origin top frame; fall back to current frame origin
  }

  try {
    if (win.location?.origin && win.location.origin !== "null") {
      return win.location.origin;
    }
  } catch {
    // Ignore
  }

  return "";
}

function isSlideOrMediaEmbedFrame(win: Window, url: string, pathname: string): boolean {
  if (/\/ppt(?:\/|$|\.)/i.test(pathname) || /\/captivate(?:\/|$|\.)/i.test(pathname)) {
    return true;
  }
  if (/\.pdf(?:$|[?#])/i.test(url) || /\.pdf(?:$|[?#])/i.test(pathname)) {
    return true;
  }

  try {
    const frameEl = win.frameElement as Element | null;
    if (frameEl) {
      if (frameEl.matches(SLIDE_OR_MEDIA_CONTAINER_SELECTOR)) {
        return true;
      }
      if (frameEl.closest(SLIDE_OR_MEDIA_CONTAINER_SELECTOR)) {
        return true;
      }
    }
  } catch {
    // Cross-origin frameElement access throws SecurityError; continue with URL/DOM checks
  }

  return false;
}

function hasAdobeConnectMarkers(doc: Document, win: Window): boolean {
  const hostname = win.location?.hostname?.toLowerCase() ?? "";
  if (hostname === "adobeconnect.com" || hostname.endsWith(".adobeconnect.com")) {
    return true;
  }
  if (doc.cookie && doc.cookie.includes("BREEZESESSION")) {
    return true;
  }
  if (
    doc.querySelector(
      '#html-meeting-frame, #meetingPagesGuideDiv, #troubleshooting-how-to, #gnWrapper, #globalnav, script[src*="/common/"], link[href*="/common/"], a[href*="/common/"], form[action*="/system/"]'
    )
  ) {
    return true;
  }
  if (/adobe\s*connect/i.test(doc.title ?? "")) {
    return true;
  }
  return false;
}

export function hasMeetingDom(doc: Document = document): boolean {
  try {
    return Boolean(doc.querySelector(MEETING_DOM_SELECTOR));
  } catch {
    return false;
  }
}

export function classifyFrame(doc: Document = document, win: Window = window): PageContextInfo {
  const url = win.location?.href ?? "";
  const pathname = win.location?.pathname ?? "";
  const search = win.location?.search ?? "";
  const origin = resolveTopOrigin(win);

  const skipResult: PageContextInfo = {
    isAdobeConnect: false,
    frameRole: "skip",
    origin,
    url,
  };

  if (isSlideOrMediaEmbedFrame(win, url, pathname)) {
    return skipResult;
  }

  const isMeetingDom = hasMeetingDom(doc);
  const isMeetingUrl = pathname.includes("/common/meetinghtml");

  if (url === "about:blank" || pathname === "blank") {
    if (!isMeetingDom && !doc.querySelector(OUTER_LAUNCHER_SELECTOR)) {
      return skipResult;
    }
  }

  if (isMeetingUrl || isMeetingDom) {
    return {
      isAdobeConnect: true,
      frameRole: "meeting-client",
      origin,
      url,
    };
  }

  if (doc.querySelector(OUTER_LAUNCHER_SELECTOR)) {
    return {
      isAdobeConnect: true,
      frameRole: "outer-launcher",
      origin,
      url,
    };
  }

  const hasCoralLauncher = Boolean(doc.querySelector(".coral--light"));
  const hasLauncherQueryOrPath =
    /[?&](?:html-view=true|htmlView=true|launcher=false)\b/i.test(search) ||
    pathname.includes("/system/get-player");

  if (hasCoralLauncher && (hasAdobeConnectMarkers(doc, win) || /[?&]pbMode=/.test(search) || /\/_a\//.test(pathname))) {
    return {
      isAdobeConnect: true,
      frameRole: "outer-launcher",
      origin,
      url,
    };
  }

  if (hasLauncherQueryOrPath && hasAdobeConnectMarkers(doc, win)) {
    return {
      isAdobeConnect: true,
      frameRole: "outer-launcher",
      origin,
      url,
    };
  }

  const isConnectCentralPortal =
    Boolean(doc.querySelector("#gnWrapper")) &&
    Boolean(doc.querySelector("#globalnav")) &&
    Boolean(doc.querySelector("#pageContent, .react-spectrum-TabView"));

  if (isConnectCentralPortal) {
    return {
      isAdobeConnect: true,
      frameRole: "connect-central",
      origin,
      url,
    };
  }

  if (pathname.includes("/system/login")) {
    const hasLoginForm = Boolean(
      doc.querySelector('input[name="login"], input#login, form[action*="login"], #login-form, .loginForm')
    );
    const bodySample = doc.body?.textContent?.slice(0, 2000) ?? "";
    const hasConnectBranding =
      hasAdobeConnectMarkers(doc, win) || /adobe\s*connect|breeze/i.test(bodySample);

    if (hasLoginForm && hasConnectBranding) {
      return {
        isAdobeConnect: true,
        frameRole: "connect-central",
        origin,
        url,
      };
    }
  }

  return skipResult;
}
