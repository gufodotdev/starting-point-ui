import { test, expect, mount, type Page } from "./fixtures";

// Dropdown shares Popover's mixin set, so open/close/dismiss lifecycles are
// covered by popover.spec. These tests verify the dropdown-specific behavior:
// arrow navigation (Navigable), item clicks closing, and focus return.

test.beforeEach(async ({ page }) => {
  await page.goto("/index.html");
});

const BASIC = `
  <button id="trigger" class="btn">Open</button>
  <div id="menu" class="dropdown" data-sp-toggle="#trigger">
    <button id="i1" class="dropdown-item">One</button>
    <button id="i2" class="dropdown-item">Two</button>
    <div id="sep" class="dropdown-separator"></div>
    <button id="i3" class="dropdown-item">Three</button>
  </div>
  <button id="outside">Outside</button>`;

const DISABLED = `
  <button id="trigger" class="btn">Open</button>
  <div id="menu" class="dropdown" data-sp-toggle="#trigger">
    <button id="i1" class="dropdown-item">One</button>
    <button id="i2" class="dropdown-item" aria-disabled="true">Two</button>
    <button id="i3" class="dropdown-item">Three</button>
  </div>`;

const menu = (page: Page) => page.locator("#menu");

const activeId = (page: Page) => page.evaluate(() => document.activeElement?.id ?? null);

async function waitUnmounted(page: Page) {
  await page.waitForFunction(() => !document.querySelector("#menu")!.matches(":popover-open"));
}

test("opens from its trigger and enters the top layer", async ({ page }) => {
  await mount(page, BASIC);
  await page.click("#trigger");
  await expect(menu(page)).toHaveClass(/shown/);
  expect(await menu(page).evaluate((el) => el.matches(":popover-open"))).toBe(true);
});

test("slides and zooms in", async ({ page }) => {
  await page.goto("/styled.html");
  await mount(page, BASIC.replace('class="dropdown"', 'class="dropdown" style="animation-duration: 60s"'));
  await page.click("#trigger");
  const start = await menu(page).evaluate((el) => {
    const [animation] = el.getAnimations();
    animation.pause();
    animation.currentTime = 0;
    const { a, f } = new DOMMatrix(getComputedStyle(el).transform);
    return { scale: a.toFixed(2), y: f.toFixed(0) };
  });
  expect(start).toEqual({ scale: "0.95", y: "-8" });
});

test("ArrowDown from the trigger focuses the first item", async ({ page }) => {
  await mount(page, BASIC);
  await page.click("#trigger");
  await expect(menu(page)).toHaveClass(/shown/);
  await page.keyboard.press("ArrowDown");
  expect(await activeId(page)).toBe("i1");
});

test("arrow keys cycle through the items, wrapping at both ends", async ({ page }) => {
  await mount(page, BASIC);
  await page.click("#trigger");
  await expect(menu(page)).toHaveClass(/shown/);

  await page.keyboard.press("ArrowDown");
  expect(await activeId(page)).toBe("i1");
  await page.keyboard.press("ArrowDown");
  expect(await activeId(page)).toBe("i2");
  await page.keyboard.press("ArrowDown");
  expect(await activeId(page)).toBe("i3");
  await page.keyboard.press("ArrowDown");
  expect(await activeId(page)).toBe("i1");

  await page.keyboard.press("ArrowUp");
  expect(await activeId(page)).toBe("i3");
});

test("Home and End jump to the first and last item", async ({ page }) => {
  await mount(page, BASIC);
  await page.click("#trigger");
  await expect(menu(page)).toHaveClass(/shown/);
  await page.keyboard.press("End");
  expect(await activeId(page)).toBe("i3");
  await page.keyboard.press("Home");
  expect(await activeId(page)).toBe("i1");
});

test("arrow navigation skips disabled items", async ({ page }) => {
  await mount(page, DISABLED);
  await page.click("#trigger");
  await expect(menu(page)).toHaveClass(/shown/);
  await page.keyboard.press("ArrowDown");
  expect(await activeId(page)).toBe("i1");
  await page.keyboard.press("ArrowDown");
  expect(await activeId(page)).toBe("i3");
});

test("arrow navigation skips separators", async ({ page }) => {
  await mount(page, BASIC);
  await page.click("#trigger");
  await expect(menu(page)).toHaveClass(/shown/);
  await page.keyboard.press("ArrowDown"); // i1
  await page.keyboard.press("ArrowDown"); // i2
  await page.keyboard.press("ArrowDown"); // skips #sep, lands on i3
  expect(await activeId(page)).toBe("i3");
});

test("clicking an item closes the menu", async ({ page }) => {
  await mount(page, BASIC);
  await page.click("#trigger");
  await expect(menu(page)).toHaveClass(/shown/);
  await page.click("#i2");
  await expect(menu(page)).not.toHaveClass(/shown/);
});

test("Enter and Space activate the focused item", async ({ page }) => {
  await mount(page, BASIC);
  await page.click("#trigger");
  await page.keyboard.press("ArrowDown");
  expect(await activeId(page)).toBe("i1");
  await page.keyboard.press("Space");
  await expect(menu(page)).not.toHaveClass(/shown/);

  await page.click("#trigger");
  await page.keyboard.press("ArrowDown");
  await page.keyboard.press("Enter");
  await expect(menu(page)).not.toHaveClass(/shown/);
});

test("clicking a disabled item keeps the menu open", async ({ page }) => {
  await mount(page, DISABLED);
  await page.click("#trigger");
  await expect(menu(page)).toHaveClass(/shown/);
  // Playwright refuses to click aria-disabled elements; dispatch directly to
  // exercise the JS guard behind the pointer-events: none CSS.
  await page.evaluate(() =>
    document.querySelector("#i2")!.dispatchEvent(new MouseEvent("click", { bubbles: true })),
  );
  await expect(menu(page)).toHaveClass(/shown/);
});

test("Escape closes and returns focus to the trigger", async ({ page }) => {
  await mount(page, BASIC);
  await page.click("#trigger");
  await expect(menu(page)).toHaveClass(/shown/);
  await page.keyboard.press("ArrowDown");
  expect(await activeId(page)).toBe("i1");
  await page.keyboard.press("Escape");
  await waitUnmounted(page);
  expect(await activeId(page)).toBe("trigger");
});

