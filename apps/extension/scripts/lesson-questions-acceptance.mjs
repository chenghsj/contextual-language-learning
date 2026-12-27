import assert from "node:assert/strict";
import { mkdir } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { join } from "node:path";
import { createServer } from "vite";
import { chromium } from "playwright";

// Synthetic lesson and answers only: no Native Host or AI service is contacted.
const root = fileURLToPath(new URL("..", import.meta.url));
const output = fileURLToPath(new URL("../../../.audit/lesson-questions/", import.meta.url));
const cases = [
  { width: 320, height: 850, theme: "light", locale: "zh-TW" },
  { width: 320, height: 320, theme: "dark", locale: "en" },
  { width: 480, height: 850, theme: "dark", locale: "ja" },
  { width: 900, height: 850, theme: "light", locale: "en" },
];
let server;
let browser;
try {
  await mkdir(output, { recursive: true });
  server = await createServer({
    root,
    configFile: join(root, "vite.config.ts"),
    logLevel: "error",
    server: { host: "127.0.0.1", port: 0, hmr: false, watch: null },
  });
  await server.listen();
  browser = await chromium.launch({ headless: true, channel: "chrome" });
  await Promise.all(
    cases.map(async ({ width, height, theme, locale }) => {
      const name = `${width}x${height}-${theme}-${locale}`;
      const context = await browser.newContext({
        viewport: { width, height },
        colorScheme: theme,
        reducedMotion: "reduce",
      });
      const page = await context.newPage();
      page.setDefaultTimeout(20_000);
      const errors = [];
      page.on("pageerror", error => errors.push(error.message));
      const open = async mode => {
        await page.goto(
          `${server.resolvedUrls.local[0]}dev/reader-preview.html?wide&questions=${mode}&locale=${locale}`,
        );
        await page.evaluate(
          dark => document.documentElement.classList.toggle("dark", dark),
          theme === "dark",
        );
        await page.locator('[data-ui="ask-sentence"]').last().click();
        await sheet.waitFor();
        await sheet.evaluate(element =>
          Promise.all(element.getAnimations().map(animation => animation.finished)),
        );
      };
      const sheet = page.locator('[data-ui="lesson-questions"]');
      const shot = state => page.screenshot({ path: join(output, `${name}-${state}.png`) });
      const fits = async () => {
        const overflow = await sheet.evaluate(element => {
          const bounds = element.getBoundingClientRect();
          return [...element.querySelectorAll("*")].filter(child => {
            const box = child.getBoundingClientRect();
            return box.width > 1 && (box.right > bounds.right + 1 || box.left < bounds.left - 1);
          }).length;
        });
        assert.equal(overflow, 0, name + ": content overflows sideways");
        const form = await sheet.locator("form").boundingBox();
        assert.ok(form.y + form.height <= height + 1, name + ": the composer is cut off");
        const reading = await sheet.locator("ol").evaluate(e => e.parentElement.clientHeight);
        assert.ok(reading >= 110, name + ": too little room to read the answer: " + reading);
      };

      await open("mock");
      assert.equal(
        await sheet.locator("textarea").evaluate(e => e === document.activeElement),
        true,
      );
      await fits();
      await shot("start");
      await sheet.locator('[data-ui="question-presets"] button').first().click();
      await sheet.locator('[data-ui="lesson-answer"]').waitFor();
      await shot("answering");
      await sheet.locator('li[data-status="done"]').waitFor();
      await sheet.locator("textarea").fill("一行目\nsecond line");
      await sheet.locator("textarea").press("Enter");
      await sheet.locator('li[data-status="done"]').nth(1).waitFor();
      await fits();
      const distance = await sheet.locator("ol").evaluate(e => {
        const scroll = e.parentElement;
        return scroll.scrollHeight - scroll.scrollTop - scroll.clientHeight;
      });
      assert.ok(distance < 4, name + ": the newest answer stays in view");
      await shot("follow-up");
      await page.keyboard.press("Escape");
      await sheet.waitFor({ state: "detached" });
      await page.waitForFunction(
        () => document.activeElement?.getAttribute("data-ui") === "ask-sentence",
      );
      await shot("reader");

      await open("error");
      await sheet.locator('[data-ui="question-presets"] button').first().click();
      await sheet.locator('li[data-status="failed"]').waitFor();
      await fits();
      await shot("error");
      await open("disconnected");
      await fits();
      await shot("disconnected");
      assert.deepEqual(errors, [], name);
      await context.close();
    }),
  );
  process.stdout.write(`Lesson question UI passed; screenshots: ${output}\n`);
} finally {
  await browser?.close();
  await server?.close();
}
