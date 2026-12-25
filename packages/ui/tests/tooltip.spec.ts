import { test, expect, mount, type Page } from "./fixtures";

// Tooltip reuses the popover mechanism (Popoverable + Anchorable) and Togglable,
// but opens only on hover/focus (HoverToShow + HoverOutHide, no ClickToShow) and
// describes its trigger via aria-describedby. These tests verify that reuse.

test.beforeEach(async ({ page }) => {
  await page.goto("/index.html");
});

const BASIC = `
  <button id="trigger" class="btn">Hover me</button>
  <div id="tip" class="tooltip" data-sp-toggle="#trigger">Tooltip text</div>
  <button id="other">Other</button>`;

const tooltip = (page: Page) => page.locator("#tip");

test("opens on hover and enters the top layer", async ({ page }) => {
  await mount(page, BASIC);
  await page.hover("#trigger");
  await expect(tooltip(page)).toHaveClass(/shown/);
  expect(await tooltip(page).evaluate((el) => el.matches(":popover-open"))).toBe(true);
});

test("closes when the pointer leaves", async ({ page }) => {
  await mount(page, BASIC);
  await page.hover("#trigger");
  await expect(tooltip(page)).toHaveClass(/shown/);
  await page.hover("#other");
  await expect(tooltip(page)).not.toHaveClass(/shown/);
});

test("does NOT open on click (no click trigger)", async ({ page }) => {
  await mount(page, BASIC);
  // Dispatch a click WITHOUT hovering first (page.click would move the pointer
  // there and open it via hover). A bare click must not toggle it open.
  await page.evaluate(() =>
    document.getElementById("trigger")!.dispatchEvent(new MouseEvent("click", { bubbles: true })),
  );
  await page.waitForTimeout(120);
  await expect(tooltip(page)).not.toHaveClass(/shown/);
});

test("closes when its trigger is clicked, and stays closed after the pointer leaves", async ({ page }) => {
  await mount(page, BASIC);
  await page.hover("#trigger");
  await expect(tooltip(page)).toHaveClass(/shown/);
  await page.mouse.down();
  await page.waitForTimeout(150);
  await page.mouse.up();
  await expect(tooltip(page)).toHaveClass("tooltip");
  await page.hover("#other");
  await page.waitForTimeout(150);
  await expect(tooltip(page)).toHaveClass("tooltip");
});

test("a text field keeps its tooltip while it is used", async ({ page }) => {
  await mount(page, BASIC.replace('<button id="trigger" class="btn">Hover me</button>', '<input id="trigger" />'));
  await page.click("#trigger");
  await page.keyboard.type("text");
  await page.waitForTimeout(150);
  await expect(tooltip(page)).toHaveClass(/shown/);
  await page.click("#other");
  await expect(tooltip(page)).toHaveClass("tooltip");
});

test("opens from its trigger's own click with data-sp-mode=click", async ({ page }) => {
  await mount(page, BASIC.replace('class="tooltip"', 'class="tooltip" data-sp-mode="click"').replace('class="btn"', `onclick="sp.tooltip(document.getElementById('tip')).show()"`));
  await page.click("#trigger");
  await expect(tooltip(page)).toHaveClass(/shown/);
});

test("opens on keyboard focus and closes on blur", async ({ page, tab }) => {
  await mount(page, BASIC);
  await tab();
  await expect(page.locator("#trigger")).toBeFocused();
  await expect(tooltip(page)).toHaveClass(/shown/);
  await tab();
  await expect(tooltip(page)).toHaveClass("tooltip");
});

test("stays closed when a menu opened with the mouse returns focus to the trigger", async ({ page }) => {
  await mount(page, `${BASIC}
    <div id="menu" class="dropdown" data-sp-toggle="#trigger" style="margin: 0; inset: auto"><button id="item" class="dropdown-item">Item</button></div>`);
  await page.click("#trigger");
  await expect(page.locator("#menu")).toHaveClass(/shown/);
  await page.click("#item");
  await expect(page.locator("#menu")).toHaveClass("dropdown");
  await page.mouse.move(600, 500);
  await page.waitForTimeout(200);
  await expect(tooltip(page)).toHaveClass("tooltip");
});

test("has role=tooltip and describes its trigger", async ({ page }) => {
  await mount(page, BASIC);
  await expect(tooltip(page)).toHaveAttribute("role", "tooltip");
  await expect(page.locator("#trigger")).toHaveAttribute("aria-describedby", "tip");
});

test("describes its trigger without an authored id", async ({ page }) => {
  await mount(page, `
    <button id="trigger" class="btn" aria-describedby="hint">Hover me</button>
    <p id="hint">Hint</p>
    <div class="tooltip" data-sp-toggle="#trigger">Tooltip text</div>`);
  const id = await page.locator(".tooltip").getAttribute("id");
  expect(id).toBeTruthy();
  await expect(page.locator("#trigger")).toHaveAttribute("aria-describedby", `hint ${id}`);
  await page.evaluate(() => document.querySelector(".tooltip")!.remove());
  await expect(page.locator("#trigger")).toHaveAttribute("aria-describedby", "hint");
});

test("an aria-hidden tooltip does not describe its trigger", async ({ page }) => {
  await mount(page, `
    <button id="trigger" class="btn" aria-label="Save">S</button>
    <div class="tooltip" aria-hidden="true" data-sp-toggle="#trigger">Save</div>`);
  await expect(page.locator("#trigger")).not.toHaveAttribute("aria-describedby", /.*/);
  await expect(page.locator(".tooltip")).not.toHaveAttribute("id", /.*/);
});

test("injects an arrow element", async ({ page }) => {
  await mount(page, BASIC);
  await expect(tooltip(page).locator("[data-sp-arrow]")).toHaveCount(1);
});

test("closes on Escape", async ({ page }) => {
  await mount(page, BASIC);
  await page.hover("#trigger");
  await expect(tooltip(page)).toHaveClass(/shown/);
  await page.keyboard.press("Escape");
  await expect(tooltip(page)).not.toHaveClass(/shown/);
});

test("sp.tooltip(el) returns the instance with the public API", async ({ page }) => {
  await mount(page, BASIC);
  const api = await page.evaluate(() => {
    const el = document.querySelector("#tip") as HTMLElement;
    const t = (window as any).sp.tooltip(el);
    return { show: typeof t.show, hide: typeof t.hide, toggle: typeof t.toggle };
  });
  expect(api).toEqual({ show: "function", hide: "function", toggle: "function" });
});

test("removes aria-describedby from the trigger on dispose", async ({ page }) => {
  await mount(page, BASIC);
  await expect(page.locator("#trigger")).toHaveAttribute("aria-describedby", "tip");
  // Detach the tooltip; the persistent trigger must not keep a dangling ref.
  await page.evaluate(() => document.querySelector("#tip")!.remove());
  await page.waitForTimeout(50);
  await expect(page.locator("#trigger")).not.toHaveAttribute("aria-describedby", /.*/);
});

test("removing the tooltip during the hover delay does not throw", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await mount(page, BASIC);
  await page.evaluate(() => {
    document.getElementById("trigger")!.dispatchEvent(new PointerEvent("pointerenter"));
    document.getElementById("tip")!.remove();
  });
  await page.waitForTimeout(150);
  expect(errors).toEqual([]);
});

test("a disconnected tooltip ignores show()", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await mount(page, BASIC);
  await page.evaluate(() => {
    const tip = document.getElementById("tip")!;
    const instance = (window as any).sp.tooltip(tip);
    tip.remove();
    instance.show();
  });
  await page.waitForTimeout(50);
  expect(errors).toEqual([]);
});
