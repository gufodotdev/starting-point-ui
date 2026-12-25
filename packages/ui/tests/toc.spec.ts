import { test, expect, type Page } from "./fixtures";

// Table of contents: the link to the section being read is marked active and
// mirrored onto aria-current, following the page or a scrolling container.

test.beforeEach(async ({ page }) => {
  await page.setViewportSize({ width: 800, height: 600 });
  await page.goto("/index.html");
});

async function mount(page: Page, html: string) {
  await page.evaluate(async (markup) => {
    document.body.style.margin = "0";
    document.body.innerHTML = markup;
    await new Promise((r) => requestAnimationFrame(() => r(null)));
  }, html);
}

async function scrollTo(page: Page, y: number, selector?: string) {
  await page.evaluate(
    async ([top, sel]) => {
      const scroller = sel ? document.querySelector(sel as string)! : document.scrollingElement!;
      scroller.scrollTop = top as number;
      scroller.dispatchEvent(new Event("scroll"));
      await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(() => r(null))));
    },
    [y, selector ?? null],
  );
}

const TOC = `
  <nav id="toc" class="toc" style="position: fixed; top: 0; right: 40px">
    <p id="title" class="toc-title">On this page</p>
    <ul class="toc-list">
      <li><a id="link-a" class="toc-link active" href="#a">A</a></li>
      <li>
        <a id="link-b" class="toc-link" href="#b">B</a>
        <ul class="toc-list">
          <li><a id="link-c" class="toc-link" href="#c">C</a></li>
        </ul>
      </li>
      <li><a id="link-d" class="toc-link" href="#d">D</a></li>
    </ul>
  </nav>`;

const SECTIONS = `
  <h2 id="a" style="margin: 0; height: 40px">A</h2><div style="height: 960px"></div>
  <h2 id="b" style="margin: 0; height: 40px">B</h2><div style="height: 960px"></div>
  <h3 id="c" style="margin: 0; height: 40px">C</h3><div style="height: 960px"></div>
  <h2 id="d" style="margin: 0; height: 40px">D</h2><div style="height: 100px"></div>`;

test("marks the first section's link at the top of the page", async ({ page }) => {
  await mount(page, TOC + SECTIONS);
  await expect(page.locator("#link-a")).toHaveClass(/active/);
  await expect(page.locator("#link-a")).toHaveAttribute("aria-current", "true");
  await expect(page.locator(".toc-link.active")).toHaveCount(1);
});

test("moves to the last heading scrolled past and fires sp-change", async ({ page }) => {
  await mount(page, TOC + SECTIONS);
  await page.evaluate(() => {
    (window as unknown as { changes: string[] }).changes = [];
    document.getElementById("toc")!.addEventListener("sp-change", (e) => {
      (window as unknown as { changes: string[] }).changes.push((e as CustomEvent).detail.link.id);
    });
  });

  await scrollTo(page, 1000);
  await expect(page.locator("#link-b")).toHaveClass(/active/);
  await expect(page.locator("#link-b")).toHaveAttribute("aria-current", "true");
  await expect(page.locator("#link-a")).not.toHaveClass(/active/);
  await expect(page.locator("#link-a")).not.toHaveAttribute("aria-current", "true");

  await scrollTo(page, 2100);
  await expect(page.locator("#link-c")).toHaveClass(/active/);

  await scrollTo(page, 900);
  await expect(page.locator("#link-a")).toHaveClass(/active/);

  expect(await page.evaluate(() => (window as unknown as { changes: string[] }).changes)).toEqual([
    "link-b",
    "link-c",
    "link-a",
  ]);
});

test("passes over a heading that isn't displayed", async ({ page }) => {
  await mount(page, TOC + SECTIONS.replace('<h2 id="b" style="', '<h2 id="b" style="display: none; '));
  await expect(page.locator("#link-a")).toHaveClass(/active/);
  await scrollTo(page, 500);
  await expect(page.locator(".toc-link.active")).toHaveId("link-a");
  await scrollTo(page, 2100);
  await expect(page.locator(".toc-link.active")).toHaveId("link-c");
});

test("takes over links that a router marked as current", async ({ page }) => {
  await mount(page, TOC.replaceAll('href="', 'aria-current="page" href="') + SECTIONS);
  await expect(page.locator(".toc-link[aria-current]")).toHaveCount(1);
  await expect(page.locator("#link-a")).toHaveAttribute("aria-current", "true");
});

test("switches where scroll-margin-top lands a heading", async ({ page }) => {
  await mount(page, TOC + SECTIONS);
  await page.evaluate(() => {
    for (const h of document.querySelectorAll<HTMLElement>("h2, h3")) h.style.scrollMarginTop = "100px";
  });

  await scrollTo(page, 899);
  await expect(page.locator("#link-b")).toHaveClass(/active/);
  await scrollTo(page, 880);
  await expect(page.locator("#link-a")).toHaveClass(/active/);
});

