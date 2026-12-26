import { test, expect, mount, type Page } from "./fixtures";

// The date picker binds a calendar to native <input type="date"> elements, so
// a form submits plain YYYY-MM-DD values with or without JavaScript. The mode
// follows the inputs: one input is a single date, two are a range, one with
// `multiple` collects several dates as same-name inputs.

test.beforeEach(async ({ page }) => {
  await page.goto("/index.html");
});

const SINGLE = `
  <form id="form">
    <div id="picker" class="date-picker" data-sp-month="2026-09">
      <input id="date" type="date" name="date" />
      <button id="trigger" type="button">
        <span class="date-picker-value" data-sp-placeholder="Pick a date"></span>
      </button>
    </div>
  </form>
  <button id="outside">Outside</button>`;

const PRESET = SINGLE.replace('name="date" />', 'name="date" value="2026-09-12" />');

const RANGE = `
  <form id="form">
    <div id="picker" class="date-picker" data-sp-month="2026-09" data-sp-months="2">
      <input id="from" type="date" name="from" />
      <input id="to" type="date" name="to" />
      <button id="trigger" type="button">
        <span class="date-picker-value" data-sp-placeholder="Pick dates"></span>
      </button>
    </div>
  </form>`;

const MULTIPLE = `
  <form id="form">
    <div id="picker" class="date-picker" data-sp-month="2026-09">
      <input id="dates" type="date" name="dates" multiple />
      <button id="trigger" type="button">
        <span class="date-picker-value" data-sp-placeholder="Pick dates"></span>
      </button>
    </div>
  </form>`;

const LIMITS = SINGLE.replace(
  'data-sp-month="2026-09"',
  'data-sp-month="2026-09" data-sp-min="2026-09-05" data-sp-max="2026-09-25" data-sp-disabled="2026-09-10..2026-09-12,2026-09-20"',
);

const INLINE = `
  <form id="form">
    <div id="cal" class="calendar" data-sp-month="2026-09">
      <input id="date" type="date" name="date" />
    </div>
  </form>`;

const day = (page: Page, iso: string) => page.locator(`.calendar-day[data-date="${iso}"]`);
const value = (page: Page) => page.locator(".date-picker-value");

async function open(page: Page) {
  await page.locator("#trigger").click();
  // The calendar takes the focus once the popover has opened.
  await expect(page.locator("#picker .date-picker-popover")).toHaveClass(/shown/);
}

const formData = (page: Page, name: string) =>
  page.evaluate((n) => new FormData(document.querySelector<HTMLFormElement>("#form")!).getAll(n), name);

async function listenChange(page: Page, selector: string) {
  await page.evaluate((sel) => {
    (window as unknown as { changes: string[] }).changes = [];
    document.querySelector(sel)!.addEventListener("change", (e) => {
      (window as unknown as { changes: string[] }).changes.push((e.target as HTMLInputElement).value);
    });
  }, selector);
}
const changes = (page: Page) => page.evaluate(() => (window as unknown as { changes: string[] }).changes);

test("opens a calendar for the configured month", async ({ page }) => {
  await mount(page, SINGLE);
  await open(page);
  await expect(page.locator(".calendar-caption")).toHaveText("September 2026");
  await expect(page.locator(".calendar-weekday")).toHaveCount(7);
  await expect(day(page, "2026-09-01")).toBeVisible();
  await expect(day(page, "2026-09-30")).toBeVisible();
});

test("picking a day writes an ISO value to the native input, fires change, and closes", async ({ page }) => {
  await mount(page, SINGLE);
  await listenChange(page, "#date");
  await open(page);
  await day(page, "2026-09-12").click();
  await expect(page.locator("#date")).toHaveValue("2026-09-12");
  expect(await changes(page)).toEqual(["2026-09-12"]);
  await expect(page.locator("#picker .calendar")).toBeHidden();
  expect(await formData(page, "date")).toEqual(["2026-09-12"]);
});

test("a value property a framework put on the input does not swallow a pick", async ({ page }) => {
  await mount(page, SINGLE);
  await page.evaluate(() => {
    // How React tells an edit by the user from its own writes.
    const input = document.querySelector<HTMLInputElement>("#date")!;
    const native = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!;
    let tracked = input.value;
    Object.defineProperty(input, "value", {
      configurable: true,
      get: () => native.get!.call(input),
      set: (next) => {
        tracked = next;
        native.set!.call(input, next);
      },
    });
    const seen: string[] = ((window as unknown as { seen: string[] }).seen = []);
    input.addEventListener("input", () => {
      if (input.value !== tracked) seen.push((tracked = input.value));
    });
  });
  await open(page);
  await day(page, "2026-09-12").click();
  expect(await page.evaluate(() => (window as unknown as { seen: string[] }).seen)).toEqual(["2026-09-12"]);
});

test("a preset value renders selected and the trigger shows the formatted date", async ({ page }) => {
  await mount(page, PRESET);
  await expect(value(page)).toHaveText("September 12, 2026");
  await open(page);
  await expect(day(page, "2026-09-12")).toHaveAttribute("aria-selected", "true");
});

test("the trigger label updates after a pick and after the input changes by script", async ({ page }) => {
  await mount(page, SINGLE);
  await open(page);
  await day(page, "2026-09-03").click();
  await expect(value(page)).toHaveText("September 3, 2026");
  await page.evaluate(() => {
    const input = document.querySelector<HTMLInputElement>("#date")!;
    input.value = "2026-10-15";
    input.dispatchEvent(new Event("change", { bubbles: true }));
  });
  await expect(value(page)).toHaveText("October 15, 2026");
  await open(page);
  await expect(page.locator(".calendar-caption")).toHaveText("October 2026");
  await expect(day(page, "2026-10-15")).toHaveAttribute("aria-selected", "true");
});

