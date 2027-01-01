import { readdirSync, readFileSync } from "fs";
import { expect, mount, test, type Page } from "./fixtures";

const css = (file: string) => readFileSync(new URL(`../src/css/${file}`, import.meta.url), "utf8");

const BLOCKS = `
  <h2>Title</h2><p>Text with <a href="#">a link</a> and <code>code</code></p><h3>Section</h3>
  <ul><li>One</li><li>Two<ul><li>Three</li></ul></li><li><input type="checkbox" disabled /> Task</li></ul>
  <pre><code>npm test</code></pre><blockquote><p>Quote</p></blockquote>
  <table><thead><tr><th>Name</th></tr></thead><tbody><tr><td>One</td></tr><tr><td>Two</td></tr></tbody></table>
  <hr /><h4>Notes</h4><div class="code-block"><pre class="code-block-content"><code>npm test</code></pre></div><p>End</p>`;

// Every style of every element, without the ones that only follow the page's size.
const styles = (page: Page, selector: string) =>
  page.locator(selector).evaluateAll((elements) =>
    elements.map((el) => {
      const style = getComputedStyle(el);
      const kept = [...style].filter((name) => !/size|width|height|origin|^inset|^(top|right|bottom|left)$|^--/.test(name) || name === "font-size" || name === "line-height");
      return `${el.tagName} ${kept.map((name) => `${name}:${style.getPropertyValue(name)}`).join(";")}`;
    }),
  );

test.beforeEach(async ({ page }) => {
  await page.goto("/styled.html");
});

