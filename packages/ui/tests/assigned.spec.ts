import { test, expect, mount, type Page } from "./fixtures";

// Vue, React and Angular fill a form by setting the value or checked property of
// its inputs, which fires no event.

test.beforeEach(async ({ page }) => {
  await page.goto("/index.html");
});

const set = (page: Page, values: Record<string, string | boolean>) =>
  page.evaluate((entries) => {
    for (const [selector, value] of Object.entries(entries)) {
      const input = document.querySelector<HTMLInputElement>(selector)!;
      if (typeof value === "boolean") input.checked = value;
      else input.value = value;
    }
  }, values);

const options = (type: string) =>
  ["Oslo", "Rome", "Bern"]
    .map((city) => `<div class="combobox-item"><input type="${type}" name="city" id="${city}" value="${city}">${city}</div>`)
    .join("");

test("combobox shows an option that is checked, unchecked and changed again", async ({ page }) => {
  await mount(
    page,
    `<div class="input-group" id="field"><input id="input"><button class="combobox-clear">Clear</button></div>
     <div class="combobox" data-sp-toggle="#field"><div class="combobox-list">${options("radio")}</div></div>`,
  );
  const input = page.locator("#input");
  const item = (id: string) => page.locator(".combobox-item", { has: page.locator(`#${id}`) });
  await set(page, { "#Oslo": true });
  await expect(input).toHaveValue("Oslo");
  await expect(item("Oslo")).toHaveAttribute("aria-selected", "true");
  await expect(page.locator(".combobox-clear")).not.toHaveAttribute("hidden");
  await set(page, { "#Rome": true });
  await expect(input).toHaveValue("Rome");
  await expect(item("Oslo")).toHaveAttribute("aria-selected", "false");
  await set(page, { "#Rome": false });
  await expect(input).toHaveValue("");
  await expect(page.locator(".combobox-clear")).toHaveAttribute("hidden", "");
  await expect(input).not.toBeFocused();
});

test("combobox leaves the text alone while the user types", async ({ page }) => {
  await mount(
    page,
    `<input id="input"><div class="combobox" data-sp-toggle="#input"><div class="combobox-list">${options("radio")}</div></div>`,
  );
  await page.locator("#input").pressSequentially("ro");
  await set(page, { "#Oslo": true });
  await expect(page.locator(".combobox-item").first()).toHaveAttribute("aria-selected", "true");
  await expect(page.locator("#input")).toHaveValue("ro");
  await page.keyboard.press("Escape");
  await expect(page.locator("#input")).toHaveValue("Oslo");
});

test("combobox follows a change event from a script", async ({ page }) => {
  await mount(
    page,
    `<input id="input"><div class="combobox" data-sp-toggle="#input"><div class="combobox-list">${options("radio")}</div></div>`,
  );
  await page.evaluate(() => {
    const input = document.querySelector<HTMLInputElement>("#Bern")!;
    // Writes past any property on the input itself, as React's own does.
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "checked")!.set!.call(input, true);
    input.dispatchEvent(new Event("change", { bubbles: true }));
  });
  await expect(page.locator("#input")).toHaveValue("Bern");
});

test("combobox chips follow the checked options", async ({ page }) => {
  await mount(
    page,
    `<div class="combobox-chips" id="field"><input></div>
     <div class="combobox" data-sp-toggle="#field"><div class="combobox-list">${options("checkbox")}</div></div>`,
  );
  await set(page, { "#Oslo": true, "#Bern": true });
  await expect(page.locator(".combobox-chip")).toHaveText(["Oslo", "Bern"]);
  await set(page, { "#Oslo": false });
  await expect(page.locator(".combobox-chip")).toHaveText(["Bern"]);
});

test("an option that loads later is followed too", async ({ page }) => {
  await mount(page, `<input id="input"><div class="combobox" data-sp-toggle="#input"><div class="combobox-list"></div></div>`);
  await page.locator(".combobox-list").evaluate((el, html) => (el.innerHTML = html), options("radio"));
  await expect(page.locator(".combobox-item").first()).toHaveAttribute("role", "option");
  await set(page, { "#Rome": true });
  await expect(page.locator("#input")).toHaveValue("Rome");
});