test("emits sp-change with the selection", async ({ page }) => {
  await mount(page, SINGLE);
  await page.evaluate(() => {
    document.querySelector("#picker")!.addEventListener("sp-change", (e) => {
      (window as unknown as { detail: unknown }).detail = (e as CustomEvent).detail;
    });
  });
  await open(page);
  await day(page, "2026-09-12").click();
  expect(await page.evaluate(() => (window as unknown as { detail: unknown }).detail)).toEqual({ value: "2026-09-12" });
});

test.describe("range", () => {
  test("two picks fill from and to in date order, whichever is clicked first", async ({ page }) => {
    await mount(page, RANGE);
    await open(page);
    await expect(page.locator(".calendar-month")).toHaveCount(2);
    await day(page, "2026-09-20").click();
    await expect(page.locator("#from")).toHaveValue("2026-09-20");
    await expect(page.locator("#to")).toHaveValue("");
    await expect(page.locator("#picker .calendar")).toBeVisible();
    await day(page, "2026-09-09").click();
    await expect(page.locator("#from")).toHaveValue("2026-09-09");
    await expect(page.locator("#to")).toHaveValue("2026-09-20");
    await expect(day(page, "2026-09-09")).toHaveClass(/range-start/);
    await expect(day(page, "2026-09-15")).toHaveClass(/range-middle/);
    await expect(day(page, "2026-09-20")).toHaveClass(/range-end/);
    await expect(value(page)).toHaveText("Sep 9, 2026 - Sep 20, 2026");
    expect(await formData(page, "from")).toEqual(["2026-09-09"]);
    expect(await formData(page, "to")).toEqual(["2026-09-20"]);
  });

  test("a pick on a complete range starts a new range at that day", async ({ page }) => {
    await mount(page, RANGE);
    await open(page);
    await day(page, "2026-09-01").click();
    await day(page, "2026-09-15").click();
    await day(page, "2026-09-13").click();
    await expect(page.locator("#from")).toHaveValue("2026-09-13");
    await expect(page.locator("#to")).toHaveValue("");
    await day(page, "2026-09-15").click();
    await expect(page.locator("#from")).toHaveValue("2026-09-13");
    await expect(page.locator("#to")).toHaveValue("2026-09-15");
  });

  test("picking the same day twice makes a one-day range", async ({ page }) => {
    await mount(page, RANGE);
    await open(page);
    await day(page, "2026-09-09").click();
    await day(page, "2026-09-09").click();
    await expect(page.locator("#from")).toHaveValue("2026-09-09");
    await expect(page.locator("#to")).toHaveValue("2026-09-09");
  });
});

test.describe("multiple", () => {
  test("each picked day becomes its own same-name input, and picking again removes it", async ({ page }) => {
    await mount(page, MULTIPLE);
    await open(page);
    await day(page, "2026-09-01").click();
    await day(page, "2026-09-05").click();
    await day(page, "2026-09-09").click();
    expect(await formData(page, "dates")).toEqual(["2026-09-01", "2026-09-05", "2026-09-09"]);
    await expect(page.locator("#picker .calendar")).toBeVisible();
    await day(page, "2026-09-05").click();
    expect(await formData(page, "dates")).toEqual(["2026-09-01", "2026-09-09"]);
    await expect(value(page)).toHaveText("2 dates");
  });

  test("with nothing picked the form sends no value for the name", async ({ page }) => {
    await mount(page, MULTIPLE);
    expect(await formData(page, "dates")).toEqual([]);
  });
});

test.describe("limits", () => {
  test("days outside min and max, and disabled dates, cannot be picked", async ({ page }) => {
    await mount(page, LIMITS);
    await open(page);
    for (const iso of ["2026-09-04", "2026-09-26", "2026-09-10", "2026-09-11", "2026-09-12", "2026-09-20"]) {
      await expect(day(page, iso)).toBeDisabled();
    }
    await expect(day(page, "2026-09-05")).toBeEnabled();
    await day(page, "2026-09-04").click({ force: true });
    await expect(page.locator("#date")).toHaveValue("");
  });
});

test.describe("keyboard", () => {
  test("without a date or month, it opens on the nearest day the limits allow", async ({ page }) => {
    const limited = (attrs: string) => SINGLE.replace('data-sp-month="2026-09"', attrs);
    await mount(page, limited('data-sp-max="2008-06-15"'));
    await open(page);
    await expect(page.locator(".calendar-caption")).toHaveText("June 2008");
    await expect(day(page, "2008-06-15")).toBeFocused();
    await mount(page, limited('data-sp-min="2099-03-10"'));
    await open(page);
    await expect(page.locator(".calendar-caption")).toHaveText("March 2099");
    await expect(day(page, "2099-03-10")).toBeFocused();
  });

  test("arrow keys move between days, Enter picks, Escape closes", async ({ page }) => {
    await mount(page, PRESET);
    await open(page);
    await expect(day(page, "2026-09-12")).toBeFocused();
    await page.keyboard.press("ArrowRight");
    await expect(day(page, "2026-09-13")).toBeFocused();
    await page.keyboard.press("ArrowDown");
    await expect(day(page, "2026-09-20")).toBeFocused();
    await page.keyboard.press("ArrowLeft");
    await expect(day(page, "2026-09-19")).toBeFocused();
    await page.keyboard.press("Enter");
    await expect(page.locator("#date")).toHaveValue("2026-09-19");
    await open(page);
    await page.keyboard.press("Escape");
    await expect(page.locator("#picker .calendar")).toBeHidden();
    await expect(page.locator("#trigger")).toBeFocused();
  });

  test("PageUp and PageDown move a month, keeping the day", async ({ page }) => {
    await mount(page, PRESET);
    await open(page);
    await page.keyboard.press("PageDown");
    await expect(page.locator(".calendar-caption")).toHaveText("October 2026");
    await expect(day(page, "2026-10-12")).toBeFocused();
    await page.keyboard.press("PageUp");
    await expect(day(page, "2026-09-12")).toBeFocused();
  });
});

