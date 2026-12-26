import { execSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";

const ROOT = process.cwd();
const APP_DIR = path.join(ROOT, "src", "app");
const OUT_DIR = path.join(ROOT, "out");
const NEXT_DIR = path.join(ROOT, ".next");
const DATA_DIR = path.join(ROOT, "src", "data");

const STASH_TARGETS = ["api", "admin", "llms.txt"];

function walkFiles(dir) {
  const results = [];
  if (!fs.existsSync(dir)) return results;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      results.push(...walkFiles(full));
    } else if (entry.isFile()) {
      results.push(full);
    }
  }
  return results;
}

function cleanupTempSqlite() {
  for (const fn of ["pochta.sqlite", "pochta.sqlite-wal", "pochta.sqlite-shm"]) {
    const p = path.join(DATA_DIR, fn);
    if (fs.existsSync(p)) {
      fs.rmSync(p, { force: true });
    }
  }
  const storageDir = path.join(DATA_DIR, "storage");
  if (fs.existsSync(storageDir)) {
    fs.rmSync(storageDir, { recursive: true, force: true });
  }
}

function main() {
  const stashDir = path.join(ROOT, ".gh-pages-stash-tmp");
  fs.rmSync(stashDir, { recursive: true, force: true });
  fs.mkdirSync(stashDir, { recursive: true });
  const moved = [];
  const patchedFiles = new Map();

  const basePath = (process.env.NEXT_PUBLIC_BASE_PATH ?? "/pochta").replace(/\/$/, "");
  const siteUrl = (
    process.env.NEXT_PUBLIC_SITE_URL ?? "https://maratello1.github.io/pochta"
  ).replace(/\/$/, "");

  try {
    // 1. Temporarily move server-only route subtrees outside src/app
    for (const rel of STASH_TARGETS) {
      const srcPath = path.join(APP_DIR, rel);
      if (fs.existsSync(srcPath)) {
        const dstPath = path.join(stashDir, rel.replace(/[\\/]/g, "__"));
        fs.renameSync(srcPath, dstPath);
        moved.push({ srcPath, dstPath });
      }
    }

    // 2. Switch remaining pages and metadata routes to force-static for static export
    for (const file of walkFiles(APP_DIR)) {
      if (!file.endsWith("page.tsx") && !file.endsWith("sitemap.ts") && !file.endsWith("robots.ts")) {
        continue;
      }
      const original = fs.readFileSync(file, "utf8");
      let next = original;
      if (next.includes('export const dynamic = "force-dynamic";')) {
        next = next.replace(
          'export const dynamic = "force-dynamic";',
          'export const dynamic = "force-static";'
        );
      } else if (file.endsWith("robots.ts") && !next.includes("export const dynamic")) {
        next = `export const dynamic = "force-static";\n\n${next}`;
      }
      if (next !== original) {
        patchedFiles.set(file, original);
        fs.writeFileSync(file, next, "utf8");
      }
    }

    // 3. Clean stale build output & run static Next.js build
    fs.rmSync(OUT_DIR, { recursive: true, force: true });
    fs.rmSync(NEXT_DIR, { recursive: true, force: true });

    console.log(
      `Building GitHub Pages static showcase (basePath="${basePath}", siteUrl="${siteUrl}")...`
    );

    execSync(`node "${path.join("node_modules", "next", "dist", "bin", "next")}" build`, {
      stdio: "inherit",
      env: {
        ...process.env,
        GITHUB_PAGES: "1",
        NEXT_PUBLIC_STATIC_EXPORT: "1",
        NEXT_PUBLIC_BASE_PATH: basePath,
        NEXT_PUBLIC_SITE_URL: siteUrl,
      },
    });

    // 4. Add .nojekyll so GitHub Pages serves /_next/ static chunks
    fs.writeFileSync(path.join(OUT_DIR, ".nojekyll"), "", "utf8");

    console.log("GitHub Pages static export ready at ./out");
  } finally {
    // Always restore patched files and server-only directories identically
    for (const [file, original] of patchedFiles.entries()) {
      fs.writeFileSync(file, original, "utf8");
    }
    for (const { srcPath, dstPath } of moved.reverse()) {
      if (fs.existsSync(dstPath) && !fs.existsSync(srcPath)) {
        fs.renameSync(dstPath, srcPath);
      }
    }
    fs.rmSync(stashDir, { recursive: true, force: true });
    cleanupTempSqlite();
  }
}

main();
