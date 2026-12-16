import net from "node:net";
import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import os from "node:os";
import { spawn } from "node:child_process";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, "..");
const distDir = path.join(rootDir, "dist");
const fixturesDir = path.join(rootDir, "tests", "fixtures");

class MarionetteClient {
  constructor(port = 2828) {
    this.port = port;
    this.socket = null;
    this.msgId = 1;
    this.buffer = Buffer.alloc(0);
    this.pending = new Map();
    this.handshakeResolve = null;
  }

  async connect(timeoutMs = 15000) {
    const deadline = Date.now() + timeoutMs;
    while (Date.now() < deadline) {
      try {
        await new Promise((resolve, reject) => {
          const sock = net.createConnection({ host: "127.0.0.1", port: this.port });
          this.socket = sock;
          this.handshakeResolve = resolve;
          sock.on("data", (chunk) => this.onData(chunk));
          sock.once("error", reject);
        });
        return;
      } catch {
        await new Promise((r) => setTimeout(r, 250));
      }
    }
    throw new Error("Timed out connecting to Firefox Marionette port " + this.port);
  }

  onData(chunk) {
    this.buffer = Buffer.concat([this.buffer, chunk]);
    while (true) {
      const colonIdx = this.buffer.indexOf(0x3a); // ':'
      if (colonIdx === -1) break;
      const lenStr = this.buffer.subarray(0, colonIdx).toString("utf8");
      const byteLen = Number.parseInt(lenStr, 10);
      if (!Number.isFinite(byteLen)) {
        throw new Error(`Invalid Marionette frame header: ${lenStr}`);
      }
      const totalLen = colonIdx + 1 + byteLen;
      if (this.buffer.length < totalLen) break;

      const payloadStr = this.buffer.subarray(colonIdx + 1, totalLen).toString("utf8");
      this.buffer = this.buffer.subarray(totalLen);
      const parsed = JSON.parse(payloadStr);

      if (!Array.isArray(parsed) && this.handshakeResolve) {
        const res = this.handshakeResolve;
        this.handshakeResolve = null;
        res(parsed);
        continue;
      }

      if (Array.isArray(parsed) && parsed[0] === 1) {
        const [, id, err, result] = parsed;
        const entry = this.pending.get(id);
        if (entry) {
          this.pending.delete(id);
          if (err) {
            entry.reject(new Error(`Marionette error: ${JSON.stringify(err)}`));
          } else {
            entry.resolve(result);
          }
        }
      }
    }
  }

  send(cmd, params = {}) {
    const id = this.msgId++;
    const body = JSON.stringify([0, id, cmd, params]);
    const frame = `${Buffer.byteLength(body, "utf8")}:${body}`;
    return new Promise((resolve, reject) => {
      this.pending.set(id, { resolve, reject });
      this.socket.write(frame, "utf8");
    });
  }

  async close() {
    if (this.socket) {
      this.socket.destroy();
      this.socket = null;
    }
  }
}

function findAvailablePort() {
  return new Promise((resolve, reject) => {
    const srv = net.createServer();
    srv.listen(0, "127.0.0.1", () => {
      const addr = srv.address();
      srv.close(() => resolve(addr.port));
    });
    srv.on("error", reject);
  });
}

function startFixtureServer() {
  const externalHits = [];
  const server = http.createServer((req, res) => {
    const urlPath = (req.url || "/").split("?")[0];
    let filePath = null;
    if (urlPath === "/common/meetinghtml/index.html" || urlPath === "/meeting.html") {
      filePath = path.join(fixturesDir, "meeting.html");
    } else if (urlPath === "/room1/" || urlPath === "/outer.html") {
      filePath = path.join(fixturesDir, "outer.html");
    } else if (urlPath === "/common/meetinghtml/slide-embed.html" || urlPath === "/slide-embed.html") {
      filePath = path.join(fixturesDir, "slide-embed.html");
    } else if (urlPath === "/favicon.ico" || urlPath === "/common/images/favicon.ico") {
      res.writeHead(204);
      res.end();
      return;
    } else {
      externalHits.push(req.url);
      res.writeHead(404);
      res.end("Not found");
      return;
    }
    res.writeHead(200, { "Content-Type": "text/html; charset=utf-8" });
    fs.createReadStream(filePath).pipe(res);
  });

  return new Promise((resolve) => {
    server.listen(0, "127.0.0.1", () => {
      const addr = server.address();
      resolve({ server, port: addr.port, externalHits });
    });
  });
}

