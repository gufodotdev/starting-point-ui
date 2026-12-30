import { test, expect, mount, type Page } from "./fixtures";

test.beforeEach(async ({ page }) => {
  await page.goto("/index.html");
  // Never the real clipboard, which is the one of whoever runs the tests.
  await page.evaluate(() => {
    const copied: string[] = [];
    Object.assign(window, { copied });
    Object.defineProperty(navigator, "clipboard", {
      configurable: true,
      value: {
        writeText: async (text: string) => {
          if ((window as any).refuse) throw new Error("Not allowed");
          copied.push(text);
        },
      },
    });
  });
});

const block = (content: string, attrs = "") => `
  <div id="block" class="code-block" ${attrs}>
    <button id="copy" type="button" class="code-block-copy" aria-label="Copy"><svg></svg><svg></svg></button>
    <pre class="code-block-content"><code>${content}</code></pre>
  </div>`;

const copied = (page: Page) => page.evaluate(() => (window as any).copied);

test("copies the code without the newline at its end", async ({ page }) => {
  await mount(page, block("$ npm test\n\n  ok\n"));
  await page.click("#copy");
  expect(await copied(page)).toEqual(["$ npm test\n\n  ok"]);
});

test("copies lines with the empty ones and without markup", async ({ page }) => {
  const line = (text: string) => `<span class="code-block-line">${text}</span>`;
  await mount(page, block([line("<b>if</b> (a) {"), line("\n"), line("  b()\n"), line("}")].join("\n")));
  await page.click("#copy");
  expect(await copied(page)).toEqual(["if (a) {\n\n  b()\n}"]);
});

test("copies data-sp-value instead, as it is at that moment", async ({ page }) => {
  await mount(page, block("$ npm i", 'data-sp-value="npm i"'));
  await page.click("#copy");
  await page.evaluate(() => document.querySelector("#block")!.setAttribute("data-sp-value", "npm i ai"));
  await page.click("#copy");
  expect(await copied(page)).toEqual(["npm i", "npm i ai"]);
});

test("copies the code that is showing", async ({ page }) => {
  await mount(
    page,
    `<div id="block" class="code-block"><button id="copy" class="code-block-copy">Copy</button>
      <pre class="code-block-content" style="display: none">one</pre><pre class="code-block-content">two</pre></div>`,
  );
  await page.click("#copy");
  expect(await copied(page)).toEqual(["two"]);
});

test("leaves the clipboard alone when there is nothing to copy", async ({ page }) => {
  await mount(page, block(""));
  await page.click("#copy");
  expect(await copied(page)).toEqual([]);
  await expect(page.locator("#copy")).not.toHaveClass(/copied/);
});

test("marks the button, announces it and goes back", async ({ page }) => {
  await page.clock.install();
  await mount(page, block("a", 'data-sp-copied-label="Kopiert"'));
  await page.evaluate(() => {
    const log: unknown[] = [];
    Object.assign(window, { log });
    document.addEventListener("sp-copy", (e) => log.push((e as CustomEvent).detail));
  });
  await page.click("#copy");
  await expect(page.locator("#copy")).toHaveClass("code-block-copy copied");
  expect(await page.evaluate(() => (window as any).log)).toEqual([{ value: "a" }]);
  await page.clock.runFor(300);
  await expect(page.getByRole("status")).toHaveText("Kopiert");
  await page.clock.runFor(1500);
  await page.click("#copy");
  await page.clock.runFor(1500);
  await expect(page.locator("#copy")).toHaveClass("code-block-copy copied");
  await expect(page.getByRole("status")).toHaveCount(1);
  await page.clock.runFor(600);
  await expect(page.locator("#copy")).toHaveClass("code-block-copy");
  await expect(page.getByRole("status")).toHaveCount(0);
});

test("says nothing when the browser refuses", async ({ page }) => {
  await mount(page, block("a"));
  await page.evaluate(() => Object.assign(window, { refuse: true }));
  await page.click("#copy");
  await page.evaluate(() => new Promise((r) => setTimeout(r, 50)));
  await expect(page.locator("#copy")).toHaveClass("code-block-copy");
  await expect(page.getByRole("status")).toHaveCount(0);
});

test("leaves nothing behind when it is removed right after a copy", async ({ page }) => {
  await mount(page, block("a"));
  const html = await page.evaluate(async () => {
    const el = document.querySelector<HTMLElement>("#block")!;
    await (window as any).sp.codeBlock(el).copy();
    el.remove();
    await new Promise((r) => setTimeout(r, 50));
    return el.outerHTML;
  });
  expect(html).not.toContain("copied");
  expect(html).not.toContain("status");
});

