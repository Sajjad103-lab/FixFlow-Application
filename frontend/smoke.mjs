import { chromium } from "playwright-core";
import { spawn } from "node:child_process";
import assert from "node:assert/strict";
import { once } from "node:events";
import { createServer } from "node:net";
const probe = createServer().listen(0);
await once(probe, "listening");
const port = String(probe.address().port);
probe.close();
const server = spawn(process.execPath, ["dist/main.js"], {
  cwd: new URL("../", import.meta.url),
  env: {
    ...process.env,
    PORT: port,
    DATABASE_URL: " ",
    SEED_ON_STARTUP: "true",
    JWT_SECRET: "local-test-only-12345678901234567890",
  },
  stdio: ["ignore", "pipe", "inherit"],
});
let browser;
try {
  await new Promise((resolve, reject) => {
    server.once("exit", () => reject(Error("API failed to start")));
    server.stdout.on("data", (chunk) => {
      if (String(chunk).includes("FixFlow API is running")) resolve();
    });
  });
  browser = await chromium.launch({
    channel: process.env.BROWSER_CHANNEL || "msedge",
    headless: true,
  });
  const page = await browser.newPage();
  page.setDefaultTimeout(6000);
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  const click = (name) =>
    page.getByRole("button", { name, exact: true }).click();
  const field = (name) => page.locator('[name="' + name + '"]');
  const fill = (name, value) => field(name).fill(value);
  const email = "browser@fixflow.test";
  const title = "Broken light near entrance";
  async function login(user, password, register = false) {
    await fill("email", user);
    await fill("password", password);
    await click(register ? "Create account" : "Sign in");
    await page.locator(".stats").waitFor();
    if (!register) await page.getByText(title).click();
  }
  await page.goto("http://localhost:" + port);
  await page.getByText("Create an account").click();
  await fill("fullName", "Browser Test");
  await login(email, "Requester123", true);
  await page.getByText("New request").click();
  await fill("title", title);
  await fill("description", "The first ceiling light flickers in the hallway.");
  await field("categoryId").selectOption({ label: "Electrical" });
  await fill("building", "Library");
  await fill("room", "Hallway");
  await click("Submit request");
  await page.getByText("Edit request").waitFor();
  await page.reload();
  await page.getByText("Edit request").waitFor();
  await click("Sign out");
  await login("dispatcher@fixflow.test", "Dispatcher123");
  await field("technicianId").selectOption({ index: 0 });
  await click("Assign technician");
  await page.getByText("Usman Tariq", { exact: true }).waitFor();
  await click("Sign out");
  await login("usman.tech@fixflow.test", "Technician123");
  await click("Start work");
  await fill("resolutionNote", "Replaced the light and tested the switch.");
  await click("Resolve request");
  await page.locator("span.RESOLVED").waitFor();
  await click("Sign out");
  await page.setViewportSize({ width: 375, height: 812 });
  await login(email, "Requester123");
  await click("Close request");
  await field("rating").selectOption("5");
  await click("Send feedback");
  await page.getByText("Feedback · 5/5").waitFor();
  assert(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  );
  assert.deepEqual(errors, []);
  console.log("Three-role browser workflow passed");
} finally {
  server.kill();
  await browser?.close();
}
