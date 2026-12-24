import { test, expect, mount, type Page } from "./fixtures";

test.beforeEach(async ({ page }) => {
  await page.goto("/index.html");
});

// .shown is removed when the exit animation starts; el.close() (and the native
// focus return) only runs after it finishes. Wait for the real close.
async function waitClosed(page: Page) {
  await page.waitForFunction(
    () => !(document.querySelector("dialog.dialog") as HTMLDialogElement).open,
  );
}

const BASIC = `
  <button id="trigger" class="btn">Open</button>
  <dialog class="dialog" data-sp-toggle="#trigger">
    <h2 class="dialog-title">Title</h2>
    <p class="dialog-description">Description</p>
    <button id="dismiss" data-sp-dismiss>Close</button>
  </dialog>`;

const STATIC = `
  <button id="trigger" class="btn">Open</button>
  <dialog class="dialog" data-sp-toggle="#trigger" data-sp-static>
    <h2 class="dialog-title">Title</h2>
    <button id="dismiss" data-sp-dismiss>Close</button>
  </dialog>`;

const dialog = (page: Page) => page.locator("dialog.dialog");

const activeId = (page: Page) => page.evaluate(() => document.activeElement?.id ?? null);

test("opens from its trigger and settles to .shown", async ({ page }) => {
  await mount(page, BASIC);
  await page.click("#trigger");
  await expect(dialog(page)).toHaveClass(/shown/);
  expect(await dialog(page).evaluate((el: HTMLDialogElement) => el.open)).toBe(true);
});

test("settles an authored .shown dialog into a real modal", async ({ page }) => {
  await mount(page, BASIC.replace('class="dialog"', 'class="dialog shown"'));
  await expect(dialog(page)).toHaveClass(/shown/);
  expect(
    await dialog(page).evaluate((el: HTMLDialogElement) => el.open && el.matches(":modal")),
  ).toBe(true);
  await page.keyboard.press("Escape");
  await waitClosed(page);
  await expect(dialog(page)).not.toHaveClass(/shown/);
});

test("closes from a dismiss button", async ({ page }) => {
  await mount(page, BASIC);
  await page.click("#trigger");
  await expect(dialog(page)).toHaveClass(/shown/);
  await page.click("#dismiss");
  await expect(dialog(page)).not.toHaveClass(/shown/);
  await expect(dialog(page)).toHaveJSProperty("open", false);
});

test("closing with the mouse gives focus back without a focus ring", async ({ page }) => {
  await mount(page, BASIC);
  await page.click("#trigger");
  await expect(dialog(page)).toHaveClass(/shown/);
  await page.click("#dismiss");
  await waitClosed(page);
  await expect(page.locator("#trigger")).toBeFocused();
  expect(await page.locator("#trigger").evaluate((el) => el.matches(":focus-visible"))).toBe(false);
});

test("closes from a dismiss button rendered after it opened", async ({ page }) => {
  await mount(page, BASIC.replace('<button id="dismiss" data-sp-dismiss>Close</button>', '<div id="body">Loading</div>'));
  await page.click("#trigger");
  await page.evaluate(() => {
    document.getElementById("body")!.innerHTML = '<button id="dismiss" data-sp-dismiss>Close</button>';
  });
  await page.click("#dismiss");
  await expect(dialog(page)).not.toHaveClass(/shown/);
});

test("a dismiss button closes only the dialog it sits in", async ({ page }) => {
  await mount(page, `
    <button id="trigger" class="btn">Open</button>
    <dialog id="outer" class="dialog" data-sp-toggle="#trigger">
      <button id="inner-trigger">More</button>
      <dialog id="inner" class="dialog" data-sp-toggle="#inner-trigger"><button id="dismiss" data-sp-dismiss>Close</button></dialog>
    </dialog>`);
  await page.click("#trigger");
  await page.click("#inner-trigger");
  await page.click("#dismiss");
  await expect(page.locator("#inner")).not.toHaveClass(/shown/);
  await expect(page.locator("#outer")).toHaveClass(/shown/);
});