test("shows the check while it is copied and keeps a text label", async ({ page }) => {
  await page.goto("/styled.html");
  await mount(page, `<button class="code-block-copy"><svg id="copy-icon"></svg><svg id="check"></svg><span>Copy</span></button><button class="code-block-copy copied"><svg id="only"></svg><span>Copied</span></button>`);
  const button = page.locator("button").first();
  await expect(page.locator("#copy-icon")).toBeVisible();
  await expect(page.locator("#check")).toBeHidden();
  await button.evaluate((el) => el.classList.add("copied"));
  await expect(page.locator("#copy-icon")).toBeHidden();
  await expect(page.locator("#check")).toBeVisible();
  await expect(button).toHaveText("Copy");
  await expect(page.locator("#only")).toBeVisible();
});

for (const [name, html] of [
  ["colors without line elements", `<b>let</b> <i>a</i> = <b>1</b>;\n<b>let</b> <i>b</i> = <b>2</b>;`],
  ["one element per line", `<span class="code-block-line"><b>let</b> a = 1;</span>\n<span class="code-block-line"><b>let</b> b = 2;</span>`],
  ["Shiki line elements", `<span class="line"><b>let</b> a = 1;</span>\n<span class="line"><b>let</b> b = 2;</span>`],
]) {
  for (const wrap of ["", "code-block-wrap"]) {
    test(`two lines of code take two lines with ${name}${wrap && ", wrapped"}`, async ({ page }) => {
      await page.goto("/styled.html");
      await mount(page, `<div class="code-block ${wrap}"><pre class="code-block-content"><code>${html}</code></pre></div>`);
      const lines = await page.locator("code").evaluate((el) => el.getBoundingClientRect().height / parseFloat(getComputedStyle(el).lineHeight));
      expect(Math.round(lines * 10) / 10).toBe(2);
    });
  }
}

test("floating buttons sit at the end of the code in a right-to-left page", async ({ page }) => {
  await page.goto("/styled.html");
  for (const look of ["", "code-block-sm", "code-block-inset", "code-block-inset code-block-sm"]) {
    await mount(page, `<div dir="rtl"><div class="code-block ${look}"><div class="code-block-actions opacity-100"><button class="code-block-copy btn btn-ghost btn-icon"></button></div><pre class="code-block-content"><code>const a = 1</code></pre></div></div>`);
    const gap = await page.locator(".code-block").evaluate((el) => {
      return el.getBoundingClientRect().right - el.querySelector("button")!.getBoundingClientRect().right;
    });
    expect(gap, look).toBeGreaterThan(0);
    expect(gap, look).toBeLessThan(20);
  }
});

test("is as readable on any surface as on the page, with floating buttons on its own background", async ({ page }) => {
  await page.goto("/styled.html");
  for (const theme of ["", "dark"]) {
    for (const look of ["", "code-block-muted", "code-block-destructive", "code-block-muted code-block-destructive"]) {
      const html = `<div class="code-block ${look}"><div class="code-block-actions opacity-100"><button class="btn btn-ghost btn-icon"></button></div><pre class="code-block-content"><code>a</code></pre></div>`;
      await mount(page, `<div class="${theme}"><div class="bg-primary p-4">${html}</div></div>`);
      const colors = await page.evaluate(() => {
        const paint = (el: Element) => {
          const { backgroundColor, backgroundImage } = getComputedStyle(el);
          return `${backgroundColor} ${backgroundImage}`;
        };
        const canvas = document.createElement("canvas").getContext("2d", { willReadFrequently: true })!;
        canvas.fillStyle = getComputedStyle(document.querySelector(".code-block")!).backgroundColor;
        canvas.fillRect(0, 0, 1, 1);
        return {
          block: paint(document.querySelector(".code-block")!),
          actions: paint(document.querySelector(".code-block-actions")!),
          alpha: canvas.getImageData(0, 0, 1, 1).data[3],
        };
      });
      expect(colors.alpha, `${theme} ${look}`).toBe(255);
      expect(colors.actions).toBe(colors.block);
    }
  }
});

test("copies a diff without the removed lines", async ({ page }) => {
  await mount(page, block(`<span class="code-block-line">a</span>\n<span class="code-block-line code-block-line-removed">b</span>\n<span class="code-block-line code-block-line-added">c</span>`));
  await page.click("#copy");
  await expect.poll(() => copied(page)).toEqual(["a\nc"]);
});

test("copies nothing from a diff with only removed lines", async ({ page }) => {
  await mount(page, block(`<span class="code-block-line code-block-line-removed">a</span>`));
  await page.click("#copy");
  expect(await copied(page)).toEqual([]);
});
