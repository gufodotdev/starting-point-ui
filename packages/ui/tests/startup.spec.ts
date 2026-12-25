import { test, expect, type Page } from "@playwright/test";

// One element the library can't start must not take the rest of the page down,
// and any valid id has to work as a data-sp-toggle target.

function trackErrors(page: Page) {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  return errors;
}

test("an element that fails to start is reported and the rest of the page still starts", async ({ page }) => {
  const errors = trackErrors(page);
  await page.route("/page.html", (route) =>
    route.fulfill({
      contentType: "text/html",
      body: `<!doctype html>
        <div class="dropdown" data-sp-item="[">Broken</div>
        <button id="trigger">Open</button>
        <div id="menu" class="dropdown" data-sp-toggle="#trigger"><button class="dropdown-item">One</button></div>
        <script type="module" src="/index.js"></script>`,
    }),
  );
  await page.goto("/page.html");
  await page.locator("#trigger").click();
  await expect(page.locator("#menu")).toHaveClass(/shown/);
  expect(errors).toHaveLength(1);
  expect(errors[0]).toContain("not a valid selector");

  // First on the page, so the closing menu doesn't move it before the press ends.
  await page.evaluate(() => {
    document.body.insertAdjacentHTML(
      "afterbegin",
      `<button id="late">Open</button><div id="late-menu" class="dropdown" data-sp-toggle="#late"></div>`,
    );
  });
  await page.locator("#late").click();
  await expect(page.locator("#late-menu")).toHaveClass(/shown/);
});

for (const id of ["9f2c", ":r1:", "a.b"]) {
  test(`a trigger can have the id ${id}`, async ({ page }) => {
    const errors = trackErrors(page);
    await page.goto("/index.html");
    await page.evaluate((id) => {
      document.body.innerHTML = `
        <button id="${id}">Open</button>
        <div id="menu" class="dropdown" data-sp-toggle="#${id}"></div>`;
    }, id);
    await page.locator("button").click();
    await expect(page.locator("#menu")).toHaveClass(/shown/);
    expect(errors).toEqual([]);
  });
}

test("such an id can be missing from the page", async ({ page }) => {
  const errors = trackErrors(page);
  await page.goto("/index.html");
  await page.evaluate(() => {
    document.body.innerHTML = `
      <dialog id="dialog" class="dialog" data-sp-toggle="#9f2c"></dialog>
      <div class="tab-list">
        <button id="t1" class="tab active" data-sp-toggle="#1a">One</button>
        <button id="t2" class="tab" data-sp-toggle="#2a">Two</button>
      </div>
      <div id="1a" class="tab-content active"></div>`;
  });
  await page.locator("#t2").click();
  await expect(page.locator("#t2")).toHaveClass(/active/);
  await expect(page.locator('[id="1a"]')).not.toHaveClass(/active/);
  await page.evaluate(() => (window as any).sp.dialog(document.querySelector("#dialog")).show());
  await expect(page.locator("#dialog")).toHaveClass(/shown/);
  expect(errors).toEqual([]);
});

test("a trigger can be found with a selector that starts with an id", async ({ page }) => {
  await page.goto("/index.html");
  await page.evaluate(() => {
    document.body.innerHTML = `
      <div id="wrap"><button>Open</button></div>
      <div id="menu" class="dropdown" data-sp-toggle="#wrap > button"></div>`;
  });
  await page.locator("#wrap > button").click();
  await expect(page.locator("#menu")).toHaveClass(/shown/);
});

test("tabs and accordions accept ids that are not valid selectors", async ({ page }) => {
  const errors = trackErrors(page);
  await page.goto("/index.html");
  await page.evaluate(() => {
    document.body.innerHTML = `
      <div class="tab-list">
        <button id="t1" class="tab active" data-sp-toggle="#1a">One</button>
        <button id="t2" class="tab" data-sp-toggle="#2a">Two</button>
      </div>
      <div id="1a" class="tab-content active"></div>
      <div id="2a" class="tab-content"></div>
      <div class="accordion">
        <button id="3a">Open</button>
        <div id="panel" class="accordion-panel" data-sp-toggle="#3a"></div>
      </div>`;
  });
  await page.locator("#t2").click();
  await expect(page.locator('[id="2a"]')).toHaveClass(/active/);
  await expect(page.locator("#panel")).toHaveAttribute("aria-labelledby", "3a");
  expect(errors).toEqual([]);
});

test("a page saved with its made-up ids gets no id twice", async ({ page }) => {
  const saved = Array.from({ length: 4 }, (_, i) => `<p id="sp-${i + 1}"></p>`).join("");
  await page.route("/page.html", (route) =>
    route.fulfill({
      contentType: "text/html",
      body: `<!doctype html>
        <button id="one">One</button><div class="popover" data-sp-toggle="#one">First</div>
        <button id="two">Two</button><div class="popover" data-sp-toggle="#two">Second</div>
        ${saved}
        <script type="module" src="/index.js"></script>`,
    }),
  );
  await page.goto("/page.html");
  await page.locator("#two").click();
  await expect(page.locator(".popover:popover-open")).toHaveText("Second");
  const ids = await page.locator("[id]").evaluateAll((all) => all.map((el) => el.id));
  expect(ids).toHaveLength(8);
  expect(new Set(ids).size).toBe(8);
});
