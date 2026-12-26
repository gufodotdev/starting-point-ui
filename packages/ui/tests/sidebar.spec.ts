import { test, expect, mount, type Page } from "./fixtures";

// The sidebar switches behavior at --breakpoint-sidebar (default 768px):
// an off-canvas drawer below it, a collapsible in-flow column above it.

test.beforeEach(async ({ page }) => {
  await page.goto("/index.html");
});

const BASIC = `
  <div class="sidebar-container">
    <aside id="panel" class="sidebar" data-sp-toggle="#trigger">
      <div class="sidebar-content">
        <div class="sidebar-menu">
          <div class="sidebar-menu-item">
            <a id="first-item" href="#" class="sidebar-menu-button">
              <svg viewBox="0 0 24 24"><path d="M3 3h18v18H3z"/></svg>
              <span>Dashboard</span>
            </a>
          </div>
        </div>
      </div>
    </aside>
    <main class="sidebar-page">
      <button id="trigger" class="btn">Toggle</button>
    </main>
  </div>`;

// Icon-collapse fixture, authored collapsed for first-paint checks.
const ICON = `
  <div class="sidebar-container">
    <aside id="panel" class="sidebar collapsed" data-sp-collapse="icon" data-sp-toggle="#trigger">
      <div class="sidebar-content">
        <div class="sidebar-menu">
          <div class="sidebar-menu-item">
            <a id="first-item" href="#" class="sidebar-menu-button">
              <svg viewBox="0 0 24 24"><path d="M3 3h18v18H3z"/></svg>
              <span>Dashboard</span>
            </a>
          </div>
        </div>
      </div>
    </aside>
    <main class="sidebar-page">
      <button id="trigger" class="btn" aria-expanded="false">Toggle</button>
    </main>
  </div>`;

const panel = (page: Page) => page.locator("#panel");
const trigger = (page: Page) => page.locator("#trigger");
const activeId = (page: Page) => page.evaluate(() => document.activeElement?.id ?? null);

test("the active menu button is announced as the current page", async ({ page }) => {
  await mount(page, BASIC.replace('class="sidebar-menu-button"', 'class="sidebar-menu-button active"'));
  await expect(page.locator("#first-item")).toHaveAttribute("aria-current", "page");
});

