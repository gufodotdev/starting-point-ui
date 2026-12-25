import { test, expect, mount } from "./fixtures";

test.beforeEach(async ({ page }) => {
  await page.goto("/styled.html");
  await page.evaluate(() => document.documentElement.classList.add("dark"));
});

test("native parts of form controls are dark", async ({ page }) => {
  await mount(page, `<input type="date" class="input" /><select class="select"></select><textarea class="textarea"></textarea>`);
  for (const control of ["input", "select", "textarea"]) {
    await expect(page.locator(control)).toHaveCSS("color-scheme", "dark");
  }
});

test("an embedded page keeps its transparent background", async ({ page }) => {
  const shot = async () => (await page.locator("#box").screenshot()).toString("base64");
  await mount(page, `<div id="box" class="h-20 w-40 bg-primary"></div>`);
  const empty = await shot();
  await page.locator("#box").evaluate(
    (box) =>
      new Promise((loaded) => {
        const frame = document.createElement("iframe");
        frame.className = "size-full";
        frame.srcdoc = "<!doctype html><title>Embed</title>";
        frame.onload = loaded;
        box.append(frame);
      }),
  );
  await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
  expect(await shot()).toBe(empty);
});
