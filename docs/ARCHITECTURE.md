# Phase 2 Technical Architecture: Adobe Connect iOS 26 Liquid Glass Firefox Extension

## 1. Architectural Overview

The extension transforms Adobe Connect into a cohesive ACT+-themed iOS 26 Liquid Glass experience while strictly preserving Adobe Connect's meeting functionality, running 100% offline, and isolating extension-owned UI in Shadow DOM.

```
┌─────────────────────────────────────────────────────────────────────────┐
│ Firefox Browser (MV3, Gecko >= 128)                                     │
├───────────────────────────┬──────────────────────────┬──────────────────┤
│ Background Script         │ Toolbar Popup & Options  │ browser.storage  │
│ (src/background/index.ts) │ (React + glassy-liquid)  │ .local           │
│ - Origin routing          │ - Live theme previews    │ - originThemes   │
│ - Tab/frame sync          │ - Board mode & toggles   │ - globalSettings │
└─────────────┬─────────────┴────────────┬─────────────┴────────┬─────────┘
              │ runtime messages         │                      │
              ▼                          ▼                      ▼
┌─────────────────────────────────────────────────────────────────────────┐
│ Content Script (src/content/index.ts — IIFE, all_frames: true)          │
│                                                                         │
│  1. Frame Classifier (detector.ts)                                      │
│     ├─ "skip" (non-Connect, PPTX/Captivate sub-iframes, media embeds)   │
│     ├─ "outer-launcher" (/<room>/ host page)                            │
│     ├─ "meeting-client" (/common/meetinghtml/index.html)                │
│     └─ "connect-central" (portal / login pages)                         │
│                                                                         │
│  2. Host DOM Integration Layer (scoped under html[data-aclg-active])    │
│     ├─ Theme Applier (ACT+ CSS variables + auto time-of-day timer)     │
│     ├─ Typography (local Vazirmatn @font-face + RTL BiDi detector)      │
│     ├─ iOS 26 Layout & Chat CSS + Chat Enhancer + Icon Replacer         │
│     ├─ Glass Surfaces (glassy-liquid + pointer edge glint, capped)      │
│     ├─ Whiteboard Manager (Original | Inverted | Match Theme)           │
│     └─ Selective MutationObserver (WeakSet, no polling, full cleanup)   │
│                                                                         │
│  3. Extension Shadow DOM UI (shadow-host.ts)                            │
│     ├─ First-visit-per-origin Theme Onboarding Modal (React + WebGL)    │
│     └─ Non-intrusive Theme / Glass Status Pill & Toast                  │
└─────────────────────────────────────────────────────────────────────────┘
```

---

## 2. Firefox Manifest V3 Structure

- **`manifest_version`: `3`**
- **`browser_specific_settings.gecko`**: `id: "act-plus@adobe-connect.local"`, `strict_min_version: "128.0"`
- **Permissions**: `["storage", "activeTab", "tabs"]`
- **Host Permissions**: `["<all_urls>"]` — necessary because Adobe Connect runs on arbitrary institutional/enterprise self-hosted domains as well as `*.adobeconnect.com`. Content scripts perform an immediate zero-overhead URL + DOM check and exit without attaching observers on non-Connect pages.
- **`content_scripts`**:
  - `matches: ["<all_urls>"]`
  - `all_frames: true`
  - `match_about_blank: true`
  - `match_origin_as_fallback: true`
  - `run_at: "document_end"`
  - `js: ["content/content.js"]` (self-contained IIFE; no ES module imports so Firefox classic content script execution succeeds cleanly)
  - `css: ["content/content.css"]` (scoped entirely to `[data-aclg-active="true"]` and `.aclg-*` selectors so non-Connect pages are 100% untouched)
- **`background`**: `scripts: ["background/background.js"]`
- **`action`**: `default_popup: "popup/index.html"`
- **`options_ui`**: `page: "options/index.html"`, `open_in_tab: true`
- **`web_accessible_resources`**: `fonts/*.woff2`, `icons/*.svg`, `styles/*.css` for `<all_urls>`
- **`content_security_policy`**: `extension_pages: "script-src 'self'; object-src 'self'; font-src 'self'; style-src 'self' 'unsafe-inline';"` (enforces zero remote loads)

