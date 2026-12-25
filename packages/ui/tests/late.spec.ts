import { test, expect, mount, type Page } from "./fixtures";

// Frameworks put an element on the page and load or render its content later,
// or render a part of it again as a new element.

test.beforeEach(async ({ page }) => {
  await page.goto("/index.html");
});

const wait = (page: Page) =>
  page.evaluate(() => new Promise<void>((r) => requestAnimationFrame(() => requestAnimationFrame(() => r()))));

const arrive = async (page: Page, root: string, html: string) => {
  await mount(page, root);
  await wait(page);
  await add(page, "#root", html);
};
const add = async (page: Page, selector: string, html: string) => {
  await page.locator(selector).evaluate((el, h) => el.insertAdjacentHTML("beforeend", h), html);
  await wait(page);
};
// As a framework does that throws an element away and renders it again.
const renew = async (page: Page, selector: string) => {
  await page.locator(selector).evaluate((el) => (el.outerHTML = el.outerHTML));
  await wait(page);
};

test("input otp", async ({ page }) => {
  await arrive(page, `<label id="root" class="input-otp"></label>`, `<span></span><span></span><input maxlength="2">`);
  await page.focus("input");
  await expect(page.locator("span").first()).toHaveClass(/active/);
  await renew(page, "input");
  await page.focus("input");
  await page.keyboard.type("1");
  await expect(page.locator("span").nth(1)).toHaveClass(/active/);
});

test("calendar", async ({ page }) => {
  await arrive(page, `<div id="root" class="calendar"></div>`, `<input type="date" value="2026-12-01">`);
  await page.click('[data-date="2026-12-20"]');
  await expect(page.locator("input")).toHaveValue("2026-12-20");
  await expect(page.locator(".calendar-months")).toHaveCount(1);
});

test("a second date makes a calendar a range", async ({ page }) => {
  await arrive(
    page,
    `<div id="root" class="calendar"><input id="from" type="date" value="2026-12-01"></div>`,
    `<input id="to" type="date" value="2026-12-03">`,
  );
  await expect(page.locator('[data-date="2026-12-03"]')).toHaveAttribute("aria-selected", "true");
});

test("date picker", async ({ page }) => {
  const parts = `<input type="date" value="2026-12-01"><button id="trigger"><span class="date-picker-value"></span></button>`;
  await arrive(page, `<div id="root" class="date-picker" data-sp-locale="en-US"></div>`, parts);
  await expect(page.locator(".date-picker-value")).toHaveText("December 1, 2026");
  const pick = async (day: string) => {
    await page.click("#trigger");
    await page.click(`[data-date="${day}"]`);
    await expect(page.locator("input")).toHaveValue(day);
    await expect(page.locator(".date-picker-popover")).not.toHaveClass(/shown|hide/);
  };
  await pick("2026-12-20");
  await renew(page, "input");
  await pick("2026-12-21");
  await renew(page, "#trigger");
  await pick("2026-12-22");
  await expect(page.locator(".date-picker-value")).toHaveText("December 22, 2026");
  await renew(page, ".date-picker-value");
  await pick("2026-12-23");
  await expect(page.locator(".date-picker-value")).toHaveText("December 23, 2026");
  await expect(page.locator(".date-picker-popover")).toHaveCount(1);
});

test("the keyboard stays in a calendar whose input is rendered again on every pick", async ({ page }) => {
  const follow = () =>
    page.evaluate(() =>
      document.addEventListener("change", (e) => {
        const input = (e.target as HTMLInputElement).cloneNode() as HTMLInputElement;
        input.value = (e.target as HTMLInputElement).value;
        (e.target as HTMLElement).replaceWith(input);
      }),
    );
  await follow();
  await mount(page, `<div id="root" class="calendar"><input type="date" value="2026-12-01"></div>`);
  await page.focus('[data-date="2026-12-01"]');
  for (const day of ["2026-12-08", "2026-12-15"]) {
    await page.keyboard.press("ArrowDown");
    await page.keyboard.press("Enter");
    await wait(page);
    await expect(page.locator("input")).toHaveValue(day);
    await expect(page.locator(`[data-date="${day}"]`)).toBeFocused();
  }
  await mount(
    page,
    `<div id="root" class="date-picker"><input type="date" value="2026-12-01"><button id="trigger"><span class="date-picker-value"></span></button></div>`,
  );
  await page.focus("#trigger");
  await page.keyboard.press("Enter");
  await expect(page.locator('[data-date="2026-12-01"]')).toBeFocused();
  await page.keyboard.press("ArrowDown");
  await page.keyboard.press("Enter");
  await expect(page.locator("input")).toHaveValue("2026-12-08");
  await expect(page.locator("#trigger")).toBeFocused();
});

