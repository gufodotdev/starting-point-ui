import { test, expect, mount, type Page } from "./fixtures";

// Drawer shares Dialog's mixins, so the full modal lifecycle is covered by
// dialog.spec. These tests verify the drawer's own identity plus the drag
// behavior: dismiss past the threshold, spring back under it, snap points,
// and nested stacking.

test.beforeEach(async ({ page }) => {
  await page.goto("/index.html");
});

const BASIC = `
  <button id="trigger" class="btn">Open</button>
  <dialog class="drawer" data-sp-toggle="#trigger">
    <div class="drawer-panel">
      <h2 class="drawer-title">Title</h2>
      <p class="drawer-description">Description</p>
      <button id="inside" class="btn">Inside</button>
      <button id="dismiss" data-sp-dismiss>Close</button>
    </div>
  </dialog>`;

const SNAPS = `
  <button id="trigger" class="btn">Open</button>
  <dialog class="drawer" data-sp-toggle="#trigger" data-sp-snap-points="0.5,1">
    <div class="drawer-panel">
      <h2 class="drawer-title">Title</h2>
      <p style="height: 200px">Tall content</p>
    </div>
  </dialog>`;

const NESTED = `
  <button id="trigger" class="btn">Open</button>
  <dialog id="parent" class="drawer" data-sp-toggle="#trigger">
    <div class="drawer-panel">
      <h2 class="drawer-title">Parent</h2>
      <button id="nested-trigger" class="btn">More</button>
    </div>
  </dialog>
  <dialog id="child" class="drawer" data-sp-toggle="#nested-trigger">
    <div class="drawer-panel">
      <h2 class="drawer-title">Child</h2>
      <button id="child-dismiss" data-sp-dismiss>Close</button>
    </div>
  </dialog>`;

const drawer = (page: Page) => page.locator("dialog.drawer");

// Synthetic pointer sequence on the panel; clientY values walk the drag.
async function drag(page: Page, steps: number[], selector = ".drawer-panel") {
  await page.evaluate(
    ({ steps, selector }) => {
      const panel = document.querySelector(selector) as HTMLElement;
      const fire = (type: string, clientY: number) =>
        panel.dispatchEvent(
          new PointerEvent(type, { clientY, pointerId: 1, bubbles: true }),
        );
      fire("pointerdown", steps[0]);
      for (const y of steps.slice(1)) fire("pointermove", y);
      fire("pointerup", steps[steps.length - 1]);
    },
    { steps, selector },
  );
}

test("opens from its trigger and settles to .shown", async ({ page }) => {
  await mount(page, BASIC);
  await page.click("#trigger");
  await expect(drawer(page)).toHaveClass(/shown/);
  expect(await drawer(page).evaluate((el: HTMLDialogElement) => el.open)).toBe(
    true,
  );
});

test("settles an authored .shown drawer into a real modal", async ({
  page,
}) => {
  await mount(page, BASIC.replace('class="drawer"', 'class="drawer shown"'));
  await expect(drawer(page)).toHaveClass(/shown/);
  expect(
    await drawer(page).evaluate(
      (el: HTMLDialogElement) => el.open && el.matches(":modal"),
    ),
  ).toBe(true);
});

test("closes from a dismiss button and on Escape", async ({ page }) => {
  await mount(page, BASIC);
  await page.click("#trigger");
  await expect(drawer(page)).toHaveClass(/shown/);
  await page.click("#dismiss");
  await expect(drawer(page)).not.toHaveClass(/shown/);
  await page.click("#trigger");
  await expect(drawer(page)).toHaveClass(/shown/);
  await page.keyboard.press("Escape");
  await expect(drawer(page)).not.toHaveClass(/shown/);
});

test("sp.drawer(el) returns the instance with the public API", async ({
  page,
}) => {
  await mount(page, BASIC);
  const api = await page.evaluate(() => {
    const el = document.querySelector("dialog.drawer") as HTMLElement;
    const d = (window as any).sp.drawer(el);
    return {
      show: typeof d.show,
      hide: typeof d.hide,
      toggle: typeof d.toggle,
    };
  });
  expect(api).toEqual({
    show: "function",
    hide: "function",
    toggle: "function",
  });
});