test.describe("keyboard focus", () => {
  test("arrow keys cross a disabled day, which Enter can't pick", async ({ page }) => {
    await mount(page, LIMITS.replace('name="date" />', 'name="date" value="2026-09-09" />'));
    await open(page);
    await page.keyboard.press("ArrowRight");
    await expect(day(page, "2026-09-10")).toBeFocused();
    await page.keyboard.press("Enter");
    await expect(page.locator("#date")).toHaveValue("2026-09-09");
    for (let i = 0; i < 3; i++) await page.keyboard.press("ArrowRight");
    await expect(day(page, "2026-09-13")).toBeFocused();
  });

  test("the month buttons keep focus, also at the last month", async ({ page }) => {
    await mount(page, PRESET.replace('data-sp-month="2026-09"', 'data-sp-month="2026-09" data-sp-max="2026-11-15"'));
    await open(page);
    const next = page.locator(".calendar-next");
    await next.focus();
    for (const month of ["October", "November", "November"]) {
      await page.keyboard.press("Enter");
      await expect(page.locator(".calendar-caption")).toHaveText(`${month} 2026`);
      await expect(next).toBeFocused();
    }
    await expect(next).toBeDisabled();
    await expect(page.locator("#date")).toHaveValue("2026-09-12");
  });

  test("the month and year selects keep focus", async ({ page }) => {
    await mount(page, SINGLE.replace('data-sp-month="2026-09"', 'data-sp-month="2026-09" data-sp-caption="dropdown"'));
    await open(page);
    for (const [name, option] of [["month", "3"], ["year", "2024"]]) {
      const select = page.locator(`.calendar-${name}-select`);
      await select.focus();
      await select.selectOption(option);
      await expect(select).toHaveValue(option);
      await expect(select).toBeFocused();
    }
  });
});

test.describe("navigation", () => {
  test("next and previous buttons move a month", async ({ page }) => {
    await mount(page, SINGLE);
    await open(page);
    await page.locator(".calendar-next").click();
    await expect(page.locator(".calendar-caption")).toHaveText("October 2026");
    await page.locator(".calendar-previous").click();
    await page.locator(".calendar-previous").click();
    await expect(page.locator(".calendar-caption")).toHaveText("August 2026");
  });

  test("a dropdown caption renders month and year selects that navigate", async ({ page }) => {
    await mount(page, SINGLE.replace('data-sp-month="2026-09"', 'data-sp-month="2026-09" data-sp-caption="dropdown"'));
    await open(page);
    await expect(page.locator(".calendar-month-select")).toHaveValue("8");
    await page.locator(".calendar-year-select").selectOption("2024");
    await expect(day(page, "2024-09-12")).toBeVisible();
  });
});

test.describe("display options", () => {
  test("week numbers are ISO weeks and the week can start on Monday", async ({ page }) => {
    await mount(page, SINGLE.replace('data-sp-month="2026-09"', 'data-sp-month="2026-09" data-sp-week-numbers data-sp-week-start="1"'));
    await open(page);
    await expect(page.locator(".calendar-weekday").first()).toHaveText("Mo");
    await expect(page.locator(".calendar-weekday").last()).toHaveText("Su");
    await expect(page.locator(".calendar-week-number")).toHaveText(["36", "37", "38", "39", "40"]);
    await expect(page.locator(".calendar-week").first().locator(".calendar-day").first()).toHaveAttribute("data-date", "2026-08-31");
  });

  test("weeks that start on Sunday or Saturday number by their Thursday", async ({ page }) => {
    for (const start of ["0", "6"]) {
      await mount(page, SINGLE.replace('data-sp-month="2026-09"', `data-sp-month="2026-09" data-sp-week-numbers data-sp-week-start="${start}"`));
      await open(page);
      await expect(page.locator(".calendar-week-number")).toHaveText(["36", "37", "38", "39", "40"]);
    }
  });

  test("a locale formats the caption, weekdays, and trigger label", async ({ page }) => {
    await mount(page, PRESET.replace('data-sp-month="2026-09"', 'data-sp-month="2026-09" data-sp-locale="sv-SE" data-sp-week-start="1"'));
    await expect(value(page)).toHaveText("12 september 2026");
    await open(page);
    await expect(page.locator(".calendar-caption")).toHaveText("september 2026");
    await expect(page.locator(".calendar-weekday").first()).toHaveText("må");
  });

  test("two months render side by side and navigate together", async ({ page }) => {
    await mount(page, RANGE);
    await open(page);
    await expect(page.locator(".calendar-caption")).toHaveText(["September 2026", "October 2026"]);
    await page.locator(".calendar-next").click();
    await expect(page.locator(".calendar-caption")).toHaveText(["October 2026", "November 2026"]);
  });

  test("hovering while a range is open previews it", async ({ page }) => {
    await mount(page, RANGE);
    await open(page);
    await day(page, "2026-09-09").click();
    await day(page, "2026-09-14").hover();
    await expect(day(page, "2026-09-11")).toHaveClass(/range-middle/);
    await expect(page.locator("#to")).toHaveValue("");
  });
});

