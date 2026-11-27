import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { existsSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const artifacts = path.join(root, "test-results");
const port = 7100;
const base = `http://127.0.0.1:${port}/`;
await mkdir(artifacts, { recursive: true });

const staticIndex = await readFile(path.join(root, "index.html"), "utf8");
const runtimeSource = [
  staticIndex,
  await readFile(path.join(root, "birthday.html"), "utf8"),
  await readFile(path.join(root, "js/data.js"), "utf8"),
  await readFile(path.join(root, "js/app.js"), "utf8"),
  await readFile(path.join(root, "js/memories.js"), "utf8"),
  await readFile(path.join(root, "js/birthday.js"), "utf8"),
].join("\n");
assert(!staticIndex.includes("user-scalable=no"), "Mobile zoom must stay enabled");
assert(!staticIndex.includes("maximum-scale=1"), "Maximum scale must not be disabled");
assert(!runtimeSource.includes("20101210"), "Runtime source must not contain the plaintext password");
assert(!runtimeSource.includes('href="#"'), "Placeholder links are not allowed");
assert(staticIndex.includes('preload="none"'), "Home audio must be lazy");

const server = spawn(process.execPath, [
  path.join(root, "node_modules/vite/bin/vite.js"),
  "preview",
  "--host", "127.0.0.1",
  "--port", String(port),
  "--strictPort",
], { cwd: root, stdio: ["ignore", "pipe", "pipe"] });

let serverLog = "";
server.stdout.on("data", (chunk) => { serverLog += chunk; });
server.stderr.on("data", (chunk) => { serverLog += chunk; });

async function waitForServer() {
  const deadline = Date.now() + 20000;
  while (Date.now() < deadline) {
    try {
      const response = await fetch(base);
      if (response.ok) return;
    } catch {}
    await new Promise((resolve) => setTimeout(resolve, 250));
  }
  throw new Error(`Preview server did not start:\n${serverLog}`);
}

let browser;
const results = { checks: [], consoleErrors: [], pageErrors: [], httpErrors: [], requestFailures: [] };
const passed = (name) => { results.checks.push(name); console.log(`✓ ${name}`); };

try {
  await waitForServer();
  const systemChromium = process.env.CHROMIUM_PATH
    || (existsSync("/usr/bin/chromium") ? "/usr/bin/chromium" : undefined);
  browser = await chromium.launch({ headless: true, executablePath: systemChromium });
  const context = await browser.newContext({
    viewport: { width: 390, height: 844 },
    deviceScaleFactor: 1,
    locale: "zh-CN",
  });
  const page = await context.newPage();
  let offline = false;
  page.on("console", (message) => {
    if (message.type() === "error") results.consoleErrors.push(message.text());
  });
  page.on("pageerror", (error) => results.pageErrors.push(error.message));
  page.on("response", (response) => {
    if (response.status() >= 400) results.httpErrors.push(`${response.status()} ${response.url()}`);
  });
  page.on("requestfailed", (request) => {
    const errorText = request.failure()?.errorText || "unknown";
    const intentionalMediaAbort = errorText === "net::ERR_ABORTED" && request.url().includes("/music/");
    if (intentionalMediaAbort) {
      results.intentionalMediaAborts = (results.intentionalMediaAborts || 0) + 1;
    } else if (!offline) {
      results.requestFailures.push(`${errorText} ${request.url()}`);
    }
  });

  await page.goto(base, { waitUntil: "networkidle" });
  await page.waitForSelector("#modal.is-open", { timeout: 5000 });
  await page.waitForTimeout(350);
  await page.screenshot({ path: path.join(artifacts, "mobile-popup.png") });
  await page.click("#modalYes");
  assert.equal(await page.locator(".module-tile").count(), 6);
  assert.equal(await page.locator("#siteAudio").getAttribute("src"), null);
  const initialResources = await page.evaluate(() => performance.getEntriesByType("resource").map((entry) => ({
    name: entry.name,
    transferSize: entry.transferSize,
    duration: entry.duration,
  })));
  assert(!initialResources.some((entry) => entry.name.includes("/music/") || entry.name.includes("birthday")));
  results.initialResources = initialResources;
  results.initialTransferBytes = initialResources.reduce((sum, entry) => sum + (entry.transferSize || 0), 0);
  passed("首页弹窗、六宫格、生日与音乐首屏零请求");

  await page.fill("#chatInput", "想你");
  await page.waitForTimeout(300);
  await page.click("#sendBtn");
  await page.waitForTimeout(900);
  const chatText = await page.locator("#chatList").textContent();
  await page.screenshot({ path: path.join(artifacts, "mobile-chat.png") });
  assert(chatText.includes("我也想你"), "Keyword reply was not appended");
  await page.reload({ waitUntil: "networkidle" });
  assert(await page.locator("#chatList").textContent().then((text) => text.includes("我也想你")));
  passed("留言关键词回复与刷新持久化");

  await page.click("#memoryModule");
  await page.fill("#passInput", "12345678");
  await page.click("#passSubmit");
  await page.waitForSelector("#passError:not([hidden])");
  if (process.env.MEMORY_PASSWORD) {
    await page.fill("#passInput", process.env.MEMORY_PASSWORD);
    await page.click("#passSubmit");
    await page.waitForSelector("#screen-memories.is-active");
    await page.waitForSelector("#memoryGrid .memory-entry");
    assert.equal(await page.locator("#memoryGrid .memory-entry").count(), 3);
    assert.equal(await page.locator("#memory-month-2025-11 .memory-entry").count(), 3);
    assert.equal(await page.locator("#memory-month-2025-11 .side-left").count(), 2);
    assert.equal(await page.locator("#memory-month-2025-11 .side-right").count(), 1);
    assert((await page.locator("#memoryGrid").textContent()).includes("第一次牵手"));

    await page.click("#memoryAdd");
    await page.fill("#memoryDate", "2026-11-24");
    await page.fill("#memoryTitle", "自动化测试回忆");
    await page.fill("#memoryText", "新增、刷新、导出和导入都要正常。 ");
    await page.setInputFiles("#memoryImage", {
      name: "memory-test.png",
      mimeType: "image/png",
      buffer: Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAIAAAACCAIAAAD91JpzAAAAFElEQVR4nGP8z8DwnwEJMDGgAXwCAA9AAf9pG1sAAAAASUVORK5CYII=", "base64"),
    });
    await page.waitForFunction(() => document.querySelector("#memoryImageStatus").textContent.includes("已压缩"));
    await page.screenshot({ path: path.join(artifacts, "mobile-memory-editor.png") });
    await page.click("#memorySave");
    await page.waitForSelector("#memoryEditor:not(.is-open)");
    assert.equal(await page.locator("#memoryGrid .memory-entry").count(), 4);
    assert.equal(await page.locator("#memoryGrid .memory-photo").count(), 1);
    assert.equal(await page.locator("#memoryMonths button").count(), 2);
    await page.locator("#memory-month-2025-11 .memory-month-title").click();

    await page.reload({ waitUntil: "networkidle" });
    await page.waitForSelector("#screen-memories.is-active");
    await page.waitForSelector("#memoryGrid .memory-entry");
    assert.equal(await page.locator("#memoryGrid .memory-entry").count(), 4);
    assert((await page.locator("#memoryGrid").textContent()).includes("自动化测试回忆"));

    const downloadPromise = page.waitForEvent("download");
    await page.click("#memoryExport");
    const download = await downloadPromise;
    const backup = JSON.parse(await readFile(await download.path(), "utf8"));
    assert.equal(backup.memories.length, 1);
    assert.equal(backup.memories[0].title, "自动化测试回忆");
    assert(backup.memories[0].image.data.startsWith("data:image/"));
    await page.setInputFiles("#memoryImportInput", {
      name: "memory-backup.json",
      mimeType: "application/json",
      buffer: Buffer.from(JSON.stringify(backup)),
    });
    await page.waitForFunction(() => document.querySelector("#toast").textContent.includes("已导入"));
    assert.equal(await page.locator("#memoryGrid .memory-entry").count(), 4);
    await page.screenshot({ path: path.join(artifacts, "mobile-memories.png"), fullPage: true });

    await page.click("#memoryLock");
    await page.waitForSelector("#screen-home.is-active");
    passed("回忆密码、月份时间轴、带图新增、刷新持久化、导出导入与重新锁定");
  } else {
    await page.keyboard.press("Escape");
    await page.waitForSelector("#screen-home.is-active");
    passed("回忆错误密码拒绝（设置 MEMORY_PASSWORD 可补测解锁）");
  }

  await page.click("#surpriseBtn");
  await page.waitForSelector("#screen-surprise.is-active");
  await page.click("#rerollBtn");
  await page.click("#screen-surprise [data-back]");
  await page.click("#pokeModule");
  assert.equal(await page.locator("#pokeHint").textContent(), "戳到我了！");
  passed("今日惊喜、换一换、返回和戳戳交互");

  /* 生日时间锁：解锁前第一格锁定，直接打开生日页只显示锁屏倒计时 */
  await page.click("#birthdayModule");
  assert.equal(await page.locator("#birthdayGrid .bd-cell").count(), 6);
  assert((await page.locator("#birthdayGrid .bd-cell").first().textContent()).includes("解锁"));
  await page.locator("#birthdayGrid .bd-cell").first().click();
  assert((await page.locator("#toast").textContent()).includes("12 月 10 日"));
  passed("生日年册第一格解锁前锁定并提示");

  const lockPage = await context.newPage();
  await lockPage.goto(base + "birthday.html", { waitUntil: "domcontentloaded" });
  await lockPage.locator("html.birthday-locked").waitFor();
  await lockPage.locator(".time-lock").waitFor();
  assert(!(await lockPage.locator("#surpriseButton").isVisible()));
  assert((await lockPage.locator("#timeLockCountdown").textContent()).includes(":"));
  await lockPage.close();
  passed("生日页解锁前仅显示锁屏与倒计时");

  /* 自动化测试解锁覆盖（sessionStorage 仅测试用），继续验证完整生日流程 */
  await page.click("#screen-birthdays [data-back]");
  await page.waitForSelector("#screen-home.is-active");
  await page.evaluate(() => sessionStorage.setItem("her_birthday_unlock_override", "1"));
  await page.reload({ waitUntil: "networkidle" });

  await page.click("#birthdayModule");
  await page.locator("#birthdayGrid .bd-cell").first().click();
  await page.waitForSelector("#birthdayFrame[data-loaded='1']");
  const birthdayFrame = page.frameLocator("#birthdayFrame");
  await birthdayFrame.locator("#surpriseButton").waitFor({ timeout: 10000 });
  await page.waitForTimeout(350);
  await page.screenshot({ path: path.join(artifacts, "mobile-birthday-card.png") });
  await birthdayFrame.locator("#surpriseButton").click();
  await birthdayFrame.locator("body.scene-active").waitFor();
  await page.waitForFunction(() => {
    const frame = document.querySelector("#birthdayFrame");
    const audio = frame?.contentDocument?.querySelector("#bgm");
    return audio && !audio.paused && audio.duration > 39;
  }, { timeout: 10000 });
  await birthdayFrame.locator("#canvasScene.word-cloud-active").waitFor({ timeout: 22000 });
  await page.screenshot({ path: path.join(artifacts, "mobile-birthday-cloud.png") });

  await birthdayFrame.locator("#pauseButton").click();
  assert.equal(await birthdayFrame.locator("#pauseButton").getAttribute("aria-label"), "继续");
  await birthdayFrame.locator("#pauseButton").click();
  assert.equal(await birthdayFrame.locator("#pauseButton").getAttribute("aria-label"), "暂停");
  await birthdayFrame.locator("#musicButton").click();
  assert(await birthdayFrame.locator("#bgm").evaluate((audio) => audio.muted));
  await birthdayFrame.locator("#musicButton").click();
  assert(await birthdayFrame.locator("#bgm").evaluate((audio) => !audio.muted));

  await birthdayFrame.locator("#messageButton").click();
  await birthdayFrame.locator("#messageModal.open").waitFor();
  await birthdayFrame.locator("#messageInput").fill("先测试关闭");
  await page.keyboard.press("Escape");
  assert.equal(await birthdayFrame.locator("#messageModal").getAttribute("aria-hidden"), "true");
  await birthdayFrame.locator("#messageButton").click();
  await birthdayFrame.locator("#messageInput").fill("天天开心");
  await birthdayFrame.locator(".message-submit").click();
  assert.equal(await birthdayFrame.locator("#messageModal").getAttribute("aria-hidden"), "true");
  await birthdayFrame.locator("#shareButton").click();
  await page.waitForFunction(() => {
    const frame = document.querySelector("#birthdayFrame");
    return frame?.contentDocument?.querySelector("#toast")?.textContent.includes("链接已复制");
  });
  await birthdayFrame.locator("#replayButton").click();
  await birthdayFrame.locator("#surpriseButton").waitFor();
  passed("生日暂停、静音、留言弹层、分享与重播控制");

  await page.click("#screen-birthday > .frame-back");
  await page.waitForSelector("#screen-home.is-active");
  const birthdayStopped = await page.evaluate(() => {
    const frame = document.querySelector("#birthdayFrame");
    const audio = frame.contentDocument?.querySelector("#bgm");
    return !audio || (audio.paused && audio.currentTime === 0);
  });
  assert(birthdayStopped, "Birthday music must stop on exit");
  const birthdayAnimationStopped = await page.evaluate(() => {
    const frame = document.querySelector("#birthdayFrame");
    return frame.contentWindow.herBirthday?.getState().running === false;
  });
  assert(birthdayAnimationStopped, "Birthday animation loop must stop on exit");
  passed("生日独立加载、动画、AAC 播放、退出静音与动画循环停止");

  await page.click("#musicBtn");
  await page.click("#musicTrack");
  await page.waitForFunction(() => {
    const audio = document.querySelector("#siteAudio");
    return audio && audio.src.endsWith(".m4a") && !audio.paused && audio.duration > 260;
  }, { timeout: 12000 });
  await page.click("#musicTrack");
  assert(await page.locator("#siteAudio").evaluate((audio) => audio.paused));
  await page.keyboard.press("Escape");
  assert.equal(await page.locator("#musicSheet").getAttribute("aria-hidden"), "true");
  passed("主站完整 AAC 点击加载、播放暂停与 Escape 关闭");

  await page.goto(base, { waitUntil: "networkidle" });
  await page.evaluate(() => navigator.serviceWorker.ready);
  await page.reload({ waitUntil: "networkidle" });
  assert(await page.evaluate(() => Boolean(navigator.serviceWorker.controller)));
  offline = true;
  await context.setOffline(true);
  await page.reload({ waitUntil: "domcontentloaded" });
  await page.waitForSelector("#screen-home.is-active");
  assert.equal(await page.title(), "属于她的小网站");
  await context.setOffline(false);
  offline = false;
  passed("Service Worker 接管与离线重开");

  for (const width of [375, 768, 1024, 1440]) {
    await page.setViewportSize({ width, height: width === 375 ? 812 : 900 });
    await page.goto(base, { waitUntil: "networkidle" });
    const dimensions = await page.evaluate(() => ({
      scroll: document.documentElement.scrollWidth,
      viewport: window.innerWidth,
    }));
    assert(dimensions.scroll <= dimensions.viewport, `Horizontal overflow at ${width}px`);
    if (width === 375) await page.screenshot({ path: path.join(artifacts, "mobile-home.png") });
    if (width === 1440) await page.screenshot({ path: path.join(artifacts, "desktop-home.png") });
  }
  passed("375 / 768 / 1024 / 1440 无横向溢出");

  const iosContext = await browser.newContext({
    viewport: { width: 390, height: 844 },
    isMobile: true,
    hasTouch: true,
    locale: "zh-CN",
    userAgent: "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1",
  });
  const iosPage = await iosContext.newPage();
  iosPage.on("pageerror", (error) => results.pageErrors.push(error.message));
  await iosPage.goto(base, { waitUntil: "networkidle" });
  await iosPage.waitForSelector("#iosInstallTip:not([hidden])");
  assert.equal(await iosPage.locator("link[rel='apple-touch-icon']").getAttribute("href"), "./icons/icon-180.png");
  const iconResponse = await iosPage.request.get(new URL("icons/icon-180.png", base).href);
  assert(iconResponse.ok(), "180px Apple touch icon must exist");
  await iosPage.click("#iosInstallClose");
  assert(await iosPage.locator("#iosInstallTip").evaluate((node) => node.hidden));
  await iosPage.reload({ waitUntil: "networkidle" });
  assert(await iosPage.locator("#iosInstallTip").evaluate((node) => node.hidden));
  await iosContext.close();
  passed("iPhone Safari 安装引导、180 图标与七天关闭记忆");

  assert.deepEqual(results.consoleErrors, [], "Console errors detected");
  assert.deepEqual(results.pageErrors, [], "Runtime errors detected");
  assert.deepEqual(results.httpErrors, [], "HTTP errors detected");
  assert.deepEqual(results.requestFailures, [], "Failed requests detected");
  passed("零控制台错误、零运行异常、零 HTTP 错误、零失败请求");

  results.status = "passed";
} catch (error) {
  results.status = "failed";
  results.failure = error.stack;
  console.error(error);
  process.exitCode = 1;
} finally {
  await writeFile(path.join(artifacts, "results.json"), JSON.stringify(results, null, 2));
  if (browser) await browser.close();
  server.kill("SIGTERM");
}