test("a drawer that refuses to close springs back after a drag", async ({ page }) => {
  await mount(page, BASIC.replace('class="drawer-panel"', 'class="drawer-panel" style="height: 300px"'));
  await page.evaluate(() => {
    (window as any).asked = 0;
    document.querySelector("dialog")!.addEventListener("sp-beforehide", (e) => {
      (window as any).asked++;
      e.preventDefault();
    });
  });
  await page.click("#trigger");
  await expect(drawer(page)).toHaveClass(/shown/);
  await drag(page, [100, 200, 300, 400]);
  await expect(drawer(page)).toHaveClass("drawer shown");
  await expect(page.locator(".drawer-panel")).toHaveCSS("transform", "none");
  expect(await page.evaluate(() => (window as any).asked)).toBe(1);
});

test("a drawer opened again while a drag slides it out comes back", async ({ page }) => {
  await mount(page, BASIC.replace('class="drawer"', 'class="drawer" style="--drawer-duration: 300ms"').replace('class="drawer-panel"', 'class="drawer-panel" style="height: 300px"'));
  await page.click("#trigger");
  await expect(drawer(page)).toHaveClass(/shown/);
  await drag(page, [100, 200, 300, 400]);
  await expect(drawer(page)).toHaveClass(/dragged/);
  await page.evaluate(() => (window as any).sp.drawer(document.querySelector("dialog")).show());
  await expect(drawer(page)).toHaveClass("drawer shown");
  await expect(page.locator(".drawer-panel")).toHaveCSS("transform", "none");
});

test("a drag that ends where it began settles", async ({ page }) => {
  await mount(page, BASIC);
  await page.click("#trigger");
  await expect(drawer(page)).toHaveClass(/shown/);
  await drag(page, [100, 90]);
  await expect(drawer(page)).toHaveClass("drawer shown");
  expect(await page.locator(".drawer-panel").getAttribute("style")).toBe("");
});

test("a long downward drag dismisses the drawer", async ({ page }) => {
  await mount(page, BASIC);
  await page.click("#trigger");
  await expect(drawer(page)).toHaveClass(/shown/);
  await drag(page, [100, 200, 300, 400]);
  await expect(drawer(page)).toHaveClass("drawer");
  expect(await drawer(page).evaluate((el: HTMLDialogElement) => el.open)).toBe(
    false,
  );
});

test.describe("with a mouse", () => {
  const HTML = BASIC.replace('class="drawer"', 'class="drawer" style="--drawer-duration: 50ms"').replace('class="drawer-panel"', 'class="drawer-panel" style="height: 300px"');
  const top = (page: Page) => page.locator(".drawer-panel").evaluate((el) => Math.round(el.getBoundingClientRect().top));

  async function open(page: Page) {
    await page.goto("/styled.html");
    await mount(page, HTML);
    await page.click("#trigger");
    await expect(drawer(page)).toHaveClass("drawer shown");
    const box = (await page.locator(".drawer-panel").boundingBox())!;
    await page.mouse.move(box.x + 300, box.y + 6);
    return box;
  }

  test("a quick pull out of the panel doesn't stick to the pointer", async ({ page }) => {
    const { x, y } = await open(page);
    await page.mouse.down();
    await page.mouse.move(x + 300, y - 100);
    await page.mouse.up();
    await page.mouse.move(x + 300, y + 60);
    await page.mouse.move(x + 300, y + 120);
    await expect.poll(() => top(page)).toBe(y);
    await expect(drawer(page)).toHaveClass("drawer shown");
  });

  test("a pull that leaves the panel at once still drags", async ({ page }) => {
    const { x, y } = await open(page);
    await page.mouse.down();
    await page.mouse.move(x + 300, y - 100);
    await expect(drawer(page)).toHaveClass(/dragging/);
    await page.mouse.move(x + 300, y + 60, { steps: 3 });
    expect(await top(page)).toBeGreaterThan(y + 100);
    await page.mouse.up();
    await expect(drawer(page)).toHaveClass("drawer");
  });

  for (const [hold, name, cls] of [[0, "a flick closes", "drawer"], [600, "a short pull that is held still stays open", "drawer shown"]] as const) {
    test(name, async ({ page }) => {
      const { x, y } = await open(page);
      await page.mouse.down();
      for (let i = 1; i <= 4; i++) {
        await page.mouse.move(x + 300, y + 6 + i * 15);
        await page.waitForTimeout(8);
      }
      await page.waitForTimeout(hold);
      await page.mouse.up();
      await expect(drawer(page)).not.toHaveClass(/dragging|hide/);
      await expect(drawer(page)).toHaveClass(cls);
    });
  }

  test("the right button doesn't drag", async ({ page }) => {
    const { x, y } = await open(page);
    await page.mouse.down({ button: "right" });
    await page.mouse.move(x + 300, y + 100, { steps: 5 });
    expect(await top(page)).toBe(y);
    await page.mouse.up({ button: "right" });
    await expect(drawer(page)).toHaveClass("drawer shown");
  });
});

