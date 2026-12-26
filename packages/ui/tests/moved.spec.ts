import { test, expect, mount, type Page } from "./fixtures";

// Frameworks take open panels off the page and put them back when a list is
// sorted, and htmx restores a saved page for the Back button. The browser closes
// such a panel without an event, or leaves a dialog open that is no longer modal.

test.beforeEach(async ({ page }) => {
  await page.goto("/index.html");
});

const DIALOG = `
  <dialog id="dialog" class="dialog" data-sp-toggle="#trigger">
    <h2 class="dialog-title">Title</h2>
    <button id="close" data-sp-dismiss>Close</button>
    <input id="field">
  </dialog>`;
const MENU = `
  <div id="menu" class="dropdown" data-sp-toggle="#trigger">
    <button class="dropdown-item" id="edit">Edit</button>
    <button class="dropdown-item" id="delete">Delete</button>
  </div>`;
const TOOLTIP = `<div id="tooltip" class="tooltip" data-sp-toggle="#trigger">Tip</div>`;

const rows = (panel: string) => `
  <div id="rows">
    <div id="first"><button id="trigger" class="btn">Open</button>${panel}</div>
    <div id="second"><button id="other">Other</button></div>
  </div>`;

const move = (page: Page) =>
  page.evaluate(() => document.querySelector("#rows")!.append(document.querySelector("#first")!));
const frames = (page: Page) =>
  page.evaluate(() => new Promise<void>((r) => requestAnimationFrame(() => requestAnimationFrame(() => r()))));
const is = (page: Page, id: string, selector: string) =>
  page.locator(id).evaluate((el, s) => el.matches(s), selector);
const active = (page: Page) => page.evaluate(() => document.activeElement?.id);
const display = (page: Page, value: string) =>
  page.evaluate((v) => (document.querySelector<HTMLElement>("#first")!.style.display = v), value);
const logEvents = (page: Page, id: string) =>
  page.locator(id).evaluate((el) => {
    const log: string[] = [];
    for (const type of ["beforeshow", "show", "shown", "beforehide", "hide", "hidden"]) {
      el.addEventListener(`sp-${type}`, () => log.push(type));
    }
    Object.assign(window, { log });
  });
const events = (page: Page) => page.evaluate(() => (window as any).log);

test("a dialog whose row moves stays modal and keeps the focus", async ({ page }) => {
  await mount(page, rows(DIALOG));
  await page.click("#trigger");
  await expect(page.locator("#dialog")).toHaveClass(/shown/);
  await page.focus("#field");
  await logEvents(page, "#dialog");
  await move(page);
  await frames(page);
  expect(await is(page, "#dialog", ":modal")).toBe(true);
  expect(await active(page)).toBe("field");
  expect(await events(page)).toEqual([]);

  await page.keyboard.press("Escape");
  await expect(page.locator("#dialog")).toHaveJSProperty("open", false);
  await expect(page.locator("#trigger")).toBeFocused();
  await expect(page.locator("#trigger")).toHaveAttribute("aria-expanded", "false");
});

test("a dialog that is taken off the page and put back later is modal again", async ({ page }) => {
  await mount(page, rows(DIALOG));
  await page.click("#trigger");
  await expect(page.locator("#dialog")).toHaveClass(/shown/);
  await page.evaluate(async () => {
    const row = document.querySelector("#first")!;
    row.remove();
    await new Promise((r) => setTimeout(r, 50));
    document.querySelector("#rows")!.prepend(row);
  });
  await frames(page);
  expect(await is(page, "#dialog", ":modal")).toBe(true);
  await page.click("#close");
  await expect(page.locator("#dialog")).toHaveJSProperty("open", false);
});