test("closes on Escape", async ({ page }) => {
  await mount(page, BASIC);
  await page.click("#trigger");
  await expect(dialog(page)).toHaveClass(/shown/);
  await page.keyboard.press("Escape");
  await expect(dialog(page)).not.toHaveClass(/shown/);
});

test("closes when the backdrop (the dialog element itself) is clicked", async ({ page }) => {
  await mount(page, BASIC);
  await page.click("#trigger");
  await expect(dialog(page)).toHaveClass(/shown/);
  // A backdrop click reports the <dialog> element itself as the target.
  await dialog(page).dispatchEvent("click");
  await expect(dialog(page)).not.toHaveClass(/shown/);
});

test("stays open when a text selection ends over the backdrop", async ({ page }) => {
  await mount(page, BASIC);
  await page.click("#trigger");
  await expect(dialog(page)).toHaveClass(/shown/);
  const box = (await page.locator(".dialog-description").boundingBox())!;
  await page.mouse.move(box.x + 20, box.y + 5);
  await page.mouse.down();
  await page.mouse.move(2, 2, { steps: 4 });
  await page.mouse.up();
  await expect(dialog(page)).toHaveClass(/shown/);

  await page.mouse.click(2, 2);
  await waitClosed(page);
});

test("stays open when a file picker inside is cancelled", async ({ page }) => {
  await mount(page, BASIC.replace("Description</p>", 'Description</p><input id="file" type="file" />'));
  await page.click("#trigger");
  await expect(dialog(page)).toHaveClass(/shown/);
  await page.locator("#file").dispatchEvent("cancel");
  await expect(dialog(page)).toHaveClass(/shown/);
});

test("closes markup that arrives open", async ({ page }) => {
  await mount(page, BASIC.replace('class="dialog"', 'class="dialog shown" open'));
  await page.click("#dismiss");
  await waitClosed(page);
  await expect(dialog(page)).toHaveClass("dialog");
});

test("closes and reopens after a framework rewrites its classes", async ({ page }) => {
  await mount(page, BASIC);
  for (let i = 0; i < 2; i++) {
    await page.click("#trigger");
    await expect(dialog(page)).toHaveClass(/shown/);
    await dialog(page).evaluate((el) => (el.className = "dialog busy"));
    await page.keyboard.press("Escape");
    await waitClosed(page);
  }
});

for (const [how, close] of [
  ["el.close()", (page: Page) => page.evaluate(() => document.querySelector("dialog")!.close())],
  ['a method="dialog" form', (page: Page) => page.click("#save")],
] as const) {
  test(`${how} settles it closed, and it opens again`, async ({ page }) => {
    await mount(page, BASIC.replace("Description</p>", 'Description</p><form method="dialog"><button id="save">Save</button></form>'));
    await page.evaluate(() => {
      const log: string[] = ((window as any).log = []);
      for (const type of ["hide", "hidden"]) document.addEventListener(`sp-${type}`, () => log.push(type));
    });
    for (let i = 0; i < 2; i++) {
      await page.click("#trigger");
      await expect(dialog(page)).toHaveClass(/shown/);
      await close(page);
      await expect(dialog(page)).toHaveClass("dialog");
      await expect(page.locator("#trigger")).toHaveAttribute("aria-expanded", "false");
      expect(await activeId(page)).toBe("trigger");
    }
    expect(await page.evaluate(() => (window as any).log)).toEqual(["hide", "hidden", "hide", "hidden"]);
  });
}