test("tabbing past the last item closes the menu", async ({ page, tab }) => {
  await mount(page, BASIC);
  await page.click("#trigger");
  await expect(menu(page)).toHaveClass(/shown/);
  await page.focus("#i3");
  await tab();
  await expect(menu(page)).not.toHaveClass(/shown/);
});

test("emits the lifecycle events in order", async ({ page }) => {
  await mount(page, BASIC);
  const events = await page.evaluate(async () => {
    const el = document.querySelector("#menu") as HTMLElement;
    const seen: string[] = [];
    for (const type of ["beforeshow", "show", "shown", "beforehide", "hide", "hidden"]) {
      el.addEventListener(`sp-${type}`, () => seen.push(type));
    }
    const d = (window as any).sp.dropdown(el);
    d.show();
    await new Promise((r) => setTimeout(r, 300));
    d.hide();
    await new Promise((r) => setTimeout(r, 300));
    return seen;
  });
  expect(events).toEqual(["beforeshow", "show", "shown", "beforehide", "hide", "hidden"]);
});

// WAI-ARIA Menu Button pattern: https://www.w3.org/WAI/ARIA/apg/patterns/menu-button/
test.describe("WAI-ARIA compliance", () => {
  test("applies menu semantics automatically", async ({ page }) => {
    await mount(page, BASIC);
    const trigger = page.locator("#trigger");
    await expect(trigger).toHaveAttribute("aria-haspopup", "menu");
    await expect(trigger).toHaveAttribute("aria-controls", "menu");
    await expect(menu(page)).toHaveAttribute("role", "menu");
    await expect(menu(page)).toHaveAttribute("aria-labelledby", "trigger");
    await expect(page.locator("#sep")).toHaveAttribute("role", "separator");

    for (const id of ["i1", "i2", "i3"]) {
      await expect(page.locator(`#${id}`)).toHaveAttribute("role", "menuitem");
      // Roving tabindex: items are not Tab stops.
      await expect(page.locator(`#${id}`)).toHaveAttribute("tabindex", "-1");
    }
  });

  test("items rendered after mount get the same semantics", async ({ page }) => {
    await mount(page, BASIC);
    await page.evaluate(() => {
      document.getElementById("menu")!.insertAdjacentHTML(
        "beforeend",
        '<div id="sep2" class="dropdown-separator"></div><button id="i4" class="dropdown-item">Four</button><div id="c1" class="dropdown-item dropdown-item-checkbox"><input type="checkbox" checked /> Pinned</div>',
      );
    });
    await expect(page.locator("#i4")).toHaveAttribute("role", "menuitem");
    await expect(page.locator("#i4")).toHaveAttribute("tabindex", "-1");
    await expect(page.locator("#sep2")).toHaveAttribute("role", "separator");
    await expect(page.locator("#c1")).toHaveRole("menuitemcheckbox");
    await expect(page.locator("#c1")).toHaveAttribute("aria-checked", "true");
    await expect(page.locator("#c1 input")).toHaveAttribute("tabindex", "-1");
  });

  test("Enter on the trigger opens the menu and focuses the first item", async ({ page }) => {
    await mount(page, BASIC);
    await page.focus("#trigger");
    await page.keyboard.press("Enter");
    await expect(menu(page)).toHaveClass(/shown/);
    expect(await activeId(page)).toBe("i1");
  });

  test("ArrowDown on the closed trigger opens the menu and focuses the first item", async ({ page }) => {
    await mount(page, BASIC);
    await page.focus("#trigger");
    await page.keyboard.press("ArrowDown");
    await expect(menu(page)).toHaveClass(/shown/);
    expect(await activeId(page)).toBe("i1");
  });

  test("ArrowUp on the closed trigger opens the menu and focuses the last item", async ({ page }) => {
    await mount(page, BASIC);
    await page.focus("#trigger");
    await page.keyboard.press("ArrowUp");
    await expect(menu(page)).toHaveClass(/shown/);
    expect(await activeId(page)).toBe("i3");
  });

  test("a pointer click leaves focus on the trigger", async ({ page }) => {
    await mount(page, BASIC);
    await page.click("#trigger");
    await expect(menu(page)).toHaveClass(/shown/);
    expect(await activeId(page)).toBe("trigger");
  });
});

test("sp.dropdown(el) returns the instance with the public API", async ({ page }) => {
  await mount(page, BASIC);
  const api = await page.evaluate(() => {
    const el = document.querySelector("#menu") as HTMLElement;
    const d = (window as any).sp.dropdown(el);
    return { show: typeof d.show, hide: typeof d.hide, toggle: typeof d.toggle };
  });
  expect(api).toEqual({ show: "function", hide: "function", toggle: "function" });
});

const CHECKABLE = `
  <button id="trigger" class="btn">Open</button>
  <div id="menu" class="dropdown" data-sp-toggle="#trigger">
    <div id="c1" class="dropdown-item dropdown-item-checkbox"><input type="checkbox" name="statusbar" checked /> Status Bar</div>
    <div id="c2" class="dropdown-item dropdown-item-checkbox"><input type="checkbox" name="panel" /> Panel</div>
    <div id="r1" class="dropdown-item dropdown-item-radio"><input type="radio" name="position" value="top" checked /> Top</div>
    <div id="r2" class="dropdown-item dropdown-item-radio"><input type="radio" name="position" value="bottom" /> Bottom</div>
    <div id="r3" class="dropdown-item dropdown-item-radio"><input type="radio" name="position" value="right" /> Right</div>
  </div>`;

