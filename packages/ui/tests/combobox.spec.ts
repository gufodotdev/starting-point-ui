import { test, expect, type Page } from "@playwright/test";

// Combobox shares the popover/dropdown mixin set, so open/close/dismiss
// lifecycles are covered by those specs. These tests verify the combobox-
// specific behavior in its two anchor modes: input-anchored autocomplete
// and chips multi-select.

test.beforeEach(async ({ page }) => {
  await page.goto("/index.html");
});

async function mount(page: Page, html: string) {
  await page.evaluate(async (markup) => {
    document.body.innerHTML = markup;
    await new Promise((r) => requestAnimationFrame(() => r(null)));
  }, html);
}

async function trackChanges(page: Page) {
  await page.evaluate(() => {
    (window as any).changes = [];
    document.addEventListener("change", (e) => {
      const input = e.target as HTMLInputElement;
      (window as any).changes.push(`${input.value}:${input.checked}`);
    });
  });
}

const changes = (page: Page) => page.evaluate(() => (window as any).changes);

// The harness has no CSS, so approximate .sr-only inline; otherwise the inputs
// sit at the items' click point and native toggling doubles up with select().
const HIDE = `style="position:absolute;width:1px;height:1px;opacity:0;pointer-events:none"`;

const LIST = `
    <div id="empty" class="combobox-empty">No items found.</div>
    <div class="combobox-list">
      <div id="i1" class="combobox-item"><input type="radio" ${HIDE} name="fw" value="next" /> Next.js</div>
      <div id="i2" class="combobox-item"><input type="radio" ${HIDE} name="fw" value="astro" /> Astro</div>
      <div id="i3" class="combobox-item"><input type="radio" ${HIDE} name="fw" value="nuxt" /> Nuxt.js</div>
    </div>`;

const FIELD = `
  <div id="field" class="input-group">
    <input id="fw" class="input" placeholder="Select framework" />
    <span class="input-group-addon input-group-addon-end">
      <button id="clear" class="combobox-clear" type="button">x</button>
    </span>
  </div>`;

const INPUT_ANCHORED = `${FIELD}
  <div id="cb" class="combobox" data-sp-toggle="#field">${LIST}
  </div>
  <button id="outside">Outside</button>`;

const AUTO_HIGHLIGHT = INPUT_ANCHORED.replace(
  'data-sp-toggle="#field"',
  'data-sp-toggle="#field" data-sp-auto-highlight="true"',
);

const PRESELECTED = INPUT_ANCHORED.replace('value="astro" />', 'value="astro" checked />').replace(
  'placeholder="Select framework"',
  'placeholder="Select framework" value="Astro"',
);

const GROUPED = `${FIELD}
  <div id="cb" class="combobox" data-sp-toggle="#field">
    <div id="empty" class="combobox-empty">No items found.</div>
    <div class="combobox-list">
      <div id="g1" class="combobox-group">
        <div class="combobox-label">Frameworks</div>
        <div id="i1" class="combobox-item"><input type="radio" ${HIDE} name="tz" value="next" /> Next.js</div>
        <div class="combobox-separator"></div>
      </div>
      <div id="g2" class="combobox-group">
        <div class="combobox-label">Tools</div>
        <div id="i2" class="combobox-item"><input type="radio" ${HIDE} name="tz" value="vite" /> Vite</div>
      </div>
    </div>
  </div>`;

const CHIPS = `
  <div id="chips" class="combobox-chips">
    <span class="combobox-chip">Next.js <button class="combobox-chip-remove" type="button" aria-label="Remove Next.js"></button></span>
    <input id="chin" placeholder="Add framework" />
  </div>
  <div id="cb" class="combobox" data-sp-toggle="#chips">
    <div class="combobox-list">
      <div id="i1" class="combobox-item"><input type="checkbox" ${HIDE} name="fws" value="next" checked /> Next.js</div>
      <div id="i2" class="combobox-item"><input type="checkbox" ${HIDE} name="fws" value="astro" /> Astro</div>
      <div id="i3" class="combobox-item"><input type="checkbox" ${HIDE} name="fws" value="nuxt" /> Nuxt.js</div>
    </div>
  </div>
  <button id="outside">Outside</button>`;

const panel = (page: Page) => page.locator("#cb");
const activeId = (page: Page) => page.evaluate(() => document.activeElement?.id ?? null);
const highlighted = (page: Page) =>
  page.evaluate(() => document.querySelector(".combobox-item.active")?.id ?? null);