const COMMAND = `<input><div class="command-list"><button class="command-item">Calendar</button><button class="command-item">Mail</button></div>`;

test("command", async ({ page }) => {
  await arrive(page, `<div id="root" class="command"></div>`, COMMAND);
  await page.locator("input").pressSequentially("mail");
  await expect(page.locator(".command-item").first()).toBeHidden();
  await renew(page, "input");
  await page.locator("input").fill("cal");
  await expect(page.locator(".command-item").first()).toBeVisible();
  await expect(page.locator(".command-item").nth(1)).toBeHidden();
});

const FIELD = `<input id="field"><button class="combobox-clear">Clear</button>`;
const OPTIONS = ["Oslo", "Rome"]
  .map((city) => `<div class="combobox-item"><input type="radio" name="city" value="${city}">${city}</div>`)
  .join("");

test("the text field of a combobox", async ({ page }) => {
  await arrive(
    page,
    `<div class="input-group" id="root"></div><div class="combobox" data-sp-toggle="#root"><div class="combobox-list">${OPTIONS}</div></div>`,
    FIELD,
  );
  const pick = async (text: string, city: string) => {
    await page.locator("#field").pressSequentially(text);
    await page.click(`.combobox-item:has-text("${city}")`);
    await expect(page.locator("#field")).toHaveValue(city);
    await expect(page.locator(".combobox")).not.toHaveClass(/shown|hide/);
  };
  await pick("os", "Oslo");
  await renew(page, "#field");
  await expect(page.locator("#field")).toHaveValue("Oslo");
  await renew(page, ".combobox-clear");
  await page.click(".combobox-clear");
  await expect(page.locator("#field")).toHaveValue("");
  await expect(page.locator("input:checked")).toHaveCount(0);
  await pick("ro", "Rome");
});

test("a combobox keeps the typed text when a search replaces its list", async ({ page }) => {
  await mount(
    page,
    `<input id="field"><div class="combobox" data-sp-toggle="#field"><div class="combobox-list">${OPTIONS}</div></div>`,
  );
  await page.locator("#field").pressSequentially("ro");
  await page.locator(".combobox-list").evaluate((el) => {
    el.outerHTML = `<div class="combobox-list"><div class="combobox-item"><input type="radio" name="city" value="Rostock">Rostock</div></div>`;
  });
  await wait(page);
  await expect(page.locator("#field")).toHaveValue("ro");
  await page.keyboard.type("s");
  await page.keyboard.press("ArrowDown");
  await page.keyboard.press("Enter");
  await expect(page.locator("#field")).toHaveValue("Rostock");
});

test("a combobox keeps its picks when its whole list is replaced", async ({ page }) => {
  const list = (type: string, ...cities: string[]) =>
    `<div class="combobox-list">${cities.map((city) => `<div class="combobox-item"><input type="${type}" name="city" value="${city}">${city}</div>`).join("")}</div>`;
  const replace = (html: string) =>
    page.locator(".combobox-list").evaluate((el, h) => {
      el.outerHTML = h;
      return new Promise((r) => setTimeout(r));
    }, html);
  for (const [type, field] of [
    ["checkbox", `<div id="root" class="combobox-chips"><input id="field"></div>`],
    ["radio", `<input id="root">`],
  ]) {
    await mount(page, `${field}<div class="combobox" data-sp-toggle="#root">${list(type, "Oslo", "Rome")}</div>`);
    await page.click(type === "radio" ? "#root" : "#field");
    await page.click(`.combobox-item:has-text("Oslo")`);
    if (type === "radio") await expect(page.locator(".combobox")).not.toHaveClass(/shown|hide/);
    await replace(list(type, "Rome", "Bergen"));
    if (type === "radio") await expect(page.locator("#root")).toHaveValue("Oslo");
    else await expect(page.locator(".combobox-chip")).toHaveText(["Oslo"]);
    await expect(page.locator(".combobox-list")).toHaveRole("listbox");
    await expect(page.locator(".combobox-item").last()).toHaveAttribute("aria-selected", "false");
  }
});