test.describe("checkable items", () => {
  test("assigns menu roles and mirrors the inputs onto aria-checked", async ({ page }) => {
    await mount(page, CHECKABLE);
    await expect(page.locator("#c1")).toHaveRole("menuitemcheckbox");
    await expect(page.locator("#c1")).toHaveAttribute("aria-checked", "true");
    await expect(page.locator("#c2")).toHaveAttribute("aria-checked", "false");
    await expect(page.locator("#r1")).toHaveRole("menuitemradio");
    await expect(page.locator("#r2")).toHaveAttribute("aria-checked", "false");
  });

  test("mirrors inputs the Back button restored", async ({ page }) => {
    await mount(page, CHECKABLE);
    await page.evaluate(() => {
      document.querySelector<HTMLInputElement>("#c2 input")!.checked = true;
      window.dispatchEvent(new Event("pageshow"));
    });
    await expect(page.locator("#c2")).toHaveAttribute("aria-checked", "true");
  });

  test("clicking a checkbox item toggles its input, fires change, and keeps the menu open", async ({ page }) => {
    await mount(page, CHECKABLE);
    await page.evaluate(() => {
      (window as any).changes = [];
      document.addEventListener("change", (e) => {
        const input = e.target as HTMLInputElement;
        (window as any).changes.push(`${input.name}:${input.checked}`);
      });
    });
    await page.click("#trigger");
    await expect(menu(page)).toHaveClass(/shown/);
    await page.click("#c2");
    await expect(page.locator("#c2 input")).toBeChecked();
    await expect(page.locator("#c2")).toHaveAttribute("aria-checked", "true");
    await expect(menu(page)).toHaveClass(/shown/);
    expect(await page.evaluate(() => (window as any).changes)).toEqual(["panel:true"]);
    await page.click("#c2");
    await expect(page.locator("#c2 input")).not.toBeChecked();
    await expect(page.locator("#c2")).toHaveAttribute("aria-checked", "false");
    expect(await page.evaluate(() => (window as any).changes)).toEqual(["panel:true", "panel:false"]);
    await expect(menu(page)).toHaveClass(/shown/);
  });

  test("clicking a radio item checks its input and unchecks same-name peers", async ({ page }) => {
    await mount(page, CHECKABLE);
    await page.click("#trigger");
    await page.click("#r2");
    await expect(page.locator("#r1 input")).not.toBeChecked();
    await expect(page.locator("#r2 input")).toBeChecked();
    await expect(page.locator("#r1")).toHaveAttribute("aria-checked", "false");
    await expect(page.locator("#r2")).toHaveAttribute("aria-checked", "true");
    await expect(page.locator("#r3")).toHaveAttribute("aria-checked", "false");
    await expect(page.locator("#c1 input")).toBeChecked();
    expect(
      await page.evaluate(
        () => document.querySelector<HTMLInputElement>("input[name=position]:checked")?.value,
      ),
    ).toBe("bottom");
    await expect(menu(page)).toHaveClass(/shown/);
  });

  test("Space on a focused checkbox item toggles it", async ({ page }) => {
    await mount(page, CHECKABLE);
    await page.click("#trigger");
    await page.keyboard.press("ArrowDown");
    expect(await activeId(page)).toBe("c1");
    await page.keyboard.press(" ");
    await expect(page.locator("#c1 input")).not.toBeChecked();
    await expect(page.locator("#c1")).toHaveAttribute("aria-checked", "false");
    await expect(menu(page)).toHaveClass(/shown/);
  });
});

const SUBMENU = `
  <button id="trigger" class="btn">Open</button>
  <div id="menu" class="dropdown" data-sp-toggle="#trigger">
    <button id="i1" class="dropdown-item">Team</button>
    <button id="subtrigger" class="dropdown-item">Invite users</button>
    <button id="i2" class="dropdown-item">New Team</button>
  </div>
  <div id="submenu" class="dropdown dropdown-sub" data-sp-toggle="#subtrigger" data-sp-mode="hover" data-sp-placement="right-start">
    <button id="s1" class="dropdown-item">Email</button>
    <button id="subtrigger2" class="dropdown-item">More options</button>
  </div>
  <div id="submenu2" class="dropdown dropdown-sub" data-sp-toggle="#subtrigger2" data-sp-mode="hover" data-sp-placement="right-start">
    <button id="s2" class="dropdown-item">Slack</button>
  </div>`;

test.describe("submenu composition", () => {
  test("clicking the sub trigger opens the submenu without closing the parent", async ({ page }) => {
    await mount(page, SUBMENU);
    await page.click("#trigger");
    await expect(menu(page)).toHaveClass(/shown/);
    await page.click("#subtrigger");
    await expect(page.locator("#submenu")).toHaveClass(/shown/);
    await expect(menu(page)).toHaveClass(/shown/);
  });

  test("clicking a sub trigger keeps the submenu that hover opened", async ({ page }) => {
    await mount(page, SUBMENU);
    await page.click("#trigger");
    await page.hover("#subtrigger");
    await expect(page.locator("#submenu")).toHaveClass(/shown/);
    await page.click("#subtrigger");
    await page.waitForTimeout(200);
    await expect(page.locator("#submenu")).toHaveClass(/shown/);
    await page.hover("#i1");
    await expect(page.locator("#submenu")).toHaveClass("dropdown dropdown-sub");
    await expect(menu(page)).toHaveClass(/shown/);
  });

  test("opening a submenu closes the one next to it, even with focus inside", async ({ page }) => {
    await mount(page, `
      <button id="trigger" class="btn">Open</button>
      <div id="menu" class="dropdown" data-sp-toggle="#trigger">
        <button id="view" class="dropdown-item">View</button>
        <button id="sort" class="dropdown-item">Sort</button>
      </div>
      <div id="view-sub" class="dropdown dropdown-sub" data-sp-toggle="#view" data-sp-mode="hover" data-sp-placement="right-start">
        <div id="grid" class="dropdown-item-checkbox dropdown-item"><input type="checkbox">Grid</div>
      </div>
      <div id="sort-sub" class="dropdown dropdown-sub" data-sp-toggle="#sort" data-sp-mode="hover" data-sp-placement="right-start">
        <button class="dropdown-item">Name</button>
      </div>`);
    await page.click("#trigger");
    await page.hover("#view");
    await page.click("#grid");
    await expect(page.locator("#grid")).toBeFocused();
    await page.hover("#sort");
    await expect(page.locator("#sort-sub")).toHaveClass(/shown/);
    await expect(page.locator("#view-sub")).toHaveClass("dropdown dropdown-sub");
    await page.waitForTimeout(200);
    await expect(page.locator("#sort-sub")).toHaveClass(/shown/);
    await expect(menu(page)).toHaveClass(/shown/);
  });

  test("choosing a submenu item closes both menus", async ({ page }) => {
    await mount(page, SUBMENU);
    await page.click("#trigger");
    await page.click("#subtrigger");
    await expect(page.locator("#submenu")).toHaveClass(/shown/);
    await page.click("#s1");
    await expect(page.locator("#submenu")).not.toHaveClass(/shown/);
    await expect(menu(page)).not.toHaveClass(/shown/);
  });

  for (const [item, open] of [["#s1", ["#subtrigger"]], ["#s2", ["#subtrigger", "#subtrigger2"]]] as const) {
    test(`choosing ${item} gives the focus back to the menu button`, async ({ page }) => {
      await page.goto("/styled.html");
      await mount(page, SUBMENU);
      const closed = async () => {
        await expect(page.locator(":popover-open")).toHaveCount(0);
        expect(await activeId(page)).toBe("trigger");
      };
      await page.click("#trigger");
      for (const id of open) {
        await page.click(id);
        await expect(page.locator(`[data-sp-toggle="${id}"]`)).toHaveClass(/shown/);
      }
      await page.click(item);
      await closed();

      await page.keyboard.press("Enter");
      for (const id of open) {
        await page.focus(id);
        await page.keyboard.press("ArrowRight");
        await expect(page.locator(`[data-sp-toggle="${id}"]`)).toHaveClass(/shown/);
      }
      await page.focus(item);
      await page.keyboard.press("Enter");
      await closed();
    });
  }
});

