import { test, expect, mount, type Page } from "./fixtures";

// The harness ships no CSS, so each fixture carries the flex layout inline:
// a 400px wide (or tall) group with hairline handles, like the stylesheet gives.

test.beforeEach(async ({ page }) => {
  await page.goto("/index.html");
});

const STYLE = `<style>
  .resizable { display: flex; width: 400px; height: 200px; }
  .resizable-vertical { flex-direction: column; }
  .resizable-panel { min-width: 0; min-height: 0; flex: 1 1 0; overflow: hidden; }
  .resizable-handle { flex-shrink: 0; width: 1px; }
  .resizable-vertical > .resizable-handle { width: auto; height: 1px; }
</style>`;

const group = (panels: string, { cls = "", attrs = "" } = {}) =>
  `${STYLE}<div id="group" class="resizable ${cls}" ${attrs}>${panels}</div>`;
const panel = (id: string, attrs = "") =>
  `<div id="${id}" class="resizable-panel" ${attrs}>${id}</div>`;
const handle = (id = "h1") => `<div id="${id}" class="resizable-handle"></div>`;

const TWO = group(`${panel("a", 'data-sp-size="25"')}${handle()}${panel("b")}`);
const THREE = group(
  `${panel("a")}${handle("h1")}${panel("b")}${handle("h2")}${panel("c")}`,
);

const layout = (page: Page) =>
  page.evaluate(() =>
    window.sp
      .resizable(document.querySelector<HTMLElement>("#group")!)!
      .layout());
const widths = (page: Page) =>
  page.evaluate(() =>
    [...document.querySelectorAll<HTMLElement>(".resizable-panel")].map((p) =>
      Math.round(p.getBoundingClientRect().width)));

// Synthetic pointer events on the handle: the harness has no hit area to aim at.
async function drag(page: Page, id: string, dx: number, dy = 0) {
  await page.evaluate(
    ([id, dx, dy]) => {
      const handle = document.getElementById(id as string)!;
      const box = handle.getBoundingClientRect();
      const x = box.x + box.width / 2;
      const y = box.y + box.height / 2;
      const fire = (type: string, cx: number, cy: number) =>
        handle.dispatchEvent(
          new PointerEvent(type, {
            bubbles: true,
            button: 0,
            pointerId: 1,
            clientX: cx,
            clientY: cy,
          }),
        );
      fire("pointerdown", x, y);
      fire("pointermove", x + (dx as number) / 2, y + (dy as number) / 2);
      fire("pointermove", x + (dx as number), y + (dy as number));
      fire("pointerup", x + (dx as number), y + (dy as number));
    },
    [id, dx, dy],
  );
}

test("authored sizes set the split and unsized panels share the rest", async ({
  page,
}) => {
  await mount(page, TWO);
  expect(await layout(page)).toEqual([25, 75]);
  expect(await widths(page)).toEqual([100, 299]);
  await mount(page, THREE);
  expect(await layout(page)).toEqual([33.33, 33.33, 33.33]);
});

test("dragging a handle moves the split and emits resize then resized", async ({
  page,
}) => {
  await mount(page, TWO);
  await page.evaluate(() => {
    const w = window as unknown as { events: string[] };
    w.events = [];
    for (const type of ["sp-resize", "sp-resized"])
      document
        .getElementById("group")!
        .addEventListener(type, (e) =>
          w.events.push(
            `${type}:${(e as CustomEvent).detail.layout.join(",")}`,
          ));
  });
  await drag(page, "h1", 100);
  expect(await layout(page)).toEqual([50.06, 49.94]);
  const events = await page.evaluate(
    () => (window as unknown as { events: string[] }).events,
  );
  expect(
    events.filter((e) => e.startsWith("sp-resize:")).length,
  ).toBeGreaterThan(0);
  expect(events.at(-1)).toBe("sp-resized:50.06,49.94");
});

