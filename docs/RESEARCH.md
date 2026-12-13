# Phase 1 Research Report: Adobe Connect iOS 26 Liquid Glass Firefox Extension

> **Scope & Evidence Discipline:** Every finding below is grounded in direct inspection of `/home/genie/github/ghaat`, direct inspection of the three candidate Liquid Glass repositories cloned locally, and verified public technical documentation/DOM captures of Adobe Connect HTML5. Where Adobe Connect's closed-source minified DOM varies across versions (11.x vs 12.11+ Spectrum 2), verified selectors are explicitly separated from version-dependent patterns.

---

## 1. Ghaat Design System & Theme Audit

Source repository inspected (read-only): `/home/genie/github/ghaat` (`v2.0.0`, Next.js `16.4.6`, React `19.3.1`, Tailwind CSS `4.3.3`, `lucide-react@^1.61.0`).

### 1.1 Theme Registry & Exclusions

In `/home/genie/github/ghaat/src/lib/themes.ts` (`L1–19`), Ghaat defines 17 registry entries (`16` concrete themes + `auto`), plus 1 unlisted runtime easter-egg theme (`blood-noir` in `src/app/globals.css` `L634–670`).

Per project requirements, **Plum**, **Light Plum**, and **Midnight** must be excluded:
- Excluded: `plum` ("Plum", light), `plum-dark` ("Plum Dark", dark), `midnight` ("Midnight", dark).
- Unlisted runtime-only easter-egg `blood-noir` is also omitted from the user-facing registry.

**Included Themes (13 concrete themes + `auto` meta-theme, 6 light/dark families):**

| ID | Display Name | Mode | Accent Swatch | Family |
|---|---|---|---|---|
| `auto` | Auto (Time of Day) | `auto` (06:00–18:00 light, 18:00–06:00 dark) | `#71717a` | — |
| `purple-dark` | Purple Black *(Default)* | `dark` | `#a855f7` | `purple` |
| `purple` | Purple | `light` | `#8b5cf6` | `purple` |
| `purple-glitch` | Purple Glitch | `dark` | `#a855f7` | `purple` |
| `boring-dark` | Boring Dark | `dark` | `#27272a` | `boring` |
| `boring-light` | Boring Light | `light` | `#e4e4e7` | `boring` |
| `ember` | Ember | `light` | `#c85e43` | `ember` |
| `ember-dark` | Ember Dark | `dark` | `#fb923c` | `ember` |
| `ocean` | Ocean | `light` | `#387f9e` | `ocean` |
| `ocean-dark` | Ocean Dark | `dark` | `#38bdf8` | `ocean` |
| `grove` | Grove | `light` | `#4e805e` | `grove` |
| `grove-dark` | Grove Dark | `dark` | `#4ade80` | `grove` |
| `citrus` | Citrus | `light` | `#a87920` | `citrus` |
| `citrus-dark` | Citrus Dark | `dark` | `#facc15` | `citrus` |

### 1.2 Design Tokens & Contrast Architecture

From `src/app/globals.css` (`L11–670`) and `src/app/design-system/design-system.css` (`L1–342`):

- **Core Surface & Ink Tokens:**
  - `--canvas`, `--paper`, `--paper-raised`, `--soft`
  - `--ink`, `--muted`, `--line`
  - `--accent`, `--accent-strong`, `--accent-soft`
  - `--positive`, `--negative`, `--tick-seen`
  - `--shadow`, `--glass-bg`, `--glass-border`
- **Accessible Contrast Tokens (`design-system.css`):**
  - `--on-accent`, `--on-accent-strong`, `--on-positive`, `--on-negative` (`#09090b` for dark themes, `#ffffff` for light themes)
  - Light-mode WCAG AA+ tightened `--accent` / `--accent-strong` overrides for text and controls.