test("carousel", async ({ page }) => {
  await page.goto("/styled.html");
  const slides = [1, 2, 3].map((n) => `<div class="carousel-item">${n}</div>`).join("");
  await arrive(
    page,
    `<div id="root" class="carousel" style="width: 200px"></div>`,
    `<div class="carousel-content">${slides}</div><button class="carousel-next">Next</button>`,
  );
  await page.click(".carousel-next");
  await expect.poll(() => page.locator(".carousel-content").evaluate((el) => el.scrollLeft)).toBeGreaterThan(100);
});

const MESSAGES = `
  <div class="message-scroller-viewport" style="height: 100px; overflow: auto"><div class="message-scroller-content">
    ${Array.from({ length: 20 }, (_, i) => `<div class="message-scroller-item" style="height: 40px">${i}</div>`).join("")}
  </div></div>`;
const BUTTON = `<button class="message-scroller-button">Latest</button>`;

test("message scroller", async ({ page }) => {
  const viewport = page.locator(".message-scroller-viewport");
  const toEnd = () => viewport.evaluate((el) => el.scrollHeight - el.clientHeight - el.scrollTop);
  await arrive(page, `<div id="root" class="message-scroller"></div>`, MESSAGES);
  await expect.poll(toEnd).toBeLessThan(2);
  await viewport.evaluate((el) => (el.scrollTop = 200));
  await add(page, "#root", BUTTON);
  await expect(page.locator(".message-scroller-button")).toHaveClass(/active/);
  expect(await viewport.evaluate((el) => el.scrollTop)).toBe(200);
  await page.click(".message-scroller-button");
  await expect.poll(toEnd).toBeLessThan(2);
});

test("a message scroller keeps up with text that is added on every frame", async ({ page }) => {
  await mount(page, `<div id="root" class="message-scroller" data-sp-auto-scroll>${MESSAGES}${BUTTON}</div>`);
  await wait(page);
  const active = await page.evaluate(async () => {
    const frame = () => new Promise((r) => requestAnimationFrame(r));
    const viewport = document.querySelector(".message-scroller-viewport")!;
    const last = [...document.querySelectorAll(".message-scroller-item")].pop()!;
    for (let i = 0; i < 60; i++) {
      last.append(document.createElement("span"));
      if (i === 20) viewport.dispatchEvent(new WheelEvent("wheel", { deltaY: -100 }));
      if (i === 20) viewport.scrollTop = 100;
      await frame();
    }
    return document.querySelector(".message-scroller-button")!.classList.contains("active");
  });
  expect(active).toBe(true);
});

test("chart", async ({ page }) => {
  await arrive(
    page,
    `<div id="root" class="chart" style="width: 300px; height: 200px" data-sp-value='[{"m":"A","v":1},{"m":"B","v":2}]'></div>`,
    `<svg class="chart-svg" width="300" height="200"><path class="chart-line" data-sp-field="v"></path></svg>`,
  );
  await expect(page.locator("g[data-sp-clone] > .chart-line")).toHaveAttribute("d", /^M/);
});

test("slider range", async ({ page }) => {
  await arrive(
    page,
    `<div id="root" class="slider-range"></div>`,
    `<input type="range" class="slider" value="25"><input type="range" class="slider" value="75">`,
  );
  await expect.poll(() => page.locator("#root").evaluate((el) => el.style.getPropertyValue("--val-min"))).toBe("25%");
  await page.locator("input").first().focus();
  await page.keyboard.press("End");
  await expect(page.locator("input").first()).toHaveValue("75");
});

test("avatar", async ({ page }) => {
  await arrive(page, `<span id="root" class="avatar"></span>`, `<img class="avatar-image" src="/missing.png" alt="">`);
  await expect(page.locator("img")).toHaveAttribute("hidden", "");
});

for (const name of ["dialog", "sheet", "drawer"]) {
  test(`the title of a ${name}`, async ({ page }) => {
    await arrive(page, `<button id="trigger">Open</button><dialog id="root" class="${name}" data-sp-toggle="#trigger"></dialog>`, "");
    await page.click("#trigger");
    const panel = page.locator("#root");
    await add(page, "#root", `<h2 class="${name}-title">First</h2><p class="${name}-description">Text</p>`);
    await expect(panel).toHaveAccessibleName("First");
    await expect(panel).toHaveAccessibleDescription("Text");
    await page.locator("#root").evaluate((el, n) => (el.innerHTML = `<h2 class="${n}-title">Second</h2>`), name);
    await expect(panel).toHaveAccessibleName("Second");
  });
}

