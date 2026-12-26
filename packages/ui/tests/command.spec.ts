import { test, expect, type Page } from "@playwright/test";

// The command has no open/close lifecycle; these tests cover its own
// behavior: filtering with group hiding and the empty state, the virtual
// highlight, and running items via Enter or click.

test.beforeEach(async ({ page }) => {
  await page.goto("/index.html");
});

async function mount(page: Page, html: string) {
  await page.evaluate(async (markup) => {
    document.body.innerHTML = markup;
    await new Promise((r) => requestAnimationFrame(() => r(null)));
  }, html);
}

const BASIC = `
  <div class="command">
    <div class="input-group">
      <input class="input" placeholder="Search..." />
    </div>
    <div class="command-list">
      <div class="command-empty">No results found.</div>
      <div class="command-group" id="group-a">
        <div class="command-label">Suggestions</div>
        <button class="command-item" id="calendar">Calendar</button>
        <button class="command-item" id="emoji">Search Emoji</button>
      </div>
      <div class="command-separator" id="separator"></div>
      <div class="command-group" id="group-b">
        <div class="command-label">Settings</div>
        <button class="command-item" id="profile">Profile</button>
        <button class="command-item" id="billing" aria-disabled="true">Billing</button>
      </div>
    </div>
  </div>`;

const input = (page: Page) => page.locator(".command input");

test("wires combobox aria onto the input, list, and items", async ({ page }) => {
  await mount(page, BASIC);
  await expect(input(page)).toHaveAttribute("role", "combobox");
  await expect(input(page)).toHaveAttribute("aria-expanded", "true");
  await expect(input(page)).toHaveAttribute("aria-autocomplete", "list");
  await expect(input(page)).toHaveAttribute("autocomplete", "off");
  const controls = await input(page).getAttribute("aria-controls");
  expect(controls).toBe(await page.locator(".command-list").getAttribute("id"));
  await expect(page.locator(".command-list")).toHaveAttribute("role", "listbox");
  await expect(page.locator(".command-list")).toHaveAttribute("aria-label", "Suggestions");
  await expect(page.locator("#calendar")).toHaveAttribute("role", "option");
  await expect(page.locator("#calendar")).toHaveAttribute("tabindex", "-1");
  await expect(page.locator("#separator")).toHaveAttribute("role", "separator");
  await expect(page.locator("#group-a")).toHaveAttribute("role", "group");
  const labelId = await page.locator("#group-a .command-label").getAttribute("id");
  expect(labelId).toBeTruthy();
  await expect(page.locator("#group-a")).toHaveAttribute("aria-labelledby", labelId!);
});

test("keeps authored aria attributes instead of overwriting them", async ({ page }) => {
  await mount(
    page,
    BASIC.replace('class="command-list"', 'class="command-list" aria-label="Actions"'),
  );
  await expect(page.locator(".command-list")).toHaveAttribute("aria-label", "Actions");
});

test("highlights the first item on init", async ({ page }) => {
  await mount(page, BASIC);
  await expect(page.locator("#calendar")).toHaveClass(/active/);
  await expect(page.locator("#calendar")).toHaveAttribute("aria-selected", "true");
  const active = await input(page).getAttribute("aria-activedescendant");
  expect(active).toBe(await page.locator("#calendar").getAttribute("id"));
});

test("an authored active class keeps the highlight on init", async ({ page }) => {
  await mount(page, BASIC.replace('class="command-item" id="profile"', 'class="command-item active" id="profile"'));
  await expect(page.locator("#profile")).toHaveClass(/active/);
  await expect(page.locator("#profile")).toHaveAttribute("aria-selected", "true");
  await expect(page.locator("#calendar")).not.toHaveClass(/active/);
  const active = await input(page).getAttribute("aria-activedescendant");
  expect(active).toBe(await page.locator("#profile").getAttribute("id"));
});

test("typing filters items, hides emptied groups, highlights first match", async ({ page }) => {
  await mount(page, BASIC);
  await input(page).fill("prof");
  await expect(page.locator("#calendar")).toBeHidden();
  await expect(page.locator("#group-a")).toBeHidden();
  await expect(page.locator("#separator")).toHaveAttribute("hidden", "");
  await expect(page.locator("#profile")).toBeVisible();
  await expect(page.locator("#profile")).toHaveClass(/active/);
  await input(page).fill("");
  await expect(page.locator("#calendar")).toBeVisible();
  await expect(page.locator("#group-a")).toBeVisible();
  await expect(page.locator("#separator")).not.toHaveAttribute("hidden");
});

test("shows the empty state when nothing matches", async ({ page }) => {
  await mount(page, BASIC);
  await input(page).fill("zzz");
  await expect(page.locator(".command-empty")).toHaveClass(/visible/);
  const active = await input(page).getAttribute("aria-activedescendant");
  expect(active).toBeNull();
  await input(page).fill("cal");
  await expect(page.locator(".command-empty")).not.toHaveClass(/visible/);
});