- **Chat Bubble Tokens:**
  - `--msg-accent-bg`, `--msg-accent-fg`, `--msg-accent-fg-muted`, `--msg-accent-ink`, `--msg-muted`
  - `--msg-danger-bg`, `--msg-danger-border`, `--msg-danger-ink`, `--msg-danger-solid`, `--msg-danger-solid-fg`
  - Crucial detail: bright dark-mode accents like `citrus-dark` (`#facc15`), `ocean-dark` (`#38bdf8`), `grove-dark` (`#4ade80`), and `ember-dark` (`#fb923c`) pair `--msg-accent-bg` with dark ink (`--msg-accent-fg`) to maintain high legibility.
- **Ambient Background & Glass Surfaces:**
  - `radial-gradient(ellipse at 12% -18%, color-mix(in srgb, var(--accent) 9%, transparent), transparent 42rem), var(--canvas)`
  - `.panel` / `.glass-card`: `backdrop-filter: blur(24px)`, `1px solid var(--glass-border)`.
- **Special Styling (`purple-glitch`):**
  - Chromatic aberration text shadow (`2px 0 0 rgba(255, 0, 128, 0.85), -2px 0 0 rgba(0, 255, 255, 0.85)`) + subtle scanline texture (`repeating-linear-gradient`), disabled under reduced motion.

### 1.3 Typography, RTL/BiDi & Icons

- **Local Vazirmatn Assets (`public/fonts/`):**
  - `Dxxo8j6PP2D_kU2muijlGMWWMmk.woff2` (46 KB, `arabic` unicode-range, variable weight 400–800)
  - `Dxxo8j6PP2D_kU2muijlE8WWMmk.woff2` (22 KB, `latin-ext` unicode-range)
  - `Dxxo8j6PP2D_kU2muijlHcWW.woff2` (35 KB, `latin` unicode-range)
  - Ghaat binds `:lang(fa), [lang="fa"], [dir="rtl"]` to `Vazirmatn` and uses `unicode-bidi: plaintext; text-align: start;` for mixed Persian/Arabic + English text.
- **Icons:** `lucide-react` (`^1.61.0`) for all UI icons (`2px` stroke, clean geometric paths), plus custom minimal SVG checkmarks for chat receipts.
- **Chat Bubbles (`src/components/messenger.tsx` & `globals.css`):**
  - Rounded bubbles (`16px` radius with `4px` inner tail corner), self-aligned vs incoming separation, subtle `1px` border on incoming bubbles, high-contrast accent fill on outgoing bubbles.

---

## 2. Adobe Connect HTML5 Platform & DOM Architecture

Evidence sources: `AdobeDocs/adobe-connect-sdk`, `helpx.adobe.com`, `developer.mozilla.org`, `Mr-Azizi/adobe-connect-dark` (captured Connect 11.2 DOM fragments & 280 native stylesheets), `aerfanr/connect-dark`, `charles-marceau/ulaval-adobe-connect-html5`, `makifdb/adobeconnect-linux`, and `Charles92011/My-Way-Cool-Pod`.

### 2.1 URL Patterns & Frame Detection Signals

**Verified:**
- **Hostnames:** Both cloud (`https://<account>.adobeconnect.com/...`) and arbitrary self-hosted institutional/enterprise domains (e.g. `classevirtuelle.ulaval.ca`, university LMS portals). Extension permissions cannot be restricted to `*.adobeconnect.com`.
- **Paths & Query Parameters:**
  - `/<room-slug>/` or `/meet/<room-slug>/`: outer meeting launcher shell.
  - `/common/meetinghtml/index.html`: inner HTML5 meeting application loaded inside an iframe (`iframe#html-meeting-frame[name="html-meeting-view-frame"]`).
  - `/system/login`: authentication portal.
  - `/system/get-player?urlPath=/<room>/`: legacy player redirector.
  - `/common/help/en/support/meeting_test.htm`: diagnostic test page.
  - `?html-view=true` / `?launcher=false`: forces HTML5 browser mode.
  - Connect Central portal pages: `#gnWrapper`, `#globalnav`, `#banner`, `#pageContent`, `#pageFooter`.

### 2.2 Rendering Technologies

