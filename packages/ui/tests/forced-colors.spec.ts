import { test, expect, mount, type Page } from "./fixtures";

// Contrast themes on Windows replace the page's colors, so a state drawn only
// with a background disappears.

test.skip(({ browserName }) => browserName !== "chromium", "Safari has no contrast themes");

const look = async (page: Page) =>
  (await page.locator("#control").screenshot({ animations: "disabled" })).toString("base64");

// The share of pixels that clearly changed, so a stray edge pixel doesn't count.
const changed = (page: Page, before: string, after: string) =>
  page.evaluate(
    async (shots) => {
      const [a, b] = await Promise.all(
        shots.map(async (shot) => {
          const image = new Image();
          image.src = `data:image/png;base64,${shot}`;
          await image.decode();
          const context = new OffscreenCanvas(image.width, image.height).getContext("2d")!;
          context.drawImage(image, 0, 0);
          return context.getImageData(0, 0, image.width, image.height).data;
        }),
      );
      let count = 0;
      for (let i = 0; i < a.length; i += 4) {
        if ([0, 1, 2].some((channel) => Math.abs(a[i + channel] - b[i + channel]) > 64)) count++;
      }
      return count / (a.length / 4);
    },
    [before, after],
  );

const set = (page: Page, props: Record<string, unknown>) =>
  page.locator("#control").evaluate((el, values) => Object.assign(el, values), props);

for (const scheme of ["light", "dark"] as const) {
  test.describe(`on a ${scheme} contrast theme`, () => {
    test.beforeEach(async ({ page }) => {
      await page.emulateMedia({ forcedColors: "active", colorScheme: scheme });
      await page.goto("/styled.html");
      await page.evaluate((dark) => document.documentElement.classList.toggle("dark", dark), scheme === "dark");
    });

    for (const [name, markup, from, to] of [
      ["a checked switch", `<input id="control" type="checkbox" role="switch" class="switch" />`, {}, { checked: true }],
      ["a checked checkbox", `<input id="control" type="checkbox" class="checkbox" />`, {}, { checked: true }],
      ["a partly checked checkbox", `<input id="control" type="checkbox" class="checkbox" />`, {}, { indeterminate: true }],
      ["a selected radio", `<input id="control" type="radio" class="radio" />`, {}, { checked: true }],
      ["a fuller progress bar", `<progress id="control" class="progress" max="100"></progress>`, { value: 10 }, { value: 90 }],
    ] as const) {
      test(`${name} stands out`, async ({ page }) => {
        await mount(page, markup);
        await set(page, from);
        const before = await look(page);
        await set(page, to);
        await expect.poll(async () => changed(page, before, await look(page))).toBeGreaterThan(0.1);
      });
    }

    test("a focused code block stands out", async ({ page }) => {
      await mount(page, `<div id="control" class="code-block w-60"><pre class="code-block-content" tabindex="0"><code>npm i</code></pre></div>`);
      const before = await look(page);
      await page.keyboard.press("Tab");
      await expect(page.locator("pre")).toBeFocused();
      expect(await changed(page, before, await look(page))).toBeGreaterThan(0.03);
    });

    for (const muted of ["", "code-block-muted"]) test(`a highlighted line of ${muted || "code"} stands out`, async ({ page }) => {
      const line = (cls = "") => `<div class="code-block ${muted} w-60"><pre class="code-block-content"><code><span id="control" class="code-block-line ${cls}">npm i</span></code></pre></div>`;
      await mount(page, line());
      const before = await look(page);
      await mount(page, line("code-block-line-highlighted"));
      expect(await changed(page, before, await look(page))).toBeGreaterThan(0.1);
    });

    for (const [name, markup] of [
      ["slider", `<input id="control" type="range" class="slider" value="50" />`],
      ["slider range", `<div id="control" class="slider-range"><input type="range" class="slider" value="0" /><input type="range" class="slider" value="50" /></div>`],
    ]) {
      test(`a ${name} fills its track up to the thumb`, async ({ page }) => {
        await mount(page, markup);
        const box = (await page.locator("#control").boundingBox())!;
        const at = async (part: number) => {
          const clip = { x: Math.round(box.x + box.width * part), y: box.y, width: 20, height: box.height };
          return (await page.screenshot({ clip })).toString("base64");
        };
        expect(await changed(page, await at(0.25), await at(0.75))).toBeGreaterThan(0.1);
      });
    }
  });
}