// Every text the screen reader region goes through.
const region = (page: Page) => page.locator('[role="status"][data-sp-clone]');
const trackRegion = (page: Page) =>
  region(page).evaluate((el) => {
    const texts: string[] = [];
    new MutationObserver(() => texts.push(el.textContent!)).observe(el, { childList: true });
    Object.assign(window, { texts });
  });
const announced = (page: Page) => page.evaluate(() => (window as any).texts);

test("announces the empty message once, and only until something matches", async ({ page }) => {
  await mount(page, BASIC);
  await expect(region(page)).toHaveCount(0);
  await input(page).focus();
  await trackRegion(page);
  await input(page).pressSequentially("zz");
  await expect.poll(() => announced(page)).toEqual(["No results found."]);
  await input(page).press("z");
  await page.waitForTimeout(300);
  await input(page).fill("cal");
  await expect.poll(() => announced(page)).toEqual(["No results found.", ""]);
  await input(page).blur();
  await expect(region(page)).toHaveCount(0);
});

test("announces the empty message again after the field was left", async ({ page }) => {
  await mount(page, BASIC);
  for (let i = 0; i < 2; i++) {
    await input(page).focus();
    await expect(region(page)).toHaveText("");
    await input(page).fill("zz");
    await expect(region(page)).toHaveText("No results found.");
    await expect(region(page)).not.toHaveAttribute("inert");
    await input(page).fill("");
    // As a sidebar drawer does to everything around it.
    await region(page).evaluate((el) => el.setAttribute("inert", ""));
    await input(page).blur();
  }
});

test("announces a message that the app adds, changes and removes", async ({ page }) => {
  await mount(page, UNFILTERED.replace(/<div class="command-empty">.*?<\/div>/, "").replace(/<button.*<\/button>/g, ""));
  await input(page).focus();
  await page.evaluate(() => {
    document.querySelector(".command-list")!.innerHTML = '<div class="command-empty">Searching...</div>';
  });
  await expect(region(page)).toHaveText("Searching...");
  await page.locator(".command-empty").evaluate((el) => (el.firstChild!.nodeValue = "Nothing here"));
  await expect(region(page)).toHaveText("Nothing here");
  await page.locator(".command-empty").evaluate((el) => el.remove());
  await expect(region(page)).toHaveText("");
});

test("a page that is cleared piece by piece can clear the focused field too", async ({ page }) => {
  await mount(page, `${BASIC}<p>After</p>`);
  await input(page).focus();
  await expect(region(page)).toHaveCount(1);
  const left = await page.evaluate(() => {
    const first = document.body.firstChild!;
    while (first.nextSibling) document.body.removeChild(first.nextSibling);
    document.body.removeChild(first);
    return document.body.childNodes.length;
  });
  expect(left).toBe(0);
});

test("focusing the field leaves the spacing around it alone", async ({ page }) => {
  await page.goto("/styled.html");
  await mount(
    page,
    `<button id="open">Open</button><div id="popover" class="popover space-y-2 divide-y" data-sp-toggle="#open"><p>Title</p>${BASIC}</div>`,
  );
  await page.click("#open");
  const popover = page.locator("#popover");
  await expect(popover).toHaveClass(/shown/);
  const height = () => popover.evaluate((el) => (el as HTMLElement).offsetHeight);
  const before = await height();
  await input(page).focus();
  await expect(popover.locator(region(page))).toHaveCount(1);
  expect(await height()).toBe(before);
});

test("announces from inside the dialog it is in", async ({ page }) => {
  await mount(page, `<dialog id="dialog">${BASIC}</dialog>`);
  await page.evaluate(() => (document.querySelector("#dialog") as HTMLDialogElement).showModal());
  await input(page).fill("zz");
  await expect(page.locator("#dialog").locator(region(page))).toHaveText("No results found.");
});

test("arrows move the highlight from the input and skip disabled items", async ({ page }) => {
  await mount(page, BASIC);
  await input(page).focus();
  await page.keyboard.press("ArrowDown");
  await expect(page.locator("#emoji")).toHaveClass(/active/);
  await expect(page.locator("#emoji")).toHaveAttribute("aria-selected", "true");
  await expect(page.locator("#calendar")).not.toHaveAttribute("aria-selected");
  await page.keyboard.press("ArrowDown");
  await expect(page.locator("#profile")).toHaveClass(/active/);
  await page.keyboard.press("ArrowDown");
  await expect(page.locator("#calendar")).toHaveClass(/active/);
  await page.keyboard.press("ArrowUp");
  await expect(page.locator("#profile")).toHaveClass(/active/);
});