test("a menu whose row moves stays open with its keyboard focus", async ({ page }) => {
  await mount(page, rows(MENU));
  await page.focus("#trigger");
  await page.keyboard.press("Enter");
  await expect(page.locator("#edit")).toBeFocused();
  await expect(page.locator("#menu")).toHaveClass(/shown/);
  await logEvents(page, "#menu");
  await move(page);
  await frames(page);
  expect(await is(page, "#menu", ":popover-open")).toBe(true);
  expect(await events(page)).toEqual([]);
  await page.keyboard.press("ArrowDown");
  await expect(page.locator("#delete")).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(page.locator("#trigger")).toBeFocused();
});

test("a menu in a dialog that moves stays on top of it", async ({ page }) => {
  const menu = MENU.replace("#trigger", "#menu-trigger");
  await mount(page, rows(DIALOG.replace("<input", `<button id="menu-trigger">Menu</button>${menu}<input`)));
  await page.click("#trigger");
  await page.click("#menu-trigger");
  await expect(page.locator("#menu")).toHaveClass(/shown/);
  await move(page);
  await frames(page);
  await page.click("#delete");
  await expect(page.locator("#menu")).not.toHaveClass(/shown/);
  expect(await is(page, "#dialog", ":modal")).toBe(true);
});

test("toasts stay visible in a dialog that moves", async ({ page }) => {
  await mount(page, rows(DIALOG));
  await page.click("#trigger");
  await page.evaluate(() => (window as any).sp.toast("Saved", { duration: 0 }));
  await expect(page.getByText("Saved")).toBeVisible();
  await move(page);
  await frames(page);
  await expect(page.getByText("Saved")).toBeVisible();
});

test("a tooltip leaves once its row has moved away from the pointer", async ({ page }) => {
  await mount(page, rows(TOOLTIP));
  await page.hover("#trigger");
  await expect(page.locator("#tooltip")).toHaveClass(/shown/);
  await page.evaluate(() => (document.querySelector("#second") as HTMLElement).style.setProperty("height", "200px"));
  await move(page);
  await expect(page.locator("#tooltip")).not.toHaveClass(/shown/);
});

test("a dialog that is closed as its row moves stays closed", async ({ page }) => {
  await page.goto("/styled.html");
  await mount(page, rows(DIALOG));
  await page.click("#trigger");
  await expect(page.locator("#dialog")).toHaveClass(/shown/);
  await page.evaluate(() => {
    document.querySelector<HTMLDialogElement>("#dialog")!.close();
    document.querySelector("#rows")!.append(document.querySelector("#first")!);
  });
  await expect(page.locator("#dialog")).toHaveAttribute("class", "dialog");
  await expect(page.locator("#dialog")).toHaveJSProperty("open", false);
});

test("a dialog opened from one that moves stays on top of it", async ({ page }) => {
  await mount(page, `
    ${rows(DIALOG.replace("<input", '<button id="ask">Ask</button><input'))}
    <dialog id="confirm" class="dialog" data-sp-toggle="#ask"><button id="yes" data-sp-dismiss>Yes</button></dialog>`);
  await page.click("#trigger");
  await page.click("#ask");
  await expect(page.locator("#confirm")).toHaveClass(/shown/);
  await page.focus("#yes");
  await move(page);
  await frames(page);
  expect(await active(page)).toBe("yes");
  await page.click("#yes");
  await expect(page.locator("#confirm")).toHaveJSProperty("open", false);
  await page.click("#close");
  await expect(page.locator("#dialog")).toHaveJSProperty("open", false);
});