test.describe("limits, continued", () => {
  test("weekday names disable those days, and today works as a bound", async ({ page }) => {
    await mount(page, SINGLE.replace('data-sp-month="2026-09"', 'data-sp-month="2026-09" data-sp-disabled="sat,sun" data-sp-max="today"'));
    await open(page);
    await expect(day(page, "2026-09-05")).toBeDisabled();
    await expect(day(page, "2026-09-06")).toBeDisabled();
    await expect(day(page, "2026-09-07")).toBeEnabled();
    const tomorrow = await page.evaluate(() => { const d = new Date(); d.setDate(d.getDate() + 1); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; });
    await page.evaluate((iso) => window.sp.calendar(document.querySelector<HTMLElement>("#picker .calendar")!)!.goTo(iso), tomorrow);
    await expect(day(page, tomorrow)).toBeDisabled();
  });

  test("min and max are mirrored onto the native input for browser validation", async ({ page }) => {
    await mount(page, LIMITS);
    await expect(page.locator("#date")).toHaveAttribute("min", "2026-09-05");
    await expect(page.locator("#date")).toHaveAttribute("max", "2026-09-25");
  });
});

test("arrow keys follow the reading direction in RTL", async ({ page }) => {
  await mount(page, `<div dir="rtl">${PRESET}</div>`);
  await open(page);
  await expect(day(page, "2026-09-12")).toBeFocused();
  await page.keyboard.press("ArrowLeft");
  await expect(day(page, "2026-09-13")).toBeFocused();
});

test.describe("review fixes", () => {
  test("weekday headers stay distinct in locales whose short names share a prefix", async ({ page }) => {
    await mount(page, SINGLE.replace('data-sp-month="2026-09"', 'data-sp-month="2026-09" data-sp-locale="he-IL"'));
    await open(page);
    const names = await page.locator(".calendar-weekday").allTextContents();
    expect(new Set(names).size).toBe(7);
    await mount(page, SINGLE);
    await open(page);
    await expect(page.locator(".calendar-weekday").first()).toHaveText("Su");
  });

  test("select() keeps a range in date order whichever way it is given", async ({ page }) => {
    await mount(page, RANGE);
    await page.evaluate(() => window.sp.datePicker(document.querySelector<HTMLElement>("#picker")!)!.select({ from: "2026-09-20", to: "2026-09-05" }));
    await expect(page.locator("#from")).toHaveValue("2026-09-05");
    await expect(page.locator("#to")).toHaveValue("2026-09-20");
  });

  test("a calendar without inputs is view only", async ({ page }) => {
    await mount(page, `<div id="cal" class="calendar" data-sp-month="2026-09"></div>`);
    await expect(page.locator(".calendar-caption")).toHaveText("September 2026");
    await day(page, "2026-09-10").click();
    await expect(day(page, "2026-09-10")).toHaveAttribute("aria-selected", "false");
  });

  test("a picker that leaves the DOM and comes back keeps working, multiple included", async ({ page }) => {
    await mount(page, MULTIPLE);
    await open(page);
    await day(page, "2026-09-04").click();
    await page.keyboard.press("Escape");
    await expect(page.locator("#picker .calendar")).toBeHidden();
    await page.evaluate(async () => {
      const picker = document.querySelector<HTMLElement>("#picker")!;
      const form = picker.parentElement!;
      picker.remove();
      await new Promise((r) => requestAnimationFrame(() => r(null)));
      form.appendChild(picker);
      await new Promise((r) => requestAnimationFrame(() => r(null)));
    });
    await page.locator("#trigger").click();
    await expect(page.locator("#picker .calendar")).toBeVisible();
    await day(page, "2026-09-08").click();
    expect(await formData(page, "dates")).toEqual(["2026-09-04", "2026-09-08"]);
    await expect(value(page)).toHaveText("2 dates");
  });
});

test("applies grid semantics", async ({ page }) => {
  await mount(page, PRESET);
  await open(page);
  await expect(page.locator(".calendar-grid")).toHaveAttribute("role", "grid");
  await expect(day(page, "2026-09-12")).toHaveAttribute("aria-selected", "true");
  await expect(day(page, "2026-09-11")).toHaveAttribute("aria-selected", "false");
  await expect(page.locator("#trigger")).toHaveAttribute("aria-haspopup", "dialog");
});

test("an inline calendar bound to an input works without a picker", async ({ page }) => {
  await mount(page, INLINE);
  await expect(page.locator("#cal .calendar-grid")).toBeVisible();
  await day(page, "2026-09-12").click();
  await expect(page.locator("#date")).toHaveValue("2026-09-12");
  expect(await formData(page, "date")).toEqual(["2026-09-12"]);
});

test("sp.datePicker(el) exposes select, clear, and the current value", async ({ page }) => {
  await mount(page, SINGLE);
  await page.evaluate(() => window.sp.datePicker(document.querySelector<HTMLElement>("#picker")!)!.select("2026-09-01"));
  await expect(page.locator("#date")).toHaveValue("2026-09-01");
  await expect(value(page)).toHaveText("September 1, 2026");
  expect(await page.evaluate(() => window.sp.datePicker(document.querySelector<HTMLElement>("#picker")!)!.value())).toBe("2026-09-01");
  await page.evaluate(() => window.sp.datePicker(document.querySelector<HTMLElement>("#picker")!)!.clear());
  await expect(page.locator("#date")).toHaveValue("");
  await expect(value(page)).toBeEmpty();
});

