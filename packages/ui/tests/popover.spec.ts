import { test, expect, mount, type Page } from "./fixtures";

test.beforeEach(async ({ page }) => {
  await page.goto("/index.html");
});

const BASIC = `
  <button id="trigger" class="btn">Open</button>
  <div id="pop" class="popover" data-sp-toggle="#trigger">
    <p>Popover content</p>
    <button id="inside">Inside</button>
  </div>
  <button id="outside">Outside</button>`;

const HOVER = `
  <button id="trigger" class="btn">Hover</button>
  <div id="pop" class="popover" data-sp-toggle="#trigger" data-sp-mode="hover">
    <p>Hover content</p>
  </div>`;

const popover = (page: Page) => page.locator("#pop");

test("opens from its trigger and enters the top layer", async ({ page }) => {
  await mount(page, BASIC);
  await page.click("#trigger");
  await expect(popover(page)).toHaveClass(/shown/);
  expect(await popover(page).evaluate((el) => el.matches(":popover-open"))).toBe(true);
});

test("toggles closed when the trigger is clicked again", async ({ page }) => {
  await mount(page, BASIC);
  await page.click("#trigger");
  await expect(popover(page)).toHaveClass(/shown/);
  await page.click("#trigger");
  await expect(popover(page)).not.toHaveClass(/shown/);
});

test("the trigger still closes it after a framework rewrites its classes", async ({ page }) => {
  await mount(page, BASIC);
  await page.click("#trigger");
  await expect(popover(page)).toHaveClass(/shown/);
  await popover(page).evaluate((el) => (el.className = "popover"));
  await page.click("#trigger");
  await expect(popover(page)).toBeHidden();
  await page.click("#trigger");
  await expect(popover(page)).toHaveClass(/shown/);
});

test("closes on Escape", async ({ page }) => {
  await mount(page, BASIC);
  await page.click("#trigger");
  await expect(popover(page)).toHaveClass(/shown/);
  await page.keyboard.press("Escape");
  await expect(popover(page)).not.toHaveClass(/shown/);
});

test("closes on an outside click", async ({ page }) => {
  await mount(page, BASIC);
  await page.click("#trigger");
  await expect(popover(page)).toHaveClass(/shown/);
  await page.click("#outside");
  await expect(popover(page)).not.toHaveClass(/shown/);
});

test("data-sp-static skips anchoring and leaves positioning to author CSS", async ({ page }) => {
  await mount(
    page,
    `
    <button id="trigger" class="btn">Open</button>
    <div id="pop" class="popover" data-sp-toggle="#trigger" data-sp-static>
      <p>Static content</p>
    </div>
    <button id="outside">Outside</button>`,
  );
  await page.click("#trigger");
  await expect(popover(page)).toHaveClass(/shown/);
  const styles = await popover(page).evaluate((el) => ({
    left: el.style.left,
    top: el.style.top,
  }));
  expect(styles).toEqual({ left: "", top: "" });
  await page.click("#outside");
  await expect(popover(page)).not.toHaveClass(/shown/);
});

test("stays open when clicking inside the panel", async ({ page }) => {
  await mount(page, BASIC);
  await page.click("#trigger");
  await expect(popover(page)).toHaveClass(/shown/);
  await page.click("#inside");
  await expect(popover(page)).toHaveClass(/shown/);
});

test("a press inside that focuses what is around the popover keeps it open", async ({ page }) => {
  await mount(page, `
    <div id="around" tabindex="-1">
      <button id="trigger">Open</button>
      <div id="pop" class="popover" data-sp-toggle="#trigger"><p id="text">Text</p><button id="save">Save</button></div>
    </div>`);
  await page.evaluate(() => {
    document.querySelector("#save")!.addEventListener("click", () => ((window as any).saved = true));
  });
  await page.click("#trigger");
  await expect(popover(page)).toHaveClass(/shown/);
  await page.click("#text", { delay: 50 });
  await expect(page.locator("#around")).toBeFocused();
  await expect(popover(page)).toHaveClass(/shown/);
  await page.click("#save", { delay: 50 });
  expect(await page.evaluate(() => (window as any).saved)).toBe(true);
  await expect(popover(page)).toHaveClass(/shown/);
});