// React's Activity hides the page that was left, and may move it as well.
for (const name of ["dialog", "sheet", "drawer"]) {
  test(`a ${name} that is hidden as it moves leaves the page usable`, async ({ page }) => {
    await page.goto("/styled.html");
    const panel = `<dialog id="dialog" class="${name}" data-sp-toggle="#trigger"><div class="${name}-panel"><input id="field"></div></dialog>`;
    await mount(page, `${rows(panel)}<button id="page">Page</button>`);
    await page.click("#trigger");
    await expect(page.locator("#dialog")).toHaveClass(/shown/);
    await page.evaluate(() => (window as any).sp.toast("Before", { duration: 0 }));
    await logEvents(page, "#dialog");
    await display(page, "none");
    await move(page);
    await frames(page);
    await page.click("#page");
    await expect(page.locator("html")).not.toHaveCSS("overflow-y", "hidden");
    await page.evaluate(() => (window as any).sp.toast("After", { duration: 0 }));
    await expect(page.getByText("Before")).toBeVisible();
    await expect(page.getByText("After")).toBeVisible();
    expect(await events(page)).toEqual([]);

    await display(page, "");
    await expect.poll(() => is(page, "#dialog", ":modal")).toBe(true);
    await expect(page.locator("html")).toHaveCSS("overflow-y", "hidden");
    await page.keyboard.press("Escape");
    await expect(page.locator("#dialog")).toHaveJSProperty("open", false);
    await expect(page.locator("html")).not.toHaveCSS("overflow-y", "hidden");
  });
}

test("a dialog that was hidden as it moved is modal again once it is seen", async ({ page }) => {
  await mount(page, rows(DIALOG));
  await page.click("#trigger");
  await expect(page.locator("#dialog")).toHaveClass(/shown/);
  await logEvents(page, "#dialog");
  await display(page, "none");
  await move(page);
  await frames(page);
  expect(await is(page, "#dialog", ":modal")).toBe(false);
  await display(page, "");
  await expect.poll(() => is(page, "#dialog", ":modal")).toBe(true);
  expect(await events(page)).toEqual([]);
  await page.keyboard.press("Escape");
  await expect(page.locator("#dialog")).toHaveJSProperty("open", false);
});

test("a hidden dialog leaves the page usable when its trigger is replaced", async ({ page }) => {
  await mount(page, `${rows(DIALOG)}<button id="page">Page</button>`);
  await page.click("#trigger");
  await expect(page.locator("#dialog")).toHaveClass(/shown/);
  await display(page, "none");
  await move(page);
  await page.evaluate(() => document.querySelector("#trigger")!.replaceWith(Object.assign(document.createElement("button"), { id: "trigger" })));
  await frames(page);
  await page.click("#page");
  await display(page, "");
  await expect.poll(() => is(page, "#dialog", ":modal")).toBe(true);
});

test("Escape closes a dialog whose outer dialog is hidden as it moves", async ({ page }) => {
  await mount(page, `
    ${rows(DIALOG.replace("<input", '<button id="ask">Ask</button><input'))}
    <dialog id="confirm" class="dialog" data-sp-toggle="#ask"><button id="yes">Yes</button></dialog>`);
  await page.click("#trigger");
  await page.click("#ask");
  await expect(page.locator("#confirm")).toHaveClass(/shown/);
  await display(page, "none");
  await move(page);
  await frames(page);
  await page.keyboard.press("Escape");
  await expect(page.locator("#confirm")).toHaveJSProperty("open", false);
});

const POPOVER = `<div id="popover" class="popover" data-sp-toggle="#trigger"><input id="field"></div>`;

test("the focus stays where the app puts it as a row moves", async ({ page }) => {
  await mount(page, `${rows(POPOVER)}<input id="elsewhere">`);
  await page.click("#trigger");
  await page.focus("#field");
  await page.evaluate(() => {
    document.querySelector("#rows")!.append(document.querySelector("#first")!);
    document.querySelector<HTMLElement>("#elsewhere")!.focus();
  });
  await frames(page);
  expect(await is(page, "#popover", ":popover-open")).toBe(true);
  expect(await active(page)).toBe("elsewhere");
});