test("handles expose separator semantics that track the panel before them", async ({
  page,
}) => {
  await mount(page, TWO);
  const h = page.locator("#h1");
  await expect(h).toHaveAttribute("role", "separator");
  await expect(h).toHaveAttribute("aria-orientation", "vertical");
  await expect(h).toHaveAttribute("aria-controls", "a");
  await expect(h).toHaveAttribute("aria-valuenow", "25");
  await expect(h).toHaveAttribute("tabindex", "0");
  await drag(page, "h1", 100);
  await expect(h).toHaveAttribute("aria-valuenow", "50");
});

test("arrow keys step five percent, Home and End go to the limits", async ({
  page,
}) => {
  await mount(
    page,
    group(
      `${panel("a", 'data-sp-size="50" data-sp-min="20" data-sp-max="80"')}${handle()}${panel("b")}`,
    ),
  );
  await page.locator("#h1").focus();
  await page.keyboard.press("ArrowRight");
  expect(await layout(page)).toEqual([55, 45]);
  await page.keyboard.press("ArrowLeft");
  await page.keyboard.press("ArrowLeft");
  expect(await layout(page)).toEqual([45, 55]);
  await page.keyboard.press("ArrowUp");
  expect(await layout(page)).toEqual([45, 55]);
  await page.keyboard.press("End");
  expect(await layout(page)).toEqual([80, 20]);
  await page.keyboard.press("Home");
  expect(await layout(page)).toEqual([20, 80]);
});

test("min and max hold while dragging, in any unit", async ({ page }) => {
  await mount(
    page,
    group(
      `${panel("a", 'data-sp-size="50" data-sp-min="80px" data-sp-max="60%"')}${handle()}${panel("b", 'data-sp-min="10"')}`,
    ),
  );
  await drag(page, "h1", -300);
  expect(await layout(page)).toEqual([20.05, 79.95]);
  await drag(page, "h1", 300);
  expect(await layout(page)).toEqual([60, 40]);
});

test("min and max hold at the start, on resize and from script", async ({ page }) => {
  await mount(page, group(`${panel("a", 'data-sp-size="10" data-sp-min="120px" data-sp-max="50"')}${handle()}${panel("b")}`));
  expect(await widths(page)).toEqual([120, 279]);
  await page.evaluate(() => (document.getElementById("group")!.style.width = "301px"));
  await expect.poll(() => widths(page)).toEqual([120, 180]);
  await page.evaluate(() => window.sp.resizable(document.getElementById("group")!)!.resize(0, 80));
  expect(await layout(page)).toEqual([50, 50]);
  await page.evaluate(() => window.sp.resizable(document.getElementById("group")!)!.resize(0, 100));
  expect(await layout(page)).toEqual([50, 50]);
});

test("space a limit frees goes to the panels with room, in proportion", async ({ page }) => {
  await mount(page, group(`${panel("a", 'data-sp-max="20"')}${handle("h1")}${panel("b")}${handle("h2")}${panel("c")}`));
  await page.evaluate(() => window.sp.resizable(document.getElementById("group")!)!.setLayout([40, 20, 40]));
  expect(await layout(page)).toEqual([20, 26.67, 53.33]);
});

test("collapsing and expanding ends at the same split, next to panels with a limit", async ({ page }) => {
  await mount(
    page,
    group(
      `${panel("a", 'data-sp-size="20" data-sp-min="10" data-sp-collapsible')}${handle("h1")}${panel("b", 'data-sp-size="60" data-sp-max="60"')}${handle("h2")}${panel("c", 'data-sp-size="20" data-sp-min="10" data-sp-collapsible')}`,
    ),
  );
  const toggle = (method: "collapse" | "expand", index: number) =>
    page.evaluate(([m, i]) => window.sp.resizable(document.getElementById("group")!)![m](i), [method, index] as const);
  for (let i = 0; i < 3; i++) {
    await toggle("collapse", 0);
    expect(await layout(page)).toEqual([0, 60, 40]);
    await toggle("collapse", 2);
    expect(await layout(page)).toEqual([0, 60, 0]);
    await toggle("expand", 2);
    await toggle("expand", 0);
    expect(await layout(page)).toEqual([20, 60, 20]);
  }
});