test.describe("mobile drawer", () => {
  test.use({ viewport: { width: 500, height: 800 } });

  test("opens and closes from the trigger", async ({ page }) => {
    await mount(page, BASIC);
    await trigger(page).click();
    await expect(panel(page)).toHaveClass(/shown/);
    await expect(trigger(page)).toHaveAttribute("aria-expanded", "true");

    // The page behind is inert, so the press lands beside the drawer.
    await trigger(page).click({ force: true });
    await expect(panel(page)).not.toHaveClass(/shown/);
    await expect(trigger(page)).toHaveAttribute("aria-expanded", "false");
  });

  test("following a link closes the drawer and keeps the page where the link went", async ({ page }) => {
    await mount(page, BASIC.replace('href="#"', 'href="#far"').replace("</main>", '<p id="far" style="margin: 3000px 0">Far down</p></main>'));
    await trigger(page).click();
    await expect(panel(page)).toHaveClass(/shown/);
    await page.click("#first-item span");
    await expect(panel(page)).not.toHaveAttribute("popover");
    await expect(trigger(page)).toBeFocused();
    expect(await page.evaluate(() => scrollY)).toBeGreaterThan(2000);
  });

  for (const how of ["method", "class", "rewritten class attribute"]) {
    test(`an app that collapses the column by ${how} as a link is followed gets its page back`, async ({ page }) => {
      await mount(page, BASIC.replace('href="#"', 'href="#far"'));
      await panel(page).evaluate((el, how) => {
        document.addEventListener("click", (e) => {
          if (!(e.target as Element).closest("#first-item")) return;
          if (how === "method") window.sp.sidebar(el)!.collapse();
          else if (how === "class") el.classList.add("collapsed");
          else el.className = "sidebar collapsed";
        });
      }, how);
      await trigger(page).click();
      await expect(panel(page)).toHaveClass(/shown/);
      await page.click("#first-item span");
      await expect(panel(page)).toHaveClass("sidebar collapsed");
      await expect(panel(page)).not.toHaveAttribute("popover");
      await expect(page.locator("[inert]")).toHaveCount(0);
    });
  }

  test("a link that goes nowhere keeps the drawer open", async ({ page }) => {
    const links = ['href="#"', 'href="#x" role="button"', 'href="#x" role="tab"', 'href="#x" target="_blank"', 'href="data:,x" download', 'href="javascript:void 0"'];
    await mount(page, BASIC.replace('<div class="sidebar-menu">', `<div id="links">${links.map((attrs) => `<a ${attrs}>Link</a>`).join("")}</div>$&`));
    await trigger(page).click();
    await expect(panel(page)).toHaveClass(/shown/);
    await page.evaluate(() => {
      document.querySelector("#links")!.addEventListener("click", (e) => e.preventDefault());
      for (const link of document.querySelectorAll<HTMLElement>("#links a")) link.click();
    });
    await page.waitForTimeout(100);
    await expect(panel(page)).toHaveClass(/shown/);
  });

  test("a link that opens something keeps the drawer open", async ({ page }) => {
    const group = '<a id="group" href="#items">Group</a><div id="items" class="collapsible" data-sp-toggle="#group">Items</div>';
    await mount(page, BASIC.replace('<div class="sidebar-menu">', `${group}<div class="sidebar-menu">`));
    await trigger(page).click();
    await expect(panel(page)).toHaveClass(/shown/);
    await page.click("#group");
    await expect(page.locator("#group")).toHaveAttribute("aria-expanded", "true");
    await expect(panel(page)).toHaveClass(/shown/);
  });

  test("a link in a dialog of the drawer keeps the drawer open", async ({ page }) => {
    await page.goto("/styled.html");
    await mount(page, BASIC.replace('<div class="sidebar-menu">', `<button id="set">Settings</button><dialog id="dialog" class="dialog" data-sp-toggle="#set"><div class="dialog-panel"><a id="terms" href="#terms">Terms</a></div></dialog><div class="sidebar-menu">`));
    await trigger(page).click();
    await expect(panel(page)).toHaveClass(/shown/);
    await page.click("#set");
    await expect(page.locator("#dialog")).toHaveClass(/shown/);
    await page.click("#terms");
    await expect(panel(page)).toHaveClass(/shown/);
    await expect(page.locator("#dialog")).toBeVisible();
  });

  test("a link closes the drawer of a sidebar inside a dialog", async ({ page }) => {
    await mount(page, `<button id="open">Open</button><dialog id="dialog" class="dialog" data-sp-toggle="#open"><div class="dialog-panel">${BASIC.replace('href="#"', 'href="#x"')}</div></dialog>`);
    await page.click("#open");
    await expect(page.locator("#dialog")).toHaveClass(/shown/);
    await trigger(page).click();
    await expect(panel(page)).toHaveClass(/shown/);
    await page.click("#first-item");
    await expect(panel(page)).not.toHaveClass(/shown/);
    await expect(page.locator("#dialog")).toHaveClass(/shown/);
  });

  test("giving focus back doesn't open the tooltip of the trigger", async ({ page }) => {
    await mount(page, BASIC.replace("</main>", '<div id="tip" class="tooltip" data-sp-toggle="#trigger">Toggle</div></main>'));
    await trigger(page).focus();
    await page.keyboard.press("Enter");
    await expect(panel(page)).toHaveClass(/shown/);
    await page.keyboard.press("Escape");
    await expect(trigger(page)).toBeFocused();
    await page.waitForTimeout(100);
    await expect(page.locator("#tip")).not.toHaveClass(/show/);
  });

  test("a press beside the drawer doesn't reach the page", async ({ page }) => {
    await mount(page, BASIC.replace("</main>", '<button id="delete" style="margin: 200px" onclick="this.dataset.clicked = true">Delete</button></main>'));
    const box = (await page.locator("#delete").boundingBox())!;
    const press = () => page.mouse.click(box.x + 5, box.y + 5);
    await trigger(page).click();
    await expect(panel(page)).toHaveClass(/shown/);
    await press();
    await expect(panel(page)).not.toHaveAttribute("popover", "manual");
    await expect(page.locator("#delete")).not.toHaveAttribute("data-clicked", "true");
    await press();
    await expect(page.locator("#delete")).toHaveAttribute("data-clicked", "true");
  });

  test("a press beside the drawer doesn't reach a container that holds a menu", async ({ page }) => {
    await mount(
      page,
      BASIC.replace(
        "</main>",
        `<div id="card" style="height: 200px" onclick="this.dataset.clicked = true"><button id="more">More</button>
        <div class="dropdown" data-sp-toggle="#more"><button class="dropdown-item">Edit</button></div></div></main>`,
      ),
    );
    const box = (await page.locator("#card").boundingBox())!;
    await trigger(page).click();
    await expect(panel(page)).toHaveClass(/shown/);
    await page.mouse.click(box.x + 100, box.y + 100);
    await expect(panel(page)).not.toHaveAttribute("popover", "manual");
    await expect(page.locator("#card")).not.toHaveAttribute("data-clicked", "true");
    await trigger(page).focus();
    await page.keyboard.press("Enter");
    await expect(panel(page)).toHaveClass(/shown/);
  });

  test("a drawer opened from another drawer is usable, and closing either keeps the page inert", async ({ page }) => {
    await mount(
      page,
      BASIC.replace("</aside>", '<button id="open-second">Second</button></aside>').replace(
        "</main>",
        '<aside id="second" class="sidebar" data-sp-toggle="#open-second"><button id="in-second">Item</button></aside></main>',
      ),
    );
    await trigger(page).click();
    await page.click("#open-second");
    await expect(page.locator("#in-second")).toBeFocused();
    await page.evaluate(() => (window as any).sp.sidebar(document.querySelector("#panel")).hide());
    await expect(panel(page)).not.toHaveAttribute("popover", "manual");
    await expect(trigger(page)).toHaveAttribute("inert", "");
    await page.keyboard.press("Escape");
    await expect(page.locator("[inert]")).toHaveCount(0);
  });

  test("Tab stays out of the page while the drawer is open", async ({ page, tab }) => {
    await mount(page, BASIC);
    await trigger(page).click();
    await expect(page.locator("#first-item")).toBeFocused();
    await tab();
    await expect(trigger(page)).not.toBeFocused();
  });

  test("a menu and a dialog that sit in the page work from the drawer", async ({ page }) => {
    await mount(
      page,
      BASIC.replace("</aside>", '<button id="user">User</button><button id="search">Search</button></aside>').replace(
        "</main>",
        `<div id="menu" class="dropdown" data-sp-toggle="#user"><button id="account" class="dropdown-item">Account</button></div>
        <dialog id="dialog" class="dialog" data-sp-toggle="#search"><input id="query" /></dialog></main>`,
      ),
    );
    await trigger(page).click();
    await expect(panel(page)).toHaveClass(/shown/);
    await page.click("#user");
    await page.click("#account");
    await expect(page.locator("#menu")).not.toHaveClass(/shown/);
    await expect(panel(page)).toHaveClass(/shown/);
    await page.click("#search");
    await page.fill("#query", "x");
    await expect(page.locator("#query")).toHaveValue("x");
  });

  test("frees the page again when a snapshot of it closing is restored", async ({ page }) => {
    await mount(page, BASIC.replace('id="panel" class="sidebar"', 'id="panel" class="sidebar hide"').replace('<main class="sidebar-page"', '<main class="sidebar-page" inert data-sp-inert'));
    await expect(page.locator("main")).not.toHaveAttribute("inert", "");
  });

  test("clicks work after a snapshot taken while it closed is restored", async ({ page }) => {
    await mount(page, BASIC.replace("</main>", '<button id="save" onclick="this.dataset.clicked = true">Save</button></main>'));
    await trigger(page).click();
    await expect(panel(page)).toHaveClass(/shown/);
    await page.evaluate(() => {
      (window as any).sp.sidebar(document.querySelector("#panel")).hide();
      document.body.innerHTML = document.body.innerHTML;
    });
    await page.click("#save", { force: true });
    await expect(page.locator("#save")).toHaveAttribute("data-clicked", "true");
  });

  test("a button that stops pointerdown still gets its click after the drawer closed", async ({ page }) => {
    await mount(page, BASIC.replace("</main>", '<button id="handle" onpointerdown="event.stopPropagation()" onclick="this.dataset.clicked = true">Handle</button></main>'));
    await trigger(page).click();
    await expect(panel(page)).toHaveClass(/shown/);
    await page.mouse.click(480, 700);
    await expect(panel(page)).not.toHaveAttribute("popover", "manual");
    await page.click("#handle");
    await expect(page.locator("#handle")).toHaveAttribute("data-clicked", "true");
  });

  test("a morph that strips the open drawer closes it, and it opens again", async ({ page }) => {
    await mount(page, BASIC);
    await trigger(page).click();
    await expect(panel(page)).toHaveClass(/shown/);
    await panel(page).evaluate((el) => {
      el.className = "sidebar";
      el.removeAttribute("popover");
      el.removeAttribute("data-sp-open");
    });
    await expect(page.locator("main")).not.toHaveAttribute("inert", "");
    await expect(trigger(page)).toHaveAttribute("aria-expanded", "false");
    await trigger(page).click();
    await expect(panel(page)).toHaveClass(/shown/);
  });

  test("removing the open drawer frees the page", async ({ page }) => {
    await mount(page, BASIC);
    await trigger(page).click();
    await expect(page.locator("main")).toHaveAttribute("inert", "");
    await panel(page).evaluate((el) => el.remove());
    await expect(page.locator("main")).not.toHaveAttribute("inert", "");
  });

  test("a press outside the drawer closes it", async ({ page }) => {
    await mount(page, BASIC);
    await trigger(page).click();
    await expect(panel(page)).toHaveClass(/shown/);
    await page.evaluate(() =>
      document.body.dispatchEvent(
        new PointerEvent("pointerdown", { bubbles: true }),
      ),
    );
    await expect(panel(page)).not.toHaveClass(/shown/);
  });

  test("Escape closes the drawer", async ({ page }) => {
    await mount(page, BASIC);
    await trigger(page).click();
    await expect(panel(page)).toHaveClass(/shown/);
    await page.keyboard.press("Escape");
    await expect(panel(page)).not.toHaveClass(/shown/);
  });

  test("emits the lifecycle events in order", async ({ page }) => {
    await mount(page, BASIC);
    const events = await page.evaluate(async () => {
      const el = document.querySelector("#panel") as HTMLElement;
      const seen: string[] = [];
      for (const type of ["beforeshow", "show", "shown", "beforehide", "hide", "hidden"]) {
        el.addEventListener(`sp-${type}`, () => seen.push(type));
      }
      const s = (window as any).sp.sidebar(el);
      s.toggle();
      await new Promise((r) => setTimeout(r, 300));
      s.toggle();
      await new Promise((r) => setTimeout(r, 300));
      return seen;
    });
    expect(events).toEqual(["beforeshow", "show", "shown", "beforehide", "hide", "hidden"]);
  });

  test("resizing up to desktop discards the open drawer", async ({ page }) => {
    await mount(page, BASIC);
    await trigger(page).click();
    await expect(panel(page)).toHaveClass(/shown/);
    await page.setViewportSize({ width: 1280, height: 800 });
    await expect(panel(page)).not.toHaveClass(/shown/);
    await expect(panel(page)).not.toHaveClass(/collapsed/);
  });

  test("an app that collapses the column as the page grows gets its page back", async ({ page }) => {
    await mount(page, BASIC);
    await trigger(page).click();
    await expect(panel(page)).toHaveClass(/shown/);
    await panel(page).evaluate((el) => window.addEventListener("resize", () => el.classList.add("collapsed")));
    await page.setViewportSize({ width: 1280, height: 800 });
    await expect(panel(page)).not.toHaveAttribute("popover");
    await expect(page.locator("[inert]")).toHaveCount(0);
    await expect(panel(page)).toHaveClass("sidebar collapsed");
  });

  // WAI-ARIA: the open drawer is a modal dialog.
  // https://www.w3.org/WAI/ARIA/apg/patterns/dialog-modal/
  test.describe("WAI-ARIA compliance", () => {
    test("wires aria-expanded and aria-controls on the trigger", async ({ page }) => {
      await mount(page, BASIC);
      await expect(trigger(page)).toHaveAttribute("aria-expanded", "false");
      await expect(trigger(page)).toHaveAttribute("aria-controls", "panel");
    });

    test("the open drawer announces itself as a modal dialog", async ({ page }) => {
      await mount(page, BASIC);
      await expect(panel(page)).not.toHaveAttribute("role", "dialog");
      await trigger(page).click();
      await expect(panel(page)).toHaveAttribute("role", "dialog");
      await expect(panel(page)).toHaveAttribute("aria-modal", "true");
    });

    test("moves focus into the drawer on open", async ({ page }) => {
      await mount(page, BASIC);
      await trigger(page).click();
      await expect(panel(page)).toHaveClass(/shown/);
      expect(await activeId(page)).toBe("first-item");
    });

    test("clears the dialog role and returns focus to the trigger on close", async ({ page }) => {
      await mount(page, BASIC);
      await trigger(page).click();
      await expect(panel(page)).toHaveClass(/shown/);
      await page.keyboard.press("Escape");
      await page.waitForFunction(() => !document.querySelector("#panel")!.hasAttribute("data-sp-open"));
      await expect(panel(page)).not.toHaveAttribute("role", "dialog");
      await expect(panel(page)).not.toHaveAttribute("aria-modal", "true");
      expect(await activeId(page)).toBe("trigger");
    });
  });
});