**Verified:**
- **Meeting Client:** React.js + Adobe React Spectrum / Spectrum CSS (`.spectrum`, `.spectrum--light`, `.spectrum--darkest`, `.react-spectrum-provider`, `.spectrum-ActionButton`, `.spectrum-Popover`, `.spectrum-Menu`, `.spectrum-Dialog`, `.spectrum-Toast`).
- **Webpack CSS Modules:** Most component classes follow `<semanticPrefix>--<hash>` (e.g., `pod--2_NUXHfquySRNw_Ppy6ICI`). Because hashes rotate across Adobe Connect releases and servers, **selectors must match prefixes** (`[class^="pod--"], [class*=" pod--"]`) combined with stable IDs and ARIA roles.
- **Virtualization:** `react-virtualized` (`.ReactVirtualized__Grid`) in Attendees list.
- **Rich Text:** Draft.js (`.DraftEditor-root`, `.public-DraftEditor-content`) in Notes pod and Whiteboard text annotations.
- **Graphics & Media:** `<video>`/`<audio>` (WebRTC / LiveKit in Connect 12+), `<canvas>` (PDF rendering, screen share, whiteboard drawing backing layer), `<svg>` (UI icons + whiteboard vector shapes), and nested `<iframe>` (PPTX/Captivate slides, custom pods).
- **Outer Launcher & Recording Shell:** Adobe Coral UI (`.coral--light`, `.coral3-*`) + jQuery.

### 2.3 Interface Areas & Pod DOM Structure (Verified 11.2 + Documented 12.x Evolution)

1. **Top Action Bar & Layout Sidebar:**
   - `.actionBar--*` (`role="toolbar"`) with `.leftPane--*`, `.centrePane--*`, `.rightPane--*`.
   - Mic/Camera/Share/Status controls inside `.centrePaneMeetingDropDown--*`, `.centrePaneAudioDropDownBtn--*`, `.centrePaneMeetingDropDownButton--*`, `.centrePaneMeetingDropDownButtonUserStatus--*`.
   - Layout switcher sidebar: `.layoutBar--*`, `.layoutName--*`, `.layoutNameCurrent--*`, `.podOutline--*`.
2. **Pod Chrome:**
   - `[id^="connectPod"]` / `.pod--*` (positioned with inline `%` coordinates and `z-index`; auto-hide `.fullContent--*` + `.hover--*`).
   - `.podPrimaryBar--*` (header with `h2.podTitle--*`, `.podControls--*`, `#toggle-fullscreen`, `.btnMore--*`) + `.podContent--*`.
3. **Chat Pod:**
   - `#chatPod` (`.chatPod--*`): `#chatTabBar` (`.chatTabBar--*`, `#ChatTabList`, `.chatTab--*`, `.chatNewMessageNotification--*`), `#chatContentAreaContainer` -> `#chatContentArea` (`.chatContentArea--*`), messages `.chatIndividualMessage--*` -> `.chatIndividualMessageContentWrapperDiv--*` (often carries inline pastel `background-color` for Adobe chat colors) -> `.chatMessageSender--*`, `.chatMessageTime--*`, `.chatIndividualMessageContent--*`.
   - Composer: `.chatWhoIsTypingArea--*`, `.chatComposeArea--*`, `textarea.typingArea--*` (`#chatTypingArea`), `button#sendButton.sendButton--*`.
4. **Attendees / Participants Pod:**
   - `#attendeePodContainerDiv` (`.attendee---*`), `#attendeeVirtualGrid` (`.ReactVirtualized__Grid`), role headers `.customAccordionHeader--*`, rows `.attendeeItemContainer1--*` / `.attendeeItemContainer2--*` / `.attendeeItem--*`, `.attendeeUserName--*`, status icons (`.UsRaiseHandAttendeePod18Cls-*`, `.UsAgreeAttendeePod18Cls-*`, `.UsStepAwayAttendeePod18Cls-*`), breakout rooms (`.breakoutListButton--*`, `.breakoutRoomNameText--*`).