const LIMITED = (a = "") => group(
  `${panel("a", `data-sp-size="20" data-sp-collapsible ${a}`)}${handle("h1")}${panel("b", 'data-sp-size="60" data-sp-max="60"')}${handle("h2")}${panel("c", 'data-sp-size="20"')}`,
);
const call = (page: Page, method: string, ...args: unknown[]) =>
  page.evaluate(([m, a]) => (window.sp.resizable(document.getElementById("group")!) as any)[m as string](...(a as unknown[])), [method, args]);
const style = async (page: Page, css: string) => {
  await page.evaluate((css) => (document.getElementById("group")!.style.cssText = css), css);
  await page.evaluate(() => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done))));
};

for (const size of ["0", "20px"]) {
  test(`a panel collapsed to ${size} stays collapsed and expands to the same split after the group changed size`, async ({ page }) => {
    await mount(page, LIMITED(`data-sp-collapsed-size="${size}"`));
    await call(page, "collapse", 0);
    for (const width of [500, 900, 300]) {
      await style(page, `width: ${width}px`);
      expect((await widths(page))[0]).toBe(parseInt(size));
      expect(await call(page, "isCollapsed", 0)).toBe(true);
    }
    await style(page, "");
    await call(page, "expand", 0);
    expect(await layout(page)).toEqual([20, 60, 20]);
  });
}

test("a split comes back when the group is wide enough for its limits again", async ({ page }) => {
  await mount(page, group(`${panel("a", 'data-sp-size="20"')}${handle("h1")}${panel("b", 'data-sp-size="60" data-sp-min="200px"')}${handle("h2")}${panel("c", 'data-sp-size="20"')}`));
  await style(page, "width: 250px");
  expect((await widths(page))[1]).toBe(200);
  await style(page, "");
  expect(await layout(page)).toEqual([20, 60, 20]);
});

test("resize() gives the size it was asked for next to a panel at its limit", async ({ page }) => {
  await mount(page, LIMITED());
  await call(page, "collapse", 0);
  await call(page, "resize", 0, 10);
  expect((await layout(page))[0]).toBe(10);
});

test("after a panel is removed, collapsing moves only the panel next to it", async ({ page }) => {
  await mount(page, group(["a", "b", "c", "d"].map((id, i) => `${i ? handle(`h${i}`) : ""}${panel(id, `data-sp-size="${id === "d" ? 40 : 20}" data-sp-collapsible`)}`).join("")));
  await page.evaluate(() => {
    document.getElementById("d")!.remove();
    document.getElementById("h3")!.remove();
  });
  await expect.poll(() => layout(page)).toEqual([33.33, 33.33, 33.33]);
  await call(page, "collapse", 0);
  expect(await layout(page)).toEqual([0, 66.67, 33.33]);
  await call(page, "expand", 0);
  expect(await layout(page)).toEqual([33.33, 33.33, 33.33]);
});

test("sizes set while the group is hidden follow its limits once it is shown", async ({ page }) => {
  await mount(page, group(`${panel("a", 'data-sp-min="100px"')}${handle()}${panel("b")}`));
  await style(page, "display: none");
  await call(page, "setLayout", [5, 95]);
  await style(page, "");
  expect((await widths(page))[0]).toBe(100);
});

test("a collapsible panel snaps shut past half its minimum and Enter toggles it", async ({
  page,
}) => {
  await mount(
    page,
    group(
      `${panel("a", 'data-sp-size="30" data-sp-min="20" data-sp-collapsible')}${handle()}${panel("b")}`,
    ),
  );
  await page.evaluate(() => {
    const w = window as unknown as { events: string[] };
    w.events = [];
    for (const type of ["sp-collapse", "sp-expand"])
      document
        .getElementById("group")!
        .addEventListener(type, (e) =>
          w.events.push(`${type}:${(e as CustomEvent).detail.index}`));
  });
  await drag(page, "h1", -50);
  expect(await layout(page)).toEqual([20, 80]);
  await drag(page, "h1", -60);
  expect(await layout(page)).toEqual([0, 100]);
  await expect(page.locator("#a")).toHaveClass(/collapsed/);
  await page.locator("#h1").focus();
  await page.keyboard.press("Enter");
  expect(await layout(page)).toEqual([20, 80]);
  await page.keyboard.press("Enter");
  expect(await layout(page)).toEqual([0, 100]);
  expect(
    await page.evaluate(
      () => (window as unknown as { events: string[] }).events,
    ),
  ).toEqual(["sp-collapse:0", "sp-expand:0", "sp-collapse:0"]);
});