test.describe("server rendering", () => {
  test("a label rendered on the server is kept as is until the selection changes", async ({ page }) => {
    await mount(page, PRESET.replace('data-sp-placeholder="Pick a date"></span>', 'data-sp-placeholder="Pick a date">12 Sep 2026</span>'));
    await expect(value(page)).toHaveText("12 Sep 2026");
    await open(page);
    await day(page, "2026-09-03").click();
    await expect(value(page)).toHaveText("September 3, 2026");
  });

  test("a blank label is filled from a preset value, and clearing empties it for the CSS placeholder", async ({ page }) => {
    await mount(page, PRESET);
    await expect(value(page)).toHaveText("September 12, 2026");
    await page.evaluate(() => window.sp.datePicker(document.querySelector<HTMLElement>("#picker")!)!.clear());
    await expect(value(page)).toBeEmpty();
    await expect(value(page)).toHaveAttribute("data-sp-placeholder", "Pick a date");
  });

  test("hidden inputs with the template's name are adopted as picked dates, and a reset restores them", async ({ page }) => {
    await mount(page, MULTIPLE.replace('multiple />', 'multiple />\n      <input type="hidden" name="dates" value="2026-09-04" />\n      <input type="hidden" name="dates" value="2026-09-08" />'));
    expect(await formData(page, "dates")).toEqual(["2026-09-04", "2026-09-08"]);
    await expect(value(page)).toHaveText("2 dates");
    await open(page);
    await expect(day(page, "2026-09-04")).toHaveAttribute("aria-selected", "true");
    await day(page, "2026-09-04").click();
    await day(page, "2026-09-20").click();
    expect(await formData(page, "dates")).toEqual(["2026-09-08", "2026-09-20"]);
    await page.evaluate(() => document.querySelector<HTMLFormElement>("#form")!.reset());
    await expect.poll(() => formData(page, "dates")).toEqual(["2026-09-04", "2026-09-08"]);
    await expect(day(page, "2026-09-04")).toHaveAttribute("aria-selected", "true");
    await expect(day(page, "2026-09-20")).toHaveAttribute("aria-selected", "false");
  });
});

test.describe("form contract", () => {
  test("a required multiple input blocks an empty submit and passes once a date is picked", async ({ page }) => {
    await mount(page, MULTIPLE.replace("multiple />", "multiple required />"));
    const submits = () => page.evaluate(() => {
      const form = document.querySelector<HTMLFormElement>("#form")!;
      let submitted = false;
      form.addEventListener("submit", (e) => { e.preventDefault(); submitted = true; }, { once: true });
      form.requestSubmit();
      return submitted;
    });
    expect(await submits()).toBe(false);
    await expect(page.locator(".date-picker-popover")).toHaveClass(/show/);
    await day(page, "2026-09-05").click();
    expect(await submits()).toBe(true);
    expect(await formData(page, "dates")).toEqual(["2026-09-05"]);
  });

  test("clicking the picked day again clears an optional single date, but not a required one", async ({ page }) => {
    await mount(page, PRESET);
    await open(page);
    await day(page, "2026-09-12").click();
    await expect(page.locator("#date")).toHaveValue("");
    await expect(value(page)).toBeEmpty();
    await mount(page, PRESET.replace('name="date"', 'name="date" required'));
    await open(page);
    await day(page, "2026-09-12").click();
    await expect(page.locator("#date")).toHaveValue("2026-09-12");
  });
});

test("submitting with a required empty date opens the popover so the browser can report it", async ({ page }) => {
  await mount(page, SINGLE.replace('name="date" />', 'name="date" required />'));
  await page.evaluate(() => {
    const form = document.querySelector("form")!;
    form.addEventListener("submit", (e) => e.preventDefault());
    form.requestSubmit();
  });
  await expect(page.locator(".date-picker-popover")).toHaveClass(/show/);
  await expect(page.locator("#date")).toBeFocused();
  await expect(page.locator("#trigger")).toHaveAttribute("aria-invalid", "true");
  await day(page, "2026-09-03").click();
  await expect(page.locator("#trigger")).not.toHaveAttribute("aria-invalid");
});

test("a picker opened to report an invalid date still closes on Escape and outside clicks", async ({ page }) => {
  const html = SINGLE.replace('name="date" />', 'name="date" required />') + '<div id="blank" style="height:40px">Blank</div>';
  const report = () =>
    page.evaluate(() => {
      const form = document.querySelector("form")!;
      form.addEventListener("submit", (e) => e.preventDefault(), { once: true });
      form.requestSubmit();
    });
  await mount(page, html);
  await report();
  await expect(page.locator(".date-picker-popover")).toHaveClass(/shown/);
  await page.keyboard.press("Escape");
  await expect(page.locator(".date-picker-popover")).not.toHaveClass(/show/);
  await report();
  await expect(page.locator(".date-picker-popover")).toHaveClass(/shown/);
  await page.mouse.click(5, (await page.locator("#blank").boundingBox())!.y + 20);
  await expect(page.locator(".date-picker-popover")).not.toHaveClass(/show/);
});

test("the native inputs stay out of the tab order", async ({ page, tab }) => {
  await mount(page, '<button id="before">Before</button>' + SINGLE);
  await page.focus("#trigger");
  await tab({ shift: true });
  await expect(page.locator("#date")).not.toBeFocused();
  await expect(page.locator("#trigger")).not.toBeFocused();
});

test("a form reset returns the picker to its authored state", async ({ page }) => {
  await mount(page, PRESET);
  await open(page);
  await day(page, "2026-09-03").click();
  await expect(value(page)).toHaveText("September 3, 2026");
  await page.evaluate(() => document.querySelector<HTMLFormElement>("#form")!.reset());
  await expect(page.locator("#date")).toHaveValue("2026-09-12");
  await expect(value(page)).toHaveText("September 12, 2026");
});

test("a picked date shows again after the Back button", async ({ page }) => {
  await page.route("/saved.html", async (route) => {
    const response = await route.fetch({ url: route.request().url().replace("saved.html", "index.html") });
    await route.fulfill({ contentType: "text/html", body: (await response.text()) + SINGLE });
  });
  await page.goto("/saved.html");
  await open(page);
  await day(page, "2026-09-20").click();
  await expect(value(page)).toHaveText("September 20, 2026");
  await page.goto("/index.html");
  await page.goBack();
  await expect(page.locator("#date")).toHaveValue("2026-09-20");
  await expect(value(page)).toHaveText("September 20, 2026");
});