test("closes when the keyboard moves to what is around the popover", async ({ page, tab }) => {
  await mount(page, `<div id="around" tabindex="0">${BASIC}</div>`);
  await page.focus("#trigger");
  await page.keyboard.press("Enter");
  await expect(popover(page)).toHaveClass(/shown/);
  await tab({ shift: true });
  await expect(page.locator("#around")).toBeFocused();
  await expect(popover(page)).toHaveClass("popover");
});

test("a dismiss button closes the popover, not the dialog around it", async ({ page }) => {
  await mount(page, `
    <dialog id="dialog" class="dialog shown">
      <button id="trigger">Open</button>
      <div id="pop" class="popover" data-sp-toggle="#trigger"><button id="done" data-sp-dismiss>Done</button></div>
    </dialog>`);
  await page.click("#trigger");
  await expect(popover(page)).toHaveClass(/shown/);
  await page.click("#done");
  await expect(popover(page)).toHaveClass("popover");
  await expect(page.locator("#dialog")).toHaveClass("dialog shown");
  await expect(page.locator("#trigger")).toBeFocused();
});

test("opening leaves focus in a text field that a tap kept focused, and alone for a click from code", async ({ page }) => {
  await mount(page, `<input id="field" /><div id="around" tabindex="-1">${BASIC}</div>`);
  const click = (detail: number) =>
    page.locator("#trigger").evaluate((el, detail) => {
      el.dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true, detail }));
    }, detail);
  await page.focus("#field");
  await click(1);
  await expect(popover(page)).toHaveClass(/shown/);
  await expect(page.locator("#field")).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(popover(page)).toHaveClass("popover");
  await page.focus("#around");
  await click(0);
  await expect(popover(page)).toHaveClass(/shown/);
  await expect(page.locator("#around")).toBeFocused();
});

test("stays below a trigger near the edge, and flips up only without room", async ({ page }) => {
  const at = (top: string) => `
    <button id="trigger" style="position: fixed; left: 8px; top: ${top}; width: 80px; height: 36px">Open</button>
    <div id="pop" class="popover" data-sp-toggle="#trigger" style="margin: 0; inset: auto; width: 300px; height: 120px">Content</div>`;
  await mount(page, at("8px"));
  await page.click("#trigger");
  await expect(popover(page)).toHaveAttribute("data-sp-side", "bottom");
  await expect.poll(async () => (await popover(page).boundingBox())!.x).toBe(8);
  await mount(page, at("calc(100vh - 44px)"));
  await page.click("#trigger");
  await expect(popover(page)).toHaveAttribute("data-sp-side", "top");
});

test("stays open behind a dialog opened from inside it", async ({ page }) => {
  await mount(
    page,
    `${BASIC}<dialog id="dialog" class="dialog" data-sp-toggle="#inside"><div class="dialog-panel"><input id="field" /></div></dialog>`,
  );
  await page.click("#trigger");
  await expect(popover(page)).toHaveClass(/shown/);
  await page.click("#inside");
  await expect(page.locator("#dialog")).toHaveClass(/shown/);
  await expect(page.locator("#field")).toBeFocused();
  await expect(popover(page)).toHaveClass(/shown/);
});

test("closes when focus moves outside", async ({ page, tab }) => {
  await mount(page, BASIC);
  await page.click("#trigger");
  await expect(popover(page)).toHaveClass(/shown/);
  await page.focus("#inside");
  await tab();
  await expect(popover(page)).not.toHaveClass(/shown/);
});

test("stays open when focus moves back to the trigger", async ({ page, tab }) => {
  await mount(page, BASIC);
  await page.click("#trigger");
  await expect(popover(page)).toHaveClass(/shown/);
  await page.focus("#inside");
  await tab({ shift: true });
  expect(await page.evaluate(() => document.activeElement?.id)).toBe("trigger");
  await expect(popover(page)).toHaveClass(/shown/);
});

test("emits the lifecycle events in order", async ({ page }) => {
  await mount(page, BASIC);
  const events = await page.evaluate(async () => {
    const el = document.querySelector("#pop") as HTMLElement;
    const seen: string[] = [];
    for (const type of ["beforeshow", "show", "shown", "beforehide", "hide", "hidden"]) {
      el.addEventListener(`sp-${type}`, () => seen.push(type));
    }
    const p = (window as any).sp.popover(el);
    p.show();
    await new Promise((r) => setTimeout(r, 300));
    p.hide();
    await new Promise((r) => setTimeout(r, 300));
    return seen;
  });
  expect(events).toEqual(["beforeshow", "show", "shown", "beforehide", "hide", "hidden"]);
});