test("a dialog keeps the name its author gave it", async ({ page }) => {
  await arrive(
    page,
    `<h1 id="name">Name</h1><dialog open id="root" class="dialog" aria-labelledby="name"></dialog>`,
    `<h2 class="dialog-title">Title</h2>`,
  );
  await expect(page.locator("#root")).toHaveAttribute("aria-labelledby", "name");
});

test("a dialog that arrives inside another one names only itself", async ({ page }) => {
  await arrive(
    page,
    `<dialog id="root" class="dialog" aria-label="Settings"></dialog>`,
    `<dialog id="inner" class="dialog"><h2 class="dialog-title">Delete?</h2><p class="dialog-description">It is gone for good.</p></dialog>`,
  );
  await expect(page.locator("#inner")).toHaveAttribute("aria-labelledby");
  await expect(page.locator("#root")).not.toHaveAttribute("aria-labelledby");
  await expect(page.locator("#root")).not.toHaveAttribute("aria-describedby");
});

test("a component that can't start leaves the others alone", async ({ page }) => {
  await mount(page, `<div id="picker" class="date-picker" data-sp-locale="not_a_locale"></div><div id="root" class="command"></div>`);
  await page.evaluate((html) => {
    addEventListener("error", (e) => e.preventDefault());
    document.querySelector("#picker")!.innerHTML = `<input type="date" value="2026-12-01"><button>Date</button>`;
    document.querySelector("#root")!.innerHTML = html;
  }, COMMAND);
  await wait(page);
  await expect(page.locator("#root input")).toHaveRole("combobox");
});

test("the tooltips of an icon sidebar", async ({ page }) => {
  const item = (name: string) => `<a id="${name}" href="#" class="sidebar-menu-button"><span>${name}</span></a>`;
  await mount(page, `<aside class="sidebar collapsed" data-sp-collapse="icon"><nav id="root" class="sidebar-menu">${item("Home")}</nav></aside>`);
  await add(page, "#root", item("Reports"));
  const tooltip = (name: string) => page.locator(`.tooltip[data-sp-toggle="#${name}"]:popover-open`);
  await page.hover("#Reports");
  await expect(tooltip("Reports")).toHaveText("Reports");
  await page.locator("#Reports span").evaluate((el) => (el.firstChild!.nodeValue = "Sales"));
  await page.hover("#Home");
  await expect(tooltip("Home")).toHaveText("Home");
  await expect(tooltip("Reports")).toHaveCount(0);
  await page.hover("#Reports");
  await expect(tooltip("Reports")).toHaveText("Sales");
  await expect(page.locator(".tooltip")).toHaveCount(2);
  await page.locator("#Home").evaluate((el) => el.remove());
  await expect(page.locator(".tooltip")).toHaveCount(1);
});

test("nothing starts over when unrelated content changes", async ({ page }) => {
  const parts: Record<string, string> = {
    calendar: `<div class="calendar"><input type="date"></div>`,
    datePicker: `<div class="date-picker"><input type="date"><button><span class="date-picker-value"></span></button></div>`,
    command: `<div class="command">${COMMAND}</div>`,
    combobox: `<div class="combobox" data-sp-toggle="#field"><div class="combobox-list">${OPTIONS}</div></div>`,
    carousel: `<div class="carousel" data-sp-loop><div class="carousel-content"><div class="carousel-item">1</div><div class="carousel-item">2</div></div></div>`,
    messageScroller: `<div class="message-scroller">${MESSAGES}${BUTTON}</div>`,
    inputOtp: `<label class="input-otp"><span></span><input maxlength="1"></label>`,
    sliderRange: `<div class="slider-range"><input type="range" class="slider"><input type="range" class="slider"></div>`,
  };
  await mount(page, `<input id="field">${Object.values(parts).join("")}`);
  await wait(page);
  const restarted = await page.evaluate(async (names) => {
    const restarts: string[] = [];
    for (const name of names) {
      const el = document.querySelector<HTMLElement>(`.${name.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`)}`)!;
      const instance = (window as any).sp[name](el);
      const restart = instance._restart;
      instance._restart = () => (restarts.push(name), restart());
      el.append(document.createElement("p"));
    }
    document.querySelector(".carousel-content")!.append(document.createElement("p"));
    document.querySelector(".combobox-list")!.replaceChildren();
    document.querySelector(".command-list")!.replaceChildren();
    document.querySelector(".message-scroller-item")!.remove();
    await new Promise((r) => setTimeout(r, 50));
    return restarts;
  }, Object.keys(parts));
  expect(restarted).toEqual([]);
});