test("a date the Back button restored shows in the label and calendar", async ({ page }) => {
  await mount(page, PRESET);
  await expect(value(page)).toHaveText("September 12, 2026");
  await page.evaluate(() => {
    document.querySelector<HTMLInputElement>("#date")!.value = "2026-10-03";
    window.dispatchEvent(new Event("pageshow"));
  });
  await expect(value(page)).toHaveText("October 3, 2026");
  await open(page);
  await expect(day(page, "2026-10-03")).toHaveAttribute("aria-selected", "true");
});

test("a date restored before the picker starts replaces the server's label", async ({ page }) => {
  // What the browser says on the Back button or a reload.
  await page.evaluate(() => (performance.getEntriesByType = () => [{ type: "back_forward" }] as any));
  await page.evaluate((html) => {
    document.body.innerHTML = html;
    document.querySelector<HTMLInputElement>("#date")!.value = "2026-10-03";
  }, PRESET.replace('data-sp-placeholder="Pick a date"></span>', 'data-sp-placeholder="Pick a date">September 12, 2026</span>'));
  await expect(value(page)).toHaveText("October 3, 2026");
});

test("a label in the app's own format stays when the app sets the date", async ({ page }) => {
  await page.evaluate((html) => {
    document.body.innerHTML = html;
    document.querySelector<HTMLInputElement>("#date")!.value = "2026-10-03";
    document.querySelector(".date-picker-value")!.textContent = "03/10/2026";
  }, SINGLE);
  await expect(page.locator("#picker .date-picker-popover")).toBeAttached();
  await page.evaluate(() => window.dispatchEvent(new Event("pageshow")));
  await expect(value(page)).toHaveText("03/10/2026");
  await page.evaluate(() => {
    document.querySelector(".date-picker-value")!.textContent = "20/10/2026";
    document.querySelector<HTMLInputElement>("#date")!.value = "2026-10-20";
  });
  await expect(value(page)).toHaveText("20/10/2026");
  await open(page);
  await day(page, "2026-10-21").click();
  await expect(value(page)).toHaveText("October 21, 2026");
});

for (const label of ["September 12, 2026", "12/09/2026"]) {
  test(`a label from the server follows a date that a script sets alone (${label})`, async ({ page }) => {
    await mount(page, PRESET.replace('data-sp-placeholder="Pick a date"></span>', `data-sp-placeholder="Pick a date">${label}</span>`));
    await expect(value(page)).toHaveText(label);
    await page.evaluate(() => (document.querySelector<HTMLInputElement>("#date")!.value = "2026-10-03"));
    await expect(value(page)).toHaveText("October 3, 2026");
  });
}

test("a calendar in a disabled fieldset looks disabled", async ({ page }) => {
  await page.goto("/styled.html");
  await mount(page, `<fieldset disabled><div class="calendar" data-sp-month="2026-09"><input type="date" name="date" /></div></fieldset>`);
  await expect(page.locator(".calendar-next")).toHaveCSS("opacity", "0.5");
  await expect(page.locator(".calendar-day").first()).toHaveCSS("pointer-events", "none");
});