5. **Share Pod (Protected Content Stage):**
   - `.shareContent--*`: PDF (`#pdf-viewer`, `canvas.canvasSingleHTMLPDF`), PPTX/Captivate (`.pptLoaderScreen--* iframe`, `.cptLoaderScreen--* iframe`), Screen Share (`.screenShareLoader--*`, `video.videoElement--*` / `canvas.screenCanvas--*`), Media (`.streamPlayerLoaderScreen--*`).
   - **Safety Rule:** Never recolor, blur, or invert shared presentations, videos, or screen shares inside `.shareContent--*`.
6. **Whiteboard (Hybrid SVG + Canvas + Draft.js):**
   - Standalone (`.whiteboardWrapper--*`) and live transparent overlay (`.whiteboardOverlay--*`, `.isLive--*`).
   - `.wbShapesWrapper--*` -> `svg.wbShapesContainer--*` -> `.wbShapeWrapper--*`.
   - Backing/drawing `<canvas>` inside `.wbEnable--*` / `.isLive--*`.
   - Selection/handles: `.wbSelectionComponent--*`, `.wbDragHandleComponent--*`, `.wbResizer--*`.
   - Text tool: `.wbTextEditor--* .DraftEditor-root`.
   - Palette: `#pencilIconsvg`, `.WhiteBoardPenSelectedCls-1`, `.colorPicker--*`, `.colorPickerButton--*`.
7. **Other Pods:**
   - **Notes:** `.texteditor-container`, `.texteditor-toolbar-container`, `.editor-main`, `.note-editor-root.DraftEditor-root`.
   - **Q&A:** `.qna--*`, `.qnaListItem--*`, `.questionBox--*`, `.questionAnswered--*`, `.qnaComposeArea--*`.
   - **Polls:** `.pollPod--*`, `.pollToolbarHostDiv--*`, `.pollPodContentDiv--*`, `.choiceOptionProgressBar--*`.
   - **Files / Web Links (11–12.10) & Resources / Survey (12.11+):** `.filesListClass--*`, `.fileListItemBox--*`, `.urlListClass--*`, `.urlListItemBox--*` *(12.11+ Spectrum 2 Resources/Survey exact hash prefixes are version-dependent; handle generically via `.pod--*` + Spectrum controls)*.
8. **Waiting Room, Curtain, Dialogs, Popovers, Toasts:**
   - `.connectCurtain--*` -> `.connectingScreen--*`, `.waitingScreen--*`, `#reconnect-loader`.
   - `.spectrum-Underlay` + `.spectrum-Dialog` (`#confirmationDialog`, `#shortcutDialog`, etc.).
   - `.spectrum-Popover`, `.spectrum-Menu`, `.connectDropDownDiv--*`.
   - `.react-spectrum-ToastContainer`, `.notifierContainer--*`, `.spectrum-Toast`.

### 2.4 Iframe & Canvas Limitations in Firefox

- **Launcher Iframe:** Outer `/<room>/` hosts `/common/meetinghtml/index.html` in a same-origin iframe. Content scripts **must** use `all_frames: true` and `match_about_blank: true` (plus `match_origin_as_fallback: true` on Firefox 128+).
- **Content Sub-Iframes:** PPTX/Captivate slides run in sub-iframes inside `.pptLoaderScreen--*` / `.cptLoaderScreen--*`. The content script **must classify frame role** and abort styling inside slide/media subframes and cross-origin custom pods.
- **Whiteboard Canvas:** Canvas pixel buffers cannot be selectively recolored via CSS selectors without either CSS `filter` on the board container or non-destructive visual overlays. Crucially, modifying canvas pixel data directly risks breaking drawing/erasing/export or tainting; visual CSS filters + SVG/DOM variable styling keep drawing coordinates, hit-testing, and sync 100% untouched.

---

## 3. Liquid Glass Library Evaluation

All three candidate repositories were cloned locally and audited at source level:

