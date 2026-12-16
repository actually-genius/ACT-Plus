import fs from "node:fs";
import path from "node:path";
import { beforeEach, describe, expect, it } from "vitest";
import { enhanceChatPod, restoreChatPod } from "@/content/redesign/chat-enhancer";
import { enhanceIcons, restoreIcons } from "@/content/redesign/icon-replacer";
import { restoreRoomLogo, syncRoomLogo } from "@/content/redesign/logo-replacer";
import { applyWhiteboardMode, restoreWhiteboard } from "@/content/redesign/whiteboard";
import { restoreWorkspaceLayout, syncWorkspaceLayout } from "@/content/redesign/workspace-layout";
import { applyThemeToDocument, removeThemeFromDocument } from "@/content/theme-applier";
import { ACT_LOGO_VIEWBOX, createActLogoSvg } from "@/shared/brand-logo";
import {
  DATA_ATTR_ACTIVE,
  DATA_ATTR_BOARD_MODE,
  DATA_ATTR_GLITCH,
  DATA_ATTR_MODE,
  DATA_ATTR_RTL,
  DATA_ATTR_THEME,
  DEFAULT_SETTINGS,
} from "@/shared/constants";

const MEETING_FIXTURE = fs.readFileSync(
  path.resolve(__dirname, "..", "fixtures", "meeting.html"),
  "utf8"
);

function loadMeetingIntoDocument(runFixtureScript = false): Document {
  const parsed = new DOMParser().parseFromString(MEETING_FIXTURE, "text/html");
  document.head.innerHTML = parsed.head.innerHTML;
  document.body.className = parsed.body.className;
  document.body.innerHTML = parsed.body.innerHTML;

  // Remove any leftover attributes on documentElement from previous tests
  for (const attr of Array.from(document.documentElement.attributes)) {
    document.documentElement.removeAttribute(attr.name);
  }
  document.documentElement.removeAttribute("style");

  if (runFixtureScript) {
    const scripts = Array.from(document.body.querySelectorAll("script"));
    for (const s of scripts) {
      if (s.textContent) {
        // Execute the fixture's inline handler script in the active jsdom realm
        // eslint-disable-next-line no-new-func
        new Function(s.textContent)();
      }
    }
  }

  return document;
}