test.describe("opened from a menu item", () => {
  const MENU = `
    <button id="menu-trigger">Actions</button>
    <div id="menu" class="dropdown" data-sp-toggle="#menu-trigger">
      <button id="more" class="dropdown-item">More</button>
      <button id="trigger" class="dropdown-item">Delete</button>
    </div>
    <div id="sub" class="dropdown dropdown-sub" data-sp-toggle="#more" data-sp-mode="hover">
      <button id="scripted" class="dropdown-item" onclick="sp.dialog(document.querySelector('dialog')).show()">Rename</button>
    </div>
    ${BASIC.replace('<button id="trigger" class="btn">Open</button>', "")}`;

  test("returns focus to the menu's trigger", async ({ page }) => {
    await mount(page, MENU);
    await page.focus("#menu-trigger");
    await page.keyboard.press("ArrowUp");
    await page.keyboard.press("Enter");
    await expect(dialog(page)).toHaveClass(/shown/);
    await page.keyboard.press("Escape");
    await waitClosed(page);
    await expect(page.locator("#menu-trigger")).toBeFocused();
  });

  test("returns focus through a submenu, also without a trigger of its own", async ({ page }) => {
    await mount(page, MENU);
    await page.click("#menu-trigger");
    await page.hover("#more");
    await page.click("#scripted");
    await expect(dialog(page)).toHaveClass(/shown/);
    await page.click("#dismiss");
    await waitClosed(page);
    await expect(page.locator("#menu-trigger")).toBeFocused();
  });
});

test("returns focus to a hover menu without opening it, also when the dialog is removed", async ({ page, tab }) => {
  await mount(page, `
    <button id="menu-trigger">Actions</button>
    <div id="menu" class="dropdown" data-sp-toggle="#menu-trigger" data-sp-mode="hover"><button id="trigger" class="dropdown-item">Delete</button></div>
    ${BASIC.replace('<button id="trigger" class="btn">Open</button>', "")}`);
  await page.evaluate(() => document.addEventListener("sp-hidden", (e) => (e.target as HTMLElement).matches("dialog") && (e.target as HTMLElement).remove()));
  await tab();
  await page.keyboard.press("ArrowDown");
  await page.keyboard.press("Enter");
  await expect(dialog(page)).toHaveClass(/shown/);
  await page.keyboard.press("Escape");
  await expect(dialog(page)).toHaveCount(0);
  await expect(page.locator("#menu-trigger")).toBeFocused();
  await page.waitForTimeout(150);
  await expect(page.locator("#menu")).toHaveClass("dropdown");
});

test("leaves focus alone when a listener moved it on close", async ({ page }) => {
  await mount(page, `${BASIC}<button id="next">Next</button>`);
  await page.evaluate(() =>
    document.querySelector("dialog")!.addEventListener("sp-hidden", () => document.getElementById("next")!.focus()),
  );
  await page.click("#trigger");
  await page.click("#dismiss");
  await waitClosed(page);
  await page.waitForTimeout(50);
  await expect(page.locator("#next")).toBeFocused();
});

test("a refused close leaves the trigger expanded", async ({ page }) => {
  await mount(page, BASIC);
  await page.evaluate(() => document.addEventListener("sp-beforehide", (e) => e.preventDefault()));
  await page.click("#trigger");
  await page.click("#dismiss");
  await expect(dialog(page)).toHaveClass(/shown/);
  await expect(page.locator("#trigger")).toHaveAttribute("aria-expanded", "true");
});

test("emits the lifecycle events in order", async ({ page }) => {
  await mount(page, BASIC);
  const events = await page.evaluate(async () => {
    const el = document.querySelector("dialog.dialog") as HTMLElement;
    const seen: string[] = [];
    for (const type of ["beforeshow", "show", "shown", "beforehide", "hide", "hidden"]) {
      el.addEventListener(`sp-${type}`, () => seen.push(type));
    }
    (window as any).sp.dialog(el).show();
    await new Promise((r) => setTimeout(r, 400));
    (window as any).sp.dialog(el).hide();
    await new Promise((r) => setTimeout(r, 400));
    return seen;
  });
  expect(events).toEqual(["beforeshow", "show", "shown", "beforehide", "hide", "hidden"]);
});

test("sp-beforeshow is cancelable", async ({ page }) => {
  await mount(page, BASIC);
  await page.evaluate(() => {
    const el = document.querySelector("dialog.dialog") as HTMLElement;
    el.addEventListener("sp-beforeshow", (e) => e.preventDefault());
  });
  await page.click("#trigger");
  await expect(dialog(page)).not.toHaveClass(/shown/);
  await expect(page.locator("#trigger")).toHaveAttribute("aria-expanded", "false");
});