---

## 3. Storage Schema (`src/shared/storage.ts`)

Stored in `browser.storage.local` under a versioned schema:

```ts
interface StoredState {
  schemaVersion: 1;
  originConfigs: Record<string, OriginConfig>;
  settings: ExtensionSettings;
}

interface OriginConfig {
  origin: string;          // e.g. "https://meet.example.edu"
  themeId: ThemeId;        // Selected ACT+ theme (or "auto")
  family: ThemeFamily;     // Preferred family for "auto" time-of-day
  onboarded: boolean;      // True once user confirms/dismisses initial selector
  enabled: boolean;        // Per-origin enable/disable override
  updatedAt: number;
}

interface ExtensionSettings {
  globalEnabled: boolean;
  boardMode: "original" | "inverted" | "match-theme";
  liquidGlassEnabled: boolean;
  glassIntensity: "subtle" | "balanced" | "vivid";
  animationsEnabled: boolean;
  performanceMode: boolean;      // Reduces blur radius, disables pointer glint & caps glass instances
  reducedMotion: boolean;        // Honors system prefers-reduced-motion or explicit override
  transparencyFallback: boolean; // Solid frosted fallback without heavy backdrop-filter
  debugMode: boolean;
}
```

- **Origin Keying:** Keyed by `window.location.origin` (top-level origin resolved safely via `ancestorOrigins` / `document.referrer` fallback if inside same-origin meeting iframe). Selecting a theme on `https://connect.univ.edu/roomA` marks `https://connect.univ.edu` as `onboarded: true`, so `https://connect.univ.edu/roomB` will not re-prompt.

---

## 4. Theme System (`src/shared/themes.ts`)

- Ports the exact CSS variables from `/home/genie/github/ghaat/src/app/globals.css` and `src/app/design-system/design-system.css` into typed TypeScript objects and generated CSS variable maps.
- Excludes `plum`, `plum-dark`, `midnight`, and `blood-noir`.
- Includes `auto` + 13 concrete themes across 6 families (`purple`, `ember`, `ocean`, `grove`, `citrus`, `boring`) + `purple-glitch`.
- Dynamically computes iOS 26 Liquid Glass derived tokens per theme:
  - `--aclg-glass-tint`: translucent tint matched to `--paper-raised` / `--glass-bg`
  - `--aclg-glass-specular`: directional edge highlight opacity tuned per `light` vs `dark` mode
  - `--aclg-glass-shadow`: calibrated soft ambient shadow
  - `--aclg-on-accent`, `--aclg-bubble-mine-bg/fg`, `--aclg-bubble-theirs-bg/fg`
- Syncs Adobe Spectrum root classes (`.spectrum--light` / `.spectrum--darkest`) only when safe, while keeping all custom styling driven by `--aclg-*` variables.

---

## 5. Liquid Glass Rendering Strategy (`src/glass/engine.ts`)

1. **Primary Engine (`glassy-liquid`):**
   - Uses `glass(el, options)` with `init.root` for Shadow DOM elements and direct attachment for whitelisted host shell elements (`.actionBar--*`, `.podPrimaryBar--*`, `.layoutBar--*`, `.spectrum-Dialog`, `.spectrum-Popover`, `.connectCurtain--*`).
   - **Shadow DOM & Preview Surfaces (`scene-gl`):** Inside our onboarding modal, popup preview card, and waiting-room curtain, we can render a subtle animated ambient theme gradient `<canvas>` inside `<glass-scene>` so Firefox's `GlRenderer.shared()` (single shared WebGL1 context) renders authentic Snell-Descartes refraction + chromatic dispersion (`dispersion: 0.25`)!
   - **Live Meeting Surfaces (`css` engine + 9-slice specular/shadow + pointer glint):** Over live Adobe Connect meeting content, `glassy-liquid` runs its Firefox `css` mode (calibrated `backdrop-filter: blur() saturate()` + 9-slice PNG directional specular rim, inner glow, dark edge shade, shadow, and damped spring press physics), enhanced with `nico-glass-kit`'s lightweight 2px pointer-tracking edge glint (`--ngx`/`--ngy`).