test("a submenu item that scrolls the page leaves it there", async ({ page }) => {
  await page.goto("/styled.html");
  await mount(page, `${SUBMENU}<div style="height: 3000px"></div><p id="below">Below</p>`);
  await page.evaluate(() => document.querySelector("#s1")!.addEventListener("click", () => document.querySelector("#below")!.scrollIntoView()));
  await page.click("#trigger");
  await page.click("#subtrigger");
  await expect(page.locator("#submenu")).toHaveClass(/shown/);
  await page.click("#s1");
  await expect(page.locator(":popover-open")).toHaveCount(0);
  expect(await activeId(page)).toBe("trigger");
  expect(await page.evaluate(() => scrollY)).toBeGreaterThan(1000);
});

test.describe("submenus on touch", () => {
  test.use({ hasTouch: true });

  test("a quick tap on a sub trigger opens the submenu", async ({ page }) => {
    await mount(page, SUBMENU);
    await page.tap("#trigger");
    await expect(menu(page)).toHaveClass(/shown/);
    await page.tap("#subtrigger");
    await expect(page.locator("#submenu")).toHaveClass(/shown/);
    await page.waitForTimeout(200);
    await expect(page.locator("#submenu")).toHaveClass(/shown/);
    await page.tap("#s1");
    await expect(menu(page)).toHaveClass("dropdown");
  });
});

test.describe("submenu keyboard navigation", () => {
  test("arrow navigation over the sub trigger does not open the submenu", async ({ page }) => {
    await mount(page, SUBMENU);
    await page.click("#trigger");
    await expect(menu(page)).toHaveClass(/shown/);
    await page.keyboard.press("ArrowDown");
    await page.keyboard.press("ArrowDown");
    expect(await activeId(page)).toBe("subtrigger");
    await page.waitForTimeout(200);
    await expect(page.locator("#submenu")).not.toHaveClass(/shown/);
  });

  test("arrowing past the sub trigger keeps the menu open", async ({ page }) => {
    await mount(page, SUBMENU);
    await page.click("#trigger");
    await expect(menu(page)).toHaveClass(/shown/);
    await page.keyboard.press("ArrowDown");
    await page.keyboard.press("ArrowDown");
    await page.keyboard.press("ArrowDown");
    expect(await activeId(page)).toBe("i2");
    await page.waitForTimeout(200);
    await expect(menu(page)).toHaveClass(/shown/);
    await expect(page.locator("#submenu")).not.toHaveClass(/shown/);
  });

  test("ArrowRight on the sub trigger opens the submenu and focuses its first item", async ({ page }) => {
    await mount(page, SUBMENU);
    await page.click("#trigger");
    await page.keyboard.press("ArrowDown");
    await page.keyboard.press("ArrowDown");
    await page.keyboard.press("ArrowRight");
    await expect(page.locator("#submenu")).toHaveClass(/shown/);
    await expect(menu(page)).toHaveClass(/shown/);
    expect(await activeId(page)).toBe("s1");
    // Regression: the focusout hover logic scheduled a hide right after opening.
    await page.waitForTimeout(400);
    await expect(page.locator("#submenu")).toHaveClass(/shown/);
  });

  test("Enter on the sub trigger opens the submenu and focuses its first item", async ({ page }) => {
    await mount(page, SUBMENU);
    await page.click("#trigger");
    await page.keyboard.press("ArrowDown");
    await page.keyboard.press("ArrowDown");
    await page.keyboard.press("Enter");
    await expect(page.locator("#submenu")).toHaveClass(/shown/);
    await expect(menu(page)).toHaveClass(/shown/);
    expect(await activeId(page)).toBe("s1");
    await page.waitForTimeout(400);
    await expect(page.locator("#submenu")).toHaveClass(/shown/);
  });

  test("ArrowLeft closes the submenu and returns focus to its trigger", async ({ page }) => {
    await mount(page, SUBMENU);
    await page.click("#trigger");
    await page.keyboard.press("ArrowDown");
    await page.keyboard.press("ArrowDown");
    await page.keyboard.press("ArrowRight");
    await expect(page.locator("#submenu")).toHaveClass(/shown/);
    await page.keyboard.press("ArrowLeft");
    await expect(page.locator("#submenu")).not.toHaveClass(/shown/);
    await expect(menu(page)).toHaveClass(/shown/);
    expect(await activeId(page)).toBe("subtrigger");
  });

  test("Escape inside the submenu closes only the submenu", async ({ page }) => {
    await mount(page, SUBMENU);
    await page.click("#trigger");
    await page.keyboard.press("ArrowDown");
    await page.keyboard.press("ArrowDown");
    await page.keyboard.press("ArrowRight");
    await expect(page.locator("#submenu")).toHaveClass(/shown/);
    await page.keyboard.press("Escape");
    await expect(page.locator("#submenu")).not.toHaveClass(/shown/);
    await expect(menu(page)).toHaveClass(/shown/);
    await expect
      .poll(async () => activeId(page))
      .toBe("subtrigger");
  });

  test("Escape in the parent closes the whole chain", async ({ page }) => {
    await mount(page, SUBMENU);
    await page.click("#trigger");
    await page.hover("#subtrigger");
    await expect(page.locator("#submenu")).toHaveClass(/shown/);
    await page.keyboard.press("Escape");
    await expect(menu(page)).not.toHaveClass(/shown/);
    await expect(page.locator("#submenu")).not.toHaveClass(/shown/);
  });
});