test("another pointer leaves a drag alone", async ({ page }) => {
  await mount(page, BASIC.replace('class="drawer-panel"', 'class="drawer-panel" style="height: 300px"'));
  await page.click("#trigger");
  await expect(drawer(page)).toHaveClass(/shown/);
  await page.evaluate(() => {
    const fire = (type: string, clientY: number, init: PointerEventInit) =>
      document.querySelector(".drawer-panel")!.dispatchEvent(new PointerEvent(type, { clientY, bubbles: true, ...init }));
    const finger = { pointerId: 1, pointerType: "touch" };
    fire("pointerdown", 100, finger);
    fire("pointermove", 110, finger);
    fire("pointermove", 250, finger);
    fire("pointermove", 10, { pointerId: 2, pointerType: "mouse" });
    fire("pointercancel", 10, { pointerId: 2, pointerType: "mouse" });
    fire("pointerup", 250, finger);
  });
  await expect(drawer(page)).toHaveClass("drawer");
});

test("a second finger doesn't take over a drag", async ({ page }) => {
  await mount(page, BASIC.replace('class="drawer-panel"', 'class="drawer-panel" style="height: 300px"'));
  await page.click("#trigger");
  await expect(drawer(page)).toHaveClass(/shown/);
  await page.evaluate(() => {
    const fire = (type: string, clientY: number, pointerId: number) =>
      document.querySelector(".drawer-panel")!.dispatchEvent(new PointerEvent(type, { clientY, pointerId, pointerType: "touch", bubbles: true }));
    fire("pointerdown", 100, 1);
    fire("pointermove", 110, 1);
    fire("pointermove", 130, 1);
    fire("pointerdown", 200, 2);
    fire("pointerup", 200, 2);
    fire("pointerup", 130, 1);
  });
  await expect(drawer(page)).toHaveClass("drawer shown");
  await expect(page.locator(".drawer-panel")).toHaveCSS("transform", "none");
});

test("a short drag springs back and stays open", async ({ page }) => {
  await mount(page, BASIC);
  await page.click("#trigger");
  await expect(drawer(page)).toHaveClass(/shown/);
  await drag(page, [100, 102, 103]);
  await page.waitForTimeout(700);
  await expect(drawer(page)).toHaveClass(/shown/);
});

test("a drag starting on an interactive element is ignored", async ({
  page,
}) => {
  await mount(page, BASIC);
  await page.click("#trigger");
  await expect(drawer(page)).toHaveClass(/shown/);
  await page.evaluate(() => {
    const btn = document.querySelector("#inside") as HTMLElement;
    const fire = (type: string, clientY: number) =>
      btn.dispatchEvent(
        new PointerEvent(type, { clientY, pointerId: 1, bubbles: true }),
      );
    fire("pointerdown", 100);
    fire("pointermove", 300);
    fire("pointerup", 400);
  });
  await page.waitForTimeout(700);
  await expect(drawer(page)).toHaveClass(/shown/);
});

test("a touch drag may start on an interactive element", async ({ page }) => {
  await mount(page, BASIC);
  await page.click("#trigger");
  await expect(drawer(page)).toHaveClass(/shown/);
  await page.evaluate(() => {
    const btn = document.querySelector("#inside") as HTMLElement;
    const fire = (type: string, clientY: number) =>
      btn.dispatchEvent(
        new PointerEvent(type, {
          clientY,
          pointerId: 1,
          pointerType: "touch",
          bubbles: true,
        }),
      );
    fire("pointerdown", 100);
    fire("pointermove", 200);
    fire("pointermove", 300);
    fire("pointerup", 400);
  });
  await expect(drawer(page)).not.toHaveClass(/shown/, { timeout: 3000 });
});

