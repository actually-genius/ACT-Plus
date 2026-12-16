<div align="center">
  <img src="public/icons/icon.svg" alt="ACT+ Icon" width="88" height="88" />
  <h1>ACT+ — Adobe Connect Theme Plus</h1>
  <p>
    An offline-first Firefox Manifest V3 WebExtension that transforms Adobe Connect&apos;s web client
    into a clean, modern themed workspace with 14 curated palettes, streamlined chat,
    local <strong>Vazirmatn</strong> Persian/Arabic typography, and non-destructive whiteboard modes.
  </p>
</div>

---

## Highlights

- **Frosted Translucent Surfaces:** Pure CSS layered surfaces with configurable backdrop blur (`Subtle`, `Balanced`, `Vivid`) and solid-panel fallback mode — zero heavy WebGL shaders or external assets.
- **14 Theme Modes (13 Curated + Auto):** Switch between Light and Dark families (`Purple`, `Ocean`, `Grove`, `Ember`, `Citrus`, `Boring`) or `Auto (Time of Day)` — switching light/dark at `06:00` and `18:00`.
- **Per-Origin Onboarding & Live Switching:** First visit to any Adobe Connect domain opens an isolated Shadow DOM theme picker once per origin (`window.location.origin`), saves choices in `browser.storage.local`, and applies themes instantly without reloading active meetings.
- **Full-Column Chat & Toolbar Attendees Drawer:** By default, Chat expands to take the full right column height while Attendees moves into a clickable top-bar **Attendees** button that toggles a floating participant drawer on demand.
- **Clean Messages Chat + Follow Latest:** Rounded message bubbles, distinct sender styling, contained readable tab bar, properly positioned typing indicator above the composer, preserved `Enter` / `Shift+Enter` sending, and a floating **Scroll to End & Stick** button that tracks incoming messages and unpins on manual scroll-up.
- **Local Persian & Arabic (`Vazirmatn`) Typography:** Locally bundled `.woff2` subsets (`arabic`, `latin`, `latin-ext`) applied via `unicode-range` plus per-element `unicode-bidi: plaintext` and RTL alignment without breaking mixed English/Persian text.
- **3 Non-Destructive Whiteboard Modes:**
  - **Original:** Keeps Adobe Connect whiteboards completely untouched.
  - **Inverted:** Smart luminance inversion preserving hue relationships while keeping shared slides/presentations intact.
  - **Match Theme:** Adapts board background, selection handles, palette chrome, and dark-mode ink contrast to your active theme without altering canvas data or drawing coordinates.
- **100% Offline Runtime & Non-Destructive Teardown:** Zero external CDNs, remote fonts, or external API calls. Disabling ACT+ (globally or per-site) removes injected attributes, observers, and overlays immediately to restore the native Adobe Connect interface.

---

## Theme Catalog

| Theme ID | Display Name | Mode | Accent |
| --- | --- | --- | --- |
| `auto` | Auto (Time of Day) | Auto | `#71717a` |
| `purple-dark` | Purple Black | Dark | `#a855f7` |
| `purple` | Purple | Light | `#8b5cf6` |
| `ocean-dark` | Ocean Dark | Dark | `#38bdf8` |
| `ocean` | Ocean | Light | `#387f9e` |
| `grove-dark` | Grove Dark | Dark | `#4ade80` |
| `grove` | Grove | Light | `#4e805e` |
| `ember-dark` | Ember Dark | Dark | `#fb923c` |
| `ember` | Ember | Light | `#c85e43` |
| `citrus-dark` | Citrus Dark | Dark | `#facc15` |
| `citrus` | Citrus | Light | `#a87920` |
| `boring-dark` | Boring Dark | Dark | `#27272a` |
| `boring-light` | Boring Light | Light | `#e4e4e7` |

---

## Installation in Firefox

### From Source

Prerequisites: **Node.js >= 22**, **npm**, and **Mozilla Firefox >= 140**.

```bash
git clone https://github.com/actually-genius/ACT-Plus.git
cd ACT-Plus
npm install
npm run build
```

Then load the extension into Firefox:

1. Open `about:debugging#/runtime/this-firefox` in Firefox.
2. Click **Load Temporary Add-on…**.
3. Select `dist/manifest.json` (or a packaged release `.zip` archive).
4. Open any Adobe Connect meeting or portal URL.

---

## Settings Overview

Click the ACT+ toolbar icon for quick per-site theme switching, enable/disable toggles, or open **Settings** (`options/index.html`) for full configuration:

- **Appearance:** Theme selector with live interactive preview, **Translucent Panels** toggle, Blur Intensity (`Subtle` / `Balanced` / `Vivid`), Animations toggle, and **Replace Room Logo with ACT+ Logo** (on by default).
- **Whiteboard:** Choose between `Original`, `Inverted`, and `Match Theme`.
- **General:** Master global toggle, per-site theme/enable overrides manager, one-click restore of original Adobe Connect appearance, and full preference reset.
- **Advanced:** Performance-friendly mode, Reduced Motion, Transparency Fallback (solid layered surfaces), and Debug diagnostics logging.

---

## Development & Verification

```bash
# Watch build during development
npm run dev

# Full validation pipeline (typecheck + unit tests + production build + offline asset audit)
npm run check

# Individual commands
npm run typecheck          # tsc --noEmit
npm test                   # Vitest + JSDOM unit & DOM integration suite
npm run build              # Vite MV3 build -> dist/
npm run audit:offline      # Verifies dist/ has zero CDN / external URLs
node scripts/verify-firefox.mjs  # Headless Firefox Marionette E2E suite
```

### Project Layout

```text
├── public/                # Static extension assets (manifest base icons, local Vazirmatn WOFF2 fonts)
├── scripts/               # Extension build script, offline asset auditor, Firefox Marionette verifier
├── src/
│   ├── background/        # MV3 background script for tab/origin state & runtime messaging
│   ├── content/           # Frame detector, MutationObserver, theme applier, Shadow DOM modal, redesign CSS/TS
│   ├── options/           # Full Settings UI (React 19)
│   ├── popup/             # Toolbar popup UI (React 19)
│   ├── shared/            # Theme registry, storage wrapper, SVG icons, ACT+ brand logo, types
│   └── typography/        # Offline @font-face declarations and Persian/Arabic BiDi/RTL detector
├── tests/                 # Unit tests and representative Adobe Connect HTML5 fixtures
├── BUILD.md               # Reproducible build guide & AMO reviewer notes
└── LICENSE                # MIT License
```

## Known Limitations

- **Cross-Origin Custom Pods:** Browser same-origin policies prevent content scripts from injecting styles into third-party cross-origin `<iframe>` pods unless they match host permissions and avoid closed Shadow DOM.
- **Closed Shadow Roots:** If a custom pod or host component attaches a closed `ShadowRoot`, extension styles cannot pierce it.

## License

Licensed under the [MIT License](./LICENSE).