// Frameworks own the authored inputs and remove or reorder them on their
// original parent, so the picker must leave them where they were written.
test.describe("framework rendering", () => {
  test("keeps its inputs in the root they were authored in", async ({ page }) => {
    await mount(page, RANGE);
    const parents = await page.evaluate(() => ["from", "to"].map((id) => document.getElementById(id)!.parentElement!.id));
    expect(parents).toEqual(["picker", "picker"]);
  });

  test("prefilled hidden inputs stay where they were authored", async ({ page }) => {
    await mount(page, MULTIPLE.replace('multiple />', 'multiple />\n      <input id="prefill" type="hidden" name="dates" value="2026-09-04" />'));
    const error = await page.evaluate(() => {
      try {
        document.getElementById("picker")!.removeChild(document.getElementById("prefill")!);
        return null;
      } catch (e) {
        return (e as Error).name;
      }
    });
    expect(error).toBe(null);
  });

  test("prefilled hidden inputs submit once, and not after the date is unpicked", async ({ page }) => {
    await mount(page, MULTIPLE.replace('multiple />', 'multiple />\n      <input type="hidden" name="dates" value="2026-09-04" />'));
    expect(await formData(page, "dates")).toEqual(["2026-09-04"]);
    await open(page);
    await day(page, "2026-09-04").click();
    expect(await formData(page, "dates")).toEqual([]);
  });

  test("a prefill wrapped in another element is picked up too", async ({ page }) => {
    await mount(page, MULTIPLE.replace('multiple />', 'multiple />\n      <div><input type="hidden" name="dates" value="2026-09-04" /></div>'));
    expect(await formData(page, "dates")).toEqual(["2026-09-04"]);
    await open(page);
    await day(page, "2026-09-04").click();
    expect(await formData(page, "dates")).toEqual([]);
  });

  test("a copy of a drawn picker, like a page cache snapshot, builds one calendar", async ({ page }) => {
    await mount(page, MULTIPLE.replace('multiple />', 'multiple />\n      <input type="hidden" name="dates" value="2026-09-04" />'));
    await page.evaluate(async () => {
      const form = document.getElementById("form")!;
      const copy = form.cloneNode(true) as HTMLElement;
      form.remove();
      document.body.append(copy);
      await new Promise((r) => setTimeout(r, 50));
    });
    await expect(page.locator(".calendar-months")).toHaveCount(1);
    expect(await formData(page, "dates")).toEqual(["2026-09-04"]);
  });

  const expectOwnPopovers = async (page: Page) => {
    const wired = await page.locator(".date-picker").evaluateAll((all) =>
      all.map((el) => {
        const button = el.querySelector(":scope > button")!;
        const popover = el.querySelector(".date-picker-popover")!;
        return [button.getAttribute("aria-expanded"), button.getAttribute("aria-controls") === popover.id, popover.getAttribute("data-sp-toggle") === `#${button.id}`];
      }),
    );
    expect(wired).toEqual(wired.map(() => ["false", true, true]));
  };

  for (const place of ["append", "prepend"] as const) {
    test(`a copied picker works next to the first one (${place})`, async ({ page }) => {
      await mount(page, SINGLE.replace('id="picker" ', "").replace('id="date" ', "").replace('id="trigger" ', ""));
      const pickers = page.locator(".date-picker");
      await expect(pickers.locator(".calendar-months")).toHaveCount(1);
      await page.evaluate((place) => {
        const form = document.getElementById("form")!;
        form[place](form.children[0].cloneNode(true));
      }, place);
      await expect(pickers.locator(".calendar-months")).toHaveCount(2);
      await expectOwnPopovers(page);
      for (const [i, date, text] of [[1, "2026-09-10", "September 10, 2026"], [0, "2026-09-21", "September 21, 2026"]] as const) {
        const picker = pickers.nth(i);
        await picker.locator(":scope > button").click();
        await expect(page.locator(".calendar:visible")).toHaveCount(1);
        await expect(picker.locator(":scope > button")).toHaveAttribute("aria-expanded", "true");
        await picker.locator(`[data-date="${date}"]`).click();
        await expect(page.locator(".calendar:visible")).toHaveCount(0);
        await expect(picker.locator(".date-picker-value")).toHaveText(text);
      }
      expect(await formData(page, "date")).toEqual(["2026-09-21", "2026-09-10"]);
      expect(new Set(await pickers.evaluateAll((all) => all.map((el) => el.querySelector("button")!.id))).size).toBe(2);
    });
  }

  test("a copy cleared before it is added works", async ({ page }) => {
    await mount(page, PRESET.replace('id="picker" ', "").replace('id="date" ', "").replace('id="trigger" ', ""));
    await page.evaluate(async () => {
      const form = document.getElementById("form")!;
      const copy = form.children[0].cloneNode(true) as HTMLElement;
      (window as any).sp.datePicker(copy).clear();
      form.append(copy);
      await new Promise((r) => setTimeout(r, 50));
    });
    await expectOwnPopovers(page);
    const copy = page.locator(".date-picker").nth(1);
    await copy.locator(":scope > button").click();
    await copy.locator('[data-date="2026-09-10"]').click();
    expect(await formData(page, "date")).toEqual(["2026-09-12", "2026-09-10"]);
  });

  test("a copied field for several dates is still required", async ({ page }) => {
    await mount(page, MULTIPLE.replace("multiple />", "multiple required />"));
    await open(page);
    await day(page, "2026-09-04").click();
    const required = await page.evaluate(async () => {
      const form = document.getElementById("form")!;
      const copy = form.children[0].cloneNode(true) as HTMLElement;
      copy.querySelectorAll("[id]").forEach((el) => el.removeAttribute("id"));
      form.append(copy);
      await new Promise((r) => setTimeout(r, 50));
      const input = copy.querySelector<HTMLInputElement>("input[type=date]")!;
      const picked = input.required;
      (window as any).sp.datePicker(copy).clear();
      return [picked, input.required];
    });
    expect(required).toEqual([false, true]);
  });

  test("a calendar on its own keeps several dates when copied or put back", async ({ page }) => {
    await mount(page, `<form id="form"><div class="calendar" data-sp-month="2026-09"><input type="date" name="dates" multiple required /></div></form>`);
    for (const date of ["2026-09-04", "2026-09-08"]) await page.click(`[data-date="${date}"]`);
    await page.evaluate(() => {
      const form = document.getElementById("form")!;
      form.append(form.children[0].cloneNode(true));
    });
    await expect(page.locator(".calendar-months")).toHaveCount(2);
    expect(await formData(page, "dates")).toEqual(["2026-09-04", "2026-09-08", "2026-09-04", "2026-09-08"]);
    await page.evaluate(() => (document.body.innerHTML = String(document.body.innerHTML)));
    await expect(page.locator(".calendar-months")).toHaveCount(2);
    expect(await formData(page, "dates")).toEqual(["2026-09-04", "2026-09-08", "2026-09-04", "2026-09-08"]);
    await page.locator(".calendar").nth(1).locator('[data-date="2026-09-08"]').click();
    expect(await formData(page, "dates")).toEqual(["2026-09-04", "2026-09-08", "2026-09-04"]);
  });

  test("a copied picker for several dates keeps its name and dates", async ({ page }) => {
    await mount(page, MULTIPLE);
    await open(page);
    await day(page, "2026-09-04").click();
    await page.evaluate(() => {
      const form = document.getElementById("form")!;
      const copy = form.children[0].cloneNode(true) as HTMLElement;
      copy.querySelectorAll("[id]").forEach((el) => el.removeAttribute("id"));
      copy.id = "copy";
      form.append(copy);
    });
    await page.keyboard.press("Escape");
    await expect(page.locator("#copy > button")).toHaveAttribute("aria-expanded", "false");
    await page.click("#copy > button");
    await page.click('#copy [data-date="2026-09-08"]');
    expect(await formData(page, "dates")).toEqual(["2026-09-04", "2026-09-04", "2026-09-08"]);
    await expect(page.locator("#copy .date-picker-value")).toHaveText("2 dates");
  });

  test("a page put back from its HTML shows the date the input holds", async ({ page }) => {
    for (const [html, text] of [[SINGLE, ""], [PRESET, "September 12, 2026"]]) {
      await mount(page, html);
      await open(page);
      await day(page, "2026-09-15").click();
      await expect(value(page)).toHaveText("September 15, 2026");
      await page.evaluate(() => (document.body.innerHTML = String(document.body.innerHTML)));
      await expect(value(page)).toHaveText(text);
      await expectOwnPopovers(page);
      await open(page);
      await day(page, "2026-09-16").click();
      expect(await formData(page, "date")).toEqual(["2026-09-16"]);
    }
  });

  test("an input removed with removeChild doesn't throw", async ({ page }) => {
    await mount(page, SINGLE);
    const error = await page.evaluate(() => {
      try {
        document.getElementById("picker")!.removeChild(document.getElementById("date")!);
        return null;
      } catch (e) {
        return (e as Error).name;
      }
    });
    expect(error).toBe(null);
  });
});