test.describe("touch on drawer-content", () => {
  test.use({ hasTouch: true, isMobile: true, viewport: { width: 390, height: 780 } });
  test.skip(({ browserName }) => browserName !== "chromium", "only Chromium can send real swipes");

  const content = (rows: number) => `
    <meta name="viewport" content="width=device-width">
    <button id="trigger">Open</button>
    <dialog class="drawer" data-sp-toggle="#trigger" style="position: fixed; inset: 0; margin: 0; padding: 0; border: 0; width: 100%; height: 100%">
      <div class="drawer-panel" style="position: absolute; bottom: 0; width: 100%; touch-action: none">
        <h2 class="drawer-title">Title</h2>
        <div class="drawer-content" style="height: 300px; overflow-y: auto; overscroll-behavior: contain; touch-action: pan-y">
          <div style="height: ${rows * 40}px">Rows</div>
          <div class="popover" popover="manual" style="width: 200px; height: 200px">Popover</div>
        </div>
      </div>
    </dialog>`;

  async function swipe(page: Page, dy: number, selector = ".drawer-content", dx = 0) {
    const client = await page.context().newCDPSession(page);
    const box = (await page.locator(selector).boundingBox())!;
    const at = (part: number) => [{ x: box.x + 100 + dx * part, y: box.y + 120 + dy * part }];
    await client.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: at(0) });
    for (let i = 1; i <= 10; i++) {
      await client.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: at(i / 10) });
      await page.waitForTimeout(16);
    }
    await client.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
  }

  const scrollTop = (page: Page) => page.locator(".drawer-content").evaluate((el) => Math.round(el.scrollTop));

  test("a swipe down dismisses", async ({ page }) => {
    await mount(page, content(2));
    await page.tap("#trigger");
    await expect(drawer(page)).toHaveClass(/shown/);
    await swipe(page, 250);
    await expect(drawer(page)).toHaveClass("drawer");
  });

  test("scrolls first, and dismisses from the top", async ({ page }) => {
    await mount(page, content(30));
    await page.tap("#trigger");
    await expect(drawer(page)).toHaveClass(/shown/);
    await swipe(page, -100);
    await expect.poll(() => scrollTop(page)).toBeGreaterThan(50);
    await swipe(page, 250);
    await expect.poll(() => scrollTop(page)).toBe(0);
    await expect(drawer(page)).toHaveClass(/shown/);
    await expect(drawer(page)).not.toHaveClass(/dragging/);
    await swipe(page, 250);
    await expect(drawer(page)).toHaveClass("drawer");
  });

  test("a swipe in a popover leaves the drawer alone", async ({ page }) => {
    await mount(page, content(2));
    await page.tap("#trigger");
    await expect(drawer(page)).toHaveClass(/shown/);
    await page.locator(".popover").evaluate((el) => (el as any).showPopover());
    await swipe(page, 250, ".popover");
    await page.waitForTimeout(300);
    await expect(drawer(page)).toHaveClass("drawer shown");
  });

  test("a swipe in a dialog inside the drawer leaves the drawer alone", async ({ page }) => {
    const nested = '<dialog class="dialog"><div class="dialog-panel" style="width: 200px; height: 300px">Nested</div></dialog>';
    await mount(page, content(2).replace("Rows", `Rows${nested}`));
    await page.tap("#trigger");
    await expect(drawer(page)).toHaveClass(/shown/);
    await page.locator(".dialog").evaluate((el) => (window as any).sp.dialog(el).show());
    await expect(page.locator(".dialog")).toHaveClass(/shown/);
    await swipe(page, 250, ".dialog-panel");
    await page.waitForTimeout(300);
    await expect(drawer(page)).toHaveClass("drawer shown");
  });

  test("a slider keeps its swipes in a side drawer", async ({ page }) => {
    const slider = '<input id="slider" type="range" value="50" style="width: 300px; height: 240px" />';
    await page.setViewportSize({ width: 844, height: 600 });
    await mount(page, content(2).replace('class="drawer"', 'class="drawer drawer-end"').replace("Rows", slider));
    await page.tap("#trigger");
    await expect(drawer(page)).toHaveClass(/shown/);
    await swipe(page, 0, "#slider", 150);
    await expect.poll(async () => Number(await page.locator("#slider").inputValue())).toBeGreaterThan(60);
    await expect(drawer(page)).toHaveClass("drawer drawer-end shown");
  });

  test("a swipe down on a slider closes a bottom drawer, unless the slider is vertical", async ({ page }) => {
    const slider = '<input id="slider" type="range" value="50" style="display: block; width: 150px; height: 240px" />';
    await mount(page, content(2).replace("Rows", slider));
    await page.tap("#trigger");
    await expect(drawer(page)).toHaveClass("drawer shown");
    await swipe(page, 150, "#slider");
    await expect(drawer(page)).toHaveClass("drawer shown");
    await page.locator("#slider").evaluate((el) => (el.style.width = "300px"));
    await swipe(page, 150, "#slider");
    await expect(drawer(page)).not.toHaveClass(/shown/);
  });

  test("content that scrolls sideways keeps its swipes in a side drawer", async ({ page }) => {
    const wide = '<div id="wide" style="overflow-x: auto"><div style="width: 1500px; height: 200px">Wide</div></div>';
    await page.setViewportSize({ width: 844, height: 600 });
    await mount(page, content(2).replace('class="drawer"', 'class="drawer drawer-end"').replace("Rows", wide));
    await page.tap("#trigger");
    await expect(drawer(page)).toHaveClass(/shown/);
    const left = () => page.locator("#wide").evaluate((el) => el.scrollLeft);
    await swipe(page, 0, "#wide", -90);
    await expect.poll(left).toBeGreaterThan(40);
    await swipe(page, 0, "#wide", 200);
    await expect.poll(left).toBe(0);
    await expect(drawer(page)).toHaveClass("drawer drawer-end shown");
  });
});