2. **Performance & Safety Guardrails:**
   - Maximum active `glass()` instances on host DOM capped (e.g. `<= 24` simultaneous surfaces; `<= 8` in `performanceMode`).
   - `transparencyFallback` disables `backdrop-filter` and switches to crisp opaque/semi-opaque `--paper-raised` layered surfaces.
   - `reducedMotion` / `prefers-reduced-motion` disables gel press springs, glint animations, and `purple-glitch` flicker.
   - Disabling the extension runs `disposeAll()` to cleanly detach `<gl-fx>` elements, listeners, observers, and attributes, restoring Adobe Connect's exact original DOM appearance.

---

## 6. Adobe Connect Redesign Modules

### 6.1 Frame Classification (`src/content/detector.ts`)
- **Skip immediately:**
  - Any frame inside `.pptLoaderScreen--*`, `.cptLoaderScreen--*`, `.shareContent--*`
  - Empty `about:blank` without Adobe Connect parent markers
  - Non-Connect domains/pages (verified via URL patterns `/common/meetinghtml`, `/system/login`, `/system/get-player`, or DOM `#html-meeting-frame`, `#container.spectrum`, `#gnWrapper`, `.actionBar--*`, `[id^="connectPod"]`)
- **Outer Launcher (`outer-launcher`):** Styles the Connect launcher / Coral recording shell with the active ACT+ theme and hosts the first-visit onboarding modal (so onboarding appears once at top-level rather than duplicated inside iframes).
- **Meeting Client (`meeting-client`):** Runs the full redesign, chat enhancer, icon replacer, whiteboard manager, and selective observer inside `/common/meetinghtml/index.html`.
- **Connect Central (`connect-central`):** Applies ACT+ palette, Vazirmatn typography, and glass card styling to portal/login pages.

### 6.2 Layout & Visual Hierarchy (`src/content/redesign/layout.css`)
- **Protected Regions:** `.shareContent--*`, `<video>`, `<canvas>` inside PDF/screen-share, and slide `<iframe>`s are explicitly excluded from background/filter/typography overrides.
- **Floating iOS Toolbar:** `.actionBar--*` becomes a sleek floating glass capsule bar with rounded pill controls, active green/red pill indicators for mic/camera, and subtle spacing.
- **Pod Cards:** `[id^="connectPod"]` / `.pod--*` gain `18px` rounded corners, subtle `1px` specular borders, soft elevation shadows, and floating pill `.podPrimaryBar--*` headers without breaking Adobe Connect's inline `%` positioning or resize/drag handles.
- **Attendees:** Rows styled like modern iOS Contacts cells (`12px` rounded hover pills, clean avatar/role badges, muted dividers).
- **Dialogs & Popovers:** `.spectrum-Dialog` styled as iOS 26 sheets (`24px` radius, `rgba(0,0,0,0.45)` blurred underlay); `.spectrum-Popover` / `.spectrum-Menu` styled as frosted floating menus with `14px` radius and pill menu items.

### 6.3 Chat Redesign (`chat.css` + `chat-enhancer.ts`)
- Preserves `#chatTypingArea`, `#sendButton`, `#ChatTabList`, and all React synthetic event handlers untouched.
- Strips Adobe Connect's harsh inline pastel `background-color` styles on `.chatIndividualMessageContentWrapperDiv--*` via CSS override (`!important` scoped under `[data-aclg-active="true"]`) and applies clean iOS-style bubbles:
  - Self-detection heuristic (compares sender name against current user indicator in attendee list / action bar if identifiable, falling back cleanly to uniform incoming cards when ambiguous—no false attribution).
  - Compact sender header + muted timestamp, `16px` rounded bubbles with `4px` corner tail, `overflow-wrap: anywhere` for long URLs/text, and smooth entrance animation (disabled in reduced motion).
  - Applies RTL/BiDi detection per message node (`dir="auto"`, `unicode-bidi: plaintext`, `data-aclg-rtl="true"` for predominantly Persian/Arabic messages).