1. **`9und30/glassy-liquid` (v0.1.0, MIT)** — npm package `glassy-liquid@0.1.0`
2. **`ObaidQatan/liquid-glass-component-library` (v0.1.0, MIT)** — private Vite showcase app
3. **`more-nico/nico-glass-kit` (v0.4.0, MIT)** — React component library

### 3.1 Comparison Matrix

| Criterion | `glassy-liquid` | `liquid-glass-component-library` | `nico-glass-kit` |
|---|---|---|---|
| **iOS 26 Fidelity** | **Highest**: `regular` / `clear` optical presets, 9-slice directional specular rim + inner glow + dark edge shade + gel press | Moderate: mostly standard glassmorphism; experimental liquid mode stretches `256x256` map | High on Chromium (3-pass dispersion + edge glint); CSS frost fallback on Firefox |
| **Refraction & Distortion** | Snell-Descartes 9-slice SVG (`backdrop`, Chromium), **WebGL1 SDF shader (`scene-gl`)**, DOM `filter` (`scene-dom`) | Single `256x256` `objectBoundingBox` SVG `feDisplacementMap` | Full-box SDF SVG `feDisplacementMap` (Chromium only) |
| **Firefox Compatibility** | **Best**: avoids broken `backdrop-filter: url()`; renders calibrated CSS blur + **9-slice PNG specular rim, shadow, tint, gel press** + optional **shared WebGL1 `GlRenderer.shared()`** for media scenes | **Risky**: `supportsKubeBackdropFilter()` lacks UA guard and fails silently in non-Chromium engines | Safe `low` tier (CSS blur + pointer glint only; no WebGL/refraction) |
| **Performance & Memory** | ~35.3 kB gzip full; IntersectionObserver pauses offscreen; 9-slice PNG cache; **1 shared WebGL1 context** | Heavy (`react` + `framer-motion` + Tailwind v4); debounce re-rasterizes textures | 32 MiB LRU + Worker pool; 0 WebGL contexts |
| **Content Script + Shadow DOM** | **Best**: `glass(el, { root })` attaches `<gl-fx>` directly to host DOM or `ShadowRoot` without `customElements.define()` (avoids Firefox Xray wrapper pitfalls) | **Unsuitable**: `private: true` app; mutates `document.documentElement` & `localStorage` | React-only; requires portals to wrap host DOM nodes |
| **Offline / Zero CDN** | Zero runtime deps; 100% offline | Heavy runtime deps | Zero runtime deps; 100% offline |

### 3.2 Final Library Decision

1. **Primary Glass Engine — `glassy-liquid` (`0.1.0`, MIT):**
   - Installed directly via `npm` and bundled offline into the extension.
   - Used via `glass(el, opts)` / `GlassSurface` + `materials` + `attachPress` on both extension-owned Shadow DOM UI (onboarding theme modal, floating status pill, popup/options) and selected Adobe Connect shell elements (action bar, pod headers, dialogs, popovers, waiting curtain).
   - Uses `scene-gl` (`GlRenderer.shared()` single shared WebGL1 context) selectively where a static/canvas/wallpaper backdrop exists (such as the theme preview cards, options/onboarding backdrop, and waiting-room curtain backdrop), and uses `glassy-liquid`'s calibrated `css` engine (`backdrop-filter: blur() saturate()` + 9-slice directional specular rim + inner glow + shadow + gel press) over live Adobe Connect meeting DOM so WebRTC `<video>`, `<canvas>`, and iframes never suffer `scene-dom` subtree filter overhead or flickering.
2. **Selective Enhancement from `nico-glass-kit` (`0.4.0`, MIT):**
   - Adopt its lightweight pointer-tracking 2px edge-ring specular glint (`radial-gradient(... at var(--ngx) var(--ngy))` with `mask-composite: exclude`) as a pure CSS/pointer-listener enhancement layered cleanly on top of `glassy-liquid` surfaces in Firefox.
3. **Icons — `lucide` & `lucide-react` (ISC/MIT):**
   - Locally bundled monochrome SVG icons with consistent `1.75px`–`2px` stroke weight, avoiding emojis and external icon CDNs.