test("a dialog that lost its open attribute can be opened again", async ({ page }) => {
  await mount(page, rows(DIALOG));
  await page.click("#trigger");
  await expect(page.locator("#dialog")).toHaveClass(/shown/);
  await page.locator("#dialog").evaluate((el) => {
    el.removeAttribute("open");
    el.className = "dialog";
  });
  await frames(page);
  await page.locator("#dialog").evaluate((el) => (window as any).sp.dialog(el).show());
  await page.click("#close");
  await expect(page.locator("#dialog")).toHaveJSProperty("open", false);
});

test("changes elsewhere on the page don't open what the app closed itself", async ({ page }) => {
  await mount(page, rows(MENU));
  await page.click("#trigger");
  await expect(page.locator("#menu")).toHaveClass(/shown/);
  await page.evaluate(() => {
    (document.querySelector("#menu") as HTMLElement).hidePopover();
    document.querySelector("#second")!.append("text");
  });
  await frames(page);
  expect(await is(page, "#menu", ":popover-open")).toBe(false);
});

test("a navbar panel stays open when its navbar moves", async ({ page }) => {
  await mount(page, `
    <div id="rows">
      <div id="first"><header class="navbar"><nav class="navbar-nav">
        <button id="trigger" class="navbar-link">Products</button>
        <div id="panel" class="navbar-content" data-sp-toggle="#trigger" data-sp-mode="click"><a class="navbar-link" href="#one">One</a></div>
      </nav></header></div>
      <div id="second"></div>
    </div>`);
  await page.click("#trigger");
  await expect(page.locator("#panel")).toHaveClass(/shown/);
  await move(page);
  await frames(page);
  expect(await is(page, "#panel", ":popover-open")).toBe(true);
  await page.keyboard.press("Escape");
  await expect(page.locator("#panel")).not.toHaveAttribute("data-sp-open");
});

// Saves the page as htmx does, goes to another one, and comes back.
const leaveAndReturn = (page: Page) =>
  page.evaluate(async () => {
    const saved = document.body.innerHTML;
    document.body.innerHTML = "<p>Next page</p>";
    await new Promise((r) => setTimeout(r, 50));
    document.body.innerHTML = saved;
    await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
  });

test("a dialog in a restored page is modal", async ({ page }) => {
  await mount(page, rows(DIALOG));
  await page.click("#trigger");
  await expect(page.locator("#dialog")).toHaveClass(/shown/);
  await leaveAndReturn(page);
  expect(await is(page, "#dialog", ":modal")).toBe(true);
  await page.click("#close");
  await expect(page.locator("#dialog")).toHaveJSProperty("open", false);
});

test("a dialog in an open sheet is on top of it in a restored page", async ({ page }) => {
  const sheet = `<dialog id="sheet" class="sheet" data-sp-toggle="#sheet-trigger">
    <div class="sheet-panel"><button id="trigger">Open</button>${DIALOG}</div></dialog>`;
  await mount(page, `<main><button id="sheet-trigger">Sheet</button>${sheet}</main>`);
  await page.click("#sheet-trigger");
  await page.click("#trigger");
  await expect(page.locator("#dialog")).toHaveClass(/shown/);
  await leaveAndReturn(page);
  await page.keyboard.press("Escape");
  await expect(page.locator("#dialog")).toHaveJSProperty("open", false);
  expect(await is(page, "#sheet", ":modal")).toBe(true);
});

test("a dialog that may not open is closed in the restored page", async ({ page }) => {
  await mount(page, `${rows(DIALOG)}<button id="page">Page</button>`);
  await page.click("#trigger");
  await expect(page.locator("#dialog")).toHaveClass(/shown/);
  await page.evaluate(() => document.addEventListener("sp-beforeshow", (e) => e.preventDefault()));
  await leaveAndReturn(page);
  await expect(page.locator("#dialog")).toHaveAttribute("class", "dialog");
  await expect(page.locator("#dialog")).toHaveJSProperty("open", false);
  await page.click("#page");
});

const ANIMATED = "<style>.hide { animation: fade 60s } @keyframes fade { from { opacity: 0 } }</style>";

