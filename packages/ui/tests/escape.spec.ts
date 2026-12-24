import { test, expect, type Page } from "@playwright/test";

// Escape closes one overlay at a time, the last opened first.

test.beforeEach(async ({ page }) => {
  await page.goto("/index.html");
});

async function mount(page: Page, html: string) {
  await page.evaluate(async (markup) => {
    document.body.innerHTML = markup;
    await new Promise((r) => requestAnimationFrame(() => r(null)));
  }, html);
}

const DIALOG = `
  <button id="open-dialog">Open</button>
  <dialog id="dialog" class="dialog" data-sp-toggle="#open-dialog">
    <div class="dialog-panel">
      <button id="open-popover">Popover</button>
      <div id="popover" class="popover" data-sp-toggle="#open-popover">Content</div>
      <button id="open-menu">Menu</button>
      <div id="menu" class="dropdown" data-sp-toggle="#open-menu"><button class="dropdown-item">One</button></div>
      <div id="field" class="input-group"><input id="input" class="input" /></div>
      <div id="combobox" class="combobox" data-sp-toggle="#field">
        <div class="combobox-list"><div class="combobox-item"><input type="radio" name="x" value="1" /> One</div></div>
      </div>
    </div>
  </dialog>`;

for (const [panel, trigger] of [
  ["popover", "#open-popover"],
  ["menu", "#open-menu"],
  ["combobox", "#input"],
]) {
  test(`closes a ${panel} in a dialog before the dialog`, async ({ page }) => {
    await mount(page, DIALOG);
    await page.click("#open-dialog");
    await page.click(trigger);
    await expect(page.locator(`#${panel}`)).toHaveClass(/shown/);
    await page.keyboard.press("Escape");
    await expect(page.locator(`#${panel}`)).not.toHaveClass(/shown|hide/);
    await expect(page.locator("#dialog")).toHaveClass(/shown/);
    await page.keyboard.press("Escape");
    await expect(page.locator("#dialog")).not.toHaveAttribute("open", "");
  });
}

test("closes a menu opened from the action bar before the bar", async ({ page }) => {
  await mount(
    page,
    `<div id="bar" class="action-bar shown"><button id="more" class="btn">More</button></div>
    <div id="menu" class="dropdown" data-sp-toggle="#more"><button class="dropdown-item">One</button></div>`,
  );
  await page.click("#more");
  await expect(page.locator("#menu")).toHaveClass(/shown/);
  await page.keyboard.press("Escape");
  await expect(page.locator("#menu")).not.toHaveClass(/shown/);
  await expect(page.locator("#bar")).toHaveClass(/shown/);
  await page.keyboard.press("Escape");
  await expect(page.locator("#bar")).not.toHaveClass(/shown/);
});

test("closes a menu in the mobile sidebar before the drawer", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 800 });
  await mount(
    page,
    `<button id="toggle">Toggle</button>
    <aside id="sidebar" class="sidebar" data-sp-toggle="#toggle">
      <button id="user">User</button>
      <div id="menu" class="dropdown" data-sp-toggle="#user"><button class="dropdown-item">One</button></div>
    </aside>`,
  );
  await page.click("#toggle");
  await page.click("#user");
  await expect(page.locator("#menu")).toHaveClass(/shown/);
  await page.keyboard.press("Escape");
  await expect(page.locator("#menu")).not.toHaveClass(/shown/);
  await expect(page.locator("#sidebar")).toHaveClass(/shown/);
  await page.keyboard.press("Escape");
  await expect(page.locator("#sidebar")).not.toHaveClass(/shown/);
});

test("closes a dialog opened over an action bar before the bar", async ({ page }) => {
  await mount(page, `<div id="bar" class="action-bar shown"><button class="btn">More</button></div>${DIALOG}`);
  await page.evaluate(() => (window as any).sp.dialog(document.querySelector("#dialog")).show());
  await expect(page.locator("#dialog")).toHaveClass(/shown/);
  await page.keyboard.press("Escape");
  await expect(page.locator("#dialog")).not.toHaveAttribute("open", "");
  await expect(page.locator("#bar")).toHaveClass(/shown/);
  await page.keyboard.press("Escape");
  await expect(page.locator("#bar")).not.toHaveClass(/shown/);
});

test("closes a menu opened by a click from a menubar item", async ({ page }) => {
  await mount(
    page,
    `<div role="menubar"><button id="file" role="menuitem">File</button></div>
    <div id="menu" class="dropdown" data-sp-toggle="#file"><button class="dropdown-item">New</button></div>`,
  );
  await page.click("#file");
  await expect(page.locator("#menu")).toHaveClass(/shown/);
  await page.keyboard.press("Escape");
  await expect(page.locator("#menu")).not.toHaveClass(/shown/);
});

test("a panel that refuses to close keeps the dialog open", async ({ page }) => {
  await mount(page, DIALOG);
  await page.evaluate(() =>
    document.querySelector("#popover")!.addEventListener("sp-beforehide", (e) => e.preventDefault()),
  );
  await page.click("#open-dialog");
  await page.click("#open-popover");
  await expect(page.locator("#popover")).toHaveClass(/shown/);
  await page.keyboard.press("Escape");
  await expect(page.locator("#popover")).toHaveClass(/shown/);
  await expect(page.locator("#dialog")).toHaveClass(/shown/);
});

test("an open overlay removed from the page no longer takes Escape", async ({ page }) => {
  await mount(page, DIALOG);
  await page.click("#open-dialog");
  await page.click("#open-popover");
  await expect(page.locator("#popover")).toHaveClass(/shown/);
  await page.evaluate(() => document.querySelector("#popover")!.remove());
  await page.keyboard.press("Escape");
  await expect(page.locator("#dialog")).not.toHaveAttribute("open", "");
});