test.describe("input-anchored", () => {
  test("a cancelled show or hide leaves aria-expanded as it was", async ({ page }) => {
    await mount(page, INPUT_ANCHORED);
    const cancel = (type: string) =>
      panel(page).evaluate((el, name) => {
        el.addEventListener(name, (e) => e.preventDefault(), { once: true });
      }, type);
    const input = page.locator("#fw");
    await cancel("sp-beforeshow");
    await page.evaluate(() => window.sp.combobox(document.querySelector("#cb")!)?.show());
    await expect(input).toHaveAttribute("aria-expanded", "false");
    await page.click("#field");
    await expect(panel(page)).toHaveClass(/shown/);
    await cancel("sp-beforehide");
    await page.evaluate(() => window.sp.combobox(document.querySelector("#cb")!)?.hide());
    await expect(panel(page)).toHaveClass(/shown/);
    await expect(input).toHaveAttribute("aria-expanded", "true");
  });

  test("closing it as it opens leaves the input collapsed", async ({ page }) => {
    await mount(page, INPUT_ANCHORED);
    await page.evaluate(() => {
      const close = (e: Event) => window.sp.combobox(e.target as HTMLElement)?.hide();
      document.addEventListener("sp-show", close, { capture: true, once: true });
    });
    const hidden = panel(page).evaluate(
      (el) => new Promise((done) => el.addEventListener("sp-hide", () => done(true), { once: true })),
    );
    await page.click("#field");
    await hidden;
    await expect(page.locator("#fw")).toHaveAttribute("aria-expanded", "false");
  });

  test("clicking the field opens the list, focuses the input, and never toggle-closes", async ({ page }) => {
    await mount(page, INPUT_ANCHORED);
    await page.click("#field");
    await expect(panel(page)).toHaveClass(/shown/);
    expect(await activeId(page)).toBe("fw");
    await page.click("#fw");
    await page.waitForTimeout(200);
    await expect(panel(page)).toHaveClass(/shown/);
  });

  test("a disabled field does not open on click", async ({ page }) => {
    await mount(page, INPUT_ANCHORED.replace('class="input" placeholder', 'class="input" disabled placeholder'));
    await page.click("#field");
    await page.waitForTimeout(200);
    await expect(panel(page)).not.toHaveClass(/shown/);
  });

  test("a field disabled by its fieldset does not open or clear", async ({ page }) => {
    await mount(page, `<fieldset disabled>${PRESELECTED}</fieldset>`);
    await page.click("#field", { position: { x: 5, y: 5 } });
    await page.locator("#clear").dispatchEvent("click");
    await page.waitForTimeout(200);
    await expect(panel(page)).toHaveClass("combobox");
    await expect(page.locator("#i2 input")).toBeChecked();
  });

  test("a required option reports on the field until one is picked", async ({ page }) => {
    await mount(page, `<form>${INPUT_ANCHORED.replaceAll('name="fw"', 'name="fw" required')}</form>`);
    const valid = () => page.evaluate(() => document.querySelector("form")!.reportValidity());
    expect(await valid()).toBe(false);
    expect(await activeId(page)).toBe("fw");
    await page.click("#field");
    await page.click("#i2");
    expect(await valid()).toBe(true);
    await page.click("#clear");
    expect(await valid()).toBe(false);
  });

  test("a required option is enforced from when it loads until the list is gone", async ({ page }) => {
    await mount(page, `<form>${INPUT_ANCHORED}</form>`);
    const valid = () => page.evaluate(() => document.querySelector("form")!.checkValidity());
    const message = () => page.evaluate(() => document.querySelector<HTMLInputElement>("#fw")!.validationMessage);
    expect(await valid()).toBe(true);
    await page.evaluate(() => {
      document.querySelector(".combobox-list")!.innerHTML = '<div class="combobox-item"><input type="radio" name="fw" value="vue" required /> Vue</div>';
    });
    await expect.poll(message).not.toBe("");
    await page.evaluate(() => document.querySelector("#cb")!.remove());
    await expect.poll(message).toBe("");
  });

  test("wires combobox ARIA onto the field input and syncs aria-expanded", async ({ page }) => {
    await mount(page, INPUT_ANCHORED);
    await expect(page.locator("#fw")).toHaveRole("combobox");
    await expect(page.locator("#fw")).toHaveAttribute("aria-expanded", "false");
    await page.click("#field");
    await expect(page.locator("#fw")).toHaveAttribute("aria-expanded", "true");
    await page.keyboard.press("Escape");
    await expect(page.locator("#fw")).toHaveAttribute("aria-expanded", "false");
  });

  test("typing opens and filters; no matches shows the empty state", async ({ page }) => {
    await mount(page, INPUT_ANCHORED);
    await page.fill("#fw", "nu");
    await expect(panel(page)).toHaveClass(/shown/);
    await expect(page.locator("#i3")).toBeVisible();
    await expect(page.locator("#i1")).toBeHidden();
    await expect(page.locator("#i2")).toBeHidden();
    await page.fill("#fw", "zzz");
    await expect(page.locator("#empty")).toHaveClass(/visible/);
  });

  test("announces the empty message while the list is open", async ({ page }) => {
    await mount(page, INPUT_ANCHORED);
    const region = page.locator('[role="status"][data-sp-clone]');
    await page.fill("#fw", "zzz");
    await expect(region).toHaveText("No items found.");
    await page.locator("#empty").evaluate((el) => (el.textContent = "Nothing here"));
    await expect(region).toHaveText("Nothing here");
    await page.keyboard.press("Escape");
    await expect(region).toHaveText("");
  });

  test("announces a list that opens empty, until its options load", async ({ page }) => {
    await mount(page, INPUT_ANCHORED);
    const items = await page.evaluate(() =>
      [...document.querySelectorAll(".combobox-item")].map((el) => (el.remove(), el.outerHTML)),
    );
    const region = page.locator('[role="status"][data-sp-clone]');
    await page.click("#fw");
    await expect(region).toHaveText("No items found.");
    await page.evaluate((html) => document.querySelector(".combobox-list")!.insertAdjacentHTML("beforeend", html), items[0]);
    await expect(region).toHaveText("");
  });

  test("ArrowDown opens and highlights; Enter selects, fills the field, and closes", async ({ page }) => {
    await mount(page, INPUT_ANCHORED);
    await trackChanges(page);
    await page.focus("#fw");
    await page.keyboard.press("ArrowDown");
    await expect(panel(page)).toHaveClass(/shown/);
    expect(await highlighted(page)).toBe("i1");
    await page.keyboard.press("ArrowDown");
    expect(await highlighted(page)).toBe("i2");
    await page.keyboard.press("Enter");
    await expect(panel(page)).not.toHaveClass(/shown/);
    await expect(page.locator("#fw")).toHaveValue("Astro");
    await expect(page.locator("#i2 input")).toBeChecked();
    expect(await changes(page)).toEqual(["astro:true"]);
    expect(
      await page.evaluate(
        () => document.querySelector<HTMLInputElement>("input[name=fw]:checked")?.value,
      ),
    ).toBe("astro");
  });

  test("the highlight follows the pointer", async ({ page }) => {
    await mount(page, INPUT_ANCHORED);
    await page.click("#field");
    await page.hover("#i2");
    expect(await highlighted(page)).toBe("i2");
  });

  test("dismissing reverts the field text to the selection", async ({ page }) => {
    await mount(page, INPUT_ANCHORED);
    await page.click("#field");
    await page.click("#i2");
    await expect(page.locator("#fw")).toHaveValue("Astro");
    await page.fill("#fw", "Nu");
    await expect(panel(page)).toHaveClass(/shown/);
    await page.click("#outside");
    await expect(panel(page)).not.toHaveClass(/shown/);
    await expect(page.locator("#fw")).toHaveValue("Astro");
  });

  test("reopening resets the filter to the full list", async ({ page }) => {
    await mount(page, INPUT_ANCHORED);
    await page.fill("#fw", "nu");
    await expect(page.locator("#i1")).toBeHidden();
    await page.click("#outside");
    await expect(panel(page)).not.toHaveClass(/shown/);
    await page.click("#field");
    await expect(panel(page)).toHaveClass(/shown/);
    await expect(page.locator("#i1")).toBeVisible();
    await expect(page.locator("#i2")).toBeVisible();
  });

  test("the clear button tracks the selection and clears it", async ({ page }) => {
    await mount(page, INPUT_ANCHORED);
    await expect(page.locator("#clear")).toBeHidden();
    await page.click("#field");
    await page.click("#i1");
    await expect(page.locator("#clear")).toBeVisible();
    await trackChanges(page);
    await page.click("#clear");
    await expect(page.locator("#clear")).toBeHidden();
    await expect(page.locator("#fw")).toHaveValue("");
    expect(await changes(page)).toEqual(["next:false"]);
    expect(await page.evaluate(() => document.querySelectorAll("input[name=fw]:checked").length)).toBe(0);
  });

  test("a preselected option fills the field on init", async ({ page }) => {
    await mount(page, PRESELECTED);
    await expect(page.locator("#fw")).toHaveValue("Astro");
    await expect(page.locator("#clear")).toBeVisible();
  });

  test("a form reset restores the preselected option", async ({ page }) => {
    await mount(page, `<form>${PRESELECTED}<button id="reset" type="reset">Reset</button></form>`);
    await page.locator("#fw").click();
    await page.locator("#i3").click();
    await expect(page.locator("#fw")).toHaveValue("Nuxt.js");
    await page.locator("#reset").click();
    await expect(page.locator("#fw")).toHaveValue("Astro");
    await expect(page.locator("#i2")).toHaveAttribute("aria-selected", "true");
    await expect(page.locator("#i3")).toHaveAttribute("aria-selected", "false");
  });

  test("a form reset empties a field that started empty", async ({ page }) => {
    await mount(page, `<form>${INPUT_ANCHORED}<button id="reset" type="reset">Reset</button></form>`);
    await page.locator("#fw").click();
    await page.locator("#i1").click();
    await expect(page.locator("#clear")).toBeVisible();
    await page.locator("#reset").click();
    await expect(page.locator("#fw")).toHaveValue("");
    await expect(page.locator("#clear")).toBeHidden();
  });

  test("an option the Back button restored fills the field", async ({ page }) => {
    await mount(page, PRESELECTED);
    await page.evaluate(() => {
      document.querySelector<HTMLInputElement>("#i3 input")!.checked = true;
      window.dispatchEvent(new Event("pageshow"));
    });
    await expect(page.locator("#fw")).toHaveValue("Nuxt.js");
  });

  test("text the app puts in the field stays when the page has loaded", async ({ page }) => {
    await mount(page, INPUT_ANCHORED);
    await page.evaluate(() => {
      document.querySelector<HTMLInputElement>("#fw")!.value = "Saved choice";
      window.dispatchEvent(new Event("pageshow"));
    });
    await expect(page.locator("#fw")).toHaveValue("Saved choice");
  });

  test("text typed before the script loads opens the list", async ({ page }) => {
    await mount(page, INPUT_ANCHORED.replace('class="combobox"', 'class="late"'));
    await page.focus("#fw");
    await page.keyboard.type("nex");
    await page.evaluate(() => (document.getElementById("cb")!.className = "combobox"));
    await expect(panel(page)).toHaveClass(/shown/);
    await expect(page.locator("#fw")).toHaveValue("nex");
    await expect(page.locator(".combobox-item:not([hidden])")).toHaveText("Next.js");
    await page.keyboard.press("ArrowDown");
    await page.keyboard.press("Enter");
    await expect(page.locator("#fw")).toHaveValue("Next.js");
  });

  test("text typed before the script loads goes when nothing is picked", async ({ page }) => {
    await mount(page, INPUT_ANCHORED.replace('class="combobox"', 'class="late"'));
    await page.focus("#fw");
    await page.keyboard.type("nex");
    await page.evaluate(() => (document.getElementById("cb")!.className = "combobox"));
    await expect(panel(page)).toHaveClass(/shown/);
    await page.focus("#outside");
    await expect(panel(page)).not.toHaveClass(/shown|hide/);
    await expect(page.locator("#fw")).toHaveValue("");
  });

  test("a focused field without typed text stays closed when the script loads", async ({ page }) => {
    const restored = PRESELECTED.replace('value="Astro"', "");
    for (const [html, text] of [[INPUT_ANCHORED, ""], [PRESELECTED, "Astro"], [restored, "Astro"]]) {
      await mount(page, html.replace('class="combobox"', 'class="late"'));
      await page.focus("#fw");
      await page.evaluate((value) => {
        (document.getElementById("fw") as HTMLInputElement).value = value;
        document.getElementById("cb")!.className = "combobox";
      }, text);
      await expect(page.locator("#fw")).toHaveAttribute("role", "combobox");
      await expect(panel(page)).toHaveClass("combobox");
      await expect(page.locator("#fw")).toHaveValue(text);
    }
  });

  test("a field emptied before the script loads stays empty", async ({ page }) => {
    await mount(page, PRESELECTED.replace('class="combobox"', 'class="late"'));
    await page.fill("#fw", "");
    await page.evaluate(() => (document.getElementById("cb")!.className = "combobox"));
    await expect(panel(page)).toHaveClass(/shown/);
    await page.keyboard.type("nu");
    await expect(page.locator("#fw")).toHaveValue("nu");
    await page.keyboard.press("Escape");
    await expect(page.locator("#fw")).toHaveValue("Astro");
  });

  test("an open list keeps its highlight when it starts over", async ({ page }) => {
    await mount(page, `<div id="other">${INPUT_ANCHORED}</div>`);
    await page.focus("#fw");
    await page.keyboard.type("n");
    await expect(panel(page)).toHaveClass(/shown/);
    await page.keyboard.press("ArrowDown");
    await panel(page).evaluate((el) => el.setAttribute("data-sp-toggle", "#other"));
    await page.keyboard.press("Enter");
    await expect(page.locator("#fw")).toHaveValue("Next.js");
  });

  test("typing highlights nothing unless auto highlight is on", async ({ page }) => {
    await mount(page, INPUT_ANCHORED);
    await page.fill("#fw", "as");
    await expect(panel(page)).toHaveClass(/shown/);
    expect(await highlighted(page)).toBe(null);
    await mount(page, AUTO_HIGHLIGHT);
    await page.fill("#fw", "as");
    await expect(panel(page)).toHaveClass(/shown/);
    expect(await highlighted(page)).toBe("i2");
    await page.keyboard.press("Enter");
    await expect(page.locator("#fw")).toHaveValue("Astro");
  });

  test("filtering hides a group once all its items are gone", async ({ page }) => {
    await mount(page, GROUPED);
    await page.fill("#fw", "vite");
    await expect(page.locator("#g1")).toBeHidden();
    await expect(page.locator("#g2")).toBeVisible();
    await page.fill("#fw", "");
    await expect(page.locator("#g1")).toBeVisible();
  });

  test("options that load while the list is open replace the empty message", async ({ page }) => {
    await mount(page, GROUPED);
    const items = await page.evaluate(() =>
      [...document.querySelectorAll(".combobox-item")].map((el) => (el.remove(), el.outerHTML)),
    );
    await page.click("#fw");
    await expect(page.locator("#empty")).toHaveClass(/visible/);
    await page.evaluate((html) => document.querySelector("#g1")!.insertAdjacentHTML("beforeend", html), items[0]);
    await expect(page.locator("#empty")).not.toHaveClass(/visible/);
    await expect(page.locator("#i1")).toBeVisible();
    await expect(page.locator("#g2")).toBeHidden();
  });

  test("a selected option that loads later fills the field", async ({ page }) => {
    await mount(page, INPUT_ANCHORED);
    await expect(page.locator("#fw")).toHaveValue("");
    await page.evaluate((hide) => {
      document.querySelector("#cb .combobox-list")!.innerHTML =
        `<div class="combobox-item"><input type="radio" ${hide} name="fw" value="astro" checked /> Astro</div>`;
    }, HIDE);
    await expect(page.locator("#fw")).toHaveValue("Astro");
    await expect(page.locator("#clear")).toBeVisible();
  });

  test("a selected option that loads while the user types waits for the list to close", async ({ page }) => {
    await mount(page, INPUT_ANCHORED);
    await page.fill("#fw", "as");
    await page.evaluate((hide) => {
      document.querySelector("#cb .combobox-list")!.innerHTML =
        `<div id="s1" class="combobox-item"><input type="radio" ${hide} name="fw" value="astro" checked /> Astro</div>`;
    }, HIDE);
    await expect(page.locator("#s1")).toHaveAttribute("aria-selected", "true");
    await expect(page.locator("#fw")).toHaveValue("as");
    await page.keyboard.press("Escape");
    await expect(page.locator("#fw")).toHaveValue("Astro");
  });
});