test("sp.dialog(el) returns the instance with the public API", async ({ page }) => {
  await mount(page, BASIC);
  const api = await page.evaluate(() => {
    const el = document.querySelector("dialog.dialog") as HTMLElement;
    const d = (window as any).sp.dialog(el);
    return { show: typeof d.show, hide: typeof d.hide, toggle: typeof d.toggle };
  });
  expect(api).toEqual({ show: "function", hide: "function", toggle: "function" });
});

test.describe("static", () => {
  test("a backdrop click does not close it and fires sp-hideprevented", async ({ page }) => {
    await mount(page, STATIC);
    await page.click("#trigger");
    await expect(dialog(page)).toHaveClass(/shown/);

    const prevented = await page.evaluate(async () => {
      const el = document.querySelector("dialog.dialog") as HTMLElement;
      let fired = false;
      el.addEventListener("sp-hideprevented", () => (fired = true));
      el.dispatchEvent(new MouseEvent("click", { bubbles: true }));
      await new Promise((r) => setTimeout(r, 50));
      return fired;
    });

    expect(prevented).toBe(true);
    await expect(dialog(page)).toHaveClass(/shown/);
  });

  test("Escape still closes it", async ({ page }) => {
    await mount(page, STATIC);
    await page.click("#trigger");
    await expect(dialog(page)).toHaveClass(/shown/);
    await page.keyboard.press("Escape");
    await expect(dialog(page)).not.toHaveClass(/shown/);
  });
});

// WAI-ARIA Dialog (Modal) pattern:
// https://www.w3.org/WAI/ARIA/apg/patterns/dialog-modal/
test.describe("WAI-ARIA compliance", () => {
  test("exposes role=dialog and aria-modal when open", async ({ page }) => {
    await mount(page, BASIC);
    await page.click("#trigger");
    const el = dialog(page);
    expect(await el.evaluate((d) => d.matches(":modal"))).toBe(true);
    expect(await el.evaluate((d) => d.getAttribute("role") ?? "dialog")).toBe("dialog");
  });

  test("wires aria-labelledby and aria-describedby to the title and description", async ({ page }) => {
    await mount(page, BASIC);
    const d = dialog(page);
    const labelledby = await d.getAttribute("aria-labelledby");
    const describedby = await d.getAttribute("aria-describedby");
    expect(labelledby).toBeTruthy();
    expect(describedby).toBeTruthy();
    expect(await d.locator(".dialog-title").getAttribute("id")).toBe(labelledby);
    expect(await d.locator(".dialog-description").getAttribute("id")).toBe(describedby);
  });

  test("toggles aria-expanded on the trigger", async ({ page }) => {
    await mount(page, BASIC);
    const trigger = page.locator("#trigger");
    await expect(trigger).toHaveAttribute("aria-expanded", "false");
    await page.click("#trigger");
    await expect(trigger).toHaveAttribute("aria-expanded", "true");
    await page.click("#dismiss");
    await expect(trigger).toHaveAttribute("aria-expanded", "false");
  });

  test("moves focus into the dialog on open", async ({ page }) => {
    await mount(page, BASIC);
    await page.click("#trigger");
    await expect(dialog(page)).toHaveClass(/shown/);
    const inside = await page.evaluate(() => {
      const d = document.querySelector("dialog.dialog")!;
      return d.contains(document.activeElement);
    });
    expect(inside).toBe(true);
  });

  // No Tab-cycle test: the native showModal() trap can't be driven by synthetic
  // Tab. The :modal assertion above is its precondition; cycling is verified by hand.

  test("returns focus to the trigger on close", async ({ page }) => {
    await mount(page, BASIC);
    await page.click("#trigger");
    await expect(dialog(page)).toHaveClass(/shown/);
    await page.click("#dismiss");
    await waitClosed(page);
    expect(await activeId(page)).toBe("trigger");
  });

  test("returns focus to the trigger after Escape", async ({ page }) => {
    await mount(page, BASIC);
    await page.click("#trigger");
    await expect(dialog(page)).toHaveClass(/shown/);
    await page.keyboard.press("Escape");
    await waitClosed(page);
    expect(await activeId(page)).toBe("trigger");
  });
});