### 6.4 Icon System (`src/shared/icons.ts` + `icon-replacer.ts`)
- Bundles `lucide` SVG icon paths locally.
- Enhances key toolbar, pod header, chat send, hand-raise, mic, camera, screen-share, and attendee status controls with crisp `1.75px` stroke monochrome SVGs (injected non-destructively via an overlay/replacement span inside the existing button or CSS-masked SVG swap that preserves original `aria-label`, `title`, and click listeners—and cleanly reverts on disable).

### 6.5 Whiteboard 3-Mode Manager (`src/content/redesign/whiteboard.ts`)
Operates strictly via visual styling and non-destructive attributes (`data-aclg-board-mode="original|inverted|match-theme"`), **never** mutating canvas pixels, SVG shape coordinates, Draft.js text data, or pointer events:
1. **`original`**: Zero changes to `.whiteboardWrapper--*`, `.whiteboardOverlay--*`, `<canvas>`, `<svg>`, or `.colorPicker--*`.
2. **`inverted`**:
   - Standalone board (`.whiteboardWrapper--*` when not `.isLive--*`): applies `filter: invert(1) hue-rotate(180deg)` to the board surface so black/dark strokes become light, white canvas becomes dark, and hue relationships (red/blue/green annotations) stay recognizable!
   - Live overlay over PDF/slides (`.whiteboardOverlay--*` / `.isLive--*`): leaves the underlying slide untouched and applies `invert(1) hue-rotate(180deg)` only to `.wbShapesWrapper--*` / overlay canvas if safe, ensuring drawings remain legible.
   - Draft.js text boxes (`.wbTextEditor--*`) are handled consistently so editing text matches visual polarity.
3. **`match-theme`**:
   - Styles the standalone whiteboard container background to `--paper`, grid/border lines to `--line`, selection handles to `--accent`, and tool palette (`.colorPicker--*`) to theme tokens.
   - For dark themes on standalone boards: applies a calibrated brightness/contrast/hue-adjusted inversion on default dark strokes (`svg.wbShapesContainer--*` default black strokes mapped to `--ink`, or smart `invert(0.92) hue-rotate(180deg)` on drawing layer with background set to `--paper` via `mix-blend-mode` / transparent canvas backing) so drawings stay high-contrast against `--paper` without flattening colored annotations!
   - For light themes: uses `--paper` background, `--ink` text, `--accent` selection indicators, keeping colored annotations crisp.

---

## 7. Persian & Arabic Typography (`src/typography/`)

- Bundles `Vazirmatn` `.woff2` files locally in `public/fonts/` (arabic + latin-ext + latin).
- Registers two local `@font-face` families via `browser.runtime.getURL`:
  1. `'VazirmatnArabic'`: `unicode-range` restricted strictly to Arabic/Persian Unicode blocks (`U+0600-06FF`, `U+0750-077F`, `U+0870-08FF`, `U+FB50-FDFF`, `U+FE70-FEFF`, `U+200C-200E`, etc.). Placed at the front of `--aclg-font-sans` so Persian/Arabic glyphs always render in `Vazirmatn` even inside mixed English/Persian sentences, while Latin characters preserve clean system/SF-style sans-serif!
  2. `'Vazirmatn'`: Full range for explicitly Persian/Arabic UI regions (`[lang="fa"]`, `[lang="ar"]`, `[dir="rtl"]`, `[data-aclg-rtl="true"]`).
- `rtl-detector.ts` scans chat messages, participant names, Q&A items, notes, and text inputs on insertion/input, setting `dir="auto"` and `unicode-bidi: plaintext` (plus `data-aclg-rtl="true"` only on nodes whose first strong directional character is Arabic/Persian) without flipping the overall meeting layout to RTL.

---

## 8. Bundling & Build Pipeline

- `vite` + TypeScript (`strict: true`) + React 19 (bundled locally for popup, options, and Shadow DOM onboarding UI).
- Custom `scripts/build-extension.mjs` (invoking `vite` builds) produces `dist/`:
  - `dist/content/content.js` (IIFE) + `dist/content/content.css`
  - `dist/background/background.js` (IIFE)
  - `dist/popup/index.html` + local JS/CSS assets
  - `dist/options/index.html` + local JS/CSS assets
  - `dist/fonts/*.woff2`, `dist/icons/*.svg`, `dist/manifest.json`
- Automated audit check verifies zero `https://` / `http://` runtime asset references in `dist/`.