test("a collapsed size keeps a sliver visible", async ({ page }) => {
  await mount(
    page,
    group(
      `${panel("a", 'data-sp-size="30" data-sp-min="20" data-sp-collapsible data-sp-collapsed-size="5"')}${handle()}${panel("b")}`,
    ),
  );
  await page.evaluate(() =>
    window.sp
      .resizable(document.querySelector<HTMLElement>("#group")!)!
      .collapse(0));
  expect(await layout(page)).toEqual([5, 95]);
  expect(
    await page.evaluate(() =>
      window.sp
        .resizable(document.querySelector<HTMLElement>("#group")!)!
        .isCollapsed(0)),
  ).toBe(true);
  await page.evaluate(() =>
    window.sp
      .resizable(document.querySelector<HTMLElement>("#group")!)!
      .expand(0));
  expect(await layout(page)).toEqual([30, 70]);
});

test("a double click on a handle restores the authored size", async ({
  page,
}) => {
  await mount(page, TWO);
  await drag(page, "h1", 100);
  expect((await layout(page))[0]).toBeGreaterThan(45);
  await page.locator("#h1").dispatchEvent("dblclick");
  expect(await layout(page)).toEqual([25, 75]);
});

test("a disabled panel freezes its handles, and a disabled group freezes all", async ({
  page,
}) => {
  await mount(
    page,
    group(
      `${panel("a", "data-sp-disabled")}${handle("h1")}${panel("b")}${handle("h2")}${panel("c")}`,
    ),
  );
  await expect(page.locator("#h1")).toHaveAttribute("aria-disabled", "true");
  await expect(page.locator("#h1")).toHaveAttribute("tabindex", "-1");
  await expect(page.locator("#h2")).not.toHaveAttribute("aria-disabled", /.*/);
  await drag(page, "h1", 100);
  expect(await layout(page)).toEqual([33.33, 33.33, 33.33]);
  await drag(page, "h2", 60);
  expect((await layout(page))[1]).toBeGreaterThan(40);
  await mount(
    page,
    group(`${panel("a")}${handle()}${panel("b")}`, {
      attrs: "data-sp-disabled",
    }),
  );
  await expect(page.locator("#h1")).toHaveAttribute("aria-disabled", "true");
  await drag(page, "h1", 100);
  expect(await layout(page)).toEqual([50, 50]);
});

test("F6 cycles focus between the handles", async ({ page }) => {
  await mount(page, THREE);
  await page.locator("#h1").focus();
  await page.keyboard.press("F6");
  await expect(page.locator("#h2")).toBeFocused();
  await page.keyboard.press("F6");
  await expect(page.locator("#h1")).toBeFocused();
  await page.keyboard.press("Shift+F6");
  await expect(page.locator("#h2")).toBeFocused();
});

test("a vertical group resizes along the y axis with the up and down keys", async ({
  page,
}) => {
  await mount(
    page,
    group(`${panel("a", 'data-sp-size="25"')}${handle()}${panel("b")}`, {
      cls: "resizable-vertical",
    }),
  );
  await expect(page.locator("#h1")).toHaveAttribute(
    "aria-orientation",
    "horizontal",
  );
  await drag(page, "h1", 0, 50);
  expect(await layout(page)).toEqual([50.13, 49.87]);
  await page.locator("#h1").focus();
  await page.keyboard.press("ArrowDown");
  expect(await layout(page)).toEqual([55.13, 44.87]);
  await page.keyboard.press("ArrowRight");
  expect(await layout(page)).toEqual([55.13, 44.87]);
});

test("in RTL the drag and the arrow keys follow the reading direction", async ({
  page,
}) => {
  await mount(page, `<div dir="rtl">${TWO}</div>`);
  await drag(page, "h1", -100);
  expect(await layout(page)).toEqual([50.06, 49.94]);
  await page.locator("#h1").focus();
  await page.keyboard.press("ArrowLeft");
  expect(await layout(page)).toEqual([55.06, 44.94]);
});