test("the highlight follows the pointer and skips disabled items", async ({ page }) => {
  await mount(page, BASIC);
  await page.hover("#profile");
  await expect(page.locator("#profile")).toHaveClass(/active/);
  await expect(page.locator("#calendar")).not.toHaveClass(/active/);
  await page.hover("#billing", { force: true });
  await expect(page.locator("#billing")).not.toHaveClass(/active/);
  await expect(page.locator("#profile")).toHaveClass(/active/);
});

test("a scroll-induced pointermove with unchanged coordinates keeps the keyboard highlight", async ({ page }) => {
  await mount(page, BASIC);
  const move = (id: string, x: number, y: number) =>
    page.evaluate(
      ([sel, cx, cy]) => {
        document.querySelector(sel as string)?.dispatchEvent(
          new PointerEvent("pointermove", { bubbles: true, clientX: cx as number, clientY: cy as number }),
        );
      },
      [`#${id}`, x, y],
    );
  await move("profile", 10, 10);
  await expect(page.locator("#profile")).toHaveClass(/active/);
  await input(page).focus();
  await page.keyboard.press("ArrowDown");
  await expect(page.locator("#calendar")).toHaveClass(/active/);
  await move("profile", 10, 10);
  await expect(page.locator("#calendar")).toHaveClass(/active/);
  await move("profile", 11, 10);
  await expect(page.locator("#profile")).toHaveClass(/active/);
});

test("touch pointer movement does not move the highlight", async ({ page }) => {
  await mount(page, BASIC);
  await page.evaluate(() => {
    document.querySelector("#profile")?.dispatchEvent(
      new PointerEvent("pointermove", { bubbles: true, clientX: 30, clientY: 30, pointerType: "touch" }),
    );
  });
  await expect(page.locator("#calendar")).toHaveClass(/active/);
  await expect(page.locator("#profile")).not.toHaveClass(/active/);
});

test("Enter that confirms an input method's word runs nothing", async ({ page }) => {
  await mount(page, BASIC);
  await page.evaluate(() => {
    (window as any).ran = 0;
    document.querySelector(".command")!.addEventListener("sp-select", () => (window as any).ran++);
  });
  await page.fill(".command input", "cal");
  const enter = (init: object) => input(page).dispatchEvent("keydown", { key: "Enter", bubbles: true, ...init });
  await enter({ isComposing: true });
  await enter({ keyCode: 229 });
  expect(await page.evaluate(() => (window as any).ran)).toBe(0);
  await enter({});
  expect(await page.evaluate(() => (window as any).ran)).toBe(1);
});

test("enter runs the highlighted item", async ({ page }) => {
  await mount(page, BASIC);
  await page.evaluate(() => {
    (window as never as { _selected: string[] })._selected = [];
    document.querySelector(".command")?.addEventListener("sp-select", (e) => {
      (window as never as { _selected: string[] })._selected.push(
        (e as CustomEvent).detail.value,
      );
    });
  });
  await input(page).focus();
  await page.keyboard.press("ArrowDown");
  await page.keyboard.press("Enter");
  expect(await page.evaluate(() => (window as never as { _selected: string[] })._selected)).toEqual([
    "Search Emoji",
  ]);
});

const UNFILTERED = `
  <div class="command" data-sp-filter="false">
    <div class="input-group">
      <input class="input" placeholder="Search..." />
    </div>
    <div class="command-list">
      <div class="command-empty">No results found.</div>
      <button class="command-item" id="one">Alpha</button>
      <button class="command-item" id="two">Beta</button>
    </div>
  </div>`;

test("data-sp-filter=false leaves items alone while typing", async ({ page }) => {
  await mount(page, UNFILTERED);
  await input(page).fill("zzz");
  await expect(page.locator("#one")).toBeVisible();
  await expect(page.locator("#two")).toBeVisible();
  await expect(page.locator(".command-empty")).not.toHaveClass(/visible/);
});

test("dynamically swapped items get wired, highlighted, and toggle the empty state", async ({ page }) => {
  await mount(page, UNFILTERED);
  await page.evaluate(() => {
    document.querySelectorAll(".command-item").forEach((el) => el.remove());
  });
  await expect(page.locator(".command-empty")).toHaveClass(/visible/);
  await expect(input(page)).not.toHaveAttribute("aria-activedescendant");
  await page.evaluate(() => {
    const item = document.createElement("button");
    item.className = "command-item";
    item.id = "fresh";
    item.textContent = "Fresh";
    document.querySelector(".command-list")?.appendChild(item);
  });
  await expect(page.locator("#fresh")).toHaveAttribute("role", "option");
  await expect(page.locator("#fresh")).toHaveClass(/active/);
  await expect(page.locator(".command-empty")).not.toHaveClass(/visible/);
});