async function execScript(client, script, args = []) {
  const res = await client.send("WebDriver:ExecuteAsyncScript", {
    script: `const __done = arguments[arguments.length - 1];
      Promise.resolve().then(async () => {
        ${script}
      }).then(v => __done({ ok: true, value: v })).catch(e => __done({ ok: false, error: String(e && e.stack || e) }));`,
    args,
  });
  const val = res?.value ?? res;
  if (!val?.ok) {
    throw new Error(`Script failed: ${val?.error || JSON.stringify(res)}`);
  }
  return val.value;
}

function assert(cond, msg) {
  if (!cond) throw new Error(`Assertion failed: ${msg}`);
}

async function waitFor(fn, label, timeoutMs = 8000) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    const res = await fn();
    if (res) return res;
    await new Promise((r) => setTimeout(r, 150));
  }
  throw new Error(`Timed out waiting for: ${label}`);
}

async function main() {
  if (!fs.existsSync(path.join(distDir, "manifest.json"))) {
    throw new Error("dist/manifest.json missing; run npm run build first.");
  }

  const { server, port: httpPort, externalHits } = await startFixtureServer();
  const marionettePort = await findAvailablePort();
  const profileDir = fs.mkdtempSync(path.join(os.tmpdir(), "aclg-ff-profile-"));

  // Allow unsigned temporary add-ons & marionette cleanly in isolated profile
  fs.writeFileSync(
    path.join(profileDir, "user.js"),
    [
      `user_pref("marionette.port", ${marionettePort});`,
      'user_pref("xpinstall.signatures.required", false);',
      'user_pref("extensions.autoDisableScopes", 0);',
      'user_pref("devtools.console.stdout.content", true);',
      'user_pref("gfx.webrender.all", true);',
    ].join("\n"),
    "utf8"
  );

  const ff = spawn(
    "firefox",
    [
      "--headless",
      "--marionette",
      "-no-remote",
      "-profile",
      profileDir,
      "about:blank",
    ],
    {
      env: { ...process.env, MOZ_HEADLESS: "1", MOZ_REMOTE_ALLOW_SYSTEM_ACCESS: "1" },
      stdio: ["ignore", "pipe", "pipe"],
    }
  );

  let ffStderr = "";
  ff.stderr.on("data", (d) => {
    ffStderr += d.toString("utf8");
  });

  const client = new MarionetteClient(marionettePort);

  try {
    await client.connect(20000);
    await client.send("WebDriver:NewSession", { capabilities: {} });

    // 1. Install unpacked extension from dist/
    const installRes = await client.send("Addon:Install", {
      path: distDir,
      temporary: true,
    });
    console.log("[firefox] Installed temporary addon:", installRes);

    // Resolve internal moz-extension UUID via chrome context
    await client.send("Marionette:SetContext", { value: "chrome" });
    const extBaseUrl = await execScript(
      client,
      `
      const { WebExtensionPolicy } = Cu.import("resource://gre/modules/ExtensionParent.sys.mjs", {}).ExtensionParent
        ? { WebExtensionPolicy: globalThis.WebExtensionPolicy }
        : { WebExtensionPolicy: globalThis.WebExtensionPolicy };
      const policy = WebExtensionPolicy.getByID("act-plus@adobe-connect.local");
      return policy ? policy.getURL("") : null;
      `
    ).catch(async () => {
      // Fallback via WebExtensionPolicy directly
      return await execScript(
        client,
        `const p = WebExtensionPolicy.getByID("act-plus@adobe-connect.local"); return p ? p.getURL("") : null;`
      );
    });
    await client.send("Marionette:SetContext", { value: "content" });
    console.log("[firefox] Extension base URL:", extBaseUrl);
    assert(extBaseUrl && extBaseUrl.startsWith("moz-extension://"), "Resolved moz-extension:// base URL");

    // 2. Visit Origin A (127.0.0.1) standalone meeting fixture -> verify activation & first-visit onboarding
    const originAUrl = `http://127.0.0.1:${httpPort}/common/meetinghtml/index.html`;
    await client.send("WebDriver:Navigate", { url: originAUrl });

    const activatedA = await waitFor(
      () =>
        execScript(
          client,
          `return document.documentElement.getAttribute("data-aclg-active") === "true" && !!document.getElementById("aclg-extension-shadow-host");`
        ),
      "Origin A activation & first-visit onboarding Shadow DOM modal"
    );
    assert(activatedA, "Origin A activated with onboarding modal");

    // Verify excluded themes are NOT in onboarding modal & Vazirmatn font loaded locally
    const onboardingCheck = await execScript(
      client,
      `
      const host = document.getElementById("aclg-extension-shadow-host");
      const shadow = host && host.shadowRoot;
      if (!shadow) return { ok: false, reason: "missing shadowRoot" };
      const text = shadow.textContent || "";
      const cards = shadow.querySelectorAll("[data-aclg-theme-card], button");
      const hasOceanDark = text.includes("Ocean Dark");
      const hasPlum = /\\bPlum\\b|Midnight/i.test(text);
      const fontsLoaded = await document.fonts.ready.then(() =>
        Array.from(document.fonts).map(f => ({ family: f.family, status: f.status }))
      );
      return { ok: true, hasOceanDark, hasPlum, cardCount: cards.length, fontsLoaded };
      `
    );
    console.log("[firefox] Onboarding check:", JSON.stringify(onboardingCheck));
    assert(onboardingCheck.hasOceanDark, "Onboarding shows ACT+ Ocean Dark theme");
    assert(!onboardingCheck.hasPlum, "Onboarding excludes Plum / Midnight");
    assert(
      onboardingCheck.fontsLoaded.some((f) => f.family.includes("Vazirmatn")),
      "Local Vazirmatn @font-face registered in Firefox"
    );

    // Select Ocean Dark & click Apply inside Shadow DOM
    const appliedTheme = await execScript(
      client,
      `
      const shadow = document.getElementById("aclg-extension-shadow-host").shadowRoot;
      const buttons = Array.from(shadow.querySelectorAll("button"));
      const oceanBtn = buttons.find(b => (b.textContent || "").includes("Ocean Dark"));
      if (!oceanBtn) throw new Error("Ocean Dark button not found");
      oceanBtn.click();
      await new Promise(r => setTimeout(r, 80));
      const applyBtn = Array.from(shadow.querySelectorAll("button")).find(b => /apply/i.test(b.textContent || ""));
      if (!applyBtn) throw new Error("Apply button not found");
      applyBtn.click();
      await new Promise(r => setTimeout(r, 250));
      return {
        theme: document.documentElement.getAttribute("data-aclg-theme"),
        mode: document.documentElement.getAttribute("data-aclg-mode"),
        modalGone: !document.getElementById("aclg-extension-shadow-host"),
        attendeesCollapsed: document.getElementById("connectPod2")?.getAttribute("data-aclg-attendees-collapsed"),
        chatExpanded: document.getElementById("connectPod1")?.getAttribute("data-aclg-chat-expanded"),
        hasAttendeesBtn: !!document.querySelector(".aclg-attendees-toggle-btn")
      };
      `
    );
    console.log("[firefox] Applied Ocean Dark on Origin A:", appliedTheme);
    assert(appliedTheme.theme === "ocean-dark", "Theme updated to ocean-dark");
    assert(appliedTheme.mode === "dark", "Mode updated to dark");
    assert(appliedTheme.modalGone, "Onboarding modal dismissed after confirm");
    assert(appliedTheme.attendeesCollapsed === "true", "Attendees pod collapsed by default");
    assert(appliedTheme.chatExpanded === "true", "Chat pod expands to full column by default");
    assert(appliedTheme.hasAttendeesBtn, "Clickable Attendees button mounted in toolbar");

    // 3. Reload Origin A -> onboarding modal MUST NOT reappear, theme MUST persist
    await client.send("WebDriver:Navigate", { url: originAUrl });
    await waitFor(
      () =>
        execScript(
          client,
          `return document.documentElement.getAttribute("data-aclg-active") === "true";`
        ),
      "Origin A reload activation"
    );
    await new Promise((r) => setTimeout(r, 400));
    const reloadCheck = await execScript(
      client,
      `
      const chatInput = document.getElementById("chatTypingArea");
      const chatCompose = document.querySelector('[class*="chatComposeArea--"]');
      const chatTabBar = document.getElementById("chatTabBar");
      const chatTabSelected = chatTabBar.querySelector('[aria-selected="true"]');
      const typingContainer = document.getElementById("chatWhoIsTypingAreaContainer");
      const bottomBar = document.querySelector('[class*="contentPodBottomBar--"]');
      const pageControls = document.querySelector('[class*="pageControls--"]');
      const actLogoWrap = document.querySelector(".aclg-room-logo");
      const actLogo = actLogoWrap && actLogoWrap.querySelector("svg");
      const leftMenuBtn = document.querySelector('[aria-label="Meeting Menu"]');
      const chatPod = document.getElementById("chatPod");
      const actionBar = document.querySelector('[class*="actionBar--"]');
      const micBtn = document.getElementById("micButton");
      const fsBtn = document.getElementById("toggle-fullscreen");
      fsBtn.setAttribute("aria-pressed", "true");
      await new Promise(r => setTimeout(r, 80));
      const fsIconOn = fsBtn.getAttribute("data-aclg-icon");
      fsBtn.setAttribute("aria-pressed", "false");
      await new Promise(r => setTimeout(r, 80));
      const fsIconOff = fsBtn.getAttribute("data-aclg-icon");
      const inputRect = chatInput.getBoundingClientRect();
      const typingRect = typingContainer.getBoundingClientRect();
      const composeRect = chatCompose.getBoundingClientRect();
      const tabBarRect = chatTabBar.getBoundingClientRect();
      const tabRect = chatTabSelected.getBoundingClientRect();
      const logoRect = actLogoWrap.getBoundingClientRect();
      const menuBtnRect = leftMenuBtn.getBoundingClientRect();
      const attendeeSpan1 = document.getElementById("attendeeItemUserNameSpan-1");
      const attendeeSpan1Border = getComputedStyle(attendeeSpan1).borderBottomStyle;
      const attendeesBtn = document.querySelector(".aclg-attendees-toggle-btn");
      const attendeesBtnIconOnly = !!attendeesBtn.querySelector("svg") && attendeesBtn.textContent.trim() === "";
      // Even if Adobe Connect bumped chatPod's inline z-index, attendees popover MUST render on top of chat
      chatPod.closest('[id^="connectPod"]').style.zIndex = "500";
      attendeesBtn.click();
      await new Promise(r => setTimeout(r, 60));
      const attPod = document.getElementById("connectPod2");
      const attPopoverOpen = attPod.getAttribute("data-aclg-attendees-popover");
      const attRect = attendeeSpan1.getBoundingClientRect();
      const attHit = document.elementFromPoint(attRect.left + 8, attRect.top + 6);
      const attendeesOnTopOfChat = attPod.contains(attHit);
      const lastAttRowBg = getComputedStyle(document.querySelector(".attendeeItemContainer2TopBottomBorder--test1")).backgroundColor;
      const attRowRect = document.getElementById("attendeeItemDiv-2").getBoundingClientRect();
      // Check popover menu has single outer border (no nested menu border) & sits above drawer
      const pop = document.getElementById("actionsPopover");
      pop.hidden = false;
      const popMenu = pop.querySelector('[role="menu"]');
      const popBorderTop = getComputedStyle(pop).borderTopWidth;
      const popMenuBorderTop = getComputedStyle(popMenu).borderTopWidth;
      const popMenuBg = getComputedStyle(popMenu).backgroundColor;
      const popZ = Number.parseInt(getComputedStyle(pop).zIndex, 10) || 0;
      pop.hidden = true;
      // Verify feedback modal renders ABOVE .podsNormalTransparent and stays clickable
      const stageRoot = document.querySelector(".stageRoot");
      stageRoot.classList.add("podsNormal--test1", "podsNormalTransparent");
      const fbDialog = document.createElement("div");
      fbDialog.className = "spectrum-Dialog feedbackModal";
      fbDialog.setAttribute("role", "dialog");
      fbDialog.style.cssText = "position: fixed; top: 120px; left: 200px; width: 260px; height: 140px;";
      const fbClose = document.createElement("button");
      fbClose.id = "fbCloseTestBtn";
      fbClose.textContent = "Close Feedback";
      fbDialog.appendChild(fbClose);
      document.body.appendChild(fbDialog);
      const fbRect = fbClose.getBoundingClientRect();
      const topHit = document.elementFromPoint(fbRect.left + 10, fbRect.top + 10);
      const feedbackClickable = topHit === fbClose || fbClose.contains(topHit);
      fbDialog.remove();
      stageRoot.classList.remove("podsNormal--test1", "podsNormalTransparent");
      attendeesBtn.click();
      const stickBtn = document.querySelector(".aclg-chat-stick-btn");
      const podRect = chatPod.getBoundingClientRect();
      const micRect = micBtn.getBoundingClientRect();
      const inputCenterY = inputRect.top + inputRect.height / 2;
      const composeCenterY = composeRect.top + composeRect.height / 2;
      return {
        theme: document.documentElement.getAttribute("data-aclg-theme"),
        modalPresent: !!document.getElementById("aclg-extension-shadow-host"),
        rtlMsgs: document.querySelectorAll('[data-aclg-rtl="true"]').length,
        rtlDirection: getComputedStyle(document.querySelector('[data-aclg-rtl="true"]')).direction,
        lucideIcons: document.querySelectorAll('[data-aclg-icon]').length,
        boardMode: document.documentElement.getAttribute("data-aclg-board-mode"),
        containerBg: getComputedStyle(document.getElementById("container")).backgroundColor,
        actionBarMarginTop: getComputedStyle(actionBar).marginTop,
        inputFitsInPod: inputRect.bottom <= podRect.bottom + 2 && inputRect.bottom <= window.innerHeight,
        inputCenteredInCompose: Math.abs(inputCenterY - composeCenterY) <= 4,
        typingContainerBg: getComputedStyle(typingContainer).backgroundColor,
        typingAboveCompose: typingRect.bottom <= composeRect.top + 1,
        attPopoverOpen,
        attendeesBtnIconOnly,
        attendeesOnTopOfChat,
        lastAttRowBg,
        attRowHeightOk: attRowRect.height >= 24 && attRowRect.height <= 36,
        popoverSingleBorder: popBorderTop !== "0px" && popMenuBorderTop === "0px" && popMenuBg === "rgba(0, 0, 0, 0)" && popZ > 9500,
        feedbackClickable,
        bottomBarBg: getComputedStyle(bottomBar).backgroundColor,
        pageControlsBg: getComputedStyle(pageControls).backgroundColor,
        tabInsideBar: tabRect.top >= tabBarRect.top - 1 && tabRect.bottom <= tabBarRect.bottom + 1 && tabRect.left >= tabBarRect.left - 1 && tabRect.right <= tabBarRect.right + 1,
        tabColor: getComputedStyle(chatTabSelected).color,
        hasActLogo: !!actLogo && actLogo.querySelectorAll("path").length > 10,
        logoPushesButtons: logoRect.width >= 90 && logoRect.right <= menuBtnRect.left + 0.5,
        attendeeSpan1Border,
        hasStickBtn: !!stickBtn,
        micRatioOk: micRect.width >= 32 && micRect.height >= 28 && micRect.width >= micRect.height * 0.85,
        fsIconOn,
        fsIconOff
      };`
    );
    console.log("[firefox] Reload Origin A check:", reloadCheck);
    assert(reloadCheck.theme === "ocean-dark", "Persisted ocean-dark across reload");
    assert(!reloadCheck.modalPresent, "Onboarding does not reappear on same origin");
    assert(reloadCheck.rtlMsgs > 0 && reloadCheck.rtlDirection === "rtl", "Persian/Arabic RTL messages aligned rtl");
    assert(reloadCheck.lucideIcons > 0, "Lucide CSS-mask icons rendered");
    assert(reloadCheck.actionBarMarginTop === "0px", "Action bar adds zero vertical margin pushdown");
    assert(reloadCheck.inputFitsInPod, "Chat typing area stays completely inside pod and viewport");
    assert(reloadCheck.inputCenteredInCompose, "chatTypingArea centered vertically inside chatComposeArea");
    assert(reloadCheck.typingContainerBg === "rgba(0, 0, 0, 0)", "chatWhoIsTypingAreaContainer is transparent");
    assert(reloadCheck.typingAboveCompose, "chatWhoIsTypingAreaContainer sits strictly above chatComposeArea");
    assert(reloadCheck.attPopoverOpen === "true", "Clicking Attendees button opens floating Attendees drawer");
    assert(reloadCheck.attendeesBtnIconOnly, "Attendees button uses icon logo only without text");
    assert(reloadCheck.attendeesOnTopOfChat, "Attendees drawer sits visually & interactively on top of Chat");
    assert(reloadCheck.lastAttRowBg === "rgba(0, 0, 0, 0)", "Last attendee row is transparent (no white background)");
    assert(reloadCheck.attRowHeightOk, "Attendee row keeps compact 31px ReactVirtualized height (never stretches to 100%)");
    assert(reloadCheck.popoverSingleBorder, "Spectrum popover menu renders single outer border above attendees drawer");
    assert(reloadCheck.feedbackClickable, "Feedback dialog renders above podsNormalTransparent and stays clickable");
    assert(reloadCheck.bottomBarBg === "rgba(0, 0, 0, 0)", "contentPodBottomBar is transparent");
    assert(reloadCheck.pageControlsBg !== "rgba(0, 0, 0, 0)", "pageControls pill keeps themed translucent background");
    assert(reloadCheck.tabInsideBar && reloadCheck.tabColor !== "rgba(0, 0, 0, 0)", "chatTabBar tabs contained and readable");
    assert(reloadCheck.hasActLogo, "roomLogoImage replaced with ACT+ SVG logo");
    assert(reloadCheck.logoPushesButtons, "ACT+ logo takes full width and pushes buttons right without overlap");
    assert(reloadCheck.attendeeSpan1Border === "none", "attendeeItemUserNameSpan-1 has no bottom border");
    assert(reloadCheck.hasStickBtn, "Chat stick-to-bottom button mounted");
    assert(reloadCheck.micRatioOk, "Mic button has balanced non-skinny proportions");
    assert(reloadCheck.fsIconOn === "minimize-2" && reloadCheck.fsIconOff === "maximize-2", "Fullscreen icon toggles enter -> exit cleanly");

    // Verify slide subframe was SKIPPED (never themed)
    const slideFrameUntouched = await execScript(
      client,
      `
      const iframe = document.querySelector("iframe");
      if (!iframe || !iframe.contentDocument) return null;
      return iframe.contentDocument.documentElement.getAttribute("data-aclg-active");
      `
    );
    assert(slideFrameUntouched === null, "Slide sub-iframe skipped cleanly");

    // Verify interactive chat submission & sticky auto-scroll-to-bottom in real Firefox
    const chatSendCheck = await execScript(
      client,
      `
      const scrollBox = document.getElementById("chatContentAreaContainer");
      const content = document.getElementById("chatContentArea");
      // Fill chat with extra messages so chatContentAreaContainer genuinely overflows
      for (let i = 0; i < 12; i++) {
        const d = document.createElement("div");
        d.className = "chatIndividualMessage--test1";
        d.innerHTML = '<div class="chatIndividualMessageContentWrapperDiv--test1"><div class="chatIndividualMessageContent--test1">Filler message #' + i + ' for overflow test</div></div>';
        content.appendChild(d);
      }
      await new Promise(r => setTimeout(r, 80));
      scrollBox.scrollTop = 0;
      const stickBtn = document.querySelector(".aclg-chat-stick-btn");
      stickBtn.click();
      await new Promise(r => setTimeout(r, 120));
      const stuckAttr = stickBtn.getAttribute("data-aclg-stick");
      const atEndAfterClick = Math.abs(scrollBox.scrollHeight - scrollBox.scrollTop - scrollBox.clientHeight) <= 2;

      const before = document.querySelectorAll('[class*="chatIndividualMessage--"]').length;
      const input = document.getElementById("chatTypingArea");
      const sendBtn = document.getElementById("sendButton");
      input.value = "سلام از فایرفاکس!";
      sendBtn.click();
      await new Promise(r => setTimeout(r, 250));
      const after = document.querySelectorAll('[class*="chatIndividualMessage--"]').length;
      const stillAtEndAfterNewMsg = Math.abs(scrollBox.scrollHeight - scrollBox.scrollTop - scrollBox.clientHeight) <= 2;
      return { before, after, stuckAttr, atEndAfterClick, stillAtEndAfterNewMsg };
      `
    );
    console.log("[firefox] Interactive chat send check:", chatSendCheck);
    assert(chatSendCheck.after === chatSendCheck.before + 1, "Chat submission preserved");
    assert(chatSendCheck.stuckAttr === "true" && chatSendCheck.atEndAfterClick, "Sticky button scrolls to end of chat");
    assert(chatSendCheck.stillAtEndAfterNewMsg, "Sticky mode automatically scrolls to newly added last message");

    // 4. Verify outer launcher frame + inner meeting iframe (/room1/) on Origin A
    const outerUrl = `http://127.0.0.1:${httpPort}/room1/`;
    await client.send("WebDriver:Navigate", { url: outerUrl });
    const outerCheck = await waitFor(
      () =>
        execScript(
          client,
          `
          const outerActive = document.documentElement.getAttribute("data-aclg-active") === "true";
          const frame = document.getElementById("html-meeting-frame");
          const innerDoc = frame && frame.contentDocument;
          const innerActive = innerDoc && innerDoc.documentElement.getAttribute("data-aclg-active") === "true";
          if (!outerActive || !innerActive) return null;
          return {
            outerTheme: document.documentElement.getAttribute("data-aclg-theme"),
            innerTheme: innerDoc.documentElement.getAttribute("data-aclg-theme"),
            outerModal: !!document.getElementById("aclg-extension-shadow-host"),
            innerModal: !!innerDoc.getElementById("aclg-extension-shadow-host"),
          };
          `
        ),
      "Outer launcher + inner meeting iframe sync"
    );
    console.log("[firefox] Outer + inner iframe check:", outerCheck);
    assert(outerCheck.outerTheme === "ocean-dark" && outerCheck.innerTheme === "ocean-dark", "Both outer launcher and meeting iframe use ocean-dark");
    assert(!outerCheck.outerModal && !outerCheck.innerModal, "No duplicate onboarding modal on already-onboarded origin");

    // 5. Visit Origin B (localhost) -> onboarding MUST appear for new origin!
    const originBUrl = `http://localhost:${httpPort}/common/meetinghtml/index.html`;
    await client.send("WebDriver:Navigate", { url: originBUrl });
    const originBModal = await waitFor(
      () =>
        execScript(
          client,
          `return !!document.getElementById("aclg-extension-shadow-host");`
        ),
      "Origin B first-visit onboarding modal"
    );
    assert(originBModal, "Origin B shows onboarding modal independently");

    // 6. Verify Extension Popup & Options pages render in Firefox + live whiteboard & disable/restore via storage
    await client.send("WebDriver:Navigate", { url: `${extBaseUrl}popup/index.html` });
    const popupCheck = await waitFor(
      () =>
        execScript(
          client,
          `const r = document.getElementById("root");
           return r && r.textContent && r.textContent.includes("ACT+") ? {
             len: r.textContent.length,
             hasPlum: /\\bPlum\\b|Midnight/i.test(r.textContent)
           } : null;`
        ),
      "Popup UI mount in Firefox"
    );
    console.log("[firefox] Popup check:", popupCheck);
    assert(!popupCheck.hasPlum, "Popup excludes Plum/Midnight");

    await client.send("WebDriver:Navigate", { url: `${extBaseUrl}options/index.html` });
    const optionsCheck = await waitFor(
      () =>
        execScript(
          client,
          `const r = document.getElementById("root");
           return r && r.textContent && r.textContent.includes("Appearance") && r.textContent.includes("Whiteboard") ? {
             hasGeneral: r.textContent.includes("General"),
             hasAdvanced: r.textContent.includes("Advanced"),
             hasPlum: /\\bPlum\\b|Midnight/i.test(r.textContent)
           } : null;`
        ),
      "Options UI mount in Firefox"
    );
    console.log("[firefox] Options check:", optionsCheck);
    assert(optionsCheck.hasGeneral && optionsCheck.hasAdvanced, "Options has all 4 sections");
    assert(!optionsCheck.hasPlum, "Options excludes Plum/Midnight");

    // 7. Test Whiteboard modes (inverted, original) and Restore Original Adobe Connect from Options
    await execScript(
      client,
      `
      const navButtons = Array.from(document.querySelectorAll("button"));
      const wbTab = navButtons.find(b => b.textContent && b.textContent.trim().startsWith("Whiteboard"));
      if (!wbTab) throw new Error("Whiteboard sidebar tab not found in Options");
      wbTab.click();
      await new Promise(r => setTimeout(r, 80));
      const invBtn = Array.from(document.querySelectorAll("button")).find(b => b.textContent && b.textContent.includes("Inverted"));
      if (!invBtn) throw new Error("Inverted board button not found in Options");
      invBtn.click();
      await new Promise(r => setTimeout(r, 150));
      `
    );
    await client.send("WebDriver:Navigate", { url: originAUrl });
    const invCheck = await waitFor(
      () =>
        execScript(
          client,
          `const wb = document.querySelector('[class*="whiteboardWrapper--"]');
           return wb && wb.getAttribute("data-aclg-board-mode") === "inverted"
             ? { attr: wb.getAttribute("data-aclg-board-mode"), filter: getComputedStyle(wb).filter }
             : null;`
        ),
      "Whiteboard inverted mode in Firefox"
    );
    console.log("[firefox] Whiteboard inverted check:", invCheck);
    assert(invCheck.filter && invCheck.filter.includes("invert"), "Whiteboard inverted filter active in Firefox");

    // Toggle Restore Original via Options General tab and verify Origin A restores cleanly
    await client.send("WebDriver:Navigate", { url: `${extBaseUrl}options/index.html` });
    await waitFor(
      () =>
        execScript(
          client,
          `const genTab = Array.from(document.querySelectorAll("button")).find(b => b.textContent && b.textContent.trim().startsWith("General"));
           if (!genTab) return false;
           genTab.click();
           return true;`
        ),
      "Open General tab in Options"
    );
    await waitFor(
      () =>
        execScript(
          client,
          `const btn = Array.from(document.querySelectorAll("button")).find(b => /Restore Original/i.test(b.textContent || ""));
           if (!btn) return false;
           btn.click();
           return true;`
        ),
      "Click Restore Original in Options"
    );
    await new Promise((r) => setTimeout(r, 150));
    await client.send("WebDriver:Navigate", { url: originAUrl });
    await new Promise((r) => setTimeout(r, 300));
    const restoredCheck = await execScript(
      client,
      `return {
        active: document.documentElement.getAttribute("data-aclg-active"),
        aclgIcons: document.querySelectorAll("[data-aclg-icon]").length,
        hasAttendeesBtn: !!document.querySelector(".aclg-attendees-toggle-btn"),
        hasSpectrumLight: document.getElementById("container")?.classList.contains("spectrum--light")
      };`
    );
    console.log("[firefox] Restored original check:", restoredCheck);
    assert(restoredCheck.active === null, "Extension disabled cleanly");
    assert(restoredCheck.aclgIcons === 0, "All injected icons removed");
    assert(!restoredCheck.hasAttendeesBtn, "Attendees toggle button removed on disable");
    assert(restoredCheck.hasSpectrumLight === true, "Original Spectrum light class restored");

    assert(externalHits.length === 0, `Unexpected external hits on fixture server: ${externalHits}`);
    console.log("[firefox] ALL REAL FIREFOX VERIFICATION CHECKS PASSED!");
  } finally {
    await client.close();
    ff.kill("SIGTERM");
    server.close();
    fs.rmSync(profileDir, { recursive: true, force: true });
    if (ffStderr && process.env.DEBUG_FF) {
      console.error(ffStderr);
    }
  }
}

main().catch((err) => {
  console.error("[firefox] Verification failed:", err);
  process.exit(1);
});