test("gives a short last section its turn at the end of the page", async ({ page }) => {
  await mount(page, TOC + SECTIONS);
  await scrollTo(page, 99999);
  await expect(page.locator("#link-d")).toHaveClass(/active/);
});

test("prefers the linked section when the end of the page is reached", async ({ page }) => {
  await mount(page, TOC + SECTIONS.replace('<div style="height: 960px"></div>\n  <h2 id="d"', '<div style="height: 100px"></div>\n  <h2 id="d"'));
  await page.evaluate(() => (location.hash = "#c"));
  await scrollTo(page, 99999);
  await expect(page.locator("#link-c")).toHaveClass(/active/);
});

test("forgets the followed link once scrolled back up", async ({ page }) => {
  await mount(page, TOC + SECTIONS.replace('<div style="height: 960px"></div>\n  <h2 id="d"', '<div style="height: 100px"></div>\n  <h2 id="d"'));
  await page.evaluate(() => (location.hash = "#c"));
  await scrollTo(page, 99999);
  await expect(page.locator("#link-c")).toHaveClass(/active/);

  await scrollTo(page, 0);
  await scrollTo(page, 99999);
  await expect(page.locator("#link-d")).toHaveClass(/active/);
});

test("prefers a clicked link that can't reach the top at the end of the page", async ({ page }) => {
  await mount(page, TOC + SECTIONS.replace('<div style="height: 960px"></div>\n  <h2 id="d"', '<div style="height: 100px"></div>\n  <h2 id="d"'));
  await scrollTo(page, 99999);
  await expect(page.locator("#link-d")).toHaveClass(/active/);
  await page.click("#link-c");
  await expect(page.locator("#link-c")).toHaveClass(/active/);
});

test("keeps a heading's link active through its unlinked subsections", async ({ page }) => {
  await mount(page, TOC.replace(/<ul class="toc-list">\s*<li><a id="link-c"[^]*?<\/ul>/, "") + SECTIONS);
  await scrollTo(page, 2100);
  await expect(page.locator("#link-b")).toHaveClass(/active/);
});

test("follows document order when the links are in another order", async ({ page }) => {
  await mount(
    page,
    `<nav class="toc" style="position: fixed; top: 0; right: 0">
      <a id="link-b" class="toc-link active" href="#b">B</a>
      <a id="link-a" class="toc-link" href="#a">A</a>
      <a id="link-d" class="toc-link" href="#d">D</a>
    </nav>` + SECTIONS,
  );
  await scrollTo(page, 0);
  await expect(page.locator("#link-a")).toHaveClass(/active/);
  await scrollTo(page, 1100);
  await expect(page.locator("#link-b")).toHaveClass(/active/);
});

test("switches where scroll-padding-top on the page lands a heading", async ({ page }) => {
  await mount(page, TOC + SECTIONS);
  await page.evaluate(() => (document.documentElement.style.scrollPaddingTop = "100px"));

  await scrollTo(page, 900);
  await expect(page.locator("#link-b")).toHaveClass(/active/);
  await scrollTo(page, 880);
  await expect(page.locator("#link-a")).toHaveClass(/active/);
});

test("marks a clicked link on a page too short to scroll", async ({ page }) => {
  await mount(
    page,
    `<nav class="toc">
      <a id="link-a" class="toc-link active" href="#a">A</a>
      <a id="link-b" class="toc-link" href="#b">B</a>
    </nav>
    <h2 id="a">A</h2><h2 id="b">B</h2>`,
  );
  await page.click("#link-b");
  await expect(page.locator("#link-b")).toHaveClass(/active/);
  await page.click("#link-a");
  await expect(page.locator("#link-a")).toHaveClass(/active/);
});

test("holds a clicked link through a smooth scroll", async ({ page }) => {
  await mount(page, TOC + SECTIONS);
  await page.evaluate(() => {
    document.documentElement.style.scrollBehavior = "smooth";
    (window as unknown as { changes: string[] }).changes = [];
    document.getElementById("toc")!.addEventListener("sp-change", (e) => {
      (window as unknown as { changes: string[] }).changes.push((e as CustomEvent).detail.link.id);
    });
  });
  await page.click("#link-d");
  await expect(page.locator("#link-d")).toHaveClass(/active/);
  await expect.poll(() => page.evaluate(() => scrollY)).toBeGreaterThan(2500);
  await page.waitForTimeout(300);
  await expect(page.locator("#link-d")).toHaveClass(/active/);
  expect(await page.evaluate(() => (window as unknown as { changes: string[] }).changes)).toEqual(["link-d"]);
});

test("lets go of a held link once the user scrolls", async ({ page }) => {
  await mount(page, TOC + SECTIONS);
  await page.evaluate(() => (document.documentElement.style.scrollBehavior = "smooth"));
  await page.click("#link-d");
  await page.mouse.move(400, 300);
  await page.mouse.wheel(0, -3000);
  await expect(page.locator("#link-d")).not.toHaveClass(/active/);
});

