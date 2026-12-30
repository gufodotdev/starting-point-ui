import { test, expect, type Page } from "./fixtures";

// The page is painted before the script runs, so what the script sets up has to
// take its space from the markup and the styles alone.

async function paint(page: Page, body: string) {
  await page.route("/page.html", async (route) => {
    const response = await route.fetch({ url: route.request().url().replace("page.html", "styled.html") });
    await route.fulfill({ contentType: "text/html", body: (await response.text()).replace(/<script.*/, "") + body });
  });
  await page.goto("/page.html");
}

const start = async (page: Page) => {
  await page.addScriptTag({ type: "module", url: "/index.js" });
  await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
};

const boxes = (page: Page, selector: string) =>
  page.locator(selector).evaluateAll((all) => all.map((el) => el.getBoundingClientRect()).map(({ width, height }) => ({ width, height })));

const CALENDAR = (attrs = "", cls = "") =>
  `<div class="calendar ${cls} rounded-md border" data-sp-month="2026-09" ${attrs}><input type="date" name="date" /></div>`;

for (const [name, html] of [
  ["default", CALENDAR()],
  ["no padding", CALENDAR("", "p-0")],
  ["larger cells", CALENDAR("", "[--calendar-cell-size:--spacing(12)]")],
]) {
  test(`a calendar holds the space of its month: ${name}`, async ({ page }) => {
    await paint(page, html);
    const [before] = await boxes(page, ".calendar");
    await start(page);
    await expect(page.locator(".calendar-day").first()).toBeVisible();
    const [after] = await boxes(page, ".calendar");
    expect(Math.abs(after.height - before.height)).toBeLessThan(1);
    expect(Math.abs(after.width - before.width)).toBeLessThan(1);
  });
}

const panels = (attrs: string[], group = "h-60 w-96", content = "") =>
  `<div class="resizable ${group}">${attrs
    .map((a) => `<div class="resizable-panel" ${a}><div class="p-6">Panel ${content}</div></div>`)
    .join('<div class="resizable-handle"></div>')}</div>`;

for (const [name, html] of [
  ["all sized", panels(['data-sp-size="25"', 'data-sp-size="75"'])],
  ["no sizes", panels(["", "", ""])],
  ["one sized", panels(['data-sp-size="30"', ""])],
  ["one sized, two sharing the rest", panels(["", 'data-sp-size="50%"', ""])],
  ["pixels", panels(['data-sp-size="120px"', ""])],
  ["pixels with a minimum height", panels(['data-sp-size="80px"', ""], "resizable-vertical min-h-96 w-96", '<div class="h-60"></div>')],
  ["vertical", panels(['data-sp-size="25"', 'data-sp-size="75"'], "resizable-vertical h-96 w-96")],
  ["vertical with a minimum height", panels(['data-sp-size="25"', 'data-sp-size="75"'], "resizable-vertical min-h-96 w-96")],
  ["wide content", panels(['data-sp-size="25"', 'data-sp-size="75"'], "h-60 w-96", '<div class="w-96"></div>')],
]) {
  test(`resizable panels start at their size: ${name}`, async ({ page }) => {
    await paint(page, html);
    test.skip(!(await page.evaluate(() => CSS.supports("flex-grow: attr(data-sp-size type(<number>), 0)"))), "attr() in any property");
    const before = await boxes(page, ".resizable-panel");
    await start(page);
    await expect(page.locator(".resizable-handle").first()).toHaveRole("separator");
    const after = await boxes(page, ".resizable-panel");
    before.forEach((box, i) => {
      expect(Math.abs(after[i].width - box.width)).toBeLessThan(2);
      expect(Math.abs(after[i].height - box.height)).toBeLessThan(2);
    });
  });
}

for (const handle of ["", '<div class="resizable-handle"></div>']) {
  test(`a resizable panel on its own fills the group${handle && ", also beside a handle"}`, async ({ page }) => {
    for (const [group, size] of [["h-60 w-96", 'data-sp-size="30%"'], ["h-60 w-96", 'data-sp-size="30"'], ["resizable-vertical w-96", ""]]) {
      await paint(page, `<div class="resizable ${group}"><div class="resizable-panel" ${size}><div class="h-60">Panel</div></div>${handle}</div>`);
      for (const step of ["before", "after"]) {
        if (step === "after") await start(page);
        const [box] = await boxes(page, ".resizable-panel");
        expect(box.width).toBeGreaterThan(380);
        expect(box.height).toBeGreaterThan(230);
      }
    }
  });
}

test("a questionnaire starts with its first question", async ({ page }) => {
  const item = (name: string, classes = "") => `
    <fieldset class="questionnaire-item ${classes}" data-sp-required>
      <legend class="questionnaire-title">Question ${name}</legend>
      <div class="questionnaire-choices">
        ${["a", "b"].map((value) => `<label class="questionnaire-choice"><input type="radio" class="radio" name="${name}" value="${value}" /> Choice<span class="questionnaire-choice-shortcut">A</span></label>`).join("")}
      </div>
      <p class="questionnaire-error">Choose an answer</p>
    </fieldset>`;
  await paint(
    page,
    `<form class="questionnaire" data-sp-shortcuts="letters">
      <p class="questionnaire-progress">Question <span class="questionnaire-current">1</span> of <span class="questionnaire-total">2</span></p>
      ${item("one", "active")}${item("two")}
      <div class="questionnaire-actions">
        <button type="button" class="btn questionnaire-previous" hidden>Previous</button>
        <button type="button" class="btn questionnaire-next">Next</button>
        <button type="submit" class="btn questionnaire-submit" hidden>Send</button>
      </div>
    </form>`,
  );
  const parts = ".questionnaire, .questionnaire-item, .questionnaire-choice, .btn";
  await expect(page.locator(".questionnaire-item").first()).toBeVisible();
  await expect(page.locator(".questionnaire-item").last()).toBeHidden();
  const before = await boxes(page, parts);
  await start(page);
  await expect(page.locator(".questionnaire-item").first()).toHaveAttribute("aria-labelledby");
  expect(await boxes(page, parts)).toEqual(before);
});
