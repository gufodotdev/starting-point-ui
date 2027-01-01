import { readdirSync, readFileSync } from "fs";
import { expect, mount, test, type Page } from "./fixtures";

type Case = [
  name: string,
  html: string,
  selector: string,
  pseudo: string,
  property: string,
  ltr: string,
  rtl: string,
  width?: number,
];

const panel = (classes: string) => `<dialog open class="${classes}"><div class="${classes.split(" ")[0]}-panel" style="width: 200px"></div></dialog>`;

const CASES: Case[] = [
  ["select", `<select class="select"></select>`, ".select", "", "background-position-x", "calc(100% - 10px)", "calc(0% + 10px)"],
  ["date picker", `<button class="date-picker-trigger">Pick</button>`, ".date-picker-trigger", "", "background-position-x", "calc(100% - 10px)", "calc(0% + 10px)"],
  ["switch", `<input type="checkbox" class="switch" checked />`, ".switch", "::before", "translate", "calc(100% - 2px)", "calc(-100% + 2px)"],
  ["slider range", `<div class="slider-range"></div>`, ".slider-range", "::before", "background-image", "linear-gradient(90deg", "linear-gradient(-90deg"],
  ["scroll fade x", `<div class="scroll-fade-x">Text</div>`, ".scroll-fade-x", "", "mask-image", "linear-gradient(90deg", "linear-gradient(-90deg"],
  ["scroll fade start", `<div class="scroll-fade-s">Text</div>`, ".scroll-fade-s", "", "mask-image", "linear-gradient(90deg", "linear-gradient(-90deg"],
  ["scroll fade end", `<div class="scroll-fade-e">Text</div>`, ".scroll-fade-e", "", "mask-image", "linear-gradient(90deg", "linear-gradient(-90deg"],
  ["message scroller button", `<button class="message-scroller-button">Down</button>`, ".message-scroller-button", "", "translate", "-50% 100%", "50% 100%"],
  ["shimmer", `<p class="shimmer">Text</p>`, ".shimmer", "", "background-position-x", "100%", "0%"],
  ["reversed shimmer", `<p class="shimmer shimmer-reverse">Text</p>`, ".shimmer", "", "background-position-x", "0%", "100%"],
  ["left sidebar", `<div class="sidebar-container"><aside class="sidebar sidebar-left"></aside></div>`, ".sidebar-container", "::before", "order", "0", "19998"],
  ["right sidebar", `<div class="sidebar-container"><aside class="sidebar sidebar-right"></aside></div>`, ".sidebar-container", "::after", "order", "0", "-19998"],
  ["start sheet opening", panel("sheet sheet-start show"), ".sheet-panel", "", "transform", "matrix(1, 0, 0, 1, -20, 0)", "matrix(1, 0, 0, 1, 20, 0)"],
  ["end sheet opening", panel("sheet sheet-end show"), ".sheet-panel", "", "transform", "matrix(1, 0, 0, 1, 20, 0)", "matrix(1, 0, 0, 1, -20, 0)"],
  ["start drawer opening", panel("drawer drawer-start show"), ".drawer-panel", "", "transform", "matrix(1, 0, 0, 1, -216, 0)", "matrix(1, 0, 0, 1, 216, 0)"],
  ["end drawer opening", panel("drawer drawer-end show"), ".drawer-panel", "", "transform", "matrix(1, 0, 0, 1, 216, 0)", "matrix(1, 0, 0, 1, -216, 0)"],
  ["start sidebar opening on a phone", `<aside class="sidebar sidebar-start show" style="display: block; width: 200px"></aside>`, ".sidebar", "", "transform", "matrix(1, 0, 0, 1, -20, 0)", "matrix(1, 0, 0, 1, 20, 0)", 500],
  ["end sidebar opening on a phone", `<aside class="sidebar sidebar-end show" style="display: block; width: 200px"></aside>`, ".sidebar", "", "transform", "matrix(1, 0, 0, 1, 20, 0)", "matrix(1, 0, 0, 1, -20, 0)", 500],
  ["navbar opening on a phone", `<nav class="navbar"><div class="navbar-collapse show" style="width: 200px"></div></nav>`, ".navbar-collapse", "", "transform", "matrix(1, 0, 0, 1, 20, 0)", "matrix(1, 0, 0, 1, -20, 0)", 500],
  ["calendar arrow", `<button class="calendar-next"><svg></svg></button>`, "svg", "", "rotate", "0deg", "180deg"],
  ["trace chevron", `<button class="trace-line"><span class="trace-icon trace-chevron"></span></button>`, ".trace-chevron", "", "rotate", "0deg", "180deg"],
  ["typeset code", `<div class="typeset"><pre>npm test</pre></div>`, "pre", "", "direction", "ltr", "ltr"],
  ["sidebar submenu", `<ul class="sidebar-menu-sub"></ul>`, ".sidebar-menu-sub", "", "translate", "1px", "-1px"],
];