describe("Adobe Connect Redesign Modules (Theme, Whiteboard, Chat, Icons)", () => {
  beforeEach(() => {
    removeThemeFromDocument(document);
    restoreWhiteboard(document);
  });

  it("applies and cleanly removes themes, restoring #container Spectrum classes and clearing --aclg-* vars", () => {
    const doc = loadMeetingIntoDocument();
    const root = doc.documentElement;
    const container = doc.getElementById("container")!;

    expect(container.classList.contains("spectrum--light")).toBe(true);
    expect(container.classList.contains("spectrum--darkest")).toBe(false);

    // Apply dark theme
    applyThemeToDocument(doc, "purple-dark", DEFAULT_SETTINGS);

    expect(root.getAttribute(DATA_ATTR_ACTIVE)).toBe("true");
    expect(root.getAttribute(DATA_ATTR_THEME)).toBe("purple-dark");
    expect(root.getAttribute(DATA_ATTR_MODE)).toBe("dark");
    expect(root.hasAttribute(DATA_ATTR_GLITCH)).toBe(false);
    expect(root.style.getPropertyValue("--aclg-canvas")).toBe("#090514");
    expect(root.style.getPropertyValue("--aclg-accent")).toBe("#a855f7");
    expect(doc.getElementById("aclg-font-faces")).not.toBeNull();
    expect(container.classList.contains("spectrum--darkest")).toBe(true);
    expect(container.classList.contains("spectrum--light")).toBe(false);

    // Switch to light theme
    applyThemeToDocument(doc, "ocean", { ...DEFAULT_SETTINGS, blurIntensity: "vivid" });
    expect(root.getAttribute(DATA_ATTR_THEME)).toBe("ocean");
    expect(root.getAttribute(DATA_ATTR_MODE)).toBe("light");
    expect(root.hasAttribute(DATA_ATTR_GLITCH)).toBe(false);
    expect(root.style.getPropertyValue("--aclg-surface-blur")).toBe("30px");
    expect(container.classList.contains("spectrum--light")).toBe(true);
    expect(container.classList.contains("spectrum--darkest")).toBe(false);

    // Remove theme completely
    removeThemeFromDocument(doc);

    expect(root.hasAttribute(DATA_ATTR_ACTIVE)).toBe(false);
    expect(root.hasAttribute(DATA_ATTR_THEME)).toBe(false);
    expect(root.hasAttribute(DATA_ATTR_MODE)).toBe(false);
    expect(root.hasAttribute(DATA_ATTR_GLITCH)).toBe(false);
    expect(doc.getElementById("aclg-font-faces")).toBeNull();

    // Zero leftover --aclg-* inline CSS variables
    for (let i = 0; i < root.style.length; i++) {
      expect(root.style.item(i).startsWith("--aclg-")).toBe(false);
    }

    // Restores original #container spectrum classes
    expect(container.classList.contains("spectrum--light")).toBe(true);
    expect(container.classList.contains("spectrum--darkest")).toBe(false);
    expect(container.hasAttribute("data-aclg-orig-spectrum")).toBe(false);
  });

  it("handles whiteboard modes (original, inverted, match-theme) and restores without mutating SVG, canvas, or Draft.js DOM", () => {
    const doc = loadMeetingIntoDocument();
    const root = doc.documentElement;
    const wbWrapper = doc.querySelector<HTMLElement>(".whiteboardWrapper--test1")!;
    const svg = doc.querySelector<SVGSVGElement>("svg.wbShapesContainer--test1")!;
    const canvas = doc.getElementById("wbCanvas") as HTMLCanvasElement;
    const draftRoot = doc.querySelector<HTMLElement>(".wbTextEditor--test1 .DraftEditor-root")!;

    const initialSvgMarkup = svg.innerHTML;
    const initialSvgViewBox = svg.getAttribute("viewBox");
    const initialDraftText = draftRoot.textContent;

    applyWhiteboardMode(doc, "inverted", "purple-dark");
    expect(root.getAttribute(DATA_ATTR_BOARD_MODE)).toBe("inverted");
    expect(wbWrapper.getAttribute(DATA_ATTR_BOARD_MODE)).toBe("inverted");
    expect(root.hasAttribute("data-aclg-board-scheme")).toBe(false);

    applyWhiteboardMode(doc, "match-theme", "purple-dark");
    expect(root.getAttribute(DATA_ATTR_BOARD_MODE)).toBe("match-theme");
    expect(root.getAttribute("data-aclg-board-scheme")).toBe("dark");
    expect(wbWrapper.getAttribute(DATA_ATTR_BOARD_MODE)).toBe("match-theme");
    expect(wbWrapper.getAttribute("data-aclg-board-scheme")).toBe("dark");

    applyWhiteboardMode(doc, "match-theme", "grove");
    expect(root.getAttribute("data-aclg-board-scheme")).toBe("light");
    expect(wbWrapper.getAttribute("data-aclg-board-scheme")).toBe("light");

    // SVG geometry, canvas element, and Draft.js DOM remain completely intact
    expect(svg.innerHTML).toBe(initialSvgMarkup);
    expect(svg.getAttribute("viewBox")).toBe(initialSvgViewBox);
    expect(doc.getElementById("wbCanvas")).toBe(canvas);
    expect(canvas.width).toBe(400);
    expect(canvas.height).toBe(90);
    expect(draftRoot.textContent).toBe(initialDraftText);

    // Switching to "original" invokes restoreWhiteboard
    applyWhiteboardMode(doc, "original", "purple-dark");
    expect(root.hasAttribute(DATA_ATTR_BOARD_MODE)).toBe(false);
    expect(wbWrapper.hasAttribute(DATA_ATTR_BOARD_MODE)).toBe(false);
    expect(wbWrapper.hasAttribute("data-aclg-board-scheme")).toBe(false);

    // Explicit restoreWhiteboard works identically
    applyWhiteboardMode(doc, "inverted", "purple-dark");
    restoreWhiteboard(doc);
    expect(root.hasAttribute(DATA_ATTR_BOARD_MODE)).toBe(false);
    expect(wbWrapper.hasAttribute(DATA_ATTR_BOARD_MODE)).toBe(false);
  });

  it("enhances chat pod with self vs incoming detection, RTL tagging, and preserves interactive send listeners", () => {
    const doc = loadMeetingIntoDocument(true);
    const chatPod = doc.getElementById("chatPod")!;

    enhanceChatPod(chatPod);

    const m1 = doc.querySelector<HTMLElement>('[data-msg-id="m1"]')!; // Ali Rezaei - English
    const m2 = doc.querySelector<HTMLElement>('[data-msg-id="m2"]')!; // Sara Ahmadi (You) - Persian
    const m3 = doc.querySelector<HTMLElement>('[data-msg-id="m3"]')!; // Ali Rezaei - "سلام world"
    const m4 = doc.querySelector<HTMLElement>('[data-msg-id="m4"]')!; // Ali Rezaei - "Hello سلام"

    expect(m1.getAttribute("data-aclg-msg-mine")).toBe("false");
    expect(m2.getAttribute("data-aclg-msg-mine")).toBe("true");
    expect(m3.getAttribute("data-aclg-msg-mine")).toBe("false");
    expect(m4.getAttribute("data-aclg-msg-mine")).toBe("false");

    const m1Content = m1.querySelector<HTMLElement>(".chatIndividualMessageContent--test1")!;
    const m2Content = m2.querySelector<HTMLElement>(".chatIndividualMessageContent--test1")!;
    const m3Content = m3.querySelector<HTMLElement>(".chatIndividualMessageContent--test1")!;
    const m4Content = m4.querySelector<HTMLElement>(".chatIndividualMessageContent--test1")!;

    expect(m1Content.hasAttribute(DATA_ATTR_RTL)).toBe(false);
    expect(m2Content.getAttribute(DATA_ATTR_RTL)).toBe("true");
    expect(m3Content.getAttribute(DATA_ATTR_RTL)).toBe("true");
    expect(m4Content.hasAttribute(DATA_ATTR_RTL)).toBe(false);

    // Interactive input/sendButton listeners from fixture still work
    const textarea = doc.getElementById("chatTypingArea") as HTMLTextAreaElement;
    const sendButton = doc.getElementById("sendButton") as HTMLButtonElement;
    textarea.value = "پیام جدید آزمایشی";
    textarea.dispatchEvent(new Event("input", { bubbles: true }));
    expect(textarea.getAttribute(DATA_ATTR_RTL)).toBe("true");

    sendButton.click();
    const allMessages = doc.querySelectorAll(".chatIndividualMessage--test1");
    expect(allMessages).toHaveLength(5);
    expect(allMessages[4].textContent).toContain("پیام جدید آزمایشی");

    // Restore chat pod cleanly removes attributes without breaking listeners
    restoreChatPod(chatPod);
    expect(m2.hasAttribute("data-aclg-msg-mine")).toBe(false);
    expect(m2Content.hasAttribute(DATA_ATTR_RTL)).toBe(false);
    expect(textarea.hasAttribute(DATA_ATTR_RTL)).toBe(false);

    textarea.value = "Still sends after restore";
    sendButton.click();
    expect(doc.querySelectorAll(".chatIndividualMessage--test1")).toHaveLength(6);
  });

  it("applies React-safe CSS-mask Lucide icons, handles fullscreen toggles, protects .shareContent--*, and cleanly restores", () => {
    const doc = loadMeetingIntoDocument();
    const container = doc.getElementById("container")!;

    const micBtn = doc.getElementById("micButton")!;
    const origMicSvg = micBtn.querySelector("svg")!;
    const sendBtn = doc.getElementById("sendButton")!;
    const origSendSvg = sendBtn.querySelector("svg")!;
    const fullscreenBtn = doc.getElementById("toggle-fullscreen")!;
    const protectedBtn = doc.getElementById("protectedShareBtn")!;

    enhanceIcons(container);

    // Original SVGs stay in React's DOM (marked with data-aclg-orig-icon) with zero sibling DOM mutations
    expect(origMicSvg.getAttribute("data-aclg-orig-icon")).toBe("true");
    expect(micBtn.getAttribute("data-aclg-icon")).toBe("mic");
    expect(micBtn.querySelectorAll("svg")).toHaveLength(1);

    expect(origSendSvg.getAttribute("data-aclg-orig-icon")).toBe("true");
    expect(sendBtn.getAttribute("data-aclg-icon")).toBe("send");

    // Fullscreen toggle enter -> exit -> enter updates data-aclg-icon cleanly
    expect(fullscreenBtn.getAttribute("data-aclg-icon")).toBe("maximize-2");
    fullscreenBtn.setAttribute("aria-pressed", "true");
    enhanceIcons(fullscreenBtn);
    expect(fullscreenBtn.getAttribute("data-aclg-icon")).toBe("minimize-2");
    fullscreenBtn.setAttribute("aria-pressed", "false");
    enhanceIcons(fullscreenBtn);
    expect(fullscreenBtn.getAttribute("data-aclg-icon")).toBe("maximize-2");

    // Attendee status icons enhanced
    expect(doc.querySelector(".UsRaiseHandAttendeePod18Cls-1")?.getAttribute("data-aclg-icon")).toBe("hand");
    expect(doc.querySelector(".UsAgreeAttendeePod18Cls-1")?.getAttribute("data-aclg-icon")).toBe("check");
    expect(doc.querySelector(".UsStepAwayAttendeePod18Cls-1")?.getAttribute("data-aclg-icon")).toBe("moon");

    // Controls inside .shareContent--* must never be altered
    expect(protectedBtn.hasAttribute("data-aclg-icon")).toBe(false);
    expect(protectedBtn.querySelector("svg")?.hasAttribute("data-aclg-orig-icon")).toBe(false);

    // Restore cleans up all data-aclg-icon attributes and inline icon vars
    restoreIcons(container);

    expect(doc.querySelectorAll("[data-aclg-icon]")).toHaveLength(0);
    expect(doc.querySelectorAll("[data-aclg-orig-icon]")).toHaveLength(0);
    expect(micBtn.style.getPropertyValue("--aclg-icon-svg")).toBe("");
  });

  it("distinguishes speaker volume buttons from mic buttons and restores workspace split layout", () => {
    const doc = loadMeetingIntoDocument();
    const speakerBtn = doc.createElement("button");
    speakerBtn.id = "speakerWidgetDropDownBtn";
    speakerBtn.className = "centrePaneAudioDropDownBtn--test1";
    speakerBtn.setAttribute("aria-label", "Speaker volume 100");
    speakerBtn.innerHTML = "<svg></svg>";
    doc.querySelector(".actionBar--test1")!.appendChild(speakerBtn);

    enhanceIcons(doc);
    expect(speakerBtn.getAttribute("data-aclg-icon")).toBe("volume-2");

    // Workspace split layout rebalance & clean restoration on a 2-pod split stage
    for (const p of Array.from(doc.querySelectorAll<HTMLElement>('[id^="connectPod"]'))) {
      if (p.id !== "connectPod1" && p.id !== "connectPod4") {
        p.remove();
      }
    }
    const stage = doc.createElement("div");
    stage.style.width = "1440px";
    stage.getBoundingClientRect = () =>
      ({ left: 0, top: 48, width: 1440, height: 760, right: 1440, bottom: 808 } as DOMRect);

    const wbPod = doc.getElementById("connectPod4")!;
    const chatPod = doc.getElementById("connectPod1")!;
    stage.appendChild(wbPod);
    stage.appendChild(chatPod);
    doc.getElementById("container")!.appendChild(stage);

    wbPod.setAttribute("style", "width: calc(87.6% - 2px); height: calc(100% - 2px); left: 0%; top: 0%;");
    chatPod.setAttribute("style", "width: calc(12.4% - 2px); height: calc(100% - 2px); left: 87.6%; top: 0%;");
    wbPod.getBoundingClientRect = () =>
      ({ left: 0, top: 48, width: 1260, height: 760, right: 1260, bottom: 808 } as DOMRect);
    chatPod.getBoundingClientRect = () =>
      ({ left: 1262, top: 48, width: 176, height: 760, right: 1438, bottom: 808 } as DOMRect);

    syncWorkspaceLayout(doc, "https://example.edu");
    expect(chatPod.style.width).toBe("316px");
    expect(doc.querySelector(".aclg-workspace-resizer")).not.toBeNull();

    restoreWorkspaceLayout(doc);
    expect(doc.querySelector(".aclg-workspace-resizer")).toBeNull();
    expect(chatPod.getAttribute("style")).toContain("12.4%");
    expect(wbPod.getAttribute("style")).toContain("87.6%");
  });

  it("replaces roomLogoImage with theme-colored ACT+ SVG logo by default and restores cleanly", () => {
    expect(DEFAULT_SETTINGS.replaceRoomLogo).toBe(true);

    const doc = loadMeetingIntoDocument();
    const logoBox = doc.createElement("div");
    logoBox.className = "brandIcon--abc123";
    const origLogo = doc.createElement("img");
    origLogo.className = "roomLogoImage--abc123";
    origLogo.src = "https://example.edu/logo.png";
    logoBox.appendChild(origLogo);
    doc.querySelector(".actionBar--test1")!.prepend(logoBox);

    // SVG builder sets viewBox and fill="currentColor" so CSS theme color applies
    const svg = createActLogoSvg(doc, { height: 20 });
    expect(svg.getAttribute("viewBox")).toBe(ACT_LOGO_VIEWBOX);
    const paths = svg.querySelectorAll("path");
    expect(paths.length).toBeGreaterThan(10);
    expect(paths[0]?.getAttribute("fill")).toBe("currentColor");

    syncRoomLogo(doc, true);
    const replacement = doc.querySelector(".aclg-room-logo");
    expect(replacement).not.toBeNull();
    expect(logoBox.getAttribute("data-aclg-logo-host")).toBe("true");
    expect(replacement?.querySelectorAll("path").length).toBe(paths.length);
    expect(origLogo.getAttribute("data-aclg-orig-logo")).toBe("true");
    expect(origLogo.style.display).toBe("none");

    // Toggling option off restores original image cleanly
    syncRoomLogo(doc, false);
    expect(doc.querySelector(".aclg-room-logo")).toBeNull();
    expect(logoBox.hasAttribute("data-aclg-logo-host")).toBe(false);
    expect(origLogo.hasAttribute("data-aclg-orig-logo")).toBe(false);
    expect(origLogo.style.display).toBe("");

    // Re-enable and then verify full restoreRoomLogo teardown
    syncRoomLogo(doc, true);
    expect(doc.querySelector(".aclg-room-logo")).not.toBeNull();
    restoreRoomLogo(doc);
    expect(doc.querySelector(".aclg-room-logo")).toBeNull();
    expect(logoBox.hasAttribute("data-aclg-logo-host")).toBe(false);
    expect(origLogo.hasAttribute("data-aclg-orig-logo")).toBe(false);
  });

  it("adds chat scroll-to-end sticky button, follows appended messages, and cleans up on restore", () => {
    const doc = loadMeetingIntoDocument();
    const scrollBox = doc.getElementById("chatContentAreaContainer")!;
    Object.defineProperty(scrollBox, "clientHeight", { value: 200, configurable: true });
    let fakeScrollHeight = 500;
    Object.defineProperty(scrollBox, "scrollHeight", {
      get: () => fakeScrollHeight,
      configurable: true,
    });
    scrollBox.scrollTop = 0;

    enhanceChatPod(doc);

    const stickBtn = doc.querySelector<HTMLButtonElement>(".aclg-chat-stick-btn");
    expect(stickBtn).not.toBeNull();
    expect(stickBtn?.getAttribute("data-aclg-stick")).toBe("false");

    // Clicking activates sticky mode and scrolls immediately to end
    stickBtn!.click();
    expect(stickBtn?.getAttribute("data-aclg-stick")).toBe("true");
    expect(scrollBox.scrollTop).toBe(500);

    // Incoming message grows scrollHeight and triggers enhanceChatPod(newMsg) -> auto-scrolls to new bottom
    fakeScrollHeight = 760;
    const msg = doc.createElement("div");
    msg.className = "chatIndividualMessage--test1";
    msg.innerHTML = `<div class="chatIndividualMessageContentWrapperDiv--test1"><div class="chatIndividualMessageContent--test1">New message</div></div>`;
    doc.getElementById("chatContentArea")!.appendChild(msg);
    enhanceChatPod(msg);
    expect(scrollBox.scrollTop).toBe(760);

    // Upward mouse wheel disengages sticky mode
    scrollBox.dispatchEvent(new WheelEvent("wheel", { deltaY: -120 }));
    expect(stickBtn?.getAttribute("data-aclg-stick")).toBe("false");

    // Cleanup removes button
    restoreChatPod(doc);
    expect(doc.querySelector(".aclg-chat-stick-btn")).toBeNull();
  });

  it("collapses attendees into a clickable button and expands chat to full column by default", () => {
    const doc = loadMeetingIntoDocument();
    for (const p of Array.from(doc.querySelectorAll<HTMLElement>('[id^="connectPod"]'))) {
      if (p.id !== "connectPod1" && p.id !== "connectPod2" && p.id !== "connectPod3") {
        p.remove();
      }
    }

    const stage = doc.createElement("div");
    stage.style.width = "1440px";
    stage.getBoundingClientRect = () =>
      ({ left: 0, top: 48, width: 1440, height: 760, right: 1440, bottom: 808 } as DOMRect);

    const sharePod = doc.getElementById("connectPod3")!;
    const attPod = doc.getElementById("connectPod2")!;
    const chatPod = doc.getElementById("connectPod1")!;
    stage.append(sharePod, attPod, chatPod);
    doc.getElementById("container")!.appendChild(stage);

    sharePod.getBoundingClientRect = () =>
      ({ left: 0, top: 0, width: 1000, height: 760, right: 1000, bottom: 760 } as DOMRect);
    attPod.getBoundingClientRect = () =>
      ({ left: 1008, top: 0, width: 424, height: 340, right: 1432, bottom: 340 } as DOMRect);
    chatPod.getBoundingClientRect = () =>
      ({ left: 1008, top: 348, width: 424, height: 412, right: 1432, bottom: 760 } as DOMRect);

    syncWorkspaceLayout(doc, "https://example.edu");

    // Attendees collapsed by default; chat fills full column height
    expect(attPod.getAttribute("data-aclg-attendees-collapsed")).toBe("true");
    expect(chatPod.getAttribute("data-aclg-chat-expanded")).toBe("true");
    expect(chatPod.style.top).toBe("8px");
    expect(chatPod.style.height).toBe("calc(100% - 16px)");

    const toggleBtn = doc.querySelector<HTMLButtonElement>(".aclg-attendees-toggle-btn");
    expect(toggleBtn).not.toBeNull();
    expect(toggleBtn?.getAttribute("data-aclg-open")).toBe("false");
    expect(toggleBtn?.querySelector("svg")).not.toBeNull();
    expect(toggleBtn?.textContent?.trim()).toBe("");
    expect(toggleBtn?.getAttribute("aria-label")).toMatch(/Attendees/i);

    // Clicking button opens attendees popover drawer on top of chat; clicking again closes it
    toggleBtn!.click();
    expect(toggleBtn?.getAttribute("data-aclg-open")).toBe("true");
    expect(attPod.hasAttribute("data-aclg-attendees-collapsed")).toBe(false);
    expect(attPod.getAttribute("data-aclg-attendees-popover")).toBe("true");
    expect(Number(attPod.style.zIndex)).toBeGreaterThan(Number(chatPod.style.zIndex || "0"));

    toggleBtn!.click();
    expect(toggleBtn?.getAttribute("data-aclg-open")).toBe("false");
    expect(attPod.getAttribute("data-aclg-attendees-collapsed")).toBe("true");

    restoreWorkspaceLayout(doc);
    expect(doc.querySelector(".aclg-attendees-toggle-btn")).toBeNull();
    expect(attPod.hasAttribute("data-aclg-attendees-collapsed")).toBe(false);
  });
});