test.describe("chips multi-select", () => {
  test("adopts an authored chip on init without duplicating it", async ({ page }) => {
    await mount(page, CHIPS);
    await expect(page.locator("#chips .combobox-chip:visible")).toHaveCount(1);
    await expect(page.locator("#chips .combobox-chip:visible")).toContainText("Next.js");
    await page.click("#chips .combobox-chip:visible .combobox-chip-remove");
    await expect(page.locator("#chips .combobox-chip:visible")).toHaveCount(0);
    await expect(page.locator("#i1 input")).not.toBeChecked();
  });

  test("text typed before the script loads filters the list", async ({ page }) => {
    await mount(page, CHIPS.replace('class="combobox"', 'class="late"'));
    await page.focus("#chin");
    await page.keyboard.type("ast");
    await page.evaluate(() => (document.getElementById("cb")!.className = "combobox"));
    await expect(panel(page)).toHaveClass(/shown/);
    await expect(page.locator("#chin")).toHaveValue("ast");
    await expect(page.locator(".combobox-item:not([hidden])")).toHaveText("Astro");
  });

  test("selecting adds a chip, keeps the panel open, and clears the query", async ({ page }) => {
    await mount(page, CHIPS);
    await page.click("#chips");
    await expect(panel(page)).toHaveClass(/shown/);
    await page.fill("#chin", "as");
    await expect(page.locator("#i2")).toBeVisible();
    await page.click("#i2");
    await expect(page.locator("#chips .combobox-chip:visible")).toHaveCount(2);
    await expect(panel(page)).toHaveClass(/shown/);
    await expect(page.locator("#chin")).toHaveValue("");
    expect(
      await page.evaluate(() =>
        [...document.querySelectorAll<HTMLInputElement>("input[name=fws]:checked")].map((i) => i.value),
      ),
    ).toEqual(["next", "astro"]);
  });

  test("a chip's remove button unchecks its option and fires change", async ({ page }) => {
    await mount(page, CHIPS);
    await trackChanges(page);
    await page.click("#chips .combobox-chip:visible .combobox-chip-remove");
    await expect(page.locator("#chips .combobox-chip:visible")).toHaveCount(0);
    await expect(page.locator("#i1 input")).not.toBeChecked();
    expect(await changes(page)).toEqual(["next:false"]);
  });

  test("options the Back button restored show as chips, also with the list open", async ({ page }) => {
    await mount(page, CHIPS);
    await page.click("#chips");
    await page.evaluate(() => {
      document.querySelector<HTMLInputElement>("#i2 input")!.checked = true;
      window.dispatchEvent(new Event("pageshow"));
    });
    await expect(page.locator("#chips .combobox-chip:visible")).toHaveText(["Next.js", "Astro"]);
  });

  test("a disabled field keeps its chips", async ({ page }) => {
    await mount(page, CHIPS.replace('id="chin"', 'id="chin" disabled'));
    await page.click("#chips .combobox-chip:visible .combobox-chip-remove");
    await expect(page.locator("#chips .combobox-chip:visible")).toHaveCount(1);
    await expect(page.locator("#i1 input")).toBeChecked();
  });

  test("a required field counts its chips as the value", async ({ page }) => {
    await mount(page, `<form>${CHIPS.replace('id="chin"', 'id="chin" required')}</form>`);
    const valid = () => page.evaluate(() => document.querySelector("form")!.checkValidity());
    expect(await valid()).toBe(true);
    await page.click("#chips .combobox-chip:visible .combobox-chip-remove");
    expect(await valid()).toBe(false);
  });

  test("a form reset restores the chips", async ({ page }) => {
    await mount(page, `<form>${CHIPS}<button id="reset" type="reset">Reset</button></form>`);
    await page.locator("#chin").click();
    await page.locator("#i1").click();
    await page.locator("#i2").click();
    await expect(page.locator(".combobox-chip:visible")).toHaveText(["Astro"]);
    await page.locator("#reset").click();
    await expect(page.locator(".combobox-chip:visible")).toHaveText(["Next.js"]);
  });

  test("Backspace in the empty chips input removes the newest chip", async ({ page }) => {
    await mount(page, CHIPS);
    await page.click("#chips");
    await page.click("#i2");
    await expect(page.locator("#chips .combobox-chip:visible")).toHaveCount(2);
    await page.focus("#chin");
    await page.keyboard.press("Backspace");
    await expect(page.locator("#chips .combobox-chip:visible")).toHaveCount(1);
    await expect(page.locator("#i2 input")).not.toBeChecked();
  });

  test("deselecting a checked option from the list removes its chip", async ({ page }) => {
    await mount(page, CHIPS);
    await page.click("#chips");
    await page.click("#i1");
    await expect(page.locator("#chips .combobox-chip:visible")).toHaveCount(0);
    await expect(panel(page)).toHaveClass(/shown/);
  });
});

