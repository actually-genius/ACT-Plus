# Building ACT+ (Adobe Connect Theme Plus) for Mozilla Add-ons (AMO)

This document provides exact reproducible build instructions for verifying the uploaded extension bundle from its source archive.

## Environment

- **Operating System:** Linux / macOS / Windows
- **Node.js:** `>= 22.0.0` (verified with Node `v26.14.0` and npm `12.2.3`)
- **Dependencies:** Pinned in `package-lock.json` (`react`, `react-dom`, `glassy-liquid`, `lucide`, `lucide-react`, `vite`, `@vitejs/plugin-react`, `typescript`, `vitest`, `jsdom`)

## Reproducible Build Commands

```bash
# 1. Install exact pinned dependencies from package-lock.json
npm ci

# 2. Build the production Firefox MV3 extension into dist/
npm run build
```

Optional verification commands:

```bash
# Typecheck, run Vitest suite, rebuild dist/, and verify zero external CDN/URLs
npm run check
```

## Expected Output

`npm run build` executes `scripts/build-extension.mjs` (using Vite) and outputs the complete extension package into `dist/`:

- `dist/manifest.json`
- `dist/background/background.js`
- `dist/content/content.js`, `dist/content/content.css`
- `dist/popup/index.html`, `dist/options/index.html`, and `dist/assets/*`
- `dist/fonts/*.woff2` (locally bundled Vazirmatn fonts)
- `dist/icons/icon.svg`

### Build Script Note (`glassyFirefoxPngPlugin`)

In `scripts/build-extension.mjs`, `glassyFirefoxPngPlugin()` wraps `ctx.putImageData(new ImageData(rgba, width, height), 0, 0)` inside `node_modules/glassy-liquid/dist/core/png.js` in a `try/catch`. In Firefox WebExtension content-script compartments, passing a sandbox `Uint8ClampedArray` to `CanvasRenderingContext2D.putImageData` throws `InvalidStateError`; catching that error lets `glassy-liquid` fall back cleanly to its built-in pure-JS `encodePng()` helper.

---

## Notes for AMO Reviewers (Copy-Paste Reference)

- **Why `<all_urls>` and `tabs` are requested:** Adobe Connect meetings are hosted across thousands of independent university, institutional, and on-premises custom domains (not only `adobeconnect.com`). Content scripts immediately classify pages in `src/content/detector.ts` via Adobe Connect URL/DOM markers and exit as a no-op without modifying non-Adobe Connect pages. The `tabs` permission is used solely in `src/background/index.ts` and `src/popup/main.tsx` to read the active tab's origin so per-origin theme preferences can be displayed and saved locally.
- **Zero Data Collection / 100% Offline:** All themes, icons (`lucide`, `lucide-react`), Liquid Glass shaders/assets (`glassy-liquid`), React UI, and Persian/Arabic fonts (`Vazirmatn` `.woff2`) are bundled locally. The extension makes zero external network requests and stores only user theme/UI preferences locally via `browser.storage.local` (`data_collection_permissions.required: ["none"]`).
- **DOM Safety & Third-Party `.innerHTML`:** First-party code in `src/` creates DOM nodes via `document.createElement` / `createElementNS` and React JSX without `eval()`, `new Function()`, or raw HTML string injection. Any `.innerHTML` occurrences detected in the built output originate exclusively from the official `react-dom` and `glassy-liquid` (`shadow.innerHTML` internal template setup) npm packages pinned in `package-lock.json`.