test("nested groups resize independently", async ({ page }) => {
  await mount(
    page,
    `${STYLE}<div id="group" class="resizable">${panel("a", 'data-sp-size="50"')}${handle("h1")}<div id="b" class="resizable-panel"><div id="inner" class="resizable resizable-vertical" style="width:auto;height:200px">${panel("c", 'data-sp-size="25"')}${handle("h2")}${panel("d")}</div></div></div>`,
  );
  expect(
    await page.evaluate(() =>
      window.sp
        .resizable(document.querySelector<HTMLElement>("#inner")!)!
        .layout()),
  ).toEqual([25, 75]);
  await drag(page, "h2", 0, 50);
  expect(
    await page.evaluate(() =>
      window.sp
        .resizable(document.querySelector<HTMLElement>("#inner")!)!
        .layout()),
  ).toEqual([50.13, 49.87]);
  expect(await layout(page)).toEqual([50, 50]);
});

test("data-sp-persist restores the last layout from localStorage", async ({
  page,
}) => {
  await mount(
    page,
    group(`${panel("a", 'data-sp-size="25"')}${handle()}${panel("b")}`, {
      attrs: 'data-sp-persist="spec"',
    }),
  );
  await drag(page, "h1", 100);
  expect(
    await page.evaluate(() => localStorage.getItem("sp-resizable:spec")),
  ).toBe("[50.06,49.94]");
  await mount(
    page,
    group(`${panel("a", 'data-sp-size="25"')}${handle()}${panel("b")}`, {
      attrs: 'data-sp-persist="spec"',
    }),
  );
  expect(await layout(page)).toEqual([50.06, 49.94]);
  await page.evaluate(() => localStorage.removeItem("sp-resizable:spec"));
});

test("a pixel-preserving panel keeps its width when the group grows", async ({
  page,
}) => {
  await mount(
    page,
    group(
      `${panel("a", 'data-sp-size="25" data-sp-preserve-pixels')}${handle()}${panel("b")}`,
    ),
  );
  expect(await widths(page)).toEqual([100, 299]);
  await page.evaluate(
    () => (document.getElementById("group")!.style.width = "800px"),
  );
  await expect.poll(() => widths(page)).toEqual([100, 699]);
});

test("a group that starts hidden lays out with its pixel sizes once it is shown", async ({
  page,
}) => {
  await mount(
    page,
    `${STYLE}<div id="group" class="resizable" style="display:none">${panel("a", 'data-sp-size="100px"')}${handle()}${panel("b")}</div>`,
  );
  expect(await layout(page)).toEqual([0, 0]);
  await page.evaluate(
    () => (document.getElementById("group")!.style.display = ""),
  );
  await expect.poll(() => layout(page)).toEqual([25.06, 74.94]);
});

test("sp.resizable(el) exposes layout, setLayout, and resize", async ({
  page,
}) => {
  await mount(page, THREE);
  await page.evaluate(() =>
    window.sp
      .resizable(document.querySelector<HTMLElement>("#group")!)!
      .setLayout([20, 30, 50]));
  expect(await layout(page)).toEqual([20, 30, 50]);
  await page.evaluate(() =>
    window.sp
      .resizable(document.querySelector<HTMLElement>("#group")!)!
      .resize(0, "40%"));
  expect(await layout(page)).toEqual([40, 10, 50]);
  await page.evaluate(() =>
    window.sp
      .resizable(document.querySelector<HTMLElement>("#group")!)!
      .resize(document.getElementById("c")!, "119.4px"));
  expect(await layout(page)).toEqual([40, 30, 30]);
});

const append = (page: Page, html: string) =>
  page.evaluate(async (markup) => {
    document.getElementById("group")!.insertAdjacentHTML("beforeend", markup);
    await new Promise((r) => requestAnimationFrame(() => r(null)));
  }, html);