// Server or framework rendered chips paint before JS; a framework still owns
// them afterwards and removes them from their original parent.
test.describe("framework rendering", () => {
  test("an authored chip removed with removeChild doesn't throw", async ({ page }) => {
    await mount(page, CHIPS.replace('<span class="combobox-chip">', '<span id="authored" class="combobox-chip">'));
    const error = await page.evaluate(() => {
      try {
        document.getElementById("chips")!.removeChild(document.getElementById("authored")!);
        return null;
      } catch (e) {
        return (e as Error).name;
      }
    });
    expect(error).toBe(null);
  });

  test("shows one chip per checked option, authored ones included", async ({ page }) => {
    await mount(page, CHIPS);
    await expect(page.locator("#chips .combobox-chip:visible")).toHaveCount(1);
  });

  test("a chip the framework renders after a pick shows once", async ({ page }) => {
    await mount(page, CHIPS);
    await page.evaluate(() => {
      document.querySelector("#cb")!.addEventListener("change", (e) => {
        const input = e.target as HTMLInputElement;
        if (!input.checked) return;
        const chip = document.createElement("span");
        chip.className = "combobox-chip";
        chip.textContent = input.value;
        document.getElementById("chin")!.before(chip);
      });
    });
    await page.click("#chin");
    await page.click("#i2");
    await expect(page.locator("#chips .combobox-chip:visible")).toHaveCount(2);
  });

  const option = (label: string, attrs = "") =>
    `<div class="combobox-item"><input type="checkbox" ${HIDE} name="fws" value="${label === "Next.js" ? "next" : label}" ${attrs} /> ${label}</div>`;

  test("selected options that load later show as chips", async ({ page }) => {
    await mount(page, CHIPS.replace(/<div class="combobox-list">[^]*?<\/div>\s*<\/div>\s*<\/div>/, '<div class="combobox-list"></div></div>'));
    await expect(page.locator("#chips .combobox-chip:visible")).toHaveCount(0);
    await page.evaluate(
      (html) => (document.querySelector("#cb .combobox-list")!.innerHTML = html),
      option("Next.js", "checked") + option("Astro") + option("Nuxt.js", "checked"),
    );
    await expect(page.locator("#chips .combobox-chip:visible")).toHaveText(["Next.js", "Nuxt.js"]);
  });

  const load = (page: Page, html: string) =>
    page.evaluate((h) => (document.querySelector("#cb .combobox-list")!.innerHTML = h), html);

  test("a server search that leaves out a selected option keeps its chip", async ({ page }) => {
    await mount(page, CHIPS);
    const chips = page.locator("#chips .combobox-chip:visible");
    await page.click("#chin");
    await load(page, option("Astro", "checked") + option("Angular"));
    await expect(chips).toHaveText(["Next.js", "Astro"]);
    await load(page, "");
    await expect(page.locator("#cb .combobox-item:visible")).toHaveCount(0);
    await expect(chips).toHaveText(["Next.js", "Astro"]);
  });

  test("options that load again replace the chips with their own selection", async ({ page }) => {
    await mount(page, CHIPS);
    const chips = page.locator("#chips .combobox-chip:visible");
    await load(page, option("Next.js") + option("Astro", "checked"));
    await expect(chips).toHaveText(["Astro"]);
    await load(page, option("Next.js") + option("Astro"));
    await expect(chips).toHaveCount(0);
  });

  test("options a server search swaps in are wired and pickable", async ({ page }) => {
    await mount(page, INPUT_ANCHORED);
    await page.focus("#fw");
    await page.keyboard.press("ArrowDown");
    await page.evaluate((hide) => {
      document.querySelector("#cb .combobox-list")!.innerHTML =
        `<div id="s1" class="combobox-item"><input type="radio" ${hide} name="fw" value="svelte" /> Svelte</div>`;
    }, HIDE);
    await expect(page.locator("#s1")).toHaveRole("option");
    await expect(page.locator("#s1")).toHaveAttribute("aria-selected", "false");
    await page.keyboard.press("ArrowDown");
    expect(await highlighted(page)).toBe("s1");
    await page.keyboard.press("Enter");
    await expect(page.locator("#fw")).toHaveValue("Svelte");
    await expect(page.locator("#s1")).toHaveAttribute("aria-selected", "true");
  });
});