test("syncs aria-expanded on the trigger", async ({ page }) => {
  await mount(page, BASIC);
  const trigger = page.locator("#trigger");
  await expect(trigger).toHaveAttribute("aria-expanded", "false");
  await page.click("#trigger");
  await expect(trigger).toHaveAttribute("aria-expanded", "true");
  await page.keyboard.press("Escape");
  await expect(trigger).toHaveAttribute("aria-expanded", "false");
});

// WAI-ARIA non-modal dialog semantics (Radix-style popover):
// https://www.w3.org/WAI/ARIA/apg/patterns/dialog-modal/
test.describe("WAI-ARIA compliance", () => {
  test("applies dialog semantics automatically", async ({ page }) => {
    await mount(page, BASIC);
    const trigger = page.locator("#trigger");
    await expect(trigger).toHaveAttribute("aria-haspopup", "dialog");
    await expect(trigger).toHaveAttribute("aria-controls", "pop");
    await expect(popover(page)).toHaveAttribute("role", "dialog");
    await expect(popover(page)).toHaveAttribute("aria-labelledby", "trigger");
  });

  test("returns focus to the trigger when closed from inside", async ({ page }) => {
    await mount(page, BASIC);
    await page.click("#trigger");
    await expect(popover(page)).toHaveClass(/shown/);
    await page.focus("#inside");
    await page.keyboard.press("Escape");
    await page.waitForFunction(() => !document.querySelector("#pop")!.matches(":popover-open"));
    expect(await page.evaluate(() => document.activeElement?.id)).toBe("trigger");
  });
});

test("sp.popover(el) returns the instance with the public API", async ({ page }) => {
  await mount(page, BASIC);
  const api = await page.evaluate(() => {
    const el = document.querySelector("#pop") as HTMLElement;
    const p = (window as any).sp.popover(el);
    return { show: typeof p.show, hide: typeof p.hide, toggle: typeof p.toggle };
  });
  expect(api).toEqual({ show: "function", hide: "function", toggle: "function" });
});

test.describe("hover mode", () => {
  test("stays open when the trigger is clicked, until the pointer leaves", async ({ page }) => {
    await mount(page, HOVER);
    await page.hover("#trigger");
    await expect(popover(page)).toHaveClass(/shown/);
    await page.click("#trigger");
    await page.waitForTimeout(200);
    await expect(popover(page)).toHaveClass(/shown/);
    await page.mouse.move(0, 0);
    await expect(popover(page)).toHaveClass("popover");
  });

  test("stays closed when Escape returns focus to the trigger", async ({ page, tab }) => {
    await mount(page, HOVER.replace("<p>Hover content</p>", '<button id="inside">Inside</button>'));
    await tab();
    await expect(popover(page)).toHaveClass(/shown/);
    await tab();
    await expect(page.locator("#inside")).toBeFocused();
    await page.keyboard.press("Escape");
    await expect(page.locator("#trigger")).toBeFocused();
    await page.waitForTimeout(150);
    await expect(popover(page)).toHaveClass("popover");
  });

  test("opens on pointer enter and closes on leave", async ({ page }) => {
    await mount(page, HOVER);
    await page.hover("#trigger");
    await expect(popover(page)).toHaveClass(/shown/);
    // move the pointer well away from trigger and panel
    await page.mouse.move(0, 0);
    await expect(popover(page)).not.toHaveClass(/shown/);
  });
});

test("popovers that open each other close one by one", async ({ page }) => {
  await mount(page, `
    <div id="a" class="popover" data-sp-toggle="#to-a"><button id="to-b">B</button></div>
    <div id="b" class="popover" data-sp-toggle="#to-b"><button id="to-a">A</button></div>`);
  await page.evaluate(() => (window as any).sp.popover(document.querySelector("#a")).show());
  await page.click("#to-b");
  await expect(page.locator("#b")).toHaveClass(/shown/);
  await page.focus("#to-a");
  await page.keyboard.press("Escape");
  await expect(page.locator("#b")).not.toHaveClass(/shown/);
  await page.focus("#to-b");
  await page.keyboard.press("Escape");
  await expect(page.locator(":popover-open")).toHaveCount(0);
});