const value = (page: Page, [, , selector, pseudo, property]: Case) =>
  page.locator(selector).evaluate(
    (el, { pseudo, property }) => {
      for (const animation of el.getAnimations()) {
        animation.pause();
        if (animation.timeline === document.timeline) animation.currentTime = 0;
      }
      const value = getComputedStyle(el, pseudo).getPropertyValue(property);
      return value.startsWith("linear-gradient") ? value.split(",")[0] : value;
    },
    { pseudo, property },
  );

const load = async (page: Page, path: string, width: number, lang: string, dir: string) => {
  await page.setViewportSize({ width, height: 720 });
  await page.goto(path);
  await page.locator("html").evaluate((el, { lang, dir }) => Object.assign(el, { lang, dir }), { lang, dir });
};

for (const path of ["/styled.html", "/lowered.html"]) {
  test.describe(path, () => {
    for (const item of CASES) {
      const [name, html, , , , ltr, rtl, width = 1280] = item;

      test(`${name}: follows dir without a language`, async ({ page }) => {
        await load(page, path, width, "", "");
        await mount(page, html);
        expect(await value(page, item)).toBe(ltr);
        await mount(page, `<div dir="rtl">${html}</div>`);
        expect(await value(page, item)).toBe(rtl);
      });

      test(`${name}: follows the nearest dir`, async ({ page }) => {
        await load(page, path, width, "ar", "rtl");
        await mount(page, html);
        expect(await value(page, item)).toBe(rtl);
        await mount(page, `<div dir="ltr">${html}</div>`);
        expect(await value(page, item)).toBe(ltr);
      });
    }
  });
}

test("dir=auto follows the text", async ({ page }) => {
  await page.goto("/styled.html");
  const direction = () => page.locator("#auto").evaluate((el) => getComputedStyle(el).getPropertyValue("--sp-dir"));
  await mount(page, `<p id="auto" dir="auto">مرحبا</p>`);
  expect(await direction()).toBe("-1");
  await mount(page, `<div dir="rtl"><p id="auto" dir="auto">Hello</p></div>`);
  expect(await direction()).toBe("1");
});

test("code reads from left to right on every page", async ({ page }) => {
  await page.goto("/styled.html");
  await mount(page, `<div dir="rtl"><div class="code-block"><pre class="code-block-content"><code>npm i</code></pre></div></div>`);
  await expect(page.locator(".code-block-content")).toHaveCSS("direction", "ltr");
  await expect(page.locator(".code-block-content")).toHaveCSS("text-align", "start");
  expect(await page.locator("code").evaluate((el) => getComputedStyle(el).getPropertyValue("--sp-dir"))).toBe("1");
});

test("styles read the direction from --sp-dir", () => {
  const folder = new URL("../src/css/", import.meta.url);
  const lines = readdirSync(folder).flatMap((file) => readFileSync(new URL(file, folder), "utf8").split("\n"));
  const avoid = /:dir\(\w|\b(rtl|ltr):[\w[-]|slide-(in-from|out-to)-(start|end)/;
  expect(lines.filter((line) => avoid.test(line) && !line.includes('[dir="auto"]'))).toEqual([]);
});