test.describe("desktop column", () => {
  test.use({ viewport: { width: 1280, height: 800 } });

  test("the trigger toggles collapsed and syncs aria-expanded", async ({ page }) => {
    await mount(page, BASIC);
    await expect(trigger(page)).toHaveAttribute("aria-expanded", "true");

    await trigger(page).click();
    await expect(panel(page)).toHaveClass(/collapsed/);
    await expect(trigger(page)).toHaveAttribute("aria-expanded", "false");

    await trigger(page).click();
    await expect(panel(page)).not.toHaveClass(/collapsed/);
    await expect(trigger(page)).toHaveAttribute("aria-expanded", "true");
  });

  test("emits the collapse and expand lifecycle events in order", async ({ page }) => {
    await mount(page, BASIC);
    const order = await page.evaluate(() => {
      return new Promise((resolve) => {
        const el = document.querySelector("#panel")!;
        const seen: string[] = [];
        for (const type of ["sp-beforecollapse", "sp-collapse", "sp-collapsed"]) {
          el.addEventListener(type, () => {
            seen.push(type);
            if (type === "sp-collapsed") resolve(seen);
          });
        }
        (document.querySelector("#trigger") as HTMLElement).click();
      });
    });
    expect(order).toEqual(["sp-beforecollapse", "sp-collapse", "sp-collapsed"]);

    await page.evaluate(() => {
      document.querySelector("#panel")!.addEventListener("sp-beforeexpand", (e) => e.preventDefault());
    });
    await trigger(page).click();
    await expect(panel(page)).toHaveClass(/collapsed/);
  });

  test("expand and collapse drive the column; show and hide are drawer-only", async ({ page }) => {
    await mount(page, BASIC);
    const call = (method: string) =>
      page.evaluate((m) => {
        (window as any).sp.sidebar(document.querySelector("#panel"))![m]();
      }, method);
    await call("collapse");
    await expect(panel(page)).toHaveClass(/collapsed/);
    await expect(trigger(page)).toHaveAttribute("aria-expanded", "false");
    await call("collapse");
    await expect(panel(page)).toHaveClass(/collapsed/);
    await call("expand");
    await expect(panel(page)).not.toHaveClass(/collapsed/);
    await expect(trigger(page)).toHaveAttribute("aria-expanded", "true");

    // The drawer methods leave the desktop column alone.
    await call("hide");
    await expect(panel(page)).not.toHaveClass(/collapsed/);
    await call("show");
    await expect(panel(page)).not.toHaveAttribute("data-sp-open");
  });

  test("an authored collapsed panel renders collapsed and syncs the trigger", async ({ page }) => {
    await mount(page, BASIC.replace('class="sidebar"', 'class="sidebar collapsed"'));
    await expect(panel(page)).toHaveClass(/collapsed/);
    await expect(trigger(page)).toHaveAttribute("aria-expanded", "false");
  });

  for (const container of ["sidebar-container", "sidebar-container sidebar-inset"]) {
    for (const side of ["sidebar-left", "sidebar-right"]) {
      test(`a ${container} keeps the page beside a ${side} in RTL`, async ({ page }) => {
        await page.goto("/styled.html");
        const layout = async (dir: string) => {
          await mount(
            page,
            `<div dir="${dir}">${BASIC.replace('"sidebar-container"', `"${container}"`).replace('class="sidebar"', `class="sidebar ${side}"`)}</div>`,
          );
          return { panel: (await panel(page).boundingBox())!, main: (await page.locator("main").boundingBox())! };
        };
        const ltr = await layout("ltr");
        const [first, second] = side === "sidebar-left" ? [ltr.panel, ltr.main] : [ltr.main, ltr.panel];
        expect(first.x + first.width).toBe(second.x);
        expect(await layout("rtl")).toEqual(ltr);
      });
    }
  }

  const inset = (panels: string[], content = "content") =>
    `<div class="sidebar-container sidebar-inset">
      ${panels.map((classes) => `<aside class="sidebar ${classes}" data-sp-collapse="offcanvas"></aside>`).join("")}
      <main class="sidebar-page">${content}</main>
    </div>`;
  const boxes = (page: Page) =>
    page.locator(".sidebar, .sidebar-page").evaluateAll((els) =>
      els.map((el) => {
        const { left, right } = el.getBoundingClientRect();
        return [left, right];
      }),
    );

  for (const panels of [["sidebar-left collapsed"], ["sidebar-right collapsed"], ["sidebar-left", "sidebar-right"]]) {
    test(`an inset page beside ${panels.join(" and ")} is laid out the same in RTL`, async ({ page }) => {
      await page.goto("/styled.html");
      await mount(page, `<div dir="ltr">${inset(panels)}</div>`);
      const ltr = await boxes(page);
      await mount(page, `<div dir="rtl">${inset(panels)}</div>`);
      expect(await boxes(page)).toEqual(ltr);
    });
  }

  test("an inset container keeps its own gutters inside another one", async ({ page }) => {
    await page.goto("/styled.html");
    await mount(page, inset(["sidebar-left"], inset(["sidebar-left collapsed"])));
    await expect(page.locator(".sidebar-page .sidebar-page")).toHaveCSS("margin-left", "8px");
    await expect(page.locator(".sidebar-page .sidebar-page")).toHaveCSS("margin-right", "8px");
  });

  test.describe("collapsed offcanvas", () => {
    const COLLAPSED = BASIC.replace('id="panel" class="sidebar"', 'id="panel" class="sidebar collapsed"');

    test.beforeEach(async ({ page }) => {
      await page.goto("/styled.html");
    });

    test("its links leave the tab order until it expands", async ({ page, tab }) => {
      await mount(page, `<button id="before">Before</button>${COLLAPSED}`);
      const link = page.locator("#first-item");
      const next = async () => {
        await page.focus("#before");
        await tab();
      };
      await expect(link).toHaveCSS("visibility", "hidden");
      await next();
      await expect(trigger(page)).toBeFocused();
      await trigger(page).click();
      await expect(panel(page)).toHaveClass("sidebar");
      await next();
      await expect(link).toBeFocused();
      await trigger(page).click();
      await expect(link).toHaveCSS("visibility", "hidden");
      await next();
      await expect(trigger(page)).toBeFocused();
    });

    test("its content stays visible while it slides out", async ({ page }) => {
      await mount(page, BASIC.replace('class="sidebar"', 'class="sidebar sidebar:duration-500"'));
      const visibility = await page.evaluate(() => {
        const el = document.querySelector("#panel")!;
        const content = el.querySelector(".sidebar-content")!;
        window.sp.sidebar(el)?.collapse();
        const now = getComputedStyle(content).visibility;
        for (const animation of content.getAnimations()) animation.currentTime = 499;
        return [now, getComputedStyle(content).visibility];
      });
      expect(visibility).toEqual(["visible", "visible"]);
      await expect(page.locator(".sidebar-content")).toHaveCSS("visibility", "hidden");
    });

    test("a field inside it takes focus as it expands", async ({ page }) => {
      await mount(page, COLLAPSED.replace('<div class="sidebar-menu">', '<input id="search" /><div class="sidebar-menu">'));
      await expect(page.locator("#search")).toHaveCSS("visibility", "hidden");
      await page.evaluate(() => {
        window.sp.sidebar(document.querySelector("#panel")!)?.expand();
        document.querySelector<HTMLElement>("#search")!.focus();
      });
      await expect(page.locator("#search")).toBeFocused();
    });

    test("an open section inside it leaves the tab order too", async ({ page, tab }) => {
      await mount(
        page,
        `<button id="before">Before</button>${COLLAPSED.replace(
          '<div class="sidebar-menu">',
          '<div class="collapsible expanded"><a id="nested" href="#">Nested</a></div><div class="sidebar-menu">',
        )}`,
      );
      await expect(page.locator("#nested")).toHaveCSS("visibility", "hidden");
      await page.focus("#before");
      await tab();
      await expect(trigger(page)).toBeFocused();
    });

    test("a menu inside it still opens", async ({ page }) => {
      await mount(
        page,
        COLLAPSED.replace(
          '<div class="sidebar-menu">',
          '<div class="dropdown" data-sp-toggle="#open"><div id="item" class="dropdown-item">Item</div></div><div class="sidebar-menu">',
        ).replace("</main>", `<button id="open">Open</button></main>`),
      );
      await page.click("#open");
      await expect(page.locator("#item")).toBeVisible();
    });

    test("a toggle in its header that sticks out still works", async ({ page }) => {
      await mount(
        page,
        COLLAPSED.replace(/<button id="trigger".*<\/button>/, "").replace(
          '<div class="sidebar-content">',
          `<div class="sidebar-header"><button id="trigger" class="absolute top-0 left-full">Toggle</button></div><div class="sidebar-content">`,
        ),
      );
      await expect(page.locator("#first-item")).toHaveCSS("visibility", "hidden");
      await trigger(page).click();
      await expect(panel(page)).toHaveClass("sidebar");
    });

    test("a toggle in its header opens it again from the keyboard", async ({ page }) => {
      await mount(
        page,
        BASIC.replace(/<button id="trigger".*<\/button>/, "").replace(
          '<div class="sidebar-content">',
          `<div class="sidebar-header"><button id="trigger">Toggle</button></div><div class="sidebar-content">`,
        ),
      );
      await page.focus("#trigger");
      await page.keyboard.press("Enter");
      await expect(page.locator("#first-item")).toHaveCSS("visibility", "hidden");
      await expect(trigger(page)).toBeFocused();
      await page.keyboard.press("Enter");
      await expect(panel(page)).toHaveClass("sidebar");
    });

    test("a custom handle that sticks out still works", async ({ page }) => {
      await mount(
        page,
        COLLAPSED.replace(
          "</aside>",
          `<button id="handle" class="absolute top-0 left-full" onclick="sp.sidebar(panel).toggle()">Handle</button></aside>`,
        ),
      );
      await expect(page.locator("#first-item")).toHaveCSS("visibility", "hidden");
      await page.click("#handle");
      await expect(panel(page)).toHaveClass("sidebar");
    });
  });

  test("Escape does nothing on desktop", async ({ page }) => {
    await mount(page, BASIC);
    await page.keyboard.press("Escape");
    await expect(panel(page)).not.toHaveClass(/collapsed/);
  });

  test.describe("icon mode", () => {
    test("an authored collapsed icon panel renders at the rail with no transition", async ({ page }) => {
      await mount(page, ICON);
      // The transition is armed only on the transient classes, so an authored
      // .collapsed never carries .collapsing/.expanding.
      await expect(panel(page)).toHaveClass(/collapsed/);
      await expect(panel(page)).not.toHaveClass(/collapsing|expanding/);
      await expect(trigger(page)).toHaveAttribute("aria-expanded", "false");
    });

    test("toggling drives the transient class then settles", async ({ page }) => {
      await mount(page, ICON);
      // The transient window is a single frame in the CSS-less harness, so
      // sample the classes when sp-expand fires instead of racing the poll.
      const during = page.evaluate(
        () =>
          new Promise<string>((resolve) => {
            const el = document.querySelector("#panel")!;
            el.addEventListener("sp-expand", () => resolve(el.className));
          }),
      );
      await trigger(page).click();
      expect(await during).toMatch(/expanding/);
      await expect(panel(page)).not.toHaveClass(/collapsed/);
      await expect(panel(page)).not.toHaveClass(/expanding/);
    });

    test("builds a decorative tooltip per nav button", async ({ page }) => {
      await mount(page, ICON);
      const tip = page.locator(".sidebar > .tooltip");
      await expect(tip).toHaveCount(1);
      await expect(tip).toHaveText("Dashboard");
      await expect(tip).toHaveAttribute("aria-hidden", "true");
      await expect(tip).toHaveAttribute("data-sp-toggle", "#first-item");
      await expect(tip).toHaveAttribute("data-sp-placement", "inline-end");
      await expect(page.locator("#first-item")).not.toHaveAttribute("aria-describedby", /.*/);
    });

    test("the tooltip shows only while collapsed", async ({ page }) => {
      await mount(page, ICON);
      const vetoed = (collapsed: boolean) =>
        page.evaluate((isCollapsed) => {
          const p = document.querySelector("#panel")!;
          p.classList.toggle("collapsed", isCollapsed);
          const tip = document.querySelector(".sidebar > .tooltip")!;
          // sp-beforeshow returns false (vetoed) when not collapsed.
          return !tip.dispatchEvent(new CustomEvent("sp-beforeshow", { cancelable: true }));
        }, collapsed);
      expect(await vetoed(false)).toBe(true);
      expect(await vetoed(true)).toBe(false);
    });

    test("an sr-only label keeps its tooltip while expanded", async ({ page }) => {
      // Icon-only rail buttons hide their label from sight entirely, so the
      // tooltip must show even though the panel is not collapsed.
      await mount(page, `
        <div class="sidebar-container">
          <aside id="panel" class="sidebar" data-sp-collapse="icon" data-sp-toggle="#trigger">
            <div class="sidebar-content">
              <div class="sidebar-menu">
                <div class="sidebar-menu-item">
                  <a id="first-item" href="#" class="sidebar-menu-button">
                    <svg viewBox="0 0 24 24"><path d="M3 3h18v18H3z"/></svg>
                    <span style="position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0,0,0,0)">Inbox</span>
                  </a>
                </div>
              </div>
            </div>
          </aside>
          <main class="sidebar-page">
            <button id="trigger" class="btn" aria-expanded="true">Toggle</button>
          </main>
        </div>`);
      const vetoed = await page.evaluate(() => {
        const tip = document.querySelector(".sidebar > .tooltip")!;
        return !tip.dispatchEvent(new CustomEvent("sp-beforeshow", { cancelable: true }));
      });
      expect(vetoed).toBe(false);
    });
  });
});