test("every component is on the list that keeps its own look", () => {
  const source = css("typeset.css");
  const list = [...source.slice(source.indexOf(".not-typeset")).matchAll(/^\s+\.([a-z-]+),?$/gm)].map(([, name]) => name);
  // Effects and containers for the text itself.
  const text = /^(scroll-fade|scrollbar|shimmer|table-container|typeset)/;
  const missing = readdirSync(new URL("../src/css", import.meta.url))
    .flatMap((file) => [...css(file).matchAll(/^@utility ([a-z-]+?)(?:-\*)? \{/gm)].map(([, name]) => name))
    .filter((name) => !text.test(name) && !list.some((root) => name === root || name.startsWith(`${root}-`)));
  expect(list.length).toBeGreaterThan(50);
  expect(missing).toEqual([]);
});

for (const [name, html] of [
  ["button link", `<a class="btn" href="#">Upload</a>`],
  ["card", `<div class="card"><div class="card-header"><h3 class="card-title">Title</h3><p class="card-description">Text</p></div><div class="card-content"><p>Text</p><ul><li>One</li></ul><img alt="" /></div></div>`],
  ["code block", `<div class="code-block"><pre class="code-block-content"><code>npm test</code></pre></div>`],
  ["table", `<div class="table-container"><table class="table"><thead class="table-header"><tr class="table-row"><th class="table-head">Name</th></tr></thead><tbody class="table-body"><tr class="table-row"><td class="table-cell">One</td></tr></tbody></table></div>`],
  ["key", `<kbd class="kbd">K</kbd>`],
  ["opted out block", `<div class="not-typeset"><h2>Title</h2><p>Text <a href="#">link</a></p><ol><li>One</li></ol></div>`],
]) {
  test(`${name} looks the same as outside a typeset`, async ({ page }) => {
    await mount(page, `<div class="leading-[1.75] wrap-break-word"><div id="box">${html}</div></div>`);
    const before = await styles(page, "#box *");
    await mount(page, `<div class="typeset"><div id="box">${html}</div></div>`);
    expect(await styles(page, "#box *")).toEqual(before);
  });
}

test("a component in the text gets the space of a paragraph above it", async ({ page }) => {
  await mount(
    page,
    `<div class="typeset"><p>Text</p><div class="code-block" id="block"></div><div class="not-typeset" id="opted"></div><h3>Title</h3><div class="card" id="titled"></div><dialog open id="dialog"></dialog></div>`,
  );
  // In proportion to its own text, which is text-sm.
  await expect(page.locator("#block")).toHaveCSS("margin-top", "17.5px");
  await expect(page.locator("#opted")).toHaveCSS("margin-top", "20px");
  await expect(page.locator("#titled")).toHaveCSS("margin-top", "14px");
  await expect(page.locator("#dialog")).toHaveCSS("margin-top", "0px");
});

test("a typeset inside a component styles its text, but not the components in it", async ({ page }) => {
  await mount(
    page,
    `<div class="typeset"><div class="card"><a id="outside" href="#">Link</a><div class="typeset"><p>One</p><p id="text">Two <a id="link" href="#">Link</a> <a id="button" class="btn" href="#">Button</a></p></div></div></div>`,
  );
  await expect(page.locator("#outside")).toHaveCSS("text-decoration-line", "none");
  await expect(page.locator("#link")).toHaveCSS("text-decoration-line", "underline");
  await expect(page.locator("#text")).toHaveCSS("margin-top", "17.5px");
  await expect(page.locator("#button")).toHaveCSS("text-decoration-line", "none");
});

test("utility classes win", async ({ page }) => {
  await mount(page, `<div class="typeset text-sm"><p>Text</p><p id="text" class="mt-0 text-lg">Text</p><a class="no-underline" href="#">Link</a></div>`);
  await expect(page.locator("#text")).toHaveCSS("margin-top", "0px");
  await expect(page.locator("#text")).toHaveCSS("font-size", "18px");
  await expect(page.locator("a")).toHaveCSS("text-decoration-line", "none");
  await expect(page.locator(".typeset")).toHaveCSS("line-height", "24.5px");
});

test("new blocks don't change the ones above them", async ({ page }) => {
  await mount(page, `<div class="typeset"></div><template>${BLOCKS}</template>`);
  const count = await page.locator("template").evaluate((el: HTMLTemplateElement) => el.content.children.length);
  let before: string[] = [];
  for (let i = 0; i < count; i++) {
    await page.locator(".typeset").evaluate((el) => el.append(document.querySelector("template")!.content.firstElementChild!));
    const after = await styles(page, ".typeset *");
    expect(after.slice(0, before.length)).toEqual(before);
    before = after;
  }
});

test("new rows and items don't change the ones above them", async ({ page }) => {
  await mount(page, `<div class="typeset"><ul><li>One</li></ul><table><tbody><tr><td>One</td></tr></tbody></table></div>`);
  const before = [await styles(page, "li"), await styles(page, "td")];
  await page.evaluate(() => {
    document.querySelector("ul")!.insertAdjacentHTML("beforeend", "<li>Two</li>");
    document.querySelector("tbody")!.insertAdjacentHTML("beforeend", "<tr><td>Two</td></tr>");
  });
  expect((await styles(page, "li"))[0]).toBe(before[0][0]);
  expect((await styles(page, "td"))[0]).toBe(before[1][0]);
});

test("code in a list item has space above it without a paragraph", async ({ page }) => {
  await mount(page, `<div class="typeset"><ol><li>Run this:<pre><code>npm test</code></pre></li><li>Or this:<div class="code-block"></div></li></ol></div>`);
  await expect(page.locator("li > pre")).toHaveCSS("margin-top", "8px");
  await expect(page.locator("li > div")).toHaveCSS("margin-top", "7px");
});

test("code blocks keep their space deeper in the text", async ({ page }) => {
  const code = `<div class="code-block"></div>`;
  await mount(page, `<div class="typeset"><ul><li>One<ul><li>Run this:${code}</li></ul></li></ul><blockquote><p>Quote</p>${code}</blockquote><details open><summary>More</summary>${code}</details></div>`);
  const spaces = await page.locator(".code-block").evaluateAll((blocks) => blocks.map((block) => getComputedStyle(block).marginTop));
  expect(spaces).toEqual(["7px", "17.5px", "17.5px"]);
});

test("nothing in an opted out block or a component gets space", async ({ page }) => {
  const code = `<div class="code-block"></div>`;
  const inside = `<ul><li>Run this:${code}</li></ul><section><p>Text</p>${code}</section><details open><summary>More</summary><div class="table-container"></div></details>`;
  await mount(page, `<div class="typeset"><div class="not-typeset">${inside}</div><div class="card">${inside}<div class="typeset" id="text"><p>Text</p>${code}</div></div></div>`);
  const spaces = await page.locator(":is(.not-typeset, .card) :is(li, section, details) > :is(.code-block, .table-container)").evaluateAll((blocks) => blocks.map((block) => getComputedStyle(block).marginTop));
  expect(spaces).toEqual(Array(6).fill("0px"));
  await expect(page.locator("#text .code-block")).toHaveCSS("margin-top", "17.5px");
});

test("code in an opted out block follows the direction of the page", async ({ page }) => {
  await mount(page, `<div class="typeset" dir="rtl"><pre id="text">npm test</pre><div class="not-typeset"><pre id="opted">npm test</pre></div></div>`);
  await expect(page.locator("#text")).toHaveCSS("direction", "ltr");
  await expect(page.locator("#opted")).toHaveCSS("direction", "rtl");
});

test("a caption has space on the side of its figure", async ({ page }) => {
  await mount(page, `<div class="typeset"><figure><figcaption id="above">file.js</figcaption><pre>npm test</pre></figure><figure><img alt="" /><figcaption id="below">A photo</figcaption></figure></div>`);
  await expect(page.locator("#above")).toHaveCSS("margin-top", "0px");
  await expect(page.locator("pre")).toHaveCSS("margin-top", "10.5px");
  await expect(page.locator("#below")).toHaveCSS("margin-top", "12px");
});

for (const html of [
  "<p>Text</p>",
  "<h2>Title</h2>",
  "<ul><li>One</li></ul>",
  "<ol><li><p>One</p></li></ol>",
  "<dl><dt>One</dt></dl>",
  "<div><p>Text</p></div>",
  "<section><h2>Title</h2></section>",
  "<div><ul><li>One</li></ul></div>",
  "<blockquote><ul><li>One</li></ul></blockquote>",
  "<pre>npm test</pre>",
  `<figure><a href="#"><img alt="" /></a></figure>`,
  "<figure><picture><img alt='' /></picture></figure>",
]) {
  test(`no space above ${html} as the first block`, async ({ page }) => {
    await mount(page, `<div class="typeset">${html}</div>`);
    const margins = await page.locator(".typeset *").evaluateAll((elements) => elements.map((el) => getComputedStyle(el).marginTop));
    expect(new Set(margins)).toEqual(new Set(["0px"]));
  });
}

test("a table without a container fits a phone", async ({ page }) => {
  const row = (tag: string, cells: string[]) => `<tr>${cells.map((cell) => `<${tag}>${cell}</${tag}>`).join("")}</tr>`;
  await mount(
    page,
    `<div class="typeset" style="width: 351px"><table><thead>${row("th", ["Provider", "Input price", "Output price", "Context window"])}</thead><tbody>${row("td", ["Acme", "$3", "$15", "200k"])}</tbody></table></div>`,
  );
  expect(await page.locator("table").evaluate((el) => el.getBoundingClientRect().width)).toBeLessThanOrEqual(351);
});

test("footnotes have one line above them", async ({ page }) => {
  await mount(page, `<div class="typeset"><p>Text</p><div class="footnotes"><hr /><ol><li>One</li></ol></div><hr class="footnotes-sep" /><section class="footnotes"><ol><li>One</li></ol></section></div>`);
  for (const line of await page.locator("hr").all()) await expect(line).toBeHidden();
});

test("a heading in a summary stays next to its arrow", async ({ page }) => {
  await mount(page, `<div class="typeset"><details><summary><h3>Title</h3></summary><p>Text</p></details></div>`);
  await expect(page.locator("h3")).toHaveCSS("display", "inline");
});

test("a list with a letter type has letters", async ({ page }) => {
  await mount(page, `<div class="typeset"><ol type="a"><li>One</li></ol><ol type="i"><li>One</li></ol></div>`);
  await expect(page.locator("ol").first()).toHaveCSS("list-style-type", "lower-alpha");
  await expect(page.locator("ol").last()).toHaveCSS("list-style-type", "lower-roman");
});

test("a task has a box in place of its bullet", async ({ page }) => {
  await mount(page, `<div class="typeset"><ul><li>One</li><li><input type="checkbox" /> Two</li><li><p><input type="checkbox" /> Three</p></li></ul></div>`);
  const bullets = await page.locator("li").evaluateAll((items) => items.map((item) => getComputedStyle(item).listStyleType));
  expect(bullets).toEqual(["disc", "none", "none"]);
});

test("a wide table scrolls in its container", async ({ page }) => {
  const cells = (tag: string) => `<tr>${`<${tag}>Some words in a cell</${tag}>`.repeat(8)}</tr>`;
  await mount(page, `<div class="typeset w-80"><div class="table-container"><table><thead>${cells("th")}</thead><tbody>${cells("td")}</tbody></table></div></div>`);
  const box = await page.locator(".table-container").evaluate((el) => ({ width: el.clientWidth, scroll: el.scrollWidth }));
  expect(box.width).toBe(320);
  expect(box.scroll).toBeGreaterThan(900);
  const heights = await page.locator("td").evaluateAll((cells) => cells.map((cell) => cell.clientHeight));
  expect(Math.max(...heights)).toBeLessThan(60);
});

test("code stays visible on a filled bubble", async ({ page }) => {
  await mount(page, `<div class="bubble bubble-muted"><div class="bubble-content typeset"><p><code>npm test</code></p></div></div>`);
  const [bubble, code] = await Promise.all([".bubble-content", "code"].map((selector) => page.locator(selector).evaluate((el) => getComputedStyle(el).backgroundColor)));
  expect(code).not.toBe(bubble);
});