const ABOVE = `
  <div class="command">
    <div class="input-group"><input class="input" placeholder="Search..." /></div>
    <div class="command-list" style="max-height: 120px; overflow-y: auto">
      <div class="command-group" id="dynamic"></div>
      <div class="command-group">
        <button class="command-item" id="home">Home</button>
        <button class="command-item" id="settings">Settings</button>
      </div>
    </div>
  </div>`;

async function fillAbove(page: Page) {
  await page.evaluate(() => {
    const group = document.querySelector("#dynamic")!;
    for (let i = 1; i <= 12; i++) {
      const item = document.createElement("button");
      item.className = "command-item";
      item.id = `item-${i}`;
      item.textContent = `Item ${i}`;
      group.append(item);
    }
  });
}

test("items added above an automatic highlight move it to the new first item", async ({ page }) => {
  await mount(page, ABOVE);
  await expect(page.locator("#home")).toHaveClass(/\bactive\b/);
  await fillAbove(page);
  await input(page).focus();
  await expect(page.locator("#item-1")).toHaveClass(/\bactive\b/);
  await expect(page.locator("#home")).not.toHaveClass(/\bactive\b/);
  expect(await page.locator(".command-list").evaluate((list) => list.scrollTop)).toBe(0);
});

test("a palette filled on open highlights its first item, scrolled to the top", async ({ page }) => {
  await mount(
    page,
    `<button id="trigger">Open</button>
    <dialog class="dialog" data-sp-toggle="#trigger"><div class="dialog-panel">${ABOVE}</div></dialog>`,
  );
  await page.evaluate(() => {
    document.querySelector(".dialog")!.addEventListener("sp-show", () => {
      const group = document.querySelector("#dynamic")!;
      group.replaceChildren();
      for (let i = 1; i <= 12; i++) {
        const item = document.createElement("button");
        item.className = "command-item";
        item.id = `item-${i}`;
        item.textContent = `Item ${i}`;
        group.append(item);
      }
      type Command = { refresh(): void; filter(query: string): void };
      const { sp } = window as never as { sp: { command(el: Element): Command } };
      const command = sp.command(document.querySelector(".command")!);
      command.refresh();
      command.filter("");
    });
  });
  for (let open = 0; open < 2; open++) {
    await page.locator("#trigger").click();
    await expect(input(page)).toBeFocused();
    await expect(page.locator("#item-1")).toHaveClass(/\bactive\b/);
    expect(await page.locator(".command-list").evaluate((list) => list.scrollTop)).toBe(0);
    await page.keyboard.press("Escape");
    await expect(page.locator(".dialog")).not.toHaveAttribute("open");
  }
});

test("items added above keep a highlight the user moved", async ({ page }) => {
  await mount(page, ABOVE);
  await input(page).focus();
  await page.keyboard.press("ArrowDown");
  await expect(page.locator("#settings")).toHaveClass(/\bactive\b/);
  await fillAbove(page);
  await expect(page.locator("#item-1")).toHaveAttribute("role", "option");
  await expect(page.locator("#settings")).toHaveClass(/\bactive\b/);
});

test("items added above keep an authored highlight", async ({ page }) => {
  await mount(page, ABOVE.replace('class="command-item" id="settings"', 'class="command-item active" id="settings"'));
  await expect(page.locator("#settings")).toHaveClass(/\bactive\b/);
  await fillAbove(page);
  await expect(page.locator("#item-1")).toHaveAttribute("role", "option");
  await expect(page.locator("#settings")).toHaveClass(/\bactive\b/);
});

test("items with a class of their own don't hang the page", async ({ page }) => {
  await mount(page, `
    <div class="command" data-sp-item=".option:not([hidden])">
      <input>
      <div class="command-list"><button class="option">One</button><button class="option">Two</button></div>
    </div>`);
  await expect(page.locator(".option").first()).toHaveClass("option active");
  await page.locator(".option").first().evaluate((el) => (el.className = "option marked"));
  await expect(page.locator(".option").first()).toHaveClass("option marked active");
});

test("clicking an item keeps focus in the input", async ({ page }) => {
  await mount(page, BASIC);
  await input(page).focus();
  await page.locator("#profile").click();
  expect(
    await page.evaluate(() => document.activeElement?.matches(".command input") ?? false),
  ).toBe(true);
});

test("click runs an item; disabled items do not run", async ({ page }) => {
  await mount(page, BASIC);
  await page.evaluate(() => {
    (window as never as { _selected: string[] })._selected = [];
    document.querySelector(".command")?.addEventListener("sp-select", (e) => {
      (window as never as { _selected: string[] })._selected.push(
        (e as CustomEvent).detail.value,
      );
    });
  });
  await page.locator("#profile").click();
  await page.locator("#billing").click({ force: true });
  expect(await page.evaluate(() => (window as never as { _selected: string[] })._selected)).toEqual([
    "Profile",
  ]);
});
