import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const distDir = path.resolve(__dirname, "..", "dist");

const FORBIDDEN_PATTERNS = [
  /fonts\.googleapis\.com/i,
  /fonts\.gstatic\.com/i,
  /cdn\.jsdelivr\.net/i,
  /unpkg\.com/i,
  /cdnjs\.cloudflare\.com/i,
  /esm\.sh/i,
  /skypack\.dev/i,
  /https?:\/\/[^\s"'`)]+\.(?:js|css|woff2?|ttf|otf|svg|png)(?:[?#][^\s"'`)]*)?/i,
];

const REQUIRED_FILES = [
  "manifest.json",
  "background/background.js",
  "content/content.js",
  "content/content.css",
  "popup/index.html",
  "options/index.html",
  "fonts/vazirmatn-arabic.woff2",
  "fonts/vazirmatn-latin-ext.woff2",
  "fonts/vazirmatn-latin.woff2",
  "icons/icon.svg",
];

function walkFiles(dir) {
  const out = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) out.push(...walkFiles(full));
    else out.push(full);
  }
  return out;
}

let failed = false;

for (const rel of REQUIRED_FILES) {
  const p = path.join(distDir, rel);
  if (!fs.existsSync(p)) {
    console.error(`[audit] Missing required build artifact: ${rel}`);
    failed = true;
  }
}

const files = walkFiles(distDir).filter((f) => /\.(js|css|html|json)$/i.test(f));
for (const file of files) {
  const content = fs.readFileSync(file, "utf8");
  for (const pattern of FORBIDDEN_PATTERNS) {
    const match = content.match(pattern);
    if (match) {
      // Allow LICENSE/MIT/repository URLs inside comments or metadata only if not a script/css/font fetch
      console.error(`[audit] Forbidden external URL/CDN reference in ${path.relative(distDir, file)}: ${match[0]}`);
      failed = true;
    }
  }
}

if (failed) {
  process.exit(1);
}

console.log(`[audit] Verified ${files.length} dist artifacts: 100% offline, all required assets present.`);