test.describe("nested submenu hover", () => {
  test("pointer moving through nested submenus keeps the chain open", async ({ page }) => {
    await mount(page, SUBMENU);
    await page.click("#trigger");
    await page.hover("#subtrigger");
    await expect(page.locator("#submenu")).toHaveClass(/shown/);
    await page.hover("#subtrigger2");
    await expect(page.locator("#submenu2")).toHaveClass(/shown/);
    await page.hover("#s2");
    await page.waitForTimeout(400);
    await expect(menu(page)).toHaveClass(/shown/);
    await expect(page.locator("#submenu")).toHaveClass(/shown/);
    await expect(page.locator("#submenu2")).toHaveClass(/shown/);
  });

  test("choosing an item in the deepest submenu closes the whole chain", async ({ page }) => {
    await mount(page, SUBMENU);
    await page.click("#trigger");
    await page.hover("#subtrigger");
    await expect(page.locator("#submenu")).toHaveClass(/shown/);
    await page.hover("#subtrigger2");
    await expect(page.locator("#submenu2")).toHaveClass(/shown/);
    await page.click("#s2");
    await expect(page.locator("#submenu2")).not.toHaveClass(/shown/);
    await expect(page.locator("#submenu")).not.toHaveClass(/shown/);
    await expect(menu(page)).not.toHaveClass(/shown/);
  });
});

const rtlSubmenuFixture = (dir: string) => `
  <div ${dir}>
    <button id="trigger" class="btn">Open</button>
    <div id="menu" class="dropdown" data-sp-toggle="#trigger">
      <button id="i1" class="dropdown-item">One</button>
      <button id="subtrigger" class="dropdown-item">Invite users</button>
    </div>
    <div id="submenu" class="dropdown dropdown-sub" data-sp-toggle="#subtrigger" data-sp-mode="hover" data-sp-placement="inline-end-start">
      <button id="s1" class="dropdown-item">Email</button>
    </div>
  </div>`;

test.describe("rtl", () => {
  test("inline-end placement resolves to the right in ltr", async ({ page }) => {
    await mount(page, rtlSubmenuFixture(""));
    await page.click("#trigger");
    await page.keyboard.press("ArrowDown");
    await page.keyboard.press("ArrowDown");
    await page.keyboard.press("ArrowRight");
    await expect(page.locator("#submenu")).toHaveClass(/shown/);
    await expect(page.locator("#submenu")).toHaveAttribute("data-sp-side", "right");
  });

  test("inline-end placement resolves to the left in rtl", async ({ page }) => {
    await mount(page, rtlSubmenuFixture('dir="rtl"'));
    await page.click("#trigger");
    await page.keyboard.press("ArrowDown");
    await page.keyboard.press("ArrowDown");
    await page.keyboard.press("ArrowLeft");
    await expect(page.locator("#submenu")).toHaveClass(/shown/);
    await expect(page.locator("#submenu")).toHaveAttribute("data-sp-side", "left");
  });

  test("submenu arrows invert in rtl: ArrowLeft opens, ArrowRight closes", async ({ page }) => {
    await mount(page, rtlSubmenuFixture('dir="rtl"'));
    await page.click("#trigger");
    await page.keyboard.press("ArrowDown");
    await page.keyboard.press("ArrowDown");
    expect(await activeId(page)).toBe("subtrigger");
    await page.keyboard.press("ArrowLeft");
    await expect(page.locator("#submenu")).toHaveClass(/shown/);
    expect(await activeId(page)).toBe("s1");
    await page.keyboard.press("ArrowRight");
    await expect(page.locator("#submenu")).not.toHaveClass(/shown/);
    expect(await activeId(page)).toBe("subtrigger");
  });
});