test("two months stay within a phone screen and scroll", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 540 });
  await page.goto("/styled.html");
  for (const top of ["20px", "250px", "480px"]) {
    await mount(page, `<div style="padding-top: ${top}">${RANGE}</div>`);
    await page.click("#trigger");
    const popover = page.locator(".date-picker-popover");
    await expect(popover).toHaveClass(/shown/);
    const box = (await popover.boundingBox())!;
    expect(box.y).toBeGreaterThanOrEqual(0);
    expect(box.y + box.height).toBeLessThanOrEqual(540);
    await page.locator(".calendar-day").last().click();
    await page.locator(".calendar-next").click();
    await expect(page.locator(".calendar-caption-label").first()).toHaveText("October 2026");
  }
});

test("a picker opened on a turned phone uses the room it has now", async ({ page }) => {
  await page.setViewportSize({ width: 844, height: 390 });
  await page.goto("/styled.html");
  await mount(page, `<div id="space"></div>${SINGLE.replace('id="trigger"', 'id="trigger" class="date-picker-trigger"')}`);
  const popover = page.locator(".date-picker-popover");
  await page.click("#trigger");
  await expect(popover).toHaveClass(/shown/);
  await page.keyboard.press("Escape");
  await expect(page.locator(":popover-open")).toHaveCount(0);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.evaluate(() => (document.querySelector<HTMLElement>("#space")!.style.height = "600px"));
  await page.click("#trigger");
  await expect(popover).toHaveClass(/shown/);
  expect(await popover.evaluate((el) => el.scrollHeight - el.clientHeight)).toBe(0);
  expect((await popover.boundingBox())!.y).toBeLessThan(600);
});

test.describe("calendars that follow each other", () => {
  const calendars = (inputs: string) => ["a", "b"].map((id) => `<div id="${id}" class="calendar" data-sp-month="2026-09">${inputs}</div>`).join("");
  const follow = (page: Page) =>
    page.evaluate(() => {
      const count = { changes: 0, native: 0 };
      Object.assign(window, { count });
      for (const [from, to] of [["a", "b"], ["b", "a"]]) {
        const other = (window as any).sp.calendar(document.getElementById(to));
        const el = document.getElementById(from)!;
        el.addEventListener("change", () => count.native++);
        el.addEventListener("sp-change", (e) => {
          count.changes++;
          const { value, values, ...range } = (e as CustomEvent).detail;
          other.select(value ?? values ?? range);
        });
      }
    });
  const pick = (page: Page, date: string) => page.click(`#a [data-date="${date}"]`);
  const picked = (page: Page) => page.evaluate(() => ["a", "b"].map((id) => (window as any).sp.calendar(document.getElementById(id)).value()));
  const count = (page: Page) => page.evaluate(() => (window as any).count);

  test("stop once they show the same date", async ({ page }) => {
    await mount(page, calendars('<input type="date">'));
    await follow(page);
    await pick(page, "2026-09-10");
    expect(await picked(page)).toEqual(["2026-09-10", "2026-09-10"]);
    expect(await count(page)).toEqual({ changes: 2, native: 2 });
    await page.evaluate(() => (window as any).sp.calendar(document.querySelector("#b")).clear());
    expect(await picked(page)).toEqual(["", ""]);
    expect(await count(page)).toEqual({ changes: 4, native: 4 });
  });

  test("stop once they show the same range", async ({ page }) => {
    await mount(page, calendars('<input type="date"><input type="date">'));
    await follow(page);
    await pick(page, "2026-09-10");
    await pick(page, "2026-09-12");
    const range = { from: "2026-09-10", to: "2026-09-12" };
    expect(await picked(page)).toEqual([range, range]);
    expect((await count(page)).changes).toBe(4);
  });

  test("stop once they show the same dates", async ({ page }) => {
    await mount(page, calendars('<input type="date" name="dates" multiple>'));
    await follow(page);
    await pick(page, "2026-09-12");
    await pick(page, "2026-09-10");
    const dates = ["2026-09-10", "2026-09-12"];
    expect(await picked(page)).toEqual([dates, dates]);
    expect(await count(page)).toEqual({ changes: 4, native: 4 });
  });
});

test("picking the date of a required field again closes the picker", async ({ page }) => {
  await mount(page, PRESET.replace('type="date"', 'type="date" required'));
  await page.click("#trigger");
  await expect(page.locator(".date-picker-popover")).toHaveClass(/shown/);
  await page.click('[data-date="2026-09-12"]');
  await expect(page.locator(".date-picker-popover")).not.toHaveClass(/shown/);
  await expect(page.locator("#date")).toHaveValue("2026-09-12");
});