test("restores the current link after the list is re-rendered in place", async ({ page }) => {
  await mount(page, TOC + SECTIONS);
  await page.evaluate(() => {
    (window as unknown as { changes: string[] }).changes = [];
    document.getElementById("toc")!.addEventListener("sp-change", (e) => {
      (window as unknown as { changes: string[] }).changes.push((e as CustomEvent).detail.link.id);
    });
  });
  await scrollTo(page, 1000);
  await expect(page.locator("#link-b")).toHaveClass(/active/);

  await page.evaluate(() => {
    const toc = document.getElementById("toc")!;
    toc.innerHTML = toc.innerHTML.replace(/ active/g, "").replace(/ aria-current="true"/g, "").replace('class="toc-link"', 'class="toc-link active"');
  });
  await expect(page.locator("#link-b")).toHaveClass(/active/);
  await expect(page.locator(".toc-link.active")).toHaveCount(1);

  await page.evaluate(() => document.getElementById("link-a")!.classList.add("active"));
  await expect(page.locator("#link-a")).not.toHaveClass(/active/);
  await expect(page.locator("#link-b")).toHaveClass(/active/);

  expect(await page.evaluate(() => (window as unknown as { changes: string[] }).changes)).toEqual(["link-b"]);
});

test("ignores a followed link scrolled off the top at the end of the page", async ({ page }) => {
  await mount(page, TOC + SECTIONS);
  await page.evaluate(() => (location.hash = "#a"));
  await page.waitForTimeout(300);
  await scrollTo(page, 99999);
  await expect(page.locator("#link-d")).toHaveClass(/active/);
});

test("follows sections inside a scrolling container", async ({ page }) => {
  await mount(
    page,
    TOC.replace('style="position: fixed; top: 0; right: 0"', "") +
      `<div id="scroller" style="height: 300px; overflow-y: auto">${SECTIONS}</div>`,
  );
  await scrollTo(page, 1000, "#scroller");
  await expect(page.locator("#link-b")).toHaveClass(/active/);
});

test("scrolls itself to the current link", async ({ page }) => {
  await mount(page, `${TOC.replace("right: 0", "right: 0; height: 60px; overflow-y: auto")}${SECTIONS}`);
  await scrollTo(page, 99999);
  await expect(page.locator("#link-d")).toHaveClass(/active/);
  await expect(page.locator("#link-d")).toBeInViewport({ ratio: 1 });
  await scrollTo(page, 0);
  await expect(page.locator("#link-a")).toBeInViewport({ ratio: 1 });
});

test("doesn't scroll the container it shares with the sections", async ({ page }) => {
  await mount(
    page,
    `<div id="scroller" style="height: 300px; overflow-y: auto">${TOC.replace('style="position: fixed; top: 0; right: 0"', "")}${SECTIONS}</div>`,
  );
  await scrollTo(page, 1300, "#scroller");
  await expect(page.locator("#link-b")).toHaveClass(/active/);
  expect(await page.locator("#scroller").evaluate((el) => el.scrollTop)).toBe(1300);
});

test("labels the nav from its title, authored labels win", async ({ page }) => {
  await mount(page, TOC + SECTIONS);
  await expect(page.locator("#toc")).toHaveAttribute("aria-labelledby", "title");

  await mount(page, `<nav id="toc" class="toc" aria-label="Contents"><a class="toc-link" href="#a">A</a></nav><h2 id="a">A</h2>`);
  await expect(page.locator("#toc")).toHaveAttribute("aria-label", "Contents");
  await expect(page.locator("#toc")).not.toHaveAttribute("aria-labelledby");

  await mount(page, `<nav id="toc" class="toc"><a class="toc-link" href="#a">A</a></nav><h2 id="a">A</h2>`);
  await expect(page.locator("#toc")).toHaveAttribute("aria-label", "Table of contents");
});

test("stops following once removed", async ({ page }) => {
  await mount(page, TOC + SECTIONS);
  await page.evaluate(() => {
    const toc = document.getElementById("toc")!;
    (window as unknown as { detached: HTMLElement }).detached = toc;
    toc.remove();
  });
  await scrollTo(page, 1000);
  await expect
    .poll(() => page.evaluate(() => (window as unknown as { detached: HTMLElement }).detached.querySelector(".active")?.id))
    .toBe("link-a");
});

test("finds headings whose id holds a percent sign or encoded characters", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await mount(
    page,
    `<nav id="toc" class="toc" style="position: fixed; top: 0">
      <a id="link-a" class="toc-link" href="#save-50%">Save</a>
      <a id="link-b" class="toc-link" href="#größe">Size</a>
      <a class="toc-link" href="#missing-%">Missing</a>
    </nav>
    <h2 id="save-50%" style="margin: 0">Save</h2><div style="height: 960px"></div>
    <h2 id="größe" style="margin: 0">Size</h2><div style="height: 2000px"></div>`,
  );
  await expect(page.locator("#link-a")).toHaveClass(/active/);
  await scrollTo(page, 1200);
  await expect(page.locator("#link-b")).toHaveClass(/active/);
  expect(errors).toEqual([]);
});