test("date picker shows and marks the new date", async ({ page }) => {
  await mount(
    page,
    `<div class="date-picker" data-sp-locale="en-US"><input type="date" id="date"><button><span class="date-picker-value"></span></button></div>`,
  );
  const label = page.locator(".date-picker-value");
  await set(page, { "#date": "2026-12-24" });
  await expect(label).toHaveText("December 24, 2026");
  await page.click(".date-picker > button");
  await expect(page.locator('[data-date="2026-12-24"]').first()).toHaveAttribute("aria-selected", "true");
  await set(page, { "#date": "" });
  await expect(label).toHaveText("");
});

test("calendar moves to the new range", async ({ page }) => {
  await mount(
    page,
    `<div class="calendar" data-sp-locale="en-US"><input type="date" id="from" value="2026-01-12"><input type="date" id="to" value="2026-01-20"></div>`,
  );
  await set(page, { "#from": "2026-05-04", "#to": "2026-05-06" });
  const selected = page.locator('[data-date][aria-selected="true"]');
  await expect.poll(() => selected.evaluateAll((days) => days.map((day) => (day as HTMLElement).dataset.date))).toEqual(["2026-05-04", "2026-05-06"]);
  await expect(page.locator(".calendar")).toContainText("May 2026");
});

test("menu items follow their inputs", async ({ page }) => {
  await mount(
    page,
    `<button id="trigger">Open</button>
     <div class="dropdown" data-sp-toggle="#trigger">
       <div class="dropdown-item-radio" id="item-a"><input type="radio" name="v" id="a" checked>A</div>
       <div class="dropdown-item-radio" id="item-b"><input type="radio" name="v" id="b">B</div>
       <div class="dropdown-item-checkbox" id="item-c"><input type="checkbox" id="c">C</div>
     </div>`,
  );
  await set(page, { "#b": true, "#c": true });
  await expect(page.locator("#item-a")).toHaveAttribute("aria-checked", "false");
  await expect(page.locator("#item-b")).toHaveAttribute("aria-checked", "true");
  await expect(page.locator("#item-c")).toHaveAttribute("aria-checked", "true");
});

test("sliders repaint their track and value", async ({ page }) => {
  await mount(
    page,
    `<input type="range" class="slider" id="volume" value="20"><output data-sp-slider-value="volume"></output>
     <div class="slider-range"><input type="range" class="slider" id="low" value="20"><input type="range" class="slider" id="high" value="80"></div>`,
  );
  await set(page, { "#volume": "70", "#low": "40" });
  await expect(page.locator("output")).toHaveText("70");
  const variable = (selector: string, name: string) =>
    page.locator(selector).evaluate((el, n) => (el as HTMLElement).style.getPropertyValue(n), name);
  expect(await variable("#volume", "--val")).toBe("70%");
  expect(await variable(".slider-range", "--val-min")).toBe("40%");
});

test("a value the app refuses goes back to the old one", async ({ page }) => {
  await mount(page, `<input type="range" class="slider" id="volume" value="50">`);
  await page.evaluate(() => {
    const input = document.querySelector<HTMLInputElement>("#volume")!;
    input.addEventListener("input", () => (input.value = "50"));
  });
  await page.focus("#volume");
  await page.keyboard.press("End");
  await expect.poll(() => page.locator("#volume").evaluate((el) => el.style.getPropertyValue("--val"))).toBe("50%");
});

const setValue = `<input type="range" class="slider" id="volume" value="20">`;
const val = (page: Page) => page.locator("#volume").evaluate((el) => el.style.getPropertyValue("--val"));

test("a property the framework puts on the input later is not in the way", async ({ page }) => {
  await mount(page, setValue);
  // React leaves an input alone that has a property of its own.
  expect(await page.locator("#volume").evaluate((el) => Object.prototype.hasOwnProperty.call(el, "value"))).toBe(false);
  await page.evaluate(() => {
    const input = document.querySelector<HTMLInputElement>("#volume")!;
    const { get, set } = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!;
    Object.defineProperty(input, "value", { configurable: true, get, set: (value) => set!.call(input, value) });
  });
  await set(page, { "#volume": "70" });
  await expect.poll(() => val(page)).toBe("70%");
});