test("a panel and handle added later join the split", async ({ page }) => {
  await mount(page, TWO);
  await append(page, handle("h2") + panel("c", 'data-sp-size="20"'));
  expect(await layout(page)).toEqual([20, 60, 20]);
  await expect(page.locator("#h2")).toHaveAttribute("aria-controls", "b");
  await expect(page.locator("#h2")).toHaveAttribute("tabindex", "0");
  await drag(page, "h2", 40);
  expect((await layout(page))[2]).toBeCloseTo(9.95, 1);
  await drag(page, "h1", 40);
  expect((await layout(page))[0]).toBeCloseTo(30.05, 1);
});

test("an added panel without a size gets an equal share", async ({ page }) => {
  await mount(page, TWO);
  await append(page, handle("h2") + panel("c"));
  expect(await layout(page)).toEqual([16.67, 50, 33.33]);
});

test("a drag goes on when something else is added to the group, and ends when its handle goes", async ({ page }) => {
  await mount(page, THREE);
  const fire = (id: string, type: string, x: number) =>
    page.evaluate(
      async ([id, type, x]) => {
        document
          .getElementById(id as string)!
          .dispatchEvent(new PointerEvent(type as string, { bubbles: true, button: 0, pointerId: 1, clientX: x as number }));
        await new Promise((r) => requestAnimationFrame(() => r(null)));
      },
      [id, type, x],
    );
  await fire("h2", "pointerdown", 266);
  await append(page, `<div style="position:absolute">readout</div>`);
  await fire("h2", "pointermove", 306);
  expect((await layout(page))[2]).toBeCloseTo(23.28, 1);
  await page.evaluate(() => {
    document.getElementById("h2")!.remove();
    document.getElementById("c")!.remove();
  });
  await expect(page.locator("body")).toHaveCSS("cursor", "auto");
  await drag(page, "h1", 40);
  expect(await layout(page)).toHaveLength(2);
});

test("a removed panel leaves its space to the others", async ({ page }) => {
  await mount(page, THREE);
  await page.evaluate(() => {
    const group = window.sp.resizable(document.querySelector<HTMLElement>("#group")!)!;
    group.setLayout([20, 30, 50]);
    document.getElementById("c")!.remove();
    document.getElementById("h2")!.remove();
  });
  expect(await layout(page)).toEqual([40, 60]);
  await drag(page, "h1", 40);
  expect((await layout(page))[0]).toBeCloseTo(50.03, 1);
});

test("a group starts once its panels arrive", async ({ page }) => {
  await mount(page, group(""));
  await append(page, panel("a", 'data-sp-size="25"') + handle() + panel("b"));
  expect(await layout(page)).toEqual([25, 75]);
  await drag(page, "h1", 100);
  expect((await layout(page))[0]).toBeCloseTo(50.06, 1);
});

test("a pixel-preserving panel keeps its width when a panel is added", async ({ page }) => {
  await mount(page, group(`${panel("a", 'data-sp-size="100px" data-sp-preserve-pixels')}${handle()}${panel("b")}`));
  await append(page, handle("h2") + panel("c", 'data-sp-size="100px"'));
  expect(await widths(page)).toEqual([100, 198, 100]);
});

for (const [name, attrs, width] of [
  ["a collapsed", 'data-sp-size="30" data-sp-collapsible data-sp-collapsed-size="20px"', 20],
  ["a pixel-preserving", 'data-sp-size="100px" data-sp-preserve-pixels', 100],
] as const) {
  test(`${name} panel keeps its width when the one next to it is replaced`, async ({ page }) => {
    await mount(page, group(`${panel("a", attrs)}${handle()}${panel("b")}`));
    if (width === 20) await call(page, "collapse", 0);
    await page.evaluate((html) => (document.getElementById("b")!.outerHTML = html), panel("new"));
    expect(await widths(page)).toEqual([width, 399 - width]);
  });
}

test("a panel that replaces another takes its space", async ({ page }) => {
  await mount(page, THREE);
  await call(page, "setLayout", [20, 30, 50]);
  await page.evaluate((html) => (document.getElementById("b")!.outerHTML = html), panel("new"));
  expect(await layout(page)).toEqual([20, 30, 50]);
});