test("a dialog saved while it closes is closed in the restored page", async ({ page }) => {
  await mount(page, ANIMATED + rows(DIALOG.replace('class="dialog"', 'class="dialog shown"')));
  await page.click("#close");
  await expect(page.locator("#dialog")).toHaveClass(/hide/);
  await leaveAndReturn(page);
  await expect(page.locator("#dialog")).toHaveAttribute("class", "dialog");
  await expect(page.locator("#dialog")).toHaveJSProperty("open", false);
  await page.click("#trigger");
  expect(await is(page, "#dialog", ":modal")).toBe(true);
});

const DRAWERS = {
  sidebar: `<button id="trigger">Menu</button><aside id="drawer" class="sidebar" data-sp-toggle="#trigger"><a href="#one">One</a></aside>`,
  navbar: `<header class="navbar"><button id="trigger">Menu</button><div id="drawer" class="navbar-collapse" data-sp-toggle="#trigger"><nav class="navbar-nav"><a class="navbar-link" href="#one">One</a></nav></div></header>`,
};

for (const [name, html] of Object.entries(DRAWERS)) {
  test.describe(`${name} drawer`, () => {
    test.use({ viewport: { width: 390, height: 700 } });

    test("is a working drawer again in a restored page", async ({ page }) => {
      await mount(page, `${html}<button id="page">Page</button>`);
      await page.click("#trigger");
      await expect(page.locator("#drawer")).toHaveClass(/shown/);
      await leaveAndReturn(page);
      expect(await is(page, "#drawer", ":popover-open")).toBe(true);
      await page.keyboard.press("Escape");
      await expect(page.locator("#drawer")).not.toHaveAttribute("data-sp-open");
      await page.click("#page");
    });

    test("leaves nothing open when the page is restored on a wide screen", async ({ page }) => {
      await mount(page, html);
      await page.click("#trigger");
      await expect(page.locator("#drawer")).toHaveClass(/shown/);
      await page.evaluate(() => {
        Object.assign(window, { saved: document.body.innerHTML });
        document.body.innerHTML = "<p>Next page</p>";
      });
      await page.setViewportSize({ width: 1200, height: 700 });
      await page.evaluate(() => (document.body.innerHTML = (window as any).saved));
      await frames(page);
      await expect(page.locator("#drawer")).not.toHaveClass(/shown/);
      for (const attribute of ["data-sp-open", "popover", "role", "aria-modal"]) {
        await expect(page.locator("#drawer")).not.toHaveAttribute(attribute);
      }
    });

    test("stays usable when it moves elsewhere", async ({ page }) => {
      await mount(page, `<div id="from">${html}</div><div id="to"><p>Text</p></div>`);
      await page.click("#trigger");
      await expect(page.locator("#drawer")).toHaveClass(/shown/);
      await page.evaluate(() => document.querySelector("#to")!.append(...document.querySelector("#from")!.children));
      await frames(page);
      expect(await is(page, "#drawer", ":popover-open")).toBe(true);
      expect(await is(page, "#drawer", "[inert] *")).toBe(false);
    });

    test("saved while it closes leaves nothing behind", async ({ page }) => {
      await mount(page, `${ANIMATED}${html}<button id="page">Page</button>`);
      await page.locator("#drawer").evaluate((el, n) => {
        const drawer = (window as any).sp[n](el);
        drawer.show({ animate: false });
        drawer.hide();
      }, name === "sidebar" ? "sidebar" : "navbarCollapse");
      await expect(page.locator("#drawer")).toHaveClass(/hide/);
      await leaveAndReturn(page);
      const drawer = page.locator("#drawer");
      await expect(drawer).not.toHaveClass(/hide/);
      for (const attribute of ["data-sp-open", "popover", "role", "aria-modal"]) {
        await expect(drawer).not.toHaveAttribute(attribute);
      }
      await page.click("#page");
    });
  });
}