test("setting values fires no events", async ({ page }) => {
  await mount(
    page,
    `<form>${setValue}
     <input id="input"><div class="combobox" data-sp-toggle="#input"><div class="combobox-list">${options("radio")}</div></div>
     <div class="calendar"><input type="date" id="date"></div></form>`,
  );
  await page.evaluate(() => {
    const log: string[] = [];
    for (const type of ["input", "change", "sp-change"]) document.addEventListener(type, () => log.push(type));
    Object.assign(window, { log });
  });
  await set(page, { "#volume": "70", "#Oslo": true, "#date": "2026-05-04" });
  await expect(page.locator('[data-date="2026-05-04"]')).toHaveAttribute("aria-selected", "true");
  expect(await page.evaluate(() => (window as any).log)).toEqual([]);
});

test("a combobox that is off the page doesn't follow along", async ({ page }) => {
  await mount(
    page,
    `<form id="form"><div class="combobox-chips" id="field"><input id="input" required></div>
     <main><div class="combobox" data-sp-toggle="#field"><div class="combobox-list">${options("checkbox")}</div></div></main></form>`,
  );
  await page.evaluate(async () => {
    const panel = document.querySelector(".combobox")!;
    const oslo = document.querySelector<HTMLInputElement>("#Oslo")!;
    panel.remove();
    await new Promise((r) => setTimeout(r, 50));
    oslo.checked = true;
    await new Promise((r) => setTimeout(r, 50));
    Object.assign(window, { chips: document.querySelectorAll(".combobox-chip").length });
    document.querySelector("main")!.append(panel);
  });
  expect(await page.evaluate(() => (window as any).chips)).toBe(0);
  await page.click(".combobox-chip-remove");
  await expect(page.locator("#input")).toHaveJSProperty("required", true);
});

test("an option moved to another combobox follows that one", async ({ page }) => {
  const combobox = (id: string, items: string) =>
    `<input id="${id}"><div class="combobox" data-sp-toggle="#${id}"><div class="combobox-list" id="${id}-list">${items}</div></div>`;
  await mount(page, combobox("one", options("radio")) + combobox("two", ""));
  await page.evaluate(() => document.querySelector("#two-list")!.append(document.querySelector("#Rome")!.parentElement!));
  await expect.poll(() => page.locator("#two-list [role=option]").count()).toBe(1);
  await set(page, { "#Rome": true });
  await expect(page.locator("#two")).toHaveValue("Rome");
  await expect(page.locator("#one")).toHaveValue("");
});

test("a range picked across months stays in view", async ({ page }) => {
  await mount(page, `<div class="calendar" data-sp-month="2026-01"><input type="date" id="from"><input type="date" id="to"></div>`);
  await page.click('[data-date="2026-01-12"]');
  await page.click(".calendar-next");
  await page.click('[data-date="2026-02-12"]');
  await expect(page.locator("#to")).toHaveValue("2026-02-12");
  await expect(page.locator(".calendar")).toContainText("February");
});

test("a property the framework put on the input stays in use", async ({ page }) => {
  await mount(page, "");
  await page.evaluate(() => {
    document.body.innerHTML = '<input type="range" class="slider" id="volume" value="20">';
    const input = document.querySelector<HTMLInputElement>("#volume")!;
    const { get, set } = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!;
    const log: string[] = [];
    Object.defineProperty(input, "value", {
      configurable: true,
      get,
      set(value) {
        log.push(value);
        set!.call(input, value);
      },
    });
    Object.assign(window, { log });
  });
  await expect.poll(() => page.locator("#volume").evaluate((el) => el.style.getPropertyValue("--val"))).toBe("20%");
  await set(page, { "#volume": "70" });
  expect(await page.evaluate(() => (window as any).log)).toEqual(["70"]);
  await expect.poll(() => page.locator("#volume").evaluate((el) => el.style.getPropertyValue("--val"))).toBe("70%");
});