test("a touch tap on an interactive element does not engage the drag", async ({
  page,
}) => {
  await mount(page, BASIC);
  await page.click("#trigger");
  await expect(drawer(page)).toHaveClass(/shown/);
  await page.evaluate(() => {
    const btn = document.querySelector("#inside") as HTMLElement;
    const fire = (type: string, clientY: number) =>
      btn.dispatchEvent(
        new PointerEvent(type, {
          clientY,
          pointerId: 1,
          pointerType: "touch",
          bubbles: true,
        }),
      );
    fire("pointerdown", 100);
    fire("pointermove", 103);
    fire("pointerup", 103);
  });
  await page.waitForTimeout(300);
  await expect(drawer(page)).toHaveClass(/shown/);
  expect(
    await drawer(page).evaluate((el) => el.classList.contains("dragging")),
  ).toBe(false);
});

test("pointercancel springs back instead of dismissing", async ({ page }) => {
  await mount(page, BASIC);
  await page.click("#trigger");
  await expect(drawer(page)).toHaveClass(/shown/);
  await page.evaluate(() => {
    const panel = document.querySelector(".drawer-panel") as HTMLElement;
    const fire = (type: string, clientY: number) =>
      panel.dispatchEvent(
        new PointerEvent(type, { clientY, pointerId: 1, bubbles: true }),
      );
    fire("pointerdown", 100);
    fire("pointermove", 400);
    fire("pointercancel", 400);
  });
  await page.waitForTimeout(700);
  await expect(drawer(page)).toHaveClass(/shown/);
});

test("snap points: opens translated to the first snap", async ({ page }) => {
  await mount(page, SNAPS);
  await page.click("#trigger");
  await expect(drawer(page)).toHaveClass(/shown/);
  const transform = await page.evaluate(
    () =>
      (document.querySelector(".drawer-panel") as HTMLElement).style.transform,
  );
  expect(transform).toContain("translate3d");
});

test("snap points: dragging toward open settles on the full snap", async ({
  page,
}) => {
  await mount(page, SNAPS);
  await page.click("#trigger");
  await expect(drawer(page)).toHaveClass(/shown/);
  await drag(page, [400, 300, 100, 0]);
  await page.waitForTimeout(700);
  const state = await page.evaluate(() => {
    const el = document.querySelector("dialog.drawer") as HTMLElement;
    const d = (window as any).sp.drawer(el);
    return {
      active: d._activeSnap,
      shown: el.classList.contains("shown"),
    };
  });
  expect(state.shown).toBe(true);
  expect(state.active).toBe(1);
});

test("nested: the parent drawer is marked stacked while the child is open", async ({
  page,
}) => {
  await mount(page, NESTED);
  await page.click("#trigger");
  await expect(page.locator("#parent")).toHaveClass(/shown/);
  await page.click("#nested-trigger");
  await expect(page.locator("#child")).toHaveClass(/shown/);
  await expect(page.locator("#parent")).toHaveClass(/drawer-stacked/);
  await page.click("#child-dismiss");
  await expect(page.locator("#child")).not.toHaveClass(/shown/);
  await expect(page.locator("#parent")).not.toHaveClass(/drawer-stacked/);
});

test("nested: the parent drawer comes back when the open child is removed", async ({ page }) => {
  await mount(page, NESTED);
  await page.click("#trigger");
  await expect(page.locator("#parent")).toHaveClass(/shown/);
  await page.click("#nested-trigger");
  await expect(page.locator("#child")).toHaveClass(/shown/);
  await page.evaluate(() => document.querySelector("#child")!.remove());
  await expect(page.locator("#parent")).not.toHaveClass(/drawer-stacked/);
  expect(await page.locator("#parent .drawer-panel").evaluate((el) => el.style.transform)).toBe("");
});
