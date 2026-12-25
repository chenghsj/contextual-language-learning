import { copyFile, mkdir, readFile, writeFile } from "node:fs/promises";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { chromium } from "../apps/extension/node_modules/playwright/index.mjs";

// Keep every platform's branding derived from one vector original.
const root = new URL("../", import.meta.url);
const source = await readFile(new URL("assets/branding/icon.svg", root), "utf8");
const web = "apps/web/public/icons/";
const extension = "apps/extension/public/icons/";
const catalog = "apps/ios/ContextualLearning/Resources/Assets.xcassets/";
const appIcon = catalog + "AppIcon.appiconset/";
for (const path of [web, extension, appIcon]) await mkdir(new URL(path, root), { recursive: true });

const browser = await chromium.launch({ channel: "chrome", headless: true });
try {
  const page = await browser.newPage();
  // Full-bleed icons drop the rounded corners because the system crops its own.
  async function png(path, size, { fullBleed = false, markScale = 1 } = {}) {
    const data = await page.evaluate(
      async ({ source, size, fullBleed, markScale }) => {
        const svg = new DOMParser().parseFromString(source, "image/svg+xml");
        const root = svg.documentElement;
        root.setAttribute("width", size);
        root.setAttribute("height", size);
        if (fullBleed) svg.getElementById("tile").setAttribute("rx", "0");
        svg
          .getElementById("mark")
          .setAttribute("transform", `translate(64 64) scale(${markScale}) translate(-64 -64)`);
        const artwork = new Image();
        artwork.src =
          "data:image/svg+xml," + encodeURIComponent(new XMLSerializer().serializeToString(root));
        await artwork.decode();
        const canvas = document.createElement("canvas");
        canvas.width = canvas.height = size;
        canvas.getContext("2d", { alpha: !fullBleed }).drawImage(artwork, 0, 0, size, size);
        return canvas.toDataURL("image/png").split(",")[1];
      },
      { source, size, fullBleed, markScale },
    );
    await writeFile(new URL(path, root), Buffer.from(data, "base64"));
  }
  for (const size of [16, 32, 48, 128]) await png(extension + `icon${size}.png`, size);
  for (const size of [192, 512]) await png(web + `icon${size}.png`, size);
  await png(web + "icon180.png", 180, { fullBleed: true });
  // Maskable launchers may crop to a circle; keep the chameleon in the safe area.
  await png(web + "icon-maskable512.png", 512, { fullBleed: true, markScale: 0.8 });
  await png(appIcon + "AppIcon.png", 1024, { fullBleed: true });
  execFileSync("swift", [
    "-module-cache-path",
    join(tmpdir(), "cll-icon-swift-cache"),
    fileURLToPath(new URL("scripts/opaque-icon.swift", root)),
    fileURLToPath(new URL(appIcon + "AppIcon.png", root)),
  ]);
} finally {
  await browser.close();
}

await writeFile(new URL(web + "icon.svg", root), source);
await writeFile(
  new URL(catalog + "Contents.json", root),
  JSON.stringify({ info: { author: "xcode", version: 1 } }, null, 2) + "\n",
);
await writeFile(
  new URL(appIcon + "Contents.json", root),
  JSON.stringify(
    {
      images: [{ filename: "AppIcon.png", idiom: "universal", platform: "ios", size: "1024x1024" }],
      info: { author: "xcode", version: 1 },
    },
    null,
    2,
  ) + "\n",
);
const callback = new URL("apps/local-host/src/drive/oauth-callback-page.ts", root);
const callbackSource = await readFile(callback, "utf8");
const embedded = await readFile(new URL(extension + "icon48.png", root));
await writeFile(
  callback,
  callbackSource.replace(
    /data:image\/png;base64,[A-Za-z0-9+/=]+/,
    "data:image/png;base64," + embedded.toString("base64"),
  ),
);
// Vite serves updated public assets, but Chrome reads installed icons from disk.
// Update only icons in existing outputs so the running CRXJS HMR loaders survive.
for (const output of ["dist-dev", "dist"]) {
  try {
    await readFile(new URL(`apps/extension/${output}/manifest.json`, root));
  } catch (error) {
    if (error.code === "ENOENT") continue;
    throw error;
  }
  const destination = new URL(`apps/extension/${output}/icons/`, root);
  await mkdir(destination, { recursive: true });
  for (const size of [16, 32, 48, 128])
    await copyFile(
      new URL(extension + `icon${size}.png`, root),
      new URL(`icon${size}.png`, destination),
    );
}
console.log("Updated extension, web/PWA, iOS and OAuth brand icons.");