test("sp-resize stays quiet when the split is the same", async ({ page }) => {
  await mount(page, group(`${panel("a", 'data-sp-size="30" data-sp-collapsible')}${handle("h1")}${panel("b", 'data-sp-size="20"')}${handle("h2")}${panel("c", 'data-sp-size="20"')}`));
  await call(page, "collapse", 0);
  await page.evaluate(() => document.addEventListener("sp-resize", () => ((window as any).resized = true)));
  for (const width of [500, 333, 617, 401]) await style(page, `width: ${width}px`);
  expect(await page.evaluate(() => (window as any).resized)).toBeUndefined();
});

for (const cls of ["", "resizable-vertical"]) {
  test(`the whole handle can be grabbed over positioned content${cls && " in a vertical group"}`, async ({ page }) => {
    await page.goto("/styled.html");
    const content = (id: string) => `<div id="${id}" class="resizable-panel"><div style="position: relative; height: 100%">${id}</div></div>`;
    await mount(page, `<div style="width: 400px; height: 400px"><div class="resizable ${cls}">${content("a")}${handle()}${content("b")}</div></div>`);
    const hits = await page.locator("#h1").evaluate((el, vertical) => {
      const { x, y, width, height } = el.getBoundingClientRect();
      return [-4, 0, 4].map((off) => {
        const at = document.elementFromPoint(x + width / 2 + (vertical ? 0 : off), y + height / 2 + (vertical ? off : 0));
        return (at as HTMLElement).id || at!.parentElement!.id;
      });
    }, !!cls);
    expect(hits).toEqual(["h1", "h1", "h1"]);
  });
}

test("the handle doesn't show through an overlay on the group", async ({ page }) => {
  await page.goto("/styled.html");
  const cover = '<div style="position: absolute; inset: 0; background: white"></div>';
  await mount(page, `<div id="box" style="position: relative; width: 400px; height: 100px"><div class="resizable">${panel("a")}<div id="h1" class="resizable-handle" style="background: red"></div>${panel("b")}</div>${cover}</div>`);
  const covered = await page.locator("#box").screenshot();
  await page.evaluate(() => document.querySelector(".resizable")!.remove());
  expect(covered.equals(await page.locator("#box").screenshot())).toBe(true);
});

test("a layout that a limit already shows is stored as well", async ({ page }) => {
  await mount(page, group(`${panel("a", 'data-sp-size="40" data-sp-min="200px"')}${handle()}${panel("b")}`, { attrs: 'data-sp-persist="limited"' }));
  const [a, b] = await layout(page);
  expect(a).toBeGreaterThan(45);
  await page.evaluate((sizes) => window.sp.resizable(document.querySelector<HTMLElement>("#group")!)!.setLayout(sizes), [a, b]);
  expect(await page.evaluate(() => Object.values(localStorage))).toEqual([JSON.stringify([a, b])]);
});

test("groups that follow each other stop once they are alike", async ({ page }) => {
  await mount(page, `${TWO}${TWO.replace(STYLE, "").replace('id="group"', 'id="other"')}`);
  await page.evaluate(() => {
    const [group, other] = ["group", "other"].map((id) => document.getElementById(id)!);
    Object.assign(window, { resized: [] });
    for (const [from, to] of [[group, other], [other, group]]) {
      from.addEventListener("sp-resized", (e) => {
        const { layout } = (e as CustomEvent).detail;
        (window as any).resized.push(from.id);
        window.sp.resizable(to)!.setLayout(layout);
      });
    }
  });
  await page.locator("#group .resizable-handle").press("ArrowRight");
  const layouts = () => page.evaluate(() => ["group", "other"].map((id) => window.sp.resizable(document.getElementById(id)!)!.layout()));
  const [group, other] = await layouts();
  expect(group[0]).toBeGreaterThan(25);
  expect(other).toEqual(group);
  await page.evaluate(() => window.sp.resizable(document.querySelector<HTMLElement>("#other")!)!.resize(0, 50));
  expect(await layouts()).toEqual([[50, 50], [50, 50]]);
  expect(await page.evaluate(() => (window as any).resized)).toEqual(["group", "other", "other", "group"]);
});