test.describe("server search", () => {
  const options = (type: string, ...cities: string[]) =>
    cities.map((city) => `<div class="combobox-item"><input type="${type}" ${HIDE} name="city" value="${city}" /> ${city}</div>`).join("");
  const setup = (page: Page, type: string, attrs = "") =>
    mount(
      page,
      `<form>
        <div id="field" class="${type === "checkbox" ? "combobox-chips" : "input-group"}">
          <input id="q" /><button type="button" class="combobox-clear">Clear</button>
        </div>
        <div id="cb" class="combobox" data-sp-toggle="#field" ${attrs}>
          <div class="combobox-empty">Nothing found</div>
          <div class="combobox-list">${options(type, "Oslo", "Bergen")}</div>
        </div>
      </form>`,
    );
  const search = async (page: Page, text: string, html: string) => {
    await page.locator("#q").pressSequentially(text);
    await respond(page, html);
  };
  const respond = (page: Page, html: string) =>
    page.evaluate((h) => {
      document.querySelector(".combobox-list")!.innerHTML = h;
      return new Promise((r) => setTimeout(r));
    }, html);
  const sent = (page: Page) => page.evaluate(() => new FormData(document.querySelector("form")!).getAll("city"));
  const item = (page: Page, city: string) => page.locator(`.combobox-list .combobox-item:has-text("${city}")`);
  const shut = async (page: Page) => {
    await page.keyboard.press("Escape");
    await expect(panel(page)).toHaveClass("combobox");
  };

  test("the form sends the picks a search leaves out", async ({ page }) => {
    await setup(page, "checkbox");
    const chips = page.locator(".combobox-chip");
    await page.click("#q");
    await item(page, "Oslo").click();
    await search(page, "ro", options("checkbox", "Rome", "Rostock"));
    expect(await sent(page)).toEqual(["Oslo"]);
    await item(page, "Rome").click();
    await search(page, "par", options("checkbox", "Paris"));
    await item(page, "Paris").click();
    await expect(chips).toHaveText(["Oslo", "Rome", "Paris"]);
    expect(await sent(page)).toEqual(["Oslo", "Rome", "Paris"]);
    await chips.first().locator("button").click();
    await expect(chips).toHaveText(["Rome", "Paris"]);
    expect(await sent(page)).toEqual(["Rome", "Paris"]);
    await page.click(".combobox-clear");
    await expect(chips).toHaveCount(0);
    expect(await sent(page)).toEqual([]);
    await expect(page.locator(".combobox-item")).toHaveCount(1);
  });

  for (const type of ["checkbox", "radio"]) {
    test(`a pick goes with its option when the app changes a closed list (${type})`, async ({ page }) => {
      await setup(page, type);
      await page.click("#q");
      await item(page, "Oslo").click();
      if (type === "checkbox") await page.keyboard.press("Escape");
      await expect(panel(page)).toHaveClass("combobox");
      expect(await sent(page)).toEqual(["Oslo"]);
      await respond(page, options(type, "Rome", "Paris"));
      expect(await sent(page)).toEqual([]);
      await expect(page.locator(".combobox-chip")).toHaveCount(0);
      await expect(page.locator("#q")).toHaveValue("");
    });

    test(`clear() right after new options empties the field (${type})`, async ({ page }) => {
      await setup(page, type, 'data-sp-filter="false"');
      await page.click("#q");
      await item(page, "Oslo").click();
      await page.evaluate((html) => {
        document.querySelector(".combobox-list")!.innerHTML = html;
        (window as any).sp.combobox(document.getElementById("cb")).clear();
        return new Promise((r) => setTimeout(r));
      }, options(type, "Rome", "Paris"));
      expect(await sent(page)).toEqual([]);
      await expect(page.locator(".combobox-chip")).toHaveCount(0);
      await expect(page.locator("#q")).toHaveValue("");
    });
  }

  test("a pick stays until another one replaces it", async ({ page }) => {
    await setup(page, "radio");
    await page.click("#q");
    await item(page, "Oslo").click();
    await page.fill("#q", "");
    await search(page, "ro", options("radio", "Rome"));
    await shut(page);
    await expect(page.locator("#q")).toHaveValue("Oslo");
    expect(await sent(page)).toEqual(["Oslo"]);
    await page.click("#q");
    await item(page, "Rome").click();
    await expect(page.locator("#q")).toHaveValue("Rome");
    expect(await sent(page)).toEqual(["Rome"]);
    await expect(page.locator(".combobox-item")).toHaveCount(1);
  });

  for (const type of ["checkbox", "radio"]) {
    test(`a ${type} pick is checked again when a later search finds it`, async ({ page }) => {
      await setup(page, type);
      await page.click("#q");
      await item(page, "Oslo").click();
      await search(page, "o", options(type, "Oslo", "Rome"));
      await expect(item(page, "Oslo").locator("input")).toBeChecked();
      await respond(page, options(type, "Rome"));
      await shut(page);
      await respond(page, options(type, "Bergen", "Oslo"));
      await expect(item(page, "Oslo").locator("input")).toBeChecked();
      await expect(item(page, "Oslo")).toHaveAttribute("aria-selected", "true");
      expect(await sent(page)).toEqual(["Oslo"]);
      await expect(page.locator(".combobox-item")).toHaveCount(2);
    });
  }

  test("the arrow keys and the empty message pass over a pick that was left out", async ({ page }) => {
    await setup(page, "checkbox");
    await page.click("#q");
    await item(page, "Oslo").click();
    await search(page, "ro", options("checkbox", "Rome"));
    await page.keyboard.press("ArrowDown");
    await expect(page.locator(".active")).toHaveText("Rome");
    await page.keyboard.press("ArrowDown");
    await expect(page.locator(".active")).toHaveText("Rome");
    await respond(page, "");
    await page.keyboard.type("x");
    await expect(page.locator(".combobox-empty")).toHaveClass(/visible/);
  });

  test("without the filter the list shows what the search found", async ({ page }) => {
    await setup(page, "radio", 'data-sp-filter="false" data-sp-auto-highlight');
    const empty = page.locator(".combobox-empty");
    await search(page, "norwegian", options("radio", "Oslo", "Bergen"));
    await page.keyboard.type(" c");
    await expect(item(page, "Oslo")).toBeVisible();
    await expect(empty).not.toHaveClass(/visible/);
    await respond(page, options("radio", "Tromso"));
    await expect(item(page, "Tromso")).toHaveClass(/active/);
    await respond(page, "");
    await expect(empty).toHaveClass(/visible/);
    await expect(page.locator("#q")).not.toHaveAttribute("aria-activedescendant");
  });

  test("options are told apart by their name too", async ({ page }) => {
    const role = (name: string) => `<div class="combobox-item"><input type="checkbox" ${HIDE} name="roles[${name}]" value="1" /> ${name}</div>`;
    await setup(page, "checkbox");
    await respond(page, role("Admin") + role("Viewer"));
    await page.click("#q");
    await item(page, "Admin").click();
    await search(page, "vi", role("Viewer"));
    await expect(page.locator(".combobox-chip")).toHaveText(["Admin"]);
    expect(await page.evaluate(() => [...new FormData(document.querySelector("form")!).keys()])).toEqual(["roles[Admin]"]);
  });

  test("a highlighted pick that is left out can't be unpicked with Enter", async ({ page }) => {
    await setup(page, "checkbox", 'data-sp-filter="false"');
    await page.evaluate(() => document.querySelector("form")!.addEventListener("submit", (e) => e.preventDefault()));
    await page.click("#q");
    await item(page, "Oslo").click();
    await page.keyboard.type("zz");
    await page.keyboard.press("ArrowDown");
    await expect(item(page, "Oslo")).toHaveClass(/active/);
    await respond(page, "");
    await expect(page.locator(".combobox-empty")).toHaveClass(/visible/);
    await page.keyboard.press("Enter");
    expect(await sent(page)).toEqual(["Oslo"]);
  });

  test("the highlight is announced when results reuse the ids of the last ones", async ({ page }) => {
    const numbered = (...cities: string[]) =>
      cities.map((city, i) => options("checkbox", city).replace("<div", `<div id="option-${i}" data-app="${i}"`)).join("");
    await setup(page, "checkbox");
    await respond(page, numbered("Oslo", "Bergen"));
    await page.click("#q");
    await item(page, "Oslo").click();
    await search(page, "ro", numbered("Rome", "Rostock"));
    await page.keyboard.press("ArrowDown");
    const id = await page.locator("#q").getAttribute("aria-activedescendant");
    await expect(page.locator(`#${id}`)).toHaveText("Rome");
    await expect(page.locator("[data-app]")).toHaveCount(2);
  });

  for (const type of ["checkbox", "radio"]) {
    test(`a response that comes after closing keeps the ${type} pick`, async ({ page }) => {
      await setup(page, type, 'data-sp-filter="false"');
      await page.locator("#q").pressSequentially("osl");
      await item(page, "Oslo").click();
      await shut(page);
      await respond(page, options(type, "Oslo"));
      expect(await sent(page)).toEqual(["Oslo"]);
      if (type === "radio") await expect(page.locator("#q")).toHaveValue("Oslo");
      else await expect(page.locator(".combobox-chip")).toHaveText(["Oslo"]);
    });
  }

  test("a picked option that turns into a loading row doesn't stop the others", async ({ page }) => {
    await setup(page, "checkbox");
    await page.click("#q");
    await item(page, "Oslo").click();
    await item(page, "Oslo").evaluate((el) => (el.innerHTML = "Loading"));
    await respond(page, options("checkbox", "Rome"));
    await item(page, "Rome").click();
    await expect(page.locator(".combobox-chip")).toHaveText(["Rome"]);
    expect(await sent(page)).toEqual(["Rome"]);
  });

  test("removing a pick that was left out fires change inside the form", async ({ page }) => {
    await setup(page, "checkbox");
    await page.evaluate(() => {
      document.addEventListener("change", (e) => {
        const input = e.target as HTMLInputElement;
        Object.assign(window, { seen: [input.value, input.checked, !!input.form, !!input.closest(".combobox")] });
      });
    });
    await page.click("#q");
    await item(page, "Oslo").click();
    await respond(page, options("checkbox", "Rome"));
    await page.click(".combobox-chip-remove");
    expect(await page.evaluate(() => (window as any).seen)).toEqual(["Oslo", false, true, true]);
    await expect(page.locator(".combobox-item")).toHaveCount(1);
  });

  test("auto highlight follows what was typed, not the picked text", async ({ page }) => {
    await setup(page, "radio", 'data-sp-filter="false" data-sp-auto-highlight');
    await page.click("#q");
    await item(page, "Oslo").click();
    await shut(page);
    await page.click("#q");
    await respond(page, options("radio", "Bergen", "Oslo"));
    await expect(page.locator(".active")).toHaveCount(0);
    await page.fill("#q", "b");
    await respond(page, options("radio", "Bergen"));
    await expect(page.locator(".active")).toHaveText("Bergen");
  });

  test("a required pick that was left out still counts, and a reset takes it away", async ({ page }) => {
    const required = (...cities: string[]) => options("radio", ...cities).replaceAll("<input", "<input required");
    await setup(page, "radio");
    await respond(page, required("Oslo", "Bergen"));
    const valid = () => page.evaluate(() => document.querySelector("form")!.checkValidity());
    expect(await valid()).toBe(false);
    await page.click("#q");
    await item(page, "Oslo").click();
    await page.fill("#q", "ro");
    await respond(page, required("Rome"));
    await shut(page);
    expect(await valid()).toBe(true);
    await page.evaluate(() => document.querySelector("form")!.reset());
    await expect(page.locator("#q")).toHaveValue("");
    expect(await sent(page)).toEqual([]);
    expect(await valid()).toBe(false);
  });
});

test("the last option can be scrolled to when there is little room", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 400 });
  await page.goto("/styled.html");
  const items = Array.from({ length: 20 }, (_, i) => `<div class="combobox-item"><input type="radio" name="n" value="${i}" /> Option ${i}</div>`);
  await mount(page, `
    <div id="field" class="input-group" style="margin-top: 120px"><input class="input" /></div>
    <div id="cb" class="combobox" data-sp-toggle="#field"><div class="combobox-list">${items.join("")}</div></div>`);
  await page.click("#field input");
  await expect(page.locator("#cb")).toHaveClass(/shown/);
  await page.locator(".combobox-item").first().hover();
  await page.mouse.wheel(0, 2000);
  await expect(page.locator(".combobox-item").last()).toBeInViewport({ ratio: 0.9 });
  await page.keyboard.press("Escape");
  await expect(page.locator("#cb")).toBeHidden();
});
