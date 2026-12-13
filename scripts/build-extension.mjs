import { build } from "vite";
import react from "@vitejs/plugin-react";
import path from "node:path";
import fs from "node:fs";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, "..");
const srcDir = path.join(rootDir, "src");
const publicDir = path.join(rootDir, "public");
const distDir = path.join(rootDir, "dist");

const watchMode = process.argv.includes("--watch");

/**
 * Firefox WebExtension content scripts run in an Xray sandbox compartment where
 * `ctx.putImageData(new ImageData(rgba, w, h), 0, 0)` throws InvalidStateError
 * when `rgba` is a sandbox Uint8ClampedArray. Wrapping that call in try/catch
 * lets glassy-liquid fall back cleanly to its built-in pure-JS encodePng().
 */
function glassyFirefoxPngPlugin() {
  return {
    name: "aclg-glassy-firefox-png-fallback",
    transform(code, id) {
      const normalized = id.replace(/\\/g, "/");
      if (!normalized.endsWith("glassy-liquid/dist/core/png.js")) {
        return null;
      }
      const target = `      if (ctx) {\n        ctx.putImageData(new ImageData(rgba, width, height), 0, 0);\n        const url = scratch.toDataURL("image/png");\n        if (url.startsWith("data:image/png")) return url;\n      }`;
      const replacement = `      if (ctx) {\n        try {\n          ctx.putImageData(new ImageData(rgba, width, height), 0, 0);\n          const url = scratch.toDataURL("image/png");\n          if (url.startsWith("data:image/png")) return url;\n        } catch {\n          // Fall back to built-in encodePng() in Firefox content-script compartments\n        }\n      }`;
      if (!code.includes(target)) {
        throw new Error("Expected pngDataUrl putImageData block not found in glassy-liquid/dist/core/png.js");
      }
      return {
        code: code.replace(target, replacement),
        map: null,
      };
    },
  };
}

function copyRecursive(src, dest) {
  if (!fs.existsSync(src)) return;
  const stat = fs.statSync(src);
  if (stat.isDirectory()) {
    fs.mkdirSync(dest, { recursive: true });
    for (const entry of fs.readdirSync(src)) {
      copyRecursive(path.join(src, entry), path.join(dest, entry));
    }
  } else {
    fs.mkdirSync(path.dirname(dest), { recursive: true });
    fs.copyFileSync(src, dest);
  }
}

function copyStaticAssets() {
  fs.mkdirSync(distDir, { recursive: true });
  fs.copyFileSync(path.join(srcDir, "manifest.json"), path.join(distDir, "manifest.json"));
  copyRecursive(path.join(publicDir, "fonts"), path.join(distDir, "fonts"));
  copyRecursive(path.join(publicDir, "icons"), path.join(distDir, "icons"));
}

async function runBuild() {
  fs.rmSync(distDir, { recursive: true, force: true });
  fs.mkdirSync(distDir, { recursive: true });

  const resolveAlias = {
    "@": srcDir,
  };

  // 1. Content Script (self-contained IIFE + single CSS bundle for Firefox MV3)
  await build({
    configFile: false,
    root: rootDir,
    publicDir: false,
    plugins: [glassyFirefoxPngPlugin(), react()],
    resolve: { alias: resolveAlias },
    define: {
      "process.env.NODE_ENV": JSON.stringify("production"),
    },
    build: {
      outDir: path.join(distDir, "content"),
      emptyOutDir: true,
      sourcemap: false,
      minify: true,
      cssCodeSplit: false,
      lib: {
        entry: path.join(srcDir, "content", "index.ts"),
        name: "ACLGContent",
        formats: ["iife"],
        fileName: () => "content.js",
      },
      rollupOptions: {
        output: {
          assetFileNames: (assetInfo) => {
            if (assetInfo.name && assetInfo.name.endsWith(".css")) {
              return "content.css";
            }
            return "assets/[name]-[hash][extname]";
          },
        },
      },
    },
  });

  // Ensure content.css exists even if CSS was empty
  const contentCssPath = path.join(distDir, "content", "content.css");
  if (!fs.existsSync(contentCssPath)) {
    fs.writeFileSync(contentCssPath, "/* empty */\n", "utf8");
  }

  // 2. Background Script (self-contained IIFE)
  await build({
    configFile: false,
    root: rootDir,
    publicDir: false,
    resolve: { alias: resolveAlias },
    define: {
      "process.env.NODE_ENV": JSON.stringify("production"),
    },
    build: {
      outDir: path.join(distDir, "background"),
      emptyOutDir: true,
      sourcemap: false,
      minify: true,
      lib: {
        entry: path.join(srcDir, "background", "index.ts"),
        name: "ACLGBackground",
        formats: ["iife"],
        fileName: () => "background.js",
      },
      rollupOptions: {
        output: {},
      },
    },
  });

  // 3. Extension Pages (Popup & Options HTML + React + glassy-liquid)
  await build({
    configFile: false,
    root: srcDir,
    base: "/",
    plugins: [react()],
    resolve: { alias: resolveAlias },
    publicDir: false,
    define: {
      "process.env.NODE_ENV": JSON.stringify("production"),
    },
    build: {
      outDir: distDir,
      emptyOutDir: false,
      sourcemap: false,
      minify: true,
      rollupOptions: {
        input: {
          popup: path.join(srcDir, "popup", "index.html"),
          options: path.join(srcDir, "options", "index.html"),
        },
        output: {
          entryFileNames: "assets/[name]-[hash].js",
          chunkFileNames: "assets/[name]-[hash].js",
          assetFileNames: "assets/[name]-[hash][extname]",
        },
      },
    },
  });

  copyStaticAssets();
  console.log("[build] Built Firefox MV3 extension cleanly into dist/");
}

await runBuild();

if (watchMode) {
  console.log("[build] Watching src/ for changes...");
  let timer = null;
  fs.watch(srcDir, { recursive: true }, () => {
    if (timer) clearTimeout(timer);
    timer = setTimeout(() => {
      runBuild().catch((err) => console.error("[build] Rebuild failed:", err));
    }, 300);
  });
}