test.describe("the highlight follows the pointer", () => {
  const openWithPointer = async (page: Page, markup: string) => {
    await mount(page, markup);
    await page.click("#trigger");
    await expect(menu(page)).toHaveClass(/shown/);
  };
  const submenu = (page: Page) => page.locator("#submenu");

  test("hovering takes over from the keyboard, and the arrows go on from there", async ({ page }) => {
    await openWithPointer(page, BASIC);
    await page.keyboard.press("ArrowDown");
    expect(await activeId(page)).toBe("i1");
    await page.hover("#i2");
    expect(await activeId(page)).toBe("i2");
    await page.keyboard.press("ArrowDown");
    expect(await activeId(page)).toBe("i3");
  });

  test("only one item is highlighted, also with the pointer resting on another", async ({ page }) => {
    await page.goto("/styled.html");
    const lit = () => page.evaluate(() =>
      [...document.querySelectorAll<HTMLElement>("#menu button")]
        .filter((item) => getComputedStyle(item).backgroundColor !== "rgba(0, 0, 0, 0)")
        .map((item) => item.id),
    );
    await openWithPointer(page, BASIC);
    await page.hover("#i2");
    await expect.poll(lit).toEqual(["i2"]);
    await page.keyboard.press("ArrowDown");
    await expect.poll(lit).toEqual(["i3"]);
    await page.hover("#i1");
    await expect.poll(lit).toEqual(["i1"]);
  });

  test("leaving the menu puts focus back on the trigger", async ({ page }) => {
    await openWithPointer(page, BASIC);
    await page.hover("#i2");
    expect(await activeId(page)).toBe("i2");
    await page.hover("#trigger");
    expect(await activeId(page)).toBe("trigger");
    await expect(menu(page)).toHaveClass(/shown/);
    await page.hover("#i2");
    expect(await activeId(page)).toBe("i2");
  });

  test("leaving the menu keeps an item reached with the keyboard", async ({ page }) => {
    await openWithPointer(page, BASIC);
    await page.hover("#i1");
    await page.keyboard.press("ArrowDown");
    await page.hover("#trigger");
    expect(await activeId(page)).toBe("i2");
  });

  test("disabled items are not highlighted", async ({ page }) => {
    await openWithPointer(page, DISABLED);
    await page.hover("#i1");
    await page.hover("#i2", { force: true });
    expect(await activeId(page)).toBe("i1");
  });

  test("content scrolling under a still pointer changes nothing", async ({ page }) => {
    await openWithPointer(page, BASIC);
    await page.hover("#i1");
    await page.evaluate(() => {
      const { left, top } = document.querySelector("#i1")!.getBoundingClientRect();
      const point = { bubbles: true, clientX: left + 3, clientY: top + 3 };
      document.querySelector("#i1")!.dispatchEvent(new PointerEvent("pointermove", point));
      document.querySelector("#i3")!.dispatchEvent(new PointerEvent("pointermove", point));
    });
    expect(await activeId(page)).toBe("i1");
  });

  test("text fields in the menu and on the page keep focus", async ({ page }) => {
    await openWithPointer(page, BASIC.replace('<button id="i1"', '<input id="filter" /><button id="i1"'));
    await page.focus("#filter");
    await page.hover("#i2");
    expect(await activeId(page)).toBe("filter");

    await mount(page, `<input id="name" />${BASIC.replace('class="dropdown"', 'class="dropdown" data-sp-mode="hover"')}`);
    await page.focus("#name");
    await page.hover("#trigger");
    await expect(menu(page)).toHaveClass(/shown/);
    await page.hover("#i2");
    expect(await activeId(page)).toBe("name");
    await page.focus("#outside");
    await page.hover("#trigger");
    await expect(menu(page)).toHaveClass(/shown/);
    await page.hover("#i2");
    expect(await activeId(page)).toBe("outside");
  });

  test("a menu scrolled by the keyboard doesn't jump back to a resting pointer", async ({ page }) => {
    const items = Array.from({ length: 40 }, (_, i) => `<button id="n${i}" class="dropdown-item" style="display: block; height: 30px">${i}</button>`);
    await mount(page, `
      <button id="trigger">Open</button>
      <div id="menu" class="dropdown" data-sp-toggle="#trigger" style="inset: auto; margin: 0; max-height: 300px; overflow: auto">${items.join("")}</div>`);
    await page.mouse.move(30, 200);
    await page.focus("#trigger");
    await page.keyboard.press("Enter");
    await expect(menu(page)).toHaveClass(/shown/);
    for (let i = 1; i < 25; i++) {
      await page.keyboard.press("ArrowDown");
      await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
      expect(await activeId(page)).toBe(`n${i}`);
    }
  });

  test("a finger moving over the menu highlights nothing", async ({ page }) => {
    await openWithPointer(page, BASIC);
    await page.evaluate(() => {
      const touch = { bubbles: true, pointerType: "touch", clientX: 5, clientY: 5 };
      document.querySelector("#i2")!.dispatchEvent(new PointerEvent("pointermove", touch));
    });
    expect(await activeId(page)).toBe("trigger");
  });

  test("the parent menu highlights only the item of an open submenu", async ({ page }) => {
    await page.goto("/styled.html");
    await openWithPointer(page, SUBMENU);
    await page.hover("#i1");
    await page.keyboard.press("ArrowDown");
    await page.keyboard.press("ArrowRight");
    expect(await activeId(page)).toBe("s1");
    const lit = () =>
      page.evaluate(() =>
        [...document.querySelectorAll<HTMLElement>("#menu button")]
          .filter((item) => getComputedStyle(item).backgroundColor !== "rgba(0, 0, 0, 0)")
          .map((item) => item.id),
      );
    await expect.poll(lit).toEqual(["subtrigger"]);
  });

  test("Escape closes the whole menu from a submenu that is only hovered", async ({ page }) => {
    // With the closing animation, which the page without CSS doesn't have.
    await page.goto("/styled.html");
    await openWithPointer(page, SUBMENU);
    await page.hover("#subtrigger");
    await page.hover("#s1");
    expect(await activeId(page)).toBe("s1");
    await page.keyboard.press("Escape");
    await expect(submenu(page)).toHaveClass("dropdown dropdown-sub");
    await expect(menu(page)).toHaveClass("dropdown");
    expect(await activeId(page)).toBe("trigger");
  });

  test("Escape closes only a submenu that the keyboard opened after hovering", async ({ page }) => {
    await openWithPointer(page, SUBMENU);
    await page.hover("#subtrigger");
    await page.hover("#s1");
    await page.keyboard.press("ArrowLeft");
    await expect(submenu(page)).toHaveClass("dropdown dropdown-sub");
    await page.keyboard.press("ArrowRight");
    expect(await activeId(page)).toBe("s1");
    await page.keyboard.press("Escape");
    await expect(submenu(page)).toHaveClass("dropdown dropdown-sub");
    await expect(menu(page)).toHaveClass(/shown/);
  });

  test("a closed menu doesn't take focus when its items are replaced", async ({ page }) => {
    await openWithPointer(page, BASIC);
    await page.click("#i2");
    await waitUnmounted(page);
    await page.evaluate(async () => {
      (document.activeElement as HTMLElement).blur();
      const el = document.querySelector("#menu")!;
      el.innerHTML = String(el.innerHTML);
      await new Promise((r) => requestAnimationFrame(r));
    });
    expect(await page.evaluate(() => document.activeElement === document.body)).toBe(true);
  });

  test("a keyboard submenu stays open when its item loses focus to nothing", async ({ page }) => {
    await openWithPointer(page, SUBMENU);
    await page.keyboard.press("ArrowDown");
    await page.keyboard.press("ArrowDown");
    await page.keyboard.press("ArrowRight");
    await page.waitForTimeout(200);
    await page.evaluate(() => (document.activeElement as HTMLElement).blur());
    await page.waitForTimeout(200);
    await expect(submenu(page)).toHaveClass(/shown/);
  });

  test("focus going back to the trigger doesn't open its tooltip", async ({ page }) => {
    await mount(page, `${BASIC}<div id="tip" class="tooltip" data-sp-toggle="#trigger">Tip</div>`);
    await page.keyboard.press("Shift");
    await page.focus("#outside");
    await page.evaluate(() => (window as any).sp.dropdown(document.querySelector("#menu")).show());
    await page.evaluate(() => document.querySelector<HTMLElement>("#i1")!.focus());
    await page.hover("#i2");
    expect(await activeId(page)).toBe("i2");
    await page.mouse.move(900, 600);
    await page.waitForTimeout(200);
    await expect(page.locator("#tip")).not.toHaveClass(/show/);
  });

  test("other form controls in the menu keep focus", async ({ page }) => {
    for (const field of ['<select id="field"><option>A</option></select>', '<div id="field" contenteditable>Text</div>']) {
      await openWithPointer(page, BASIC.replace('<button id="i1"', `${field}<button id="i1"`));
      await page.focus("#field");
      await page.hover("#i2");
      expect(await activeId(page)).toBe("field");
    }
  });

  test("a text field that is the trigger keeps focus", async ({ page }) => {
    await mount(page, BASIC.replace('<button id="trigger" class="btn">Open</button>', '<input id="trigger" />'));
    await page.focus("#trigger");
    await page.evaluate(() => (window as any).sp.dropdown(document.querySelector("#menu")).show());
    await expect(menu(page)).toHaveClass(/shown/);
    await page.hover("#i2");
    expect(await activeId(page)).toBe("trigger");
  });

  test("the keyboard keeps working after the hovered item is replaced", async ({ page }) => {
    await openWithPointer(page, BASIC);
    await page.hover("#i2");
    expect(await activeId(page)).toBe("i2");
    await page.evaluate(() => {
      const el = document.querySelector("#menu")!;
      el.innerHTML = String(el.innerHTML);
    });
    expect(await activeId(page)).toBe("trigger");
    await page.keyboard.press("ArrowDown");
    expect(await activeId(page)).toBe("i1");
  });

  test("the keyboard keeps working after the focused item is replaced", async ({ page }) => {
    await mount(page, BASIC);
    await page.focus("#trigger");
    await page.keyboard.press("Enter");
    await page.keyboard.press("ArrowDown");
    expect(await activeId(page)).toBe("i2");
    await page.evaluate(() => {
      const el = document.querySelector("#menu")!;
      el.innerHTML = String(el.innerHTML);
    });
    expect(await activeId(page)).toBe("i2");
    await page.keyboard.press("ArrowDown");
    expect(await activeId(page)).toBe("i3");
  });

  test("items that arrive while the menu opens or closes", async ({ page }) => {
    await mount(page, BASIC);
    const refresh = () =>
      page.evaluate(() => {
        const el = document.querySelector("#menu")!;
        (window as any).phase = el.className;
        el.innerHTML = String(el.innerHTML);
      });
    await page.addStyleTag({ content: "#menu { transition: opacity 0.4s } #menu.show, #menu.hide { opacity: 0 }" });
    await page.focus("#trigger");
    await page.keyboard.press("Enter");
    await refresh();
    expect(await page.evaluate(() => (window as any).phase)).toBe("dropdown show");
    expect(await activeId(page)).toBe("i1");
    await expect(menu(page)).toHaveClass("dropdown shown");
    await page.evaluate(() => {
      (window as any).sp.dropdown(document.querySelector("#menu")).hide();
      (document.activeElement as HTMLElement).blur();
    });
    await refresh();
    expect(await page.evaluate(() => (window as any).phase)).toBe("dropdown hide");
    expect(await activeId(page)).toBe("");
  });

  test("removing the focused item moves on to the one after it", async ({ page }) => {
    await mount(page, BASIC);
    await page.focus("#trigger");
    await page.keyboard.press("Enter");
    const remove = (id: string) => page.evaluate((i) => document.getElementById(i)!.remove(), id);
    await remove("i1");
    expect(await activeId(page)).toBe("i2");
    await page.keyboard.press("End");
    await remove("i3");
    expect(await activeId(page)).toBe("i2");
    await remove("i2");
    expect(await activeId(page)).toBe("trigger");
    await expect(menu(page)).toHaveClass(/shown/);
  });

  test("the focus keeps its place as other items come, go and hide", async ({ page }) => {
    const items = (ids: string[]) => ids.map((id) => `<button id="${id}" class="dropdown-item">${id}</button>`).join("");
    const act = (js: string) => page.evaluate(`{ const $ = (id) => document.getElementById(id); ${js} }`);
    const openAt = async (id: string) => {
      await mount(page, `<button id="trigger" class="btn">Open</button><div id="menu" class="dropdown" data-sp-toggle="#trigger">${items(["i1", "i2", "i3", "i4"])}</div>`);
      await page.focus("#trigger");
      await page.keyboard.press("Enter");
      while ((await activeId(page)) !== id) await page.keyboard.press("ArrowDown");
    };
    await openAt("i2");
    await act(`$("i3").hidden = true; $("i2").remove()`);
    expect(await activeId(page)).toBe("i4");

    await openAt("i2");
    await act(`$("i1").remove()`);
    await act(`$("i2").remove()`);
    expect(await activeId(page)).toBe("i3");

    await openAt("i2");
    await act(`$("i1").before($("i2"))`);
    expect(await activeId(page)).toBe("i2");
  });

  test("a menu used with the mouse and then the keyboard keeps its place", async ({ page }) => {
    await openWithPointer(page, BASIC);
    await page.hover("#i2");
    await page.keyboard.press("ArrowDown");
    expect(await activeId(page)).toBe("i3");
    await page.evaluate(() => {
      const el = document.querySelector("#menu")!;
      el.innerHTML = String(el.innerHTML);
    });
    expect(await activeId(page)).toBe("i3");
  });

  test("replaced items leave focus that is elsewhere alone", async ({ page }) => {
    await mount(page, BASIC.replace('<button id="i1"', '<input id="field" /><button id="i1"'));
    await page.focus("#trigger");
    await page.keyboard.press("Enter");
    expect(await activeId(page)).toBe("i1");
    await page.focus("#field");
    await page.evaluate(() => (document.getElementById("i1")!.outerHTML = '<button id="i1" class="dropdown-item">New</button>'));
    expect(await activeId(page)).toBe("field");
  });

  test("crossing another item on the way to the submenu keeps it open", async ({ page }) => {
    await openWithPointer(page, SUBMENU);
    await page.hover("#subtrigger");
    await expect(submenu(page)).toHaveClass(/shown/);
    // In one go, as the submenu closes when the pointer takes too long.
    const crossed = await page.evaluate(() => {
      const send = (id: string, type: string, clientX: number) =>
        document.getElementById(id)!.dispatchEvent(new PointerEvent(type, { bubbles: type === "pointermove", clientX, clientY: 1 }));
      send("subtrigger", "pointerleave", 1);
      send("i2", "pointermove", 1);
      const state = [document.activeElement!.id, document.getElementById("submenu")!.className];
      send("submenu", "pointerenter", 2);
      send("s1", "pointermove", 2);
      return state;
    });
    expect(crossed).toEqual(["i2", "dropdown dropdown-sub shown"]);
    expect(await activeId(page)).toBe("s1");
    await page.waitForTimeout(200);
    await expect(submenu(page)).toHaveClass(/shown/);
  });

  test("going from the submenu to another item closes the submenu", async ({ page }) => {
    await openWithPointer(page, SUBMENU);
    await page.hover("#subtrigger");
    await page.hover("#s1");
    expect(await activeId(page)).toBe("s1");
    await page.hover("#i1");
    await expect(submenu(page)).toHaveClass("dropdown dropdown-sub");
    expect(await activeId(page)).toBe("i1");
    await expect(menu(page)).toHaveClass(/shown/);
  });

  test("hovering another item closes a submenu opened with the keyboard", async ({ page }) => {
    await openWithPointer(page, SUBMENU);
    await page.keyboard.press("ArrowDown");
    await page.keyboard.press("ArrowDown");
    await page.keyboard.press("ArrowRight");
    expect(await activeId(page)).toBe("s1");
    await page.waitForTimeout(200);
    await expect(submenu(page)).toHaveClass(/shown/);
    await page.hover("#i2");
    await expect(submenu(page)).toHaveClass("dropdown dropdown-sub");
    expect(await activeId(page)).toBe("i2");
  });

  test("a hover menu still closes when the pointer leaves", async ({ page }) => {
    await mount(page, BASIC.replace('class="dropdown"', 'class="dropdown" data-sp-mode="hover"'));
    await page.click("#trigger");
    await expect(menu(page)).toHaveClass(/shown/);
    await page.hover("#i2");
    expect(await activeId(page)).toBe("i2");
    await page.mouse.move(900, 600);
    await expect(menu(page)).toHaveClass("dropdown");
    expect(await activeId(page)).toBe("trigger");
  });

  test("going from the deepest submenu to an item of the first menu closes both submenus", async ({ page }) => {
    await openWithPointer(page, SUBMENU);
    await page.hover("#subtrigger");
    await page.hover("#subtrigger2");
    await page.hover("#s2");
    await page.waitForTimeout(200);
    await expect(submenu(page)).toHaveClass(/shown/);
    await page.hover("#i1");
    await expect(page.locator("#submenu2")).toHaveClass("dropdown dropdown-sub");
    await expect(submenu(page)).toHaveClass("dropdown dropdown-sub");
    await expect(menu(page)).toHaveClass(/shown/);
    expect(await activeId(page)).toBe("i1");
  });

  test("going back from the deepest submenu to the one before it keeps that one open", async ({ page }) => {
    await openWithPointer(page, SUBMENU);
    await page.hover("#subtrigger");
    await page.hover("#subtrigger2");
    await page.hover("#s2");
    await page.waitForTimeout(200);
    await page.hover("#s1");
    await expect(page.locator("#submenu2")).toHaveClass("dropdown dropdown-sub");
    await page.waitForTimeout(200);
    await expect(submenu(page)).toHaveClass(/shown/);
  });

  for (const way of ["hovered", "clicked"]) {
    test(`a hover menu that was ${way} closes when the pointer leaves from its deepest submenu`, async ({ page }) => {
      await mount(page, SUBMENU.replace('class="dropdown"', 'class="dropdown" data-sp-mode="hover"'));
      if (way === "clicked") await page.click("#trigger");
      else await page.hover("#trigger");
      await expect(menu(page)).toHaveClass(/shown/);
      await page.hover("#subtrigger");
      await page.hover("#subtrigger2");
      await page.hover("#s2");
      await page.waitForTimeout(200);
      await expect(menu(page)).toHaveClass(/shown/);
      await page.mouse.move(900, 600);
      for (const id of ["#submenu2", "#submenu"]) await expect(page.locator(id)).toHaveClass("dropdown dropdown-sub");
      await expect(menu(page)).toHaveClass("dropdown");
    });
  }

  test("a menu switched from hover to click stays open when the pointer leaves its submenu", async ({ page }) => {
    await mount(page, SUBMENU.replace('class="dropdown"', 'class="dropdown" data-sp-mode="hover"'));
    await page.evaluate(async () => {
      document.querySelector("#menu")!.removeAttribute("data-sp-mode");
      const trigger = document.querySelector("#trigger")!;
      trigger.replaceWith(trigger.cloneNode(true));
      await new Promise((r) => requestAnimationFrame(r));
    });
    await page.click("#trigger");
    await page.hover("#subtrigger");
    await page.hover("#s1");
    await page.mouse.move(900, 600);
    await expect(submenu(page)).toHaveClass("dropdown dropdown-sub");
    await page.waitForTimeout(200);
    await expect(menu(page)).toHaveClass(/shown/);
  });

  test("a submenu closes when the pointer leaves it", async ({ page }) => {
    await openWithPointer(page, SUBMENU);
    await page.hover("#subtrigger");
    await page.hover("#s1");
    expect(await activeId(page)).toBe("s1");
    await page.mouse.move(900, 600);
    await expect(submenu(page)).toHaveClass("dropdown dropdown-sub");
    await expect(menu(page)).toHaveClass(/shown/);
    expect(await activeId(page)).toBe("trigger");
  });

  test("a submenu stays open after toggling an item in it", async ({ page }) => {
    await openWithPointer(
      page,
      SUBMENU.replace('<button id="s1" class="dropdown-item">Email</button>', '<div id="s1" class="dropdown-item dropdown-item-checkbox"><input type="checkbox" />Email</div>'),
    );
    await page.hover("#subtrigger");
    await page.click("#s1");
    await expect(page.locator("#s1 input")).toBeChecked();
    await page.hover("#subtrigger2");
    await page.mouse.move(900, 600);
    await page.waitForTimeout(250);
    await expect(submenu(page)).toHaveClass(/shown/);
    await page.hover("#s1");
    await page.keyboard.press("Escape");
    await expect(submenu(page)).toHaveClass("dropdown dropdown-sub");
    await expect(menu(page)).toHaveClass(/shown/);
    // Opened again, it closes like any other.
    await page.hover("#subtrigger");
    await expect(submenu(page)).toHaveClass(/shown/);
    await page.hover("#s1");
    await page.mouse.move(900, 600);
    await expect(submenu(page)).toHaveClass("dropdown dropdown-sub");
  });

  test("a submenu stays open after toggling an item in it, also when the pointer leaves from a deeper one", async ({ page }) => {
    await openWithPointer(
      page,
      SUBMENU.replace('<button id="s1" class="dropdown-item">Email</button>', '<div id="s1" class="dropdown-item dropdown-item-checkbox"><input type="checkbox" />Email</div>'),
    );
    await page.hover("#subtrigger");
    await page.click("#s1");
    await page.hover("#subtrigger2");
    await page.hover("#s2");
    await page.waitForTimeout(200);
    await page.mouse.move(900, 600);
    await expect(page.locator("#submenu2")).toHaveClass("dropdown dropdown-sub");
    await page.waitForTimeout(200);
    await expect(submenu(page)).toHaveClass(/shown/);
  });
});
